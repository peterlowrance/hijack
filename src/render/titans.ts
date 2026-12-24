import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import { BOSSES, type BossId } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { timeLeft } from '../game/player/lock';
import { LooseParts } from './loose';
import { bolt, Looks, prepareModels, type PartModel } from './models';
import { Theft } from './theft';
import { between, clamp01, ease, findBody, floorUnder, inside, LedgeEase, shotReach, wrap, type Body, type Frame, type ViewPart } from './part';
import { blueprintFor, EliteGear, Titan, TITAN_RECIPES, titanMaterials, type MaterialFactory, type SurfaceRole, type TitanAction, type TitanRecipe, Wear } from './titan';

/** Weapons that keep going while the trigger is down, and the kick or swing of the others. */
const SUSTAINED = new Set(['minigun', 'furnace', 'tesla', 'stormcaller']);
const SHOT_ACTION: Record<string, TitanAction> = { duelist: 'swing' };
const ACTIONS: ReadonlySet<string> = new Set<TitanAction>(['punch', 'swing', 'lunge', 'bash', 'salvo', 'sweep', 'leap', 'shake', 'pound']);
/** The moment both fists of a 'pound' hit the ground, as a share of the whole action. */
const POUND_LANDS = 0.6;
const recipeOf = (a: Body): TitanRecipe => (a.kind === 'boss' ? Looks.bosses.get(a.def).recipe : TITAN_RECIPES[a.def as keyof typeof TITAN_RECIPES]) as TitanRecipe;
/** Everything that can walk in here. The Colossus is no titan: see bosses.ts. */
const everyBody = (): TitanRecipe[] => [...Object.values(TITAN_RECIPES), ...BOSSES.filter((id) => id !== 'colossus').map((id: BossId) => Looks.bosses.get(id).recipe)] as TitanRecipe[];
/** Seconds a dead boss takes to go limp, and to hit the ground. */
const LIMP = 0.8, FALL = 1.1;
/** A loose part flashes faster for this many seconds before it works again. */
const HURRY = 3;

interface Entry {
  id: number;
  model: Titan;
  skins: MaterialFactory;
  body: Body;
  firedAt: number;
  flash: number;
  actAt: number;
  /** Tick the ult it is winding up goes off. */
  ultAt: number | null;
  wear: Wear;
  /** What an elite wears. Null on everybody else. */
  gold: EliteGear | null;
  /** Drawn only as a shadow: the player is inside. */
  mine: boolean;
  aim: THREE.Vector3;
  /** Boss parts bolted on: a boss's own, or the player's on a titan they drive. */
  parts: ReadonlyMap<string, PartModel>;
  /** Seconds since a boss died: it topples onto its back. */
  down: number;
  ledge: LedgeEase;
}

export interface TitanSteps {
  /** A foot has come down, or a body has. `strength` 1 is one ordinary step. */
  footfall(who: number, at: THREE.Vector3, strength: number): void;
}

const eye = new THREE.Vector3(), centre = new THREE.Vector3();

/** Titans and bosses, their armour coming off, and the loose pieces. */
export class TitansView implements ViewPart {
  readonly group = new THREE.Group();
  readonly loose = new LooseParts();
  /** The steal going on, for the hands and the camera to follow. */
  readonly theft = new Theft(this.loose);
  steps: TitanSteps = { footfall: () => {} };
  private readonly entries = new Map<number, Entry>();
  /** Same shaders as the real thing, but they leave no ink: only a shadow. */
  private readonly unseen = new Map<string, MaterialFactory>();
  private w: WorldView | null = null;
  /** 0..1, how much of itself a titan throws into shaking you off. Follows the shake setting: you hang on to it. */
  vigour = 1;

  constructor() {
    this.group.add(this.loose.group);
  }

  /** Builds the geometry of every titan, boss and boss part behind the loading screen; the first of each kind would stutter otherwise. */
  prepare(): void {
    for (const r of everyBody()) blueprintFor(r);
    prepareModels();
  }

  /** Every titan standing in a row, for the loading screen to push onto the GPU. Remove it afterwards. */
  parade(): THREE.Group {
    const row = new THREE.Group();
    for (const r of everyBody()) {
      const t = new Titan(r, titanMaterials(r));
      if (r.id in TITAN_RECIPES) new EliteGear(t);
      t.root.traverse((o) => { o.frustumCulled = false; });
      row.add(t.root);
    }
    return row;
  }

