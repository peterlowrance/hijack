// What infantry shares: the map, the two ways to reach the player, squads, and
// how many may attack at once.
import type { Solid, SolidGrid } from '../collision/solids';
import type { Actor } from '../core/types';
import { forward } from '../core/vec';
import type { World } from '../core/world';
import { floods } from '../director/liquid';
import { FAR, Field, Nav, survey } from './nav';
import type { TokenKind } from './rig';

/** Nodes of a search settled per tick. */
const PER_TICK = 260;

/**
 * Most enemies attacking at once, against someone on foot and against a titan.
 * This is what makes forty of them pressure and not instant death: the rest
 * move, surround and wait their turn. `gap` is seconds between two starting.
 */
export const TOKENS: Record<TokenKind, { foot: number; titan: number; gap: number }> = {
  gun: { foot: 3, titan: 8, gap: 0.3 },
  heavy: { foot: 1, titan: 2, gap: 0.9 },
  snipe: { foot: 1, titan: 2, gap: 1.2 },
  dive: { foot: 2, titan: 3, gap: 0.6 },
  melee: { foot: 1, titan: 2, gap: 0.5 },
  leap: { foot: 2, titan: 6, gap: 0.15 },
};
const KINDS = Object.keys(TOKENS) as TokenKind[];
interface Turn { busy: number; best: Actor | null; score: number; openAt: number }
/** Most climbers on one titan. */
const MOST_CLINGING = 10;
/** Below this share of health, one enemy fewer of each kind may attack. */
const MERCY = 0.3;

/** The walkable ground, the way straight at the target, and the way round behind where it is looking. */
interface Ground { nav: Nav; toward: Field; behind: Field }
const newGround = (nav: Nav): Ground => ({ nav, toward: new Field(nav), behind: new Field(nav) });
interface Squad { id: number; at: number; size: number; x: number; z: number }

export class Horde {
  map: Ground = null;
  /** Who the infantry is after: the pilot, or the titan the pilot is in. Null once the pilot is dead. */
  target: Actor | null = null;
  /** The target's flat look direction. */
  lookX = 0; lookZ = -1;
  /** A stomp was just felt: panic spreads further until this tick. */
  shakenUntil = 0;
  /** One search for cover per tick, whoever asks first. */
  searchedAt = 0;
  /** Climbers on the player's titan right now. */
  clinging = 0;
  troops: readonly Actor[] = [];

  private solids: SolidGrid | null = null;
  private version = -1;
  private work: Generator<void, Nav> | null = null;
  private newer: Ground | null = null;
  private squad: Squad = { id: 0, at: -999, size: 0, x: 0, z: 0 };
  private rolesAt = 0;
  private stompSeen = 0;
  private readonly turns = Object.fromEntries(KINDS.map((k) => [k, { busy: 0, best: null, score: 0, openAt: 0 }])) as Record<TokenKind, Turn>;

  constructor(private readonly w: World) {}

  /** Reads the arena now, so the first tick of the fight does not have to. */
  prepare(): void { this.survey(); }

  /** Once a tick, before anyone thinks. */
  update(troops: readonly Actor[]): void {
    const { w } = this, { holder, pilot } = w.player, body = holder.body;
    this.target = pilot.alive && body.alive ? body : null;
    const look = forward(body.intent.yaw);
    this.lookX = look.x; this.lookZ = look.z;
    const stomp = body.titan?.stompReadyAt ?? 0;
    if (body.titan && stomp > this.stompSeen) this.shakenUntil = w.tick + 45;
    this.stompSeen = stomp;
    this.troops = troops;
    this.clinging = 0;
    for (const a of troops) if (a.troop.clingTo === body.id) this.clinging++;
    this.survey();
    this.findWays(body);
    this.assignRoles(troops);
    if (this.target) this.grant(troops);
  }

  // ---------- the map ----------

  private survey(): void {
    const { w } = this;
    if (this.solids !== w.solids) {
      // A new arena: read it in one go, while nobody is watching yet.
      this.solids = w.solids; this.version = w.solids.version;
      const work = this.start();
      let step = work.next();
      while (!step.done) step = work.next();
      this.map = newGround(step.value as Nav);
      this.newer = this.work = null;
      // And the first way to the target, or the first squad would walk straight at it, over whatever edge is between.
      this.findWays(this.w.player.holder.body);
      this.map.toward.finish();
      return;
    }
    if (!this.work && !this.newer && this.version !== w.solids.version) {
      this.version = w.solids.version;
      this.work = this.start();
    }
    const step = this.work?.next();
    if (step?.done) { this.newer = newGround(step.value as Nav); this.work = null; }
  }
  private start(): Generator<void, Nav> {
    const looks = this.w.arena?.looks;
    return survey(this.w.solids, (id, at) => looks?.[id] === 'acid' || floods(this.w, at));
  }

