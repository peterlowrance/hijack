// What the bot decides, from what it has seen. It plays the loop the game asks
// for: shoot for health, steal, rampage, cash in, and pick the next one in the air.
import { gripOn, placeOf, type LoosePart } from '../boss/loose';
import { BROKEN_SECONDS, gapOf } from '../boss/weak';
import { middle } from '../collision/capsule';
import { cast } from '../collision/cast';
import { Content } from '../core/registry';
import type { SimEvent } from '../core/events';
import { ticks } from '../core/tuning';
import type { Actor, WeaponDef } from '../core/types';
import { add, scale, sub, turn, vec, type Vec } from '../core/vec';
import type { TitanId } from '../core/vocab';
import { eyeOf, type World } from '../core/world';
import type { Rng } from '../random';
import { stageOf } from '../run/rooms';
import type { Session } from '../run/session';
import { findHook, isPart } from '../player/hook';
import { grabbable } from '../player/steal';
import { PILOT } from '../player/tuning';
import { codeOf } from '../titan/spawn';
import { Eyes, type Seen } from './eyes';
import { newWant, wrap, type Want } from './hands';
import { Paths } from './paths';
import { Runner } from './runner';
import type { BotKind, Skill } from './skills';

const THINK = 4;
/** Closest and furthest it likes to fight with each gun. */
const RANGES: Record<string, [number, number]> = {
  shotgun: [3, 9], burst: [10, 26], handcannon: [10, 28], machinegun: [6, 18], grenade: [9, 20], bow: [12, 34], rpg: [10, 26],
};
const GRAPPLE_REACH = 29, HEALING_RANGE = 6;
/** Seconds a loose part must have left to be worth typing the code for, and not just climbing out. */
const LEAVES = 5;
/** Where the ramps up the fallen Colossus start, in its body space: this far out on either side, this far along it. */
const RAMP = { foot: 21, z: 5, top: 7 };

export class Mind {
  private want: Want = newWant();
  private readonly eyes: Eyes;
  private readonly runner: Runner;
  private paths: Paths | null = null;
  private world: World | null = null;
  private target: Seen | null = null;
  private onFootSince = 0;
  private strafe = 1; private strafeUntil = 0;
  /** Somewhere it is stuck, and the sidestep out of it. */
  private stuckX = 0; private stuckZ = 0; private stuckAt = 0; private freeUntil = 0; private freeX = 0; private freeZ = 0;
  private armsUntil = 0; private door = -1;
  private wreckFor = 0; private gateFor = 0; private doorFor = 0;
  /** Ticks spent on guards since the last way point, and which one that was. */
  private metFor = 0; private metAt = 0;
  private dryX = 0; private dryZ = 0;
  /** Something glowing on the boss that can be hit from here, in its body space. */
  private mark: Vec | null = null;
  /** Loose parts it has made up its mind about, by the tick they broke, and whether it goes for them. */
  private readonly plans = new Map<string, boolean>();
  private readonly to = { x: 0, y: 0, z: 0 };
  private readonly dir = { x: 0, y: 0, z: 0 };

  constructor(private readonly kind: BotKind, private readonly skill: Skill, private readonly rng: Rng) {
    this.eyes = new Eyes(skill);
    this.runner = new Runner(skill, rng);
  }

  think(game: Session, events: readonly SimEvent[], yaw: number, pitch: number): Want {
    const w = game.world, { want } = this;
    if (w !== this.world) this.arrive(w);
    this.eyes.watch(w, events, yaw);
    // A tap is asked for once; the hands remember it.
    want.grapple = want.dash = want.hop = want.reload = want.swap = want.melee = false;
    const { mode, pilot } = w.player;
    if (w.tick % THINK === 0) {
      want.fire = want.jump = want.slide = want.use = want.arms = false;
      want.letter = null; want.hatch = false; want.x = want.z = 0;
      if (mode.k !== 'foot' && mode.k !== 'hooked') this.onFootSince = w.tick;
      if (mode.k === 'dead') this.target = null;
      else if (w.sprint) this.sprint(w, yaw, pitch);
      else if (game.phase === 'doors' || game.phase === 'wreck') this.leave(game, w, yaw, pitch);
      else if (mode.k === 'latched' || mode.k === 'ripPart') this.hang(w);
      else if (pilot.seat) this.drive(w, yaw, pitch, false);
      else this.foot(w, yaw, pitch);
      this.stepOut(w);
      this.unstick(w);
    } else if (this.target && !(game.phase === 'doors' || game.phase === 'wreck')) this.aim(w, this.target, pilot.seat !== null);
    return want;
  }