  private make(a: Body): Entry {
    const recipe = recipeOf(a), skins = titanMaterials(recipe), model = new Titan(recipe, skins);
    model.root.scale.setScalar(a.height / 6);
    model.root.rotation.y = this.heading(a);
    model.root.position.set(a.pos.x, a.pos.y, a.pos.z);
    const elite = !a.boss && a.fitted.some(({ def }) => def.kind === 'elite');
    const e: Entry = {
      id: a.id, model, skins, body: a, firedAt: -1e9, flash: 0, actAt: a.act.at, ultAt: null, wear: new Wear(model, a.id), mine: false,
      aim: new THREE.Vector3(), parts: a.boss ? bolt(model, a.boss.parts.map((p) => p.id), 'live') : new Map(), gold: elite ? new EliteGear(model) : null,
      down: 0, ledge: new LedgeEase(),
    };
    model.anim.ground = (x, z) => floorUnder(this.w, x, e.body.pos.y + 1.6, z, e.body.pos.y);
    model.anim.aim = e.aim;
    model.anim.onEvent = (ev) => {
      if (ev.type === 'footfall') this.steps.footfall(e.id, ev.position, ev.strength);
      else if (ev.type === 'collapse' || ev.type === 'slam') this.steps.footfall(e.id, ev.position, 2.2 * ev.strength);
    };
    model.anim.settle();
    this.group.add(model.root);
    this.entries.set(a.id, e);
    return e;
  }

  private heading(a: Body): number {
    return (a.titan ? a.titan.legYaw : a.yaw) + Math.PI;
  }

  event(ev: SimEvent, w: WorldView): void {
    this.w = w;
    switch (ev.t) {
      case 'fired': {
        const e = this.entries.get(ev.by);
        if (!e) break;
        if (ev.weapon !== e.body.def) { e.parts.get(ev.weapon)?.fire(shotReach(w, ev.at, ev.aim, ev.by)); break; }
        e.firedAt = w.tick;
        if (!SUSTAINED.has(ev.weapon)) e.model.anim.play(SHOT_ACTION[ev.weapon] ?? 'fire');
        break;
      }
      case 'hit': {
        const e = this.entries.get(ev.target);
        if (e && !ev.dot) e.flash = Math.max(e.flash, ev.weak ? 0.9 : Math.min(0.7, 0.2 + ev.amount / 200));
        break;
      }
      case 'kneel': this.push(ev.titan, 0.8); break;
      case 'stomp': this.entries.get(ev.who)?.model.anim.stomp(); break;
      case 'password': {
        const e = this.entries.get(ev.titan);
        if (!e) break;
        if (ev.stage === 'key') e.model.anim.jerk();
        else if (ev.stage === 'late') e.model.anim.buck();
        else if (ev.stage === 'open') { e.flash = 1; e.model.anim.jerk(1.6); this.theft.unlocked(e.gold?.unlock() ?? null); }
        break;
      }
      case 'bossPart': if (ev.stage === 'broken') this.push(ev.boss, 0.7); break;
      case 'tear': this.torn(ev, w); break;
      case 'hatch': {
        const e = this.entries.get(ev.titan);
        if (e && ev.stage === 'open') this.theft.tear(e.model);
        break;
      }
      case 'died': {
        const e = this.entries.get(ev.target);
        // A boss stays as the wreck you climb.
        if (!e || ev.kind === 'boss') break;
        this.scatter(e);
        this.remove(e);
        break;
      }
    }
  }

  /** Somebody tears a loose part off a boss: every arrow has it further out, the last one sends it flying. */
  private torn(ev: Extract<SimEvent, { t: 'tear' }>, w: WorldView): void {
    const e = this.entries.get(ev.boss), part = e?.parts.get(ev.part);
    if (!part) return;
    const { anim, root } = e.model;
    if (ev.stage === 'grab') part.wrench(0.8);
    else if (ev.stage === 'key') { part.wrench(1.3); anim.jerk(1.2); }
    else if (ev.stage === 'wrong') part.wrench(-0.6);
    else if (ev.stage === 'late') anim.buck();
    else {
      e.flash = 1;
      const { pilot } = w.player;
      for (const piece of part.shed()) {
        // Across the view of whoever tore it off and out of their way: they fly outwards. A second one, off the other knee, just drops.
        const { centre } = piece, mine = Math.hypot(centre.x - ev.at.x, centre.z - ev.at.z) < 2;
        eye.set(centre.x - root.position.x, 0, centre.z - root.position.z).normalize();
        const far = mine ? 11 : 4;
        this.loose.fling(piece, { x: (eye.x * 0.2 - eye.z) * far, y: mine ? 7 : 4, z: (eye.z * 0.2 + eye.x) * far }, 5);
      }
      // It reels away from the hand that did it.
      anim.stagger(eye.set(root.position.x - pilot.pos.x, 0, root.position.z - pilot.pos.z).normalize(), 2);
    }
  }