  /** Keeps both ways up to date, a slice at a time, taking turns. A newer map takes over once both are known on it. */
  private findWays(body: Actor): void {
    const { nav, toward, behind } = this.newer ?? this.map;
    if (!nav.count) { this.newer = null; return; }
    const goal = nav.nearest(body.pos.x, body.pos.y, body.pos.z, 6);
    if (goal >= 0 && !toward.running && !behind.running) {
      const turned = behind.lookX * this.lookX + behind.lookZ * this.lookZ < 0.8;
      if (!toward.ready) toward.begin(goal, null, FAR);
      else if (!behind.ready || ((behind.goal !== goal || turned || behind.short) && this.w.tick % 2)) behind.begin(goal, { x: this.lookX, z: this.lookZ }, this.farthest(behind));
      else if (toward.goal !== goal || toward.short) toward.begin(goal, null, this.farthest(toward));
    }
    if (toward.running) toward.advance(PER_TICK);
    else if (behind.running) behind.advance(PER_TICK);
    if (this.newer && toward.ready && behind.ready) { this.map = this.newer; this.newer = null; }
  }

  /** How far the next search has to go to reach everybody, with some to spare. */
  private farthest({ ready, short, dist, nav }: Field): number {
    if (short) return FAR;
    let most = 0;
    for (const { pos } of this.troops) {
      const n = nav.node(pos.x, pos.y, pos.z);
      if (n >= 0 && nav.main[n]) most = Math.max(most, dist[n]);
    }
    return ready && most < FAR ? most + 60 : FAR;
  }

  // ---------- squads ----------

  /** Soldiers who arrive together are one squad. */
  enlist(a: Actor): number {
    const s = this.squad, { tick } = this.w;
    if (tick - s.at > 60 || s.size >= 6 || Math.hypot(a.pos.x - s.x, a.pos.z - s.z) > 14) {
      this.squad = { id: s.id + 1, at: tick, size: 1, x: a.pos.x, z: a.pos.z };
      return this.squad.id;
    }
    s.size++;
    return s.id;
  }
  /** Of every squad still three strong, half keep the player busy and the ones furthest off to the side go round. */
  private assignRoles(troops: readonly Actor[]): void {
    if (this.w.tick < this.rolesAt) return;
    this.rolesAt = this.w.tick + 120;
    const { target } = this, squads = new Map<number, { a: Actor; off: number }[]>();
    for (const a of troops) {
      if (a.kind !== 'trooper' || !a.troop.squad) continue;
      const dx = a.pos.x - (target?.pos.x ?? 0), dz = a.pos.z - (target?.pos.z ?? 0), off = (dx * this.lookX + dz * this.lookZ) / (Math.hypot(dx, dz) || 1);
      if (!squads.has(a.troop.squad)) squads.set(a.troop.squad, []);
      // Whoever is on the way round stays on it.
      squads.get(a.troop.squad).push({ a, off: a.troop.flanking ? off - 0.5 : off });
    }
    for (const squad of squads.values()) {
      squad.sort((p, q) => p.off - q.off || p.a.id - q.a.id);
      const round = target && !target.titan && squad.length >= 3 ? squad.length >> 1 : 0;
      squad.forEach((m, i) => { m.a.troop.flanking = i < round; });
    }
  }

  // ---------- taking turns ----------

  /** Hands out permission to attack to whoever has waited longest, is in view and is near. */
  private grant(troops: readonly Actor[]): void {
    const { w, target, turns } = this, inTitan = !!target.titan, hurt = w.player.pilot.hp < w.player.pilot.maxHp * MERCY ? 1 : 0;
    for (const kind of KINDS) { const t = turns[kind]; t.busy = 0; t.best = null; t.score = -Infinity; }
    for (const a of troops) {
      const rig = a.troop;
      if (rig.token) { turns[rig.token].busy++; continue; }
      if (!rig.wants || rig.wantedAt < w.tick - 2) continue;
      const t = turns[rig.wants];
      if (w.tick < t.openAt) continue;
      const dx = a.pos.x - target.pos.x, dz = a.pos.z - target.pos.z, d = Math.hypot(dx, dz) || 1;
      const score = (w.tick - rig.askedAt) / 60 + ((dx * this.lookX + dz * this.lookZ) / d > 0.6 ? 2 : 0) - d / 20;
      if (score > t.score) { t.score = score; t.best = a; }
    }
    for (const kind of KINDS) {
      const t = turns[kind], rule = TOKENS[kind];
      let cap = inTitan ? rule.titan : Math.max(1, rule.foot - hurt);
      if (kind === 'leap' && inTitan) cap = Math.min(cap, MOST_CLINGING - this.clinging);
      if (!t.best || t.busy >= cap) continue;
      const { troop: rig } = t.best;
      rig.token = kind; rig.wants = null;
      rig.tokenUntil = w.tick + Math.round(rig.wantsFor * 60);
      t.openAt = w.tick + rule.gap * 60;
    }
  }
}

const hordes = new WeakMap<World, Horde>();
export function hordeOf(w: World): Horde {
  let h = hordes.get(w);
  if (!h) hordes.set(w, h = new Horde(w));
  return h;
}

/** Is this point inside something solid? */
export function insideSolid(near: readonly Solid[], x: number, y: number, z: number, margin: number): boolean {
  for (const s of near) {
    const rx = x - s.c.x, ry = y - s.c.y, rz = z - s.c.z;
    if (Math.abs(s.ax.x * rx + s.ax.y * ry + s.ax.z * rz) < s.h.x + margin
      && Math.abs(s.ay.x * rx + s.ay.y * ry + s.ay.z * rz) < s.h.y + margin
      && Math.abs(s.az.x * rx + s.az.y * ry + s.az.z * rz) < s.h.z + margin) return true;
  }
  return false;
}
