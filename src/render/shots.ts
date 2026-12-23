import * as THREE from 'three';
import { LIMITS } from '../game/core/tuning';
import type { Element } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import type { Fx } from './fx';
import { Rounds, type RoundShape } from './fx/rounds';
import { inTurn, wornOn } from './firstperson/worn';
import { ELEMENT_COLORS } from './ink';
import { lookOut } from './throws';
import { playerBody, type Barrel, type Frame, type ViewPart } from './part';

interface Style {
  shape: RoundShape;
  /** Width and length in metres, and the height if that is not the width. */
  wide: number; long: number; tall?: number;
  color?: number;
  /** Leaves smoke behind. */
  trail?: number;
  /** Tumbles instead of pointing where it flies. */
  tumble?: boolean;
  /** Crackles all the way. */
  sparks?: boolean;
}

/** By weapon, enemy or upgrade id. Anything new falls back on its size and element. */
const STYLES: Record<string, Style> = {
  nailgun: { shape: 'bolt', wide: 0.035, long: 0.7, color: 0xffd27a },
  grenade: { shape: 'shell', wide: 0.13, long: 0.26, trail: 0.12, tumble: true },
  bow: { shape: 'bolt', wide: 0.05, long: 1.3, color: 0xffb04a },
  grunt: { shape: 'bolt', wide: 0.075, long: 1.0, color: 0xff4a2a },
  engineer: { shape: 'bolt', wide: 0.075, long: 0.8, color: 0xff4a2a },
  jetpack: { shape: 'bolt', wide: 0.075, long: 1.0, color: 0xff4a2a },
  harpooner: { shape: 'shell', wide: 0.11, long: 1.9 },
  shield: { shape: 'bolt', wide: 0.075, long: 1.0, color: 0xff4a2a },
  sniper: { shape: 'bolt', wide: 0.09, long: 2.4, color: 0xff2a1c },
  rocket: { shape: 'rocket', wide: 0.15, long: 1.1, color: 0xff3b22, trail: 0.3 },
  drone: { shape: 'ball', wide: 0.16, long: 0.16, color: 0xff4a2a },
  artillery: { shape: 'rocket', wide: 0.24, long: 1.9, color: 0xff3b22, trail: 0.3 },
  bomber: { shape: 'shell', wide: 0.42, long: 0.8, trail: 0.25, tumble: true },
  bulwark: { shape: 'bolt', wide: 0.1, long: 0.9, color: 0xffc24a },
  icebreaker: { shape: 'bolt', wide: 0.4, long: 2.2, color: 0x8ff2ff },
  distiller: { shape: 'ball', wide: 0.6, long: 0.6, color: 0xd8ff3a, trail: 0.4 },
  stormcaller: { shape: 'bolt', wide: 0.28, long: 2.4, color: 0xffe21f },
  colossus: { shape: 'shell', wide: 0.34, long: 1.5, trail: 0.35 },
  tesla: { shape: 'bolt', wide: 0.22, long: 2.2, color: 0xffe21f, tumble: true, sparks: true },
  duelist: { shape: 'bolt', wide: 4, tall: 0.45, long: 1.3, color: 0xfff2dc },
  'duelist.blade-wave': { shape: 'bolt', wide: 2, tall: 0.25, long: 0.8, color: 0xfff2dc },
  'bomber.cluster-bombs': { shape: 'shell', wide: 0.25, long: 0.5, trail: 0.15, tumble: true },
  'thrown-magazine': { shape: 'shell', wide: 0.06, tall: 0.1, long: 0.2, tumble: true },
  curling: { shape: 'ball', wide: 0.8, long: 0.8, color: 0x9ff0ff },
  'frost.magnet': { shape: 'ball', wide: 1.3, long: 1.3, color: 0x9ff0ff },
  'icebreaker.harpoon': { shape: 'shell', wide: 0.22, long: 2.6 },
  'icebreaker.broadside': { shape: 'shell', wide: 0.45, long: 0.55, trail: 0.2 },
  'distiller.acid-mortar': { shape: 'ball', wide: 0.55, long: 0.55, color: 0xd8ff3a, trail: 0.4 },
  'distiller.boiler-launcher': { shape: 'shell', wide: 0.6, long: 1.1, trail: 0.3, tumble: true },
  'stormcaller.magnet-bomb': { shape: 'ball', wide: 0.8, long: 0.8, color: 0xa24bff, trail: 0.2 },
};
/** A titan's power fires the same kind of thing as its gun. */
const plain = (look: string): string => (look.endsWith('.power') ? look.slice(0, -6) : look);