  private arrive(w: World): void {
    this.world = w;
    this.paths = new Paths(w);
    this.eyes.forget();
    this.target = null; this.mark = null; this.want = newWant(); this.onFootSince = w.tick; this.door = -1;
    this.want.yaw = w.player.pilot.yaw;
    this.plans.clear();
    this.runner.arrive(); this.metFor = 0;
    this.stuckAt = 0; this.wreckFor = 0; this.gateFor = 0; this.doorFor = 0; this.freeUntil = 0; this.strafeUntil = 0; this.armsUntil = 0;
  }

  // ---------- the stretch before a boss ----------

  /** On to the gate. Guards are shot in passing; a beginner stops for them, for a while. */
  private sprint(w: World, yaw: number, pitch: number): void {
    const { want } = this, free = this.runner.run(w, want, yaw, pitch), { reached } = w.sprint, ahead = want.yaw;
    this.target = null;
    if (reached !== this.metAt) { this.metAt = reached; this.metFor = 0; }
    if (!free || this.kind === 'titan') return;
    const gun = w.player.guns[w.player.hand], def = gun && Content.weapons.get(gun.id);
    if (def?.mag && !gun.reloadUntil && gun.ammo < def.mag * 0.3) want.reload = true;
    let foe: Seen | null = null;
    for (const s of this.eyes.seen) {
      if (!s.inView || s.kind === 'boss' || s.range > 26 || Math.abs(wrap(Math.atan2(-(s.x - w.player.pilot.pos.x), -(s.z - w.player.pilot.pos.z)) - ahead)) > 0.9) continue;
      if (!foe || s.range < foe.range) foe = s;
    }
    if (!foe) return;
    this.target = foe;
    this.aim(w, foe, false);
    this.shoot(w, foe, yaw, pitch, true);
    if (this.skill.picks < 0.5 && (this.metFor += THINK) < ticks(3)) want.x = want.z = 0;
  }

  // ---------- on foot ----------

  private foot(w: World, yaw: number, pitch: number): void {
    const { want, skill, rng } = this, { player: p } = w, { pilot } = p, { seen } = this.eyes;
    const gun = p.guns[p.hand], def: WeaponDef | null = gun ? Content.weapons.get(gun.id) : null, hurt = pilot.hp / pilot.maxHp;

    if (def?.mag && !gun.reloadUntil && (gun.ammo <= 0 || gun.ammo < def.mag * 0.4 && !seen.some((s) => s.inView))) want.reload = true;
    if (this.tear(w, yaw, pitch)) return;

    const prize = this.kind === 'foot' ? null : this.pickPrize(seen, w), ready = !!prize?.kneeling;
    const eager = this.kind === 'titan' || !pilot.grounded && p.gravity === PILOT.launchGravity || prize?.kneeling || w.tick - this.onFootSince > ticks(skill.hesitates);
    const lying = this.kind !== 'titan' && lies(w) && seen.some((s) => s.kind === 'boss');
    if (ready && eager && !lying && !(hurt < 0.3 && skill.picks > 0.5 && prize.range > GRAPPLE_REACH)) {
      this.target = prize;
      this.steal(w, prize, yaw, pitch);
      return;
    }

    if (this.finish(w, seen, hurt, yaw, pitch)) return;

    // It has to be stunned first. Nobody hurt goes picking that fight.
    const foe = prize && eager && !lying && hurt > 0.6 ? prize : this.pickFoe(seen, hurt, lying);
    this.target = foe;
    if (!foe) { this.wander(w); return; }
    if (this.board(w, this.findMark(w, foe), foe, yaw, pitch)) return;
    this.aim(w, foe, false);
    const [near, far] = RANGES[gun?.id] ?? [6, 20], closeIn = hurt < 0.5 && foe.kind !== 'titan';
    // Nobody with any sense stands beside a boss.
    const boss = foe.kind === 'boss', best = boss ? Math.max(far, 26) : closeIn ? HEALING_RANGE : far;
    if (!foe.inView || foe.range > best) this.go(w, foe);
    else this.circle(w, foe, foe.range < (boss ? 18 : near) && (boss || !closeIn) ? -1 : 0);
    this.dodge(w);
    // Somebody at arm's length: a fist is quicker than turning the gun on them.
    if (foe.range < 2.8 && foe.kind !== 'titan' && !boss && rng.next() < skill.tricks * 0.6) want.melee = true;
    // Its bulk is in plain sight, but shooting at armour is a waste while something glows.
    this.shoot(w, foe, yaw, pitch, boss ? this.mark !== null || !lying : foe.inView);
    // Empty in front of somebody: the other gun is quicker than a reload.
    if (p.guns.length > 1 && gun?.reloadUntil > w.tick + 20 && !p.guns[1 - p.hand].reloadUntil && p.guns[1 - p.hand].ammo > 0 && rng.next() < skill.tricks * 0.5) want.swap = true;
    if (pilot.grounded && rng.next() < 0.03 + skill.dodges * 0.05) want.hop = true;
  }