  private push(id: number, strength: number): void {
    const e = this.entries.get(id);
    if (e) e.model.anim.stagger(eye.set(-Math.sin(e.model.root.rotation.y), 0, -Math.cos(e.model.root.rotation.y)), strength);
  }

  /** Throws a few big plates out of an exploding titan. */
  private scatter(e: Entry): void {
    this.reveal(e);
    const { plates } = e.model, n = Math.min(4, plates.length), step = Math.max(1, Math.floor(plates.length / 4));
    for (let i = 0; i < n; i++) this.shedPlate(e, plates[i * step], 13);
  }

  private shedPlate(e: Entry, plate: string, force: number): void {
    const part = e.model.detach(plate);
    if (!part) return;
    const { x, y, z } = e.model.root.position;
    centre.subVectors(part.centre, eye.set(x, y + 3, z)).setY(0).normalize();
    this.loose.fling(part, { x: centre.x * force * 0.7, y: force * 0.75, z: centre.z * force * 0.7 }, 7);
  }

  private remove(e: Entry): void {
    this.entries.delete(e.id);
    e.model.dispose();
    // Its materials are not disposed: plates still in the air are drawn with them.
    for (const p of e.parts.values()) p.dispose();
    e.gold?.remove();
  }

  private skin(e: Entry, skins: MaterialFactory): void {
    for (const [role, mesh] of e.model.meshes) mesh.material = skins(role as SurfaceRole);
    for (const p of e.parts.values()) p.visible = !e.mine;
    e.gold?.show(!e.mine);
  }

  private reveal(e: Entry): void {
    if (!e.mine) return;
    e.mine = false;
    this.skin(e, e.skins);
  }

  private hide(e: Entry, w: WorldView): void {
    // What the player tore off bosses rides on every titan they take. It shows once they are out of it again.
    if (!e.parts.size) e.parts = bolt(e.model, w.player.holder.owned.filter((o) => o.def.kind === 'part').map((o) => o.def.id), 'bolted');
    e.mine = true;
    const { recipe } = e.model;
    let ghost = this.unseen.get(recipe.id);
    if (!ghost) {
      const inks = titanMaterials(recipe, 'hero');
      ghost = (role) => { const m = inks(role); m.colorWrite = m.depthWrite = false; return m; };
      this.unseen.set(recipe.id, ghost);
    }
    this.skin(e, ghost);
  }

  /** Where to stand to rob a titan, and what to look at, from its feet. See `Theft.stand`. False if it is not drawn. */
  stand(id: number, deep: number, from: THREE.Vector3, to: THREE.Vector3): boolean {
    const e = this.entries.get(id);
    if (e) Theft.stand(e.model, this.w, deep, from, to);
    return !!e;
  }

  /** How far the titan you hang on to leans to the side, in radians. */
  tilt(w: WorldView): number {
    const { mode } = w.player, e = mode.k === 'latched' ? this.entries.get(mode.titan.id) : null;
    return e?.model.anim.lean ?? 0;
  }

  /** Everybody's pose. Comes before the camera, which may be hanging on to one of them; `rob` comes after it. */
  sync(f: Frame): void {
    const { w } = f, seat = inside(w) ? w.player.pilot.seat : null;
    this.w = w;
    for (const a of w.actors as readonly Body[]) {
      if (!a.titan || a.def === 'colossus') continue;
      const e = this.entries.get(a.id) ?? this.make(a);
      e.body = a;
      if (seat !== a && e.mine) this.reveal(e);
      this.pose(e, a, f);
    }
    for (const e of this.entries.values()) if (!findBody(w, e.id)) this.remove(e);
  }