/** Rounds are drawn from the barrel, but the simulation fires them from the eye. They slide onto the true path in this long. */
const JOIN = 0.14;
/** Speed lines behind somebody else's round: how many seconds of flight they cover, and the longest in metres. */
const STREAK = 0.07, LONGEST = 5;
/**
 * The artillery's salvo goes straight up from the roof and comes down on whoever it locked on to, all of it out of
 * its driver's sight. The driver's own is therefore drawn along another way to the same end: out of the racks at the
 * edges of the window, up in front of it, over, and from there onto the true path before it lands.
 */
const SALVO = { look: 'artillery.power', seconds: 0.5, ahead: 17, room: 2, up: 0.27, wide: 0.42, join: 0.4 };
interface Climb { x: number; y: number; z: number; toX: number; toZ: number; up: number }
interface Notes {
  /** How far off its true path it is drawn at first, and the seconds it takes to get onto it. */
  x: number; y: number; z: number; join: number;
  age: number; seen: number; lx: number; ly: number; lz: number;
  /** Still on the way up, by the way it is shown. */
  climb: Climb | null;
  /** The element of the player's upgrades it left the barrel with, and the metres until it sheds the next bit of it. */
  worn: Element | null; shed: number;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), barrel = new THREE.Vector3();
/** Metres between two bits of an element that a shot leaves behind, and for how many seconds a quick one does: after that it is in front of the aim point. */
const SHED = 3.5, SHEDS = 0.12;
const FORWARD = new THREE.Vector3(0, 0, 1);
const color = new THREE.Color();

/** Everything that flies: nails, grenades, rockets, bullets, shards. Four draw calls however many there are. */
export class ShotsView implements ViewPart {
  readonly group = new THREE.Group();
  private readonly meshes: Record<RoundShape, Rounds>;
  private readonly notes = new Map<number, Notes>();
  private readonly spare: Notes[] = [];
  private frame = 0;
  /** One rocket of the player's own salvo is leaving. Comes before anybody asks where the barrel is. */
  onSalvo: () => void = () => {};

  /** `barrel` finds the visible end of a body's gun; false when it has none. */
  constructor(private readonly fx: Fx, private readonly barrel: Barrel) {
    this.meshes = { bolt: new Rounds('bolt', LIMITS.shots), ball: new Rounds('ball', LIMITS.shots), shell: new Rounds('shell', LIMITS.shots), rocket: new Rounds('rocket', LIMITS.shots) };
    this.group.add(...Object.values(this.meshes));
  }

  private style(look: string, radius: number, element: string | null): Style {
    const known = STYLES[plain(look)];
    if (known) return known;
    other.shape = radius > 0.3 ? 'ball' : 'bolt';
    other.wide = Math.max(0.07, radius * 0.6);
    other.long = other.shape === 'ball' ? other.wide : other.wide * 9;
    other.color = element ? ELEMENT_COLORS[element as keyof typeof ELEMENT_COLORS] : 0xffa53a;
    return other;
  }