  /** Somebody is flashing: go and finish them, on the grapple if they are not right here. */
  private finish(w: World, seen: readonly Seen[], hurt: number, yaw: number, pitch: number): boolean {
    const { want, skill } = this, { player: p } = w, worth = (12 + (1 - hurt) * 20) * (0.4 + skill.tricks * 0.6);
    if (hurt > 0.9) return false;
    let prey: Seen | null = null;
    for (const s of seen) if (s.dazed && s.range < worth && (!prey || s.range < prey.range)) prey = s;
    if (!prey) return false;
    this.target = prey;
    this.aim(w, prey, false);
    const off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch);
    if (prey.range < 5.5 || p.mode.k === 'hooked') want.melee = off < 0.7;
    else if (off < 0.8 / prey.range + 0.06 && w.tick >= p.hookReadyAt && p.mode.k === 'foot') want.grapple = true;
    this.go(w, prey);
    return true;
  }

  /** Pull the trigger once the aim is close enough. */
  private shoot(w: World, foe: Seen, yaw: number, pitch: number, clear: boolean): void {
    const { want, skill } = this, { player: p } = w, gun = p.guns[p.hand], def: WeaponDef | null = gun ? Content.weapons.get(gun.id) : null;
    if (!def) return;
    const off = Math.hypot(wrap(want.yaw - yaw) * Math.cos(pitch), want.pitch - pitch);
    const size = (foe.kind === 'boss' ? 1.6 : foe.kind === 'titan' ? 2.5 : 0.7) / Math.max(1, foe.range), far = (RANGES[gun.id]?.[1] ?? 20) * 1.8;
    if (clear && off < size + skill.wander * 1.5 && foe.range < far) {
      // Draw a bow, hold until it is full, let go.
      want.fire = def.trigger === 'auto' || gun.charge < 0.95;
    } else if (def.trigger === 'charge' && gun.charge > 0) want.fire = true;
  }

  private pickFoe(seen: readonly Seen[], hurt: number, lying: boolean): Seen | null {
    let best: Seen | null = null, least = Infinity;
    for (const s of seen) {
      let cost = s.range * (s.inView ? 1 : 2.5);
      if (s.kind === 'titan') cost = cost * 1.5 + 25 + (hurt < 0.5 ? 60 : 0);
      // Even with its heart open: nobody nearly dead keeps at it with a soldier about to heal from.
      if (s.kind === 'boss') cost = lying && hurt > 0.45 ? 0 : cost * 0.5 + (hurt > 0.45 ? 12 : 60);
      if (s.kind === 'drone' || s.def === 'climber') cost *= 0.8;
      if ((s.def === 'sniper' || s.def === 'rocket' || s.def === 'engineer' || s.def === 'harpooner') && this.skill.picks) cost *= 0.75;
      if (s.id === this.target?.id) cost *= 0.7;
      if (cost < least) { least = cost; best = s; }
    }
    return best;
  }

  /** The titan most worth stealing: near, whole, on its knees. */
  private pickPrize(seen: readonly Seen[], w: World): Seen | null {
    let best: Seen | null = null, least = Infinity;
    for (const s of seen) {
      if (s.kind !== 'titan') continue;
      const cost = s.range * (s.kneeling ? 0.3 : 1) + (s.doomed ? 25 : 0) + (s.elite ? 15 * (1 - this.skill.picks) : 0) + (s.id === this.target?.id ? -8 : 0);
      if (cost < least) { least = cost; best = s; }
    }
    return best && w.player.own.avoid?.id === best.id && w.tick < w.player.own.avoidUntil ? null : best;
  }

  private steal(w: World, prize: Seen, yaw: number, pitch: number): void {
    const { want } = this, { player: p } = w, { pilot } = p;
    this.aim(w, prize, false);
    if (p.mode.k === 'hooked') return;
    const flat = Math.hypot(prize.x - pilot.pos.x, prize.z - pilot.pos.z), off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch);
    if (prize.kneeling && flat < 3.4) { want.use = true; return; }
    const reach = GRAPPLE_REACH * (Content.upgrades.has('steal.magnet') && p.holder.owned.some((u) => u.def.id === 'steal.magnet') ? 1.4 : 1);
    if (prize.inView && prize.range < reach && off < 1.6 / prize.range + 0.04 && w.tick >= p.hookReadyAt) want.grapple = true;
    if (flat > 6) this.go(w, prize); else this.circle(w, prize, 0);
    if (prize.range > reach && this.rng.next() < 0.02 + this.skill.dodges * 0.05) want.dash = true;
    this.dodge(w);
    // A dash lets go of the line.
    if (want.grapple) want.dash = false;
  }

  /**
   * The loose part of a boss it has noticed, wants and can still reach, with `spare` seconds to go before it recovers.
   * Everybody sees one hang there, but not everybody thinks of it in time.
   */
  private loose(w: World, spare: number): { part: LoosePart; boss: Seen } | null {
    if (this.kind === 'titan') return null;
    const { skill } = this, eye = eyeOf(w.player.holder.body);
    let best: { part: LoosePart; boss: Seen } | null = null, near = Infinity;
    for (const part of grabbable(w)) {
      const { brokenUntil } = part.point, since = brokenUntil - ticks(BROKEN_SECONDS), key = `${part.part} ${since}`, boss = this.eyes.seen.find((s) => s.id === part.boss.id);
      if (!boss || w.tick - since < ticks(skill.reaction * 3)) continue;
      if (!this.plans.has(key)) this.plans.set(key, this.rng.next() < 0.3 + skill.tricks * 0.7);
      // To the outside of it: one on its back is the long way round.
      const { feet } = gripOn(w, part), d = Math.hypot(feet.x - eye.x, feet.y + PILOT.eyeTall - eye.y, feet.z - eye.z);
      const seconds = Math.max(0, d - GRAPPLE_REACH) / PILOT.run + Math.min(d, GRAPPLE_REACH) / PILOT.hookSpeed + skill.reaction;
      if (!this.plans.get(key) || (brokenUntil - w.tick) / 60 < seconds + spare || d >= near) continue;
      near = d; best = { part, boss };
    }
    return best;
  }

  /** Go and get it: E right beside it, the grapple from further off. True while it is busy with that. */
  private tear(w: World, yaw: number, pitch: number): boolean {
    const { want } = this, { player: p } = w, { mode, pilot } = p;
    // On the line already. A dash or a jump would let go of it.
    if (mode.k === 'hooked') return !!mode.loose;
    const found = this.loose(w, 0);
    if (!found) return false;
    const { part, boss } = found, v = part.point.at[part.spot], at = placeOf(part);
    this.target = boss; this.mark = scale(add(v.a, v.b), 0.5);
    this.aim(w, boss, false);
    if (gapOf(part.boss, v, middle(pilot)) < PILOT.tearReach - 0.2) { want.use = w.tick % 24 < 16; return true; }
    const d = Math.hypot(at.x - pilot.pos.x, at.y - pilot.pos.y, at.z - pilot.pos.z), off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch);
    if (d > GRAPPLE_REACH) this.go(w, boss); else this.circle(w, boss, 0);
    this.dodge(w);
    // The crosshair says so when it would catch the part and not the boss.
    if (d < PILOT.hookRange && off < v.r / d + 0.04 && w.tick >= p.hookReadyAt) { const to = findHook(w); want.grapple = !!to && isPart(to); }
    if (want.grapple) want.dash = false;
    return true;
  }

  /** On a hatch: rip it off, or type the password of an elite first. A loose part of a boss has arrows of its own. */
  private hang(w: World): void {
    const { mode } = w.player, lock = mode.k === 'latched' || mode.k === 'ripPart' ? mode.lock : null;
    if (!lock || lock.openAt !== null) { this.want.use = true; return; }
    this.want.letter = lock.code[lock.typed]; this.want.hatch = true;
  }

  // ---------- in a titan ----------

  private drive(w: World, yaw: number, pitch: number, leaving: boolean): void {
    const { want, skill, rng } = this, { player: p } = w, { mode } = p, t = p.pilot.seat;
    if (mode.k === 'boarding' || mode.k === 'ult') { if (this.target) this.aim(w, this.target, true); return; }
    const def = Content.titans.get(t.def as TitanId), hull = t.hp / t.maxHp, { seen } = this.eyes;
    const typing = mode.k === 'titan' && !!mode.code?.open;

    const lying = skill.tricks > 0.5 && this.kind !== 'titan' && lies(w);
    // Titans first, then soldiers underfoot, then anyone else.
    let foe: Seen | null = null, least = Infinity, next: Seen | null = null;
    for (const s of seen) {
      if (s.kind === 'titan' && !s.doomed && (!next || (s.kneeling === next.kneeling ? s.range < next.range : s.kneeling))) next = s;
      const cost = s.range * (s.inView ? 1 : 2) * (s.kind === 'boss' ? 0.4 : s.kind === 'titan' ? 0.7 : 1) + (s.doomed ? 60 : 0) - (s.id === this.target?.id ? 6 : 0) - (s.kind === 'boss' && lying ? 500 : 0);
      if (cost < least) { least = cost; foe = s; }
    }
    this.target = foe;
    if (foe) this.findMark(w, foe);
    if (foe) this.aim(w, foe, true);
    // Its back is out of reach from in here. Being fired out of the roof is the way up.
    const climb = lying && foe?.kind === 'boss' && !this.mark && foe.range < 22;
    leaving ||= climb;
    // Not worth a healthy one: a worn titan is cashed in a little sooner for a part that hangs loose.
    const worth = hull < skill.cashesIn + 0.1 && skill.picks > 0.5 && !typing && t.doomAt === null ? this.loose(w, 1) : null, prey = worth && worth.boss.range < GRAPPLE_REACH ? worth : null;
    if (prey) {
      this.target = prey.boss;
      this.aim(w, prey.boss, true);
      // No time left for the code: just climb out.
      if (mode.k === 'climbout' || (prey.part.point.brokenUntil - w.tick) / 60 < LEAVES) { want.use = true; return; }
      leaving = true;
    }

    // Cash it in: the alarm is on, or it is worn down and there is another to jump to.
    const alarm = t.doomAt !== null, worn = next !== null && next.range < GRAPPLE_REACH && hull < skill.cashesIn;
    if (alarm || worn || typing || leaving) {
      const code = codeOf(t);
      want.letter = code[mode.k === 'titan' ? mode.code?.typed ?? 0 : 0] ?? null;
      if (next && !climb && !prey) { this.target = next; this.aim(w, next, true); }
      want.fire = !!foe?.inView;
      return;
    }
    if (!foe) { this.wander(w); return; }

    const [near, far] = def.ai.prefer;
    if (!foe.inView || foe.range > far || (lying && foe.kind === 'boss')) this.go(w, foe);
    else this.circle(w, foe, foe.range < near * 0.7 ? -1 : 0);
    const off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch), size = (foe.kind === 'titan' || foe.kind === 'boss' ? 2.2 : 1.2) / Math.max(2, foe.range);
    const on = foe.inView && off < size + skill.wander * 1.5;
    const rig = t.titan;
    if (on && foe.range < Math.max(far * 1.5, 12)) {
      want.fire = def.weapon.trigger === 'charge' ? rig.weapon.charge < 0.95 : rig.weapon.heat < (skill.picks > 0.5 ? 0.9 : 2);
      if (w.tick >= rig.powerReadyAt && rng.next() < skill.tricks * 0.15) want.grapple = true;
      if (w.tick > this.armsUntil && rng.next() < skill.tricks * 0.3) this.armsUntil = w.tick + 30;
    } else if (def.weapon.trigger === 'charge' && rig.weapon.charge > 0) want.fire = true;
    want.arms = w.tick < this.armsUntil;
    let underfoot = 0;
    for (const s of seen) if (s.range < 6 && s.kind !== 'titan' && s.kind !== 'boss' && s.kind !== 'drone') underfoot++;
    if (underfoot && w.tick >= rig.stompReadyAt && rng.next() < skill.tricks * 0.5) want.hop = true;
    this.dodge(w);
  }

  // ---------- between fights ----------

  private leave(game: Session, w: World, yaw: number, pitch: number): void {
    const { want, to } = this, { pilot, mode } = w.player, inTitan = pilot.seat !== null;
    this.target = null;
    if (mode.k === 'latched') { this.hang(w); return; }
    if (mode.k === 'boarding' || mode.k === 'ult') return;
    if (game.phase === 'wreck') {
      if (inTitan) { want.use = true; return; }
      if (mode.k === 'ripPart') { want.use = true; return; }
      const parts = w.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
      if (!parts) return;
      // Cannot get up to that one: go for the next after a while.
      const { at } = parts[(this.pickPart(game, parts.map((p) => p.part)) + Math.floor((this.wreckFor += THINK) / ticks(8))) % parts.length];
      to.x = at.x; to.y = at.y; to.z = at.z;
      const d = Math.hypot(at.x - pilot.pos.x, at.y - pilot.pos.y - 0.9, at.z - pilot.pos.z);
      this.lookAt(w, at.x, at.y, at.z);
      if (d < 2.8) { want.use = w.tick % 24 < 16; return; }
      const off = Math.hypot(wrap(want.yaw - yaw), want.pitch - pitch);
      if (d < 28 && d > 4 && off < 0.05 + this.skill.wander && w.tick >= w.player.hookReadyAt && mode.k === 'foot' && w.tick % 60 < 8) want.grapple = true;
      this.walk(w, to, false);
      if (d < 7 && at.y > pilot.pos.y + 1 && this.rng.next() < 0.2) want.hop = true;
      return;
    }
    // Doors. A biome gate is wide enough to drive through; ordinary ones are not.
    if (game.gate && !inTitan && this.kind !== 'foot' && this.skill.picks > 0.5 && (this.gateFor += THINK) < ticks(20)) {
      const prize = w.actors.find((a) => a.alive && a.kind === 'titan' && a.team === 'enemy');
      if (prize) {
        this.lookAt(w, prize.pos.x, prize.pos.y + 3, prize.pos.z);
        if (Math.hypot(prize.pos.x - pilot.pos.x, prize.pos.z - pilot.pos.z) > 3) this.walk(w, prize.pos, false);
        else want.use = w.tick % 24 < 12;
        return;
      }
    }
    if (inTitan && !game.gate) { want.use = true; return; }
    if (this.door < 0 || this.door >= game.doors.length) this.door = pickDoor(game, this.skill, this.rng);
    // One that is hard to get to is not worth more than half a minute.
    if ((this.doorFor += THINK) > ticks(30)) { this.doorFor = 0; this.door = (this.door + 1) % game.doors.length; }
    const at = w.arena.doors[this.door].at, d = Math.hypot(at.x - pilot.pos.x, at.z - pilot.pos.z);
    this.lookAt(w, at.x, at.y + 1.6, at.z);
    if (d > 0.5) this.walk(w, at, inTitan);
    // Four keys only make eight directions, too few for a ledge: on the way it looks where it goes.
    if (d > 8) this.lookAt(w, pilot.pos.x + this.dir.x * 10, pilot.pos.y + 1.6, pilot.pos.z + this.dir.z * 10);
    if (d > 25 && !inTitan && this.rng.next() < 0.03) want.dash = true;
    // A boss can come down right in front of its gate: no way past it for a titan, and a climb on foot.
    if (this.doorFor > ticks(20)) { if (inTitan) want.use = true; else if (w.tick % 16 < THINK) want.hop = true; }
  }

  private pickPart(game: Session, parts: readonly string[]): number {
    // The same one every time it is asked, or it would walk in circles.
    if (this.skill.picks < 0.5) return game.run.seed % parts.length;
    const arm = parts.findIndex((id) => Content.parts.get(id).slot === 'arm'), held = game.run.upgrades.some((u) => Content.parts.has(u.id) && Content.parts.get(u.id).slot === 'arm');
    return arm >= 0 && !held ? arm : game.run.seed % parts.length;
  }

  // ---------- bosses ----------

  /** Bosses glow where they are weak. Pick the nearest glow with nothing in the way. */
  private findMark(w: World, foe: Seen): Actor | null {
    this.mark = null;
    if (foe.kind !== 'boss') return null;
    const boss = w.actors.find((a) => a.id === foe.id);
    if (!boss || (this.skill.tricks < 0.5 && !boss.boss.fortress)) return boss;
    const eye = eyeOf(w.player.holder.body);
    let near = Infinity;
    for (const v of boss.volumes) {
      if (!v.weak) continue;
      const mid = scale(add(v.a, v.b), 0.5), at = add(boss.pos, turn(mid, boss.yaw)), line = sub(at, eye), d = Math.hypot(line.x, line.y, line.z);
      if (d >= near) continue;
      const [hit] = cast(w, eye, at, { team: 'player' });
      if (hit?.target !== boss || !hit.weak) continue;
      near = d; this.mark = mid;
    }
    return boss;
  }
  /**
   * The Colossus is on its belly with batteries open on its back. Its two sides
   * have a ramp each: find the nearer one and go up. Returns true while climbing.
   */
  private board(w: World, boss: Actor | null, seen: Seen, yaw: number, pitch: number): boolean {
    if (boss?.boss.fortress?.stage !== 'down' || this.kind === 'titan') return false;
    const { want } = this, { pilot } = w.player, on = turn(sub(pilot.pos, boss.pos), -boss.yaw);
    const up = on.y > RAMP.top - 1, side = Math.hypot(on.x - RAMP.foot, on.z - RAMP.z) < Math.hypot(on.x + RAMP.foot, on.z + RAMP.z) ? 1 : -1;
    const lane = Math.abs(on.z - side * RAMP.z) < 1.8 && on.x * side > 3 && on.x * side < RAMP.foot + 1.5;
    if (up && this.mark) this.circle(w, seen, 0);
    else if (up) {
      // On the deck: round the bridge until a battery comes into view.
      const spot = add(boss.pos, turn(vec(Math.sign(on.x || 1) * 4, RAMP.top, (Math.floor(w.tick / 90) % 2 ? 1 : -1) * 7), boss.yaw));
      this.straight(pilot.pos, spot);
      this.lookAt(w, spot.x, spot.y + 1.2, spot.z);
    } else if (lane) this.straight(pilot.pos, add(boss.pos, turn(vec(side * 3, RAMP.top, side * RAMP.z), boss.yaw)));
    else this.walk(w, add(boss.pos, turn(vec(side * RAMP.foot, 0, side * RAMP.z), boss.yaw)), false);
    // Shooting at whoever is in the way loses no time.
    let near: Seen | null = null;
    for (const s of this.eyes.seen) if (s.inView && s.kind !== 'boss' && s.kind !== 'titan' && s.range < 20 && (!near || s.range < near.range)) near = s;
    if (this.mark) { this.aim(w, seen, false); this.shoot(w, seen, yaw, pitch, true); }
    else if (near) { this.target = near; this.aim(w, near, false); this.shoot(w, near, yaw, pitch, true); }
    else if (!up) this.lookAt(w, boss.pos.x, boss.pos.y + RAMP.top + 1, boss.pos.z);
    this.dodge(w);
    return true;
  }
  private straight(from: Vec, to: Vec): void {
    const x = to.x - from.x, z = to.z - from.z, l = Math.hypot(x, z) || 1;
    this.want.x = x / l; this.want.z = z / l;
  }

  // ---------- moving and looking ----------

  private aim(w: World, s: Seen, big: boolean): void {
    if (s.kind === 'boss' && this.mark) {
      const at = add(vec(s.x, s.y, s.z), turn(this.mark, s.yaw));
      this.lookAt(w, at.x, at.y, at.z);
      return;
    }
    // Heads are for good hands; a titan is grabbed by the chest.
    const share = s.kind === 'titan' || s.kind === 'boss' ? 0.72 : this.skill.wander < 0.02 && !big ? 0.88 : 0.6;
    this.lookAt(w, s.x, s.y + s.height * share, s.z);
  }
  private lookAt(w: World, x: number, y: number, z: number): void {
    const { body } = w.player.holder, dx = x - body.pos.x, dy = y - body.pos.y - body.eye, dz = z - body.pos.z;
    this.want.yaw = Math.atan2(-dx, -dz);
    this.want.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  private go(w: World, to: Seen): void {
    this.to.x = to.x; this.to.y = to.y; this.to.z = to.z;
    this.walk(w, this.to, w.player.pilot.seat !== null);
  }
  private walk(w: World, to: { x: number; y: number; z: number }, inTitan: boolean): void {
    this.paths.way(w.player.holder.body.pos, to, inTitan, this.dir);
    this.want.x = this.dir.x; this.want.z = this.dir.z;
    if (this.dir.y > 0 && w.tick % 30 < THINK) this.want.hop = true;
  }
  /** Sideways round somebody, changing its mind now and then. `lean` below 0 also backs away. */
  private circle(w: World, s: Seen, lean: number): void {
    const { pos } = w.player.holder.body, inTitan = w.player.pilot.seat !== null;
    if (w.tick >= this.strafeUntil) {
      this.strafeUntil = w.tick + ticks(this.rng.range(0.7, 1.9));
      if (this.rng.next() < 0.7) this.strafe = -this.strafe;
    }
    const dx = (s.x - pos.x) / Math.max(1, s.range), dz = (s.z - pos.z) / Math.max(1, s.range);
    let x = -dz * this.strafe + dx * lean, z = dx * this.strafe + dz * lean;
    const l = Math.hypot(x, z) || 1;
    x /= l; z /= l;
    if (this.paths.room(pos, x, z, inTitan ? 6 : 3) < (inTitan ? 4 : 2)) { this.strafe = -this.strafe; this.strafeUntil = w.tick + ticks(1); x = -x; z = -z; }
    this.want.x = x; this.want.z = z;
  }
  private wander(w: World): void {
    const { pos } = w.player.holder.body;
    this.to.x = 0; this.to.y = 0; this.to.z = 0;
    if (Math.hypot(pos.x, pos.z) > 8) this.walk(w, this.to, w.player.pilot.seat !== null);
    // Look round for somebody.
    this.want.yaw += 0.12; this.want.pitch = 0;
  }

  /** Out of the way of something it saw coming. */
  private dodge(w: World): void {
    const { want, rng } = this, { pos } = w.player.holder.body;
    for (const d of this.eyes.dangers) {
      if (d.used || w.tick < d.at) continue;
      d.used = true;
      if (w.tick - d.at > 60 || Math.hypot(d.x - pos.x, d.z - pos.z) > Math.max(d.radius + 2, 5) && d.radius > 0) continue;
      if (rng.next() > this.skill.dodges) continue;
      // Away from the middle of it, or sideways if it is aimed.
      const dx = pos.x - d.x, dz = pos.z - d.z, l = Math.hypot(dx, dz);
      const x = l > 1 ? dx / l : -Math.cos(want.yaw) * this.strafe, z = l > 1 ? dz / l : Math.sin(want.yaw) * this.strafe;
      if (this.paths.room(pos, x, z, 5) < 4) continue;
      want.x = x; want.z = z; want.dash = true;
    }
  }

  /** Standing in acid: hop on across if the far side is near, otherwise back to where it was dry. */
  private stepOut(w: World): void {
    const { want } = this, { body } = w.player.holder, { pos } = body;
    if (!this.paths.wet(pos.x, pos.y, pos.z)) { if (body.grounded) { this.dryX = pos.x; this.dryZ = pos.z; } return; }
    if (body.kind === 'pilot') want.hop = true;
    if (want.x || want.z) for (let m = 1; m <= 12; m++) if (!this.paths.wet(pos.x + want.x * m, pos.y, pos.z + want.z * m)) return;
    const x = this.dryX - pos.x, z = this.dryZ - pos.z, l = Math.hypot(x, z);
    if (l < 0.5) return;
    want.x = x / l; want.z = z / l;
  }

  /** Two seconds of pushing without getting anywhere: jump, and try another way for a moment. */
  private unstick(w: World): void {
    const { want, rng } = this, { body } = w.player.holder, moving = want.x || want.z;
    if (w.tick < this.freeUntil) {
      if (moving) { want.x = this.freeX; want.z = this.freeZ; }
      return;
    }
    if (!moving || Math.hypot(body.pos.x - this.stuckX, body.pos.z - this.stuckZ) > 1.5) {
      this.stuckX = body.pos.x; this.stuckZ = body.pos.z; this.stuckAt = w.tick;
      return;
    }
    if (w.tick - this.stuckAt < 100) return;
    const a = rng.next() * Math.PI * 2;
    this.freeX = Math.sin(a); this.freeZ = Math.cos(a);
    this.freeUntil = w.tick + ticks(rng.range(0.5, 1.3));
    this.stuckAt = w.tick;
    if (!w.player.pilot.seat) want.hop = true;
  }
}

