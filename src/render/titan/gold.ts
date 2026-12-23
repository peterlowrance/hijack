// What an elite titan wears so that nobody mistakes it, not even from the far
// end of an arena: big gold shoulders, a gold visor with two horns, and a gold
// padlock on its hatch. Gold is free: only magenta means "you can rip this".
import * as THREE from 'three';
import { inkMaterial, type InkRampColors } from '../ink';
import type { TitanId } from './recipes';
import { sculpt, type DetachedPart, type Titan } from './titan';
import { mirrorPoly, rect, type Pen } from './pen';
import type { MaterialFactory, SurfaceRole, V2, V3 } from './types';

/** Brighter and yellower than anything in the graveyard's orange. */
export const GOLD: InkRampColors = [0x2b1200, 0xb86400, 0xffb200, 0xffd84a];
/** The same as one colour, for light, sparks and the pod. */
export const GOLD_LIGHT = 0xffc21e;

const inks = new Map<SurfaceRole, THREE.Material>();
/** Shackle, keyhole and bolts. */
const STEEL: InkRampColors = [0x160a02, 0x160a02, 0x4a2a06, 0x8a5a12];
/** One set for every elite there is. */
const gold: MaterialFactory = (role) => {
  let m = inks.get(role);
  if (!m) inks.set(role, (m = inkMaterial(role, role === 'frame' ? { ramp: 'enemy', colors: STEEL, hatch: 0 } : { ramp: 'enemy', colors: GOLD, parts: true, value: 0.05 })));
  return m;
};

/** Where a shoulder goes on the chest, how big it is, and how far it leans out. */
interface Fit { at: V3; size: number; tilt: number }
const SHOULDER: Record<TitanId, Fit> = {
  minigun: { at: [2.12, 1.98, -0.05], size: 1.06, tilt: 0 },
  railgun: { at: [1.78, 2.05, -0.12], size: 0.92, tilt: 0.05 },
  furnace: { at: [1.86, 1.86, -0.2], size: 0.98, tilt: 0 },
  artillery: { at: [2.0, 1.5, 0.15], size: 1.05, tilt: 0 },
  duelist: { at: [1.62, 2.05, -0.12], size: 0.9, tilt: 0.05 },
  bulwark: { at: [2.0, 1.98, -0.05], size: 1.04, tilt: 0 },
  tesla: { at: [1.8, 1.1, 0.1], size: 1.15, tilt: 0.12 },
  bomber: { at: [1.95, 2.0, -0.12], size: 1.0, tilt: 0 },
};

/** Three plates over one another, the lowest furthest out, and a blade standing up from the top one. */
function shoulder(pen: Pen): void {
  const plate = (y: number, x: number, long: number): void => {
    const shell: V2[] = [[x - 0.2, y + 0.5], [x + 0.26, y + 0.36], [x + 0.56, y - 0.02], [x + 0.66, y - 0.46], [x + 0.5, y - 0.46], [x + 0.38, y - 0.06], [x + 0.12, y + 0.2], [x - 0.24, y + 0.3]];
    pen.prism('armour', shell, -long, long, 0.05);
  };
  plate(-0.36, 0.34, 0.78);
  plate(0, 0.14, 0.92);
  plate(0.34, -0.1, 1.02);
  pen.prism('armour', [[-0.42, 0.62], [0.2, 0.78], [0.1, 0.98], [-0.42, 0.9]], -0.9, 0.9, 0.05);
  // The blade: what you see against the sky.
  pen.at([0.34, 0.72, 0], [0, 0, -0.5], () => pen.prism('armour', [[-0.17, 0], [0.17, 0], [0.12, 0.7], [0.0, 1.22], [-0.1, 0.7]], -0.36, 0.36, 0.05, { scale: [1, 1] }));
  for (const z of [-0.62, 0.62]) pen.at([0.3, 0.66, z], [0, 0, -0.6], () => pen.cyl('frame', 0.1, 0, 0.14, 8, 0.02));
}