  sync(f: Frame): void {
    const { w, alpha, gameDt } = f, me = playerBody(w).id;
    this.frame++;
    for (const mesh of Object.values(this.meshes)) mesh.count = 0;
    for (const shot of w.shots) {
      let n = this.notes.get(shot.id);
      p.set(shot.prev.x + (shot.pos.x - shot.prev.x) * alpha, shot.prev.y + (shot.pos.y - shot.prev.y) * alpha, shot.prev.z + (shot.pos.z - shot.prev.z) * alpha);
      if (!n) {
        this.notes.set(shot.id, (n = this.spare.pop() ?? ({} as Notes)));
        n.x = n.y = n.z = n.age = 0;
        n.join = JOIN; n.climb = null; n.shed = SHED;
        // A deflected shot of somebody else's stays what it was.
        n.worn = shot.element || shot.owner.body.id !== me ? null : inTurn(wornOn(w.player.holder.owned, w.player.pilot.seat ? 'titan' : 'gun'), w.tick);
        const salvo = shot.look === SALVO.look && shot.owner.body.id === me;
        if (salvo && shot.vel.y > 0) this.climb(w, shot.id, n);
        else if (salvo) this.turnOver(n);
        // Fragments of a blast start nowhere near a barrel: leave those alone.
        const { id, height } = shot.owner.body;
        if (!salvo && this.barrel(id, barrel, shot.look) && barrel.distanceTo(p) < Math.max(6, height * 0.8)) { n.x = barrel.x - p.x; n.y = barrel.y - p.y; n.z = barrel.z - p.z; }
        n.lx = p.x + n.x; n.ly = p.y + n.y; n.lz = p.z + n.z;
      }
      n.seen = this.frame;
      n.age += gameDt;
      if (n.climb) {
        const c = n.climb, u = Math.min(1, n.age / SALVO.seconds);
        p.set(c.x + c.toX * u, c.y + c.up * Math.sin((u * Math.PI) / 2), c.z + c.toZ * u);
      } else {
        const late = Math.max(0, 1 - n.age / n.join);
        p.x += n.x * late; p.y += n.y * late; p.z += n.z * late;
      }
      const look = this.style(shot.look, shot.radius, shot.element), mesh = this.meshes[look.shape];
      d.set(shot.vel.x, shot.vel.y, shot.vel.z);
      // Where it is seen to go, not where it really goes.
      if (n.climb || n.join > JOIN) { last.set(p.x - n.lx, p.y - n.ly, p.z - n.lz); if (last.lengthSq() > 1e-6) d.copy(last); }
      d.normalize();
      q.setFromUnitVectors(FORWARD, d);
      if (look.tumble) q.multiply(turn.setFromAxisAngle(SIDE, n.age * 11));
      m.compose(p, q, s.set(look.wide, look.tall ?? look.wide, look.long));
      const i = mesh.count++;
      mesh.setMatrixAt(i, m);
      const mine = shot.owner.body.id === me, worn = shot.element ?? n.worn, tint = worn ? ELEMENT_COLORS[worn] : look.color;
      const speed = Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z), streak = mine || look.tumble || look.trail ? 0 : speed * Math.min(STREAK, n.age);
      mesh.dress(i, (look.shape === 'shell' && !worn) || (look.shape === 'rocket' && !mine) ? null : color.set(tint).convertLinearToSRGB(), Math.min(LONGEST, streak) / look.long, mine ? 0.3 : 1);
      if (look.trail && gameDt > 0) {
        // From the seat you look straight along it: only so much smoke, or it hides what you shot at.
        const back = look.shape === 'rocket' ? -look.long * 1.1 : 0;
        this.fx.rocketTrail(last.set(n.lx, n.ly, n.lz).addScaledVector(d, back), barrel.copy(p).addScaledVector(d, back), mine ? look.trail * (shot.look === SALVO.look ? 0.7 : 0.5) : look.trail, mine);
        if (!look.tumble && look.shape !== 'rocket') this.fx.exhaust(p, last.copy(p).addScaledVector(d, -look.long * 1.4), look.wide * 0.9);
      }
      if (look.sparks && gameDt > 0) this.fx.status('shock', p, 0.9);
      if (n.worn && (n.age < SHEDS || look.trail)) {
        n.shed -= Math.hypot(p.x - n.lx, p.y - n.ly, p.z - n.lz);
        if (n.shed < 0) { n.shed = SHED; this.fx.mark(n.worn, p, Math.max(0.2, Math.min(0.8, look.wide * 2.2))); }
      }
      n.lx = p.x; n.ly = p.y; n.lz = p.z;
    }
    for (const mesh of Object.values(this.meshes)) mesh.flush();
    for (const [id, n] of this.notes) if (n.seen !== this.frame) { this.notes.delete(id); this.spare.push(n); }
  }

  /** A rocket leaves the rack, with a flash and a cloud of smoke across the edge of the glass. */
  private climb(w: WorldView, id: number, n: Notes): void {
    this.onSalvo();
    const body = playerBody(w), far = Math.max(4, Math.min(SALVO.ahead, lookOut(w, SALVO.ahead + SALVO.room) - SALVO.room));
    this.barrel(body.id, barrel, SALVO.look);
    const { yaw, pitch } = body.intent, sx = -Math.sin(yaw), sz = -Math.cos(yaw), side = ((id * 0.618) % 1) * 2 - 1;
    // Where they are at the top of the way up, as seen from the seat: spread over the upper half of the window.
    const x = body.pos.x + sx * far - sz * side * SALVO.wide * far, z = body.pos.z + sz * far + sx * side * SALVO.wide * far;
    const y = body.pos.y + body.eye + far * (SALVO.up * (0.75 + 0.4 * Math.abs(side)) + Math.tan(Math.max(-0.5, Math.min(0.5, pitch))));
    n.climb = { x: barrel.x, y: barrel.y, z: barrel.z, toX: x - barrel.x, toZ: z - barrel.z, up: y - barrel.y };
    p.copy(barrel);
    this.fx.vent(barrel, d.set(sx * 0.3, -0.25, sz * 0.3), 0.6, 2, 5);
  }

  /** At the top a rocket ends and another one begins. It is drawn on from where the first was last seen. */
  private turnOver(n: Notes): void {
    let from: Notes | null = null;
    for (const o of this.notes.values()) if (o.climb && o !== n && (!from || o.age > from.age)) from = o;
    if (!from) return;
    n.x = from.lx - p.x; n.y = from.ly - p.y; n.z = from.lz - p.z;
    n.join = SALVO.join;
    from.climb = null;
  }

  clear(): void {
    this.notes.clear();
  }

  dispose(): void {
    for (const mesh of Object.values(this.meshes)) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.group.removeFromParent();
  }
}
const other: Style = { shape: 'bolt', wide: 0, long: 0 };
const last = new THREE.Vector3(), turn = new THREE.Quaternion(), SIDE = new THREE.Vector3(1, 0, 0);