/** The Colossus is down on its belly, open to be climbed. */
const lies = (w: World): boolean => w.actors.some((a) => a.alive && a.boss?.fortress?.stage === 'down');

/** Which card to take. Better players take what works with what they have. */
export function pickCard(game: Session, skill: Skill, rng: Rng): number {
  const { cards, run } = game;
  if (rng.next() > skill.picks) return rng.int(cards.length);
  let best = 0, most = -1;
  cards.forEach((c, i) => {
    const score = c.worksWith.length * 2 + (c.kind === 'duo' ? 5 : 0) + (c.now ? 1.5 : 0) + (c.action === 'gun' || c.action === 'titan' ? 1 : 0) + rng.next();
    if (score > most) { most = score; best = i; }
  });
  // Nothing that suits the build: worth a reroll.
  if (most < 2 && run.rerolls > 0 && run.upgrades.length > 2 && cards[0].kind !== 'gun' && game.reroll()) return pickCard(game, skill, rng);
  return best;
}

export function pickDoor(game: Session, skill: Skill, rng: Rng): number {
  const { doors, run } = game;
  if (rng.next() > skill.picks) return rng.int(doors.length);
  const hurt = 1 - run.hp / run.maxHp, held = new Set(run.upgrades.flatMap((u) => Content.upgrades.get(u.id).elements));
  let best = 0, most = -Infinity;
  doors.forEach(({ reward: r, elite }, i) => {
    let score = rng.next();
    if (r.kind === 'heal') score += hurt * 8;
    else if (r.kind === 'gun') score += run.guns.length < 2 ? 3 : 0.3 + (stageOf(run.room) + 1 - Math.max(...run.guns.map((g) => g.mark))) * 0.9;
    else if (r.kind === 'boon') score += held.has(r.element) ? 2.5 : 1.8;
    else if (r.kind === 'glue') score += run.upgrades.length > 3 ? 2.4 : 1;
    else if (r.kind === 'gamble') score += 0.8;
    if (elite) score += hurt < 0.4 ? 1 : -2;
    if (score > most) { most = score; best = i; }
  });
  return best;
}
