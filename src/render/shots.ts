import * as THREE from 'three';
import { LIMITS } from '../game/core/tuning';
import type { Fx } from './fx';
import { Rounds, type RoundShape } from './fx/rounds';
import { ELEMENT_COLORS } from './ink';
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
}

/** By weapon, enemy or upgrade id. Anything new falls back on its size and element. */
const STYLES: Record<string, Style> = {
  nailgun: { shape: 'bolt', wide: 0.035, long: 0.7, color: 0xffd27a },
  grenade: { shape: 'shell', wide: 0.13, long: 0.26, trail: 0.12, tumble: true },
  bow: { shape: 'bolt', wide: 0.05, long: 1.3, color: 0xffb04a },
  grunt: { shape: 'bolt', wide: 0.075, long: 1.0, color: 0xff4a2a },
  shield: { shape: 'bolt', wide: 0.075, long: 1.0, color: 0xff4a2a },
  sniper: { shape: 'bolt', wide: 0.09, long: 2.4, color: 0xff2a1c },
  rocket: { shape: 'shell', wide: 0.15, long: 0.75, trail: 0.3 },
  drone: { shape: 'ball', wide: 0.16, long: 0.16, color: 0xff4a2a },
  artillery: { shape: 'shell', wide: 0.2, long: 1.0, trail: 0.4 },
  bomber: { shape: 'shell', wide: 0.42, long: 0.8, trail: 0.25, tumble: true },
  bulwark: { shape: 'bolt', wide: 0.1, long: 0.9, color: 0xffc24a },
  icebreaker: { shape: 'bolt', wide: 0.4, long: 2.2, color: 0x8ff2ff },
  distiller: { shape: 'ball', wide: 0.6, long: 0.6, color: 0xd8ff3a, trail: 0.4 },
  stormcaller: { shape: 'bolt', wide: 0.28, long: 2.4, color: 0xffe21f },
  colossus: { shape: 'shell', wide: 0.34, long: 1.5, trail: 0.35 },
  tesla: { shape: 'shell', wide: 0.35, long: 0.9, trail: 0.2, tumble: true },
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
interface Notes { x: number; y: number; z: number; age: number; seen: number; lx: number; ly: number; lz: number }

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), barrel = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);
const color = new THREE.Color();

/** Everything that flies: nails, grenades, rockets, bullets, shards. Three draw calls however many there are. */
export class ShotsView implements ViewPart {
  readonly group = new THREE.Group();
  private readonly meshes: Record<RoundShape, Rounds>;
  private readonly notes = new Map<number, Notes>();
  private readonly spare: Notes[] = [];
  private frame = 0;

  /** `barrel` finds the visible end of a body's gun; false when it has none. */
  constructor(private readonly fx: Fx, private readonly barrel: Barrel) {
    this.meshes = { bolt: new Rounds('bolt', LIMITS.shots), ball: new Rounds('ball', LIMITS.shots), shell: new Rounds('shell', LIMITS.shots) };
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
        // Fragments of a blast start nowhere near a barrel: leave those alone.
        const { id, height } = shot.owner.body;
        if (this.barrel(id, barrel, shot.look) && barrel.distanceTo(p) < Math.max(6, height * 0.8)) { n.x = barrel.x - p.x; n.y = barrel.y - p.y; n.z = barrel.z - p.z; }
        n.lx = p.x + n.x; n.ly = p.y + n.y; n.lz = p.z + n.z;
      }
      n.seen = this.frame;
      n.age += gameDt;
      const late = Math.max(0, 1 - n.age / JOIN);
      p.x += n.x * late; p.y += n.y * late; p.z += n.z * late;
      const look = this.style(shot.look, shot.radius, shot.element), mesh = this.meshes[look.shape];
      d.set(shot.vel.x, shot.vel.y, shot.vel.z).normalize();
      q.setFromUnitVectors(FORWARD, d);
      if (look.tumble) q.multiply(turn.setFromAxisAngle(SIDE, n.age * 11));
      m.compose(p, q, s.set(look.wide, look.tall ?? look.wide, look.long));
      const i = mesh.count++;
      mesh.setMatrixAt(i, m);
      const mine = shot.owner.body.id === me, tint = shot.element ? ELEMENT_COLORS[shot.element] : look.color;
      const speed = Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z), streak = mine || look.tumble || look.trail ? 0 : speed * Math.min(STREAK, n.age);
      mesh.dress(i, look.shape === 'shell' ? null : color.set(tint).convertLinearToSRGB(), Math.min(LONGEST, streak) / look.long, mine ? 0.3 : 1);
      if (look.trail && gameDt > 0) {
        this.fx.rocketTrail(last.set(n.lx, n.ly, n.lz), p, look.trail);
        if (!look.tumble) this.fx.exhaust(p, last.copy(p).addScaledVector(d, -look.long * 1.4), look.wide * 0.9);
      }
      n.lx = p.x; n.ly = p.y; n.lz = p.z;
    }
    for (const mesh of Object.values(this.meshes)) mesh.flush();
    for (const [id, n] of this.notes) if (n.seen !== this.frame) { this.notes.delete(id); this.spare.push(n); }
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