  /** The steal going on, and every loose piece. */
  rob(f: Frame): void {
    const { w } = f, { mode, pilot } = w.player, robbed = mode.k === 'latched' || mode.k === 'boarding' ? (mode.titan as Body) : null;
    const seat = inside(w) ? this.entries.get(pilot.seat.id) : null;
    const entry = robbed && this.entries.get(robbed.id);
    this.theft.sync(f, entry?.model ?? null, robbed, !!seat, entry?.gold ?? null);
    // Only now: what was taken off the titan had to be in the picture still.
    if (seat && !seat.mine) this.hide(seat, w);
    this.loose.sync(f);
  }

  /** Over backwards, so its chest and its parts end up on top, where the boxes to climb are. */
  private topple(e: Entry, a: Body, dt: number): void {
    const { root, anim } = e.model, k = a.height / 11;
    e.down += dt;
    // Before `lay`, which reads the turn back: in the usual order a body facing south would come back upside down.
    root.rotation.order = 'YXZ';
    // The boxes were measured from a body lying at rest, whatever this one was doing when it died.
    anim.lay(clamp01(e.down / LIMP));
    const t = Math.min(1, e.down / FALL), fall = t * t * (1 + 0.12 * Math.sin(Math.PI * t));
    root.rotation.y += wrap(a.yaw + Math.PI - root.rotation.y) * (1 - Math.exp(-7 * dt));
    root.rotation.x = -(Math.PI / 2) * fall;
    // It lies along its own length, feet to the front.
    root.position.x -= Math.sin(a.yaw) * 7.2 * k * fall;
    root.position.z -= Math.cos(a.yaw) * 7.2 * k * fall;
    root.position.y += 2.1 * k * fall;
    e.model.flash(0);
    // Torn loose by the fall: from here on they lie on the wreck, and it has only the holes. See bosses.ts.
    for (const p of e.parts.values()) if (p.state !== 'gone') p.state = a.boss.wreck === null ? 'dead' : 'gone';
  }

  private pose(e: Entry, a: Body, f: Frame): void {
    const { w, gameDt } = f, { root, anim } = e.model, { mode } = w.player;
    between(a, f.alpha, root.position);
    root.position.y = e.ledge.at(root.position.y, a, gameDt);
    if (a.boss && !a.alive) { this.topple(e, a, gameDt); return; }
    root.rotation.y += wrap(this.heading(a) - root.rotation.y) * (1 - Math.exp(-16 * gameDt));
    const cp = Math.cos(a.pitch);
    e.aim.set(
      root.position.x - Math.sin(a.yaw) * cp * 40, root.position.y + a.eye + Math.sin(a.pitch) * 40, root.position.z - Math.cos(a.yaw) * cp * 40,
    );
    // One that only shows itself on the way looks straight at the player.
    if (a.boss && w.sprint) e.aim.copy(f.camera.position);
    const frozen = a.status.has('frozen');
    anim.firing = SUSTAINED.has(a.def) && w.tick - e.firedAt < 14;
    // It stays down until whoever stole it is in the seat.
    anim.kneeling = a.alive && (w.tick < a.kneelUntil || (mode.k === 'boarding' && mode.titan === a && !e.mine && anim.kneeling));
    anim.brace = a.titan.braced || a.ultAt !== null;
    anim.block = a.def === 'bulwark' && a.volumes.some((v) => v.part === 'shield');
    if (a.act.at !== e.actAt) {
      e.actAt = a.act.at;
      if (a.act.id === 'stomp') anim.stomp();
      else if (ACTIONS.has(a.act.id)) anim.play(a.act.id as TitanAction, a.act.ticks > 0 ? a.act.ticks / 60 : undefined);
    }
    // A boss raises both fists while its ult winds up and brings them down on the strike.
    if (a.boss && a.ultAt !== null && a.ultAt !== e.ultAt) anim.play('pound', Math.max(0.5, (a.ultAt - w.tick) / 60) / POUND_LANDS);
    e.ultAt = a.ultAt;
    // From the seat nobody sees a plate go, only that it is missing afterwards.
    if (a.alive) e.wear.sync(a.hp / a.maxHp, gameDt, e.mine ? undefined : (piece) => this.shedPlate(e, piece, 6));
    e.flash = ease(e.flash, 0, 11, gameDt);
    const glare = Math.max(e.flash, frozen ? 0.5 : 0, a.doomAt !== null && a.alive && w.tick % 20 < 5 ? 0.35 : 0), white = glare < 0.01 ? 0 : glare;
    if (!e.mine) {
      e.model.flash(white);
      for (const p of e.parts.values()) {
        p.flash(Math.max(white, a.boss ? this.condition(p, a, f) : 0));
        p.update(gameDt);
      }
    }
    if (a.boss) Looks.bosses.get(a.def).move?.((name) => e.model.node(name), f.time);
    // Somebody types its password, or the arrows that tear a part off it: the less time they have left, the harder it fights.
    const lock = (mode.k === 'latched' && mode.titan === a) || (mode.k === 'ripPart' && mode.boss === a) ? mode.lock : null;
    anim.vigour = this.vigour;
    if (mode.k === 'ripPart' && lock) anim.heldAt = mode.point.slot === 'arm' ? (['R', 'L', 'top'] as const)[Math.min(2, a.boss.parts.filter((x) => x.slot === 'arm').findIndex((x) => x.id === mode.part))] : mode.point.slot;
    anim.struggle = lock && lock.openAt === null ? 1 - timeLeft(lock, w.tick, f.alpha) : null;
    // Frozen solid: hold the pose. The feet still follow if something drags it.
    if (!frozen || lock) anim.update(gameDt);
  }