/** Over and beside the window, in the space of the cockpit pod at its full size: the hatch swings out under it. */
function visor(pen: Pen): void {
  pen.at([0, 1.46, 1.14], [-0.2, 0, 0], () => {
    pen.prism('armour', mirrorPoly([[0.2, 1.34], [0.64, 1.16], [1.02, 0.66], [1.0, 0.02], [0.84, 0.06], [0.82, 0.54], [0.52, 0.94], [0.18, 1.06]]), -0.06, 0.2, 0.05);
    // Two horns out of the brow.
    pen.both(() => pen.at([0.16, 1.2, 0.12], [0, 0, 0], () => pen.prism('armour', [[-0.02, -0.1], [0.26, -0.02], [0.62, 0.42], [1.02, 1.12], [0.44, 0.62], [-0.02, 0.26]], -0.03, 0.12, 0.03)));
    pen.at([0, 1.2, 0.2], [0, 0, 0], () => pen.prism('frame', mirrorPoly([[0.001, 0.2], [0.15, 0.04], [0.001, -0.16]]), -0.04, 0.1, 0.03));
  });
}

/** A padlock as big as your head, in the middle of the hatch, seen from its hinge. */
function padlock(pen: Pen): void {
  pen.at([0, -1.0, 0.12], [0, 0, 0], () => {
    pen.hose('frame', [[-0.15, 0.1, 0.08], [-0.15, 0.3, 0.08], [-0.08, 0.4, 0.08], [0.08, 0.4, 0.08], [0.15, 0.3, 0.08], [0.15, 0.1, 0.08]], 0.045, 12, 6);
    pen.prism('armour', rect(0.56, 0.44, 0.07, 0, -0.06), 0, 0.17, 0.035);
    pen.at([0, -0.03, 0.17], [0, 0, 0], () => {
      pen.decal('frame', Array.from({ length: 10 }, (_, i): V2 => [Math.cos((i / 10) * Math.PI * 2) * 0.075, Math.sin((i / 10) * Math.PI * 2) * 0.075]), 0.04);
      pen.decal('frame', [[-0.035, -0.17], [0.035, -0.17], [0.025, 0], [-0.025, 0]], 0.04);
    });
  });
}

/** How much smaller than drawn a cockpit pod is, by its hatch: see `pod` in torso.ts. */
const podSize = (model: Titan): number => -model.blueprint.weakPoints.find((p) => p.name === 'hatch').pos[1] / 0.78;

interface Drawn { gear: THREE.Group; lock: THREE.Group }
const drawn = new Map<string, Drawn>();
/** Drawn once per kind of titan and shared by all of them. */
function draw(model: Titan): Drawn {
  const { id } = model.recipe, known = drawn.get(id);
  if (known) return known;
  const fit = SHOULDER[id as TitanId], size = podSize(model), pod = model.blueprint.nodes.find((n) => n.name === 'pod').pos;
  const made = {
    gear: sculpt(gold, (pen) => {
      pen.both(() => pen.at(fit.at, [0, 0, -fit.tilt], () => shoulder(pen), fit.size));
      pen.at(pod, [0, 0, 0], () => visor(pen), size);
    }),
    lock: sculpt(gold, (pen) => pen.at([0, 0, 0], [0, 0, 0], () => padlock(pen), size)),
  };
  drawn.set(id, made);
  return made;
}

/** The gold on one elite titan. */
export class EliteGear {
  private readonly gear: THREE.Group;
  private readonly lock: THREE.Group;

  constructor(model: Titan) {
    const { gear, lock } = draw(model);
    this.gear = gear.clone();
    this.lock = lock.clone();
    model.node('chest').add(this.gear);
    model.node('hatch').add(this.lock);
  }

  show(on: boolean): void { this.gear.visible = this.lock.visible = on; }

  /** The middle of the padlock in the world, where a hand can reach it. */
  lockAt(out: THREE.Vector3): THREE.Vector3 { return this.lock.localToWorld(out.set(0, -0.98, 0.3)); }

  /** The padlock comes off, as a loose piece. Null once it is gone. */
  unlock(): DetachedPart | null {
    const { lock } = this;
    if (!lock.parent) return null;
    lock.updateWorldMatrix(true, true);
    const object = new THREE.Group(), centre = this.lockAt(new THREE.Vector3());
    lock.matrixWorld.decompose(object.position, object.quaternion, object.scale);
    lock.removeFromParent();
    for (const c of [...lock.children]) object.add(c);
    // Its geometry belongs to every elite there will ever be.
    return { name: 'padlock', object, centre, radius: 0.35, dispose: () => {} };
  }

  remove(): void { this.gear.removeFromParent(); this.lock.removeFromParent(); }
}