  /** Whether a part of a living boss works, hangs loose or is gone. Returns how white it flashes, 0..1: twice a second while it can be grabbed, and faster in the last seconds. */
  private condition(p: PartModel, a: Body, { w, alpha }: Frame): number {
    const { mode } = w.player, k = a.boss.weak.find((x) => x.part === p.id), until = k?.brokenUntil ?? 0;
    if (until <= w.tick) { p.state = 'live'; return 0; }
    if (until === Infinity) { p.state = 'gone'; return 0; }
    const lock = mode.k === 'ripPart' && mode.point === k ? mode.lock : null;
    if (lock) { p.hang(0.3 + (0.7 * lock.typed) / (lock.code.length - 1), 1 - timeLeft(lock, w.tick, alpha)); return 0; }
    p.hang(0.35, 0);
    const left = (until - w.tick - alpha) / 60, turns = left > HURRY ? left * 2 + HURRY * 3 : left * 5;
    return turns % 1 > 0.62 ? 0.85 : 0;
  }

  /** The end of a titan's barrel in the world, taking turns between two. False if it is not drawn. */
  muzzle(id: number, out: THREE.Vector3): boolean {
    const e = this.entries.get(id);
    if (!e) return false;
    const { sockets } = e.model, side = Math.floor(e.firedAt / 6) % 2 ? 'L' : 'R';
    const s = sockets.get(`muzzle${side}`) ?? sockets.get('muzzleR') ?? sockets.get('muzzleL') ?? sockets.get(`rack${side}`);
    if (!s) return false;
    s.getWorldPosition(out);
    return true;
  }

  /** The middle of a boss part as it is drawn, wherever the boss has just swung it. `spot` 1 is the second knee of a pair. False if that body does not wear it. */
  partAt(id: number, part: string, spot: number, out: THREE.Vector3): boolean {
    return !!this.entries.get(id)?.parts.get(part)?.middle(out, spot);
  }

  /** Where a boss part bolted to a body fires from, or spits sparks once it is loose or gone. False if that body does not wear it. */
  partMuzzle(id: number, part: string, out: THREE.Vector3): boolean {
    const p = this.entries.get(id)?.parts.get(part);
    if (!p) return false;
    p.muzzle(out);
    return true;
  }

  /** Middle of a titan's chest, for smoke and sparks. */
  chest(id: number, out: THREE.Vector3): boolean {
    const e = this.entries.get(id);
    if (!e) return false;
    e.model.node('chest').getWorldPosition(out);
    return true;
  }

  /** Where a battered titan smokes from: the hole a piece left, or its chest. False if it is not drawn. */
  hole(id: number, out: THREE.Vector3): boolean {
    return this.entries.get(id)?.wear.hole(out) || this.chest(id, out);
  }

  clear(): void {
    this.theft.clear();
    for (const e of [...this.entries.values()]) this.remove(e);
    this.loose.clear();
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
