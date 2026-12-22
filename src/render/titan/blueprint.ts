import * as THREE from 'three';
import { Pen } from './pen';
import { SURFACE_ROLES } from './types';
import type { ArmDef, LegDef, NodeDef, PistonDef, SeatDef, SeatId, Side, SocketDef, SurfaceRole, TitanRecipe, V3, WeakPointDef } from './types';

/** Where the modules a torso carries get bolted on, in chest space. */
export interface Mounts {
  /** Left shoulder joint; the right one is mirrored. */
  shoulder: V3;
  /** Centre of the left shoulder armour. */
  pauldron: V3;
  /** Top deck behind the pod. */
  deck: V3;
  /** Middle of the back. */
  back: V3;
  /** Half the distance between left and right deck mounts. */
  deckSpread: number;
}

/** Collects the nodes, geometry and gameplay markers of one recipe. */
export class Builder {
  readonly pen: Pen;
  readonly nodes: NodeDef[] = [];
  readonly sockets: SocketDef[] = [];
  readonly weakPoints: WeakPointDef[] = [];
  readonly plates: string[] = [];
  readonly effects = new Set<string>();
  readonly wounds = new Map<string, string>();
  readonly pistons: PistonDef[] = [];
  readonly legs: LegDef[] = [];
  readonly arms: ArmDef[] = [];

  constructor(readonly recipe: TitanRecipe, coarse = false) {
    this.pen = new Pen(coarse);
  }

  node(name: string, parent: string | null, pos: V3, rot: V3 = [0, 0, 0]): string {
    this.nodes.push({ name, parent, pos, rot });
    return name;
  }

  /** A node whose geometry can be broken off on its own. */
  plate(name: string, parent: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): string {
    this.plates.push(name);
    return this.node(name, parent, pos, rot);
  }

  /** A node for flame, blast or lightning geometry, folded away until the animator wants it. */
  effect(name: string, parent: string, pos: V3): string {
    this.effects.add(name);
    return this.node(name, parent, pos);
  }

  /** What a piece leaves behind once it is off: drawn in the piece's own space, and folded away until then. */
  wound(piece: string, mirror: boolean, draw: () => void): void {
    const { parent, pos, rot } = this.nodes.find((n) => n.name === piece), name = `wound:${piece}`;
    this.effect(name, parent, pos);
    this.nodes.at(-1).rot = rot;
    this.wounds.set(piece, name);
    this.pen.on(name, mirror, draw);
  }

  socket(name: string, node: string, pos: V3, rot: V3 = [0, 0, 0]): void {
    this.sockets.push({ name, node, pos, rot });
  }

  /**
   * A place for a torn-off boss part. The first call for a seat wins, so a recipe
   * or a body of its own can claim one before the kit fills in the rest.
   * Arms stand on their seat with +y up and fire along +z. Cores and shins point
   * +z away from the body. A foot seat is on the sole, +z towards the toes.
   */
  seat(id: SeatId, { node = 'chest', pos, rot = [0, 0, 0], scale = 1 }: SeatDef): void {
    if (this.sockets.some((s) => s.name === `seat:${id}`)) return;
    this.sockets.push({ name: `seat:${id}`, node, pos, rot, scale });
  }

  weak(name: string, node: string, pos: V3, radius: number, kind: 'rip' | 'shoot'): void {
    this.weakPoints.push({ name, node, pos, radius, kind });
  }

  /** Hydraulic ram between two nodes; both ends keep pointing at each other. */
  piston(name: string, nodeA: string, a: V3, nodeB: string, b: V3, r: number, length: number): void {
    const sleeve = this.node(`${name}Sleeve`, nodeA, a);
    const rod = this.node(`${name}Rod`, nodeB, b);
    this.pistons.push({ sleeve, rod });
    this.pen.on(sleeve, false, () => {
      this.pen.lathe('armourDark', [[r, -length * 0.62], [r * 1.18, -length * 0.6], [r * 1.18, -length * 0.52], [r, -length * 0.5], [r, 0.02]], 9);
      this.pen.acrossX([0, 0, 0], () => this.pen.cyl('frame', r * 1.25, -r * 1.3, r * 1.3, 8, 0.01));
    });
    this.pen.on(rod, false, () => {
      this.pen.cyl('frame', r * 0.55, -length * 0.7, 0, 7, 0.005);
      this.pen.acrossX([0, 0, 0], () => this.pen.cyl('armourDark', r * 1.1, -r * 1.2, r * 1.2, 8, 0.01));
    });
  }
}

export const sideSign = (side: Side): 1 | -1 => (side === 'L' ? 1 : -1);
export const mirrorPos = (p: V3, side: Side): V3 => [p[0] * sideSign(side), p[1], p[2]];

export interface NodeRange {
  start: number;
  count: number;
}

/** Everything instances of one recipe share: merged geometry plus the rig description. */
export interface TitanBlueprint {
  recipe: TitanRecipe;
  nodes: NodeDef[];
  /** Node name to parent name. */
  parents: ReadonlyMap<string, string | null>;
  /** Node name to its built x rotation. */
  restX: ReadonlyMap<string, number>;
  sockets: SocketDef[];
  weakPoints: WeakPointDef[];
  plates: string[];
  /** Piece to the node of what shows where it was. */
  wounds: ReadonlyMap<string, string>;
  pistons: PistonDef[];
  legs: LegDef[];
  arms: ArmDef[];
  /**
   * One per role, holding the full model followed by its coarse copy. The draw
   * range is the full model unless a `Titan` is drawing far off or into a shadow.
   */
  geometry: Map<SurfaceRole, THREE.BufferGeometry>;
  /** Vertex counts of the two halves of each geometry. */
  detail: Map<SurfaceRole, { full: number; coarse: number }>;
  /** Vertex range of each solid node inside each role's full model; effect nodes have none. */
  ranges: Map<SurfaceRole, Map<string, NodeRange>>;
  /** Node-local bounds, for hit tests and debris. */
  bounds: Map<string, THREE.Box3>;
  triangles: number;
  coarseTriangles: number;
}

/** What never burns: you have to be able to find these two on any wreck. */
const CLEAN = /^(hatch|pilot)/;

/** Merges what `b` drew, and appends the same recipe as drawn by the coarse pen. */
export function finish(b: Builder, coarse: Pen): TitanBlueprint {
  const geometry = new Map<SurfaceRole, THREE.BufferGeometry>();
  const ranges = new Map<SurfaceRole, Map<string, NodeRange>>();
  const bounds = new Map<string, THREE.Box3>();
  const detail = new Map<SurfaceRole, { full: number; coarse: number }>();
  let triangles = 0;
  let coarseTriangles = 0;

  for (const role of SURFACE_ROLES) {
    const p: number[] = [];
    const n: number[] = [];
    const bone: number[] = [];
    const weight: number[] = [];
    const byNode = new Map<string, NodeRange>();
    const part: number[] = [];
    const burns: number[] = [];
    b.nodes.forEach((node, index) => {
      const bucket = b.pen.nodes.get(node.name)?.get(role);
      if (!bucket) return;
      const count = bucket.p.length / 3;
      // Effects stay out of the ranges and bounds: debris and copies of a limb must not carry them.
      const solid = !b.effects.has(node.name);
      if (solid) byNode.set(node.name, { start: p.length / 3, count });
      const box = bounds.get(node.name) ?? new THREE.Box3();
      if (solid) bounds.set(node.name, box);
      for (let i = 0; i < bucket.p.length; i++) {
        p.push(bucket.p[i]);
        n.push(bucket.n[i]);
      }
      for (let i = 0; i < count; i++) {
        box.expandByPoint(new THREE.Vector3(bucket.p[i * 3], bucket.p[i * 3 + 1], bucket.p[i * 3 + 2]));
        part.push(bucket.k[i]);
        burns.push(CLEAN.test(node.name) ? 0 : index + 1);
        bone.push(index, 0, 0, 0);
        weight.push(1, 0, 0, 0);
      }
    });
    if (!p.length) continue;
    const full = p.length / 3;
    b.nodes.forEach((node, index) => {
      const bucket = coarse.nodes.get(node.name)?.get(role);
      if (!bucket) return;
      for (let i = 0; i < bucket.p.length; i++) {
        p.push(bucket.p[i]);
        n.push(bucket.n[i]);
      }
      for (let i = 0; i < bucket.k.length; i++) {
        part.push(bucket.k[i]);
        burns.push(CLEAN.test(node.name) ? 0 : index + 1);
        bone.push(index, 0, 0, 0);
        weight.push(1, 0, 0, 0);
      }
    });
    detail.set(role, { full, coarse: p.length / 3 - full });
    triangles += full / 3;
    coarseTriangles += (p.length / 3 - full) / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('inkPart', new THREE.Float32BufferAttribute(part, 1));
    g.setAttribute('inkBurn', new THREE.Float32BufferAttribute(burns, 1));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4));
    g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weight, 4));
    g.setDrawRange(0, full);
    geometry.set(role, g);
    ranges.set(role, byNode);
  }

  return {
    recipe: b.recipe, nodes: b.nodes, parents: new Map(b.nodes.map((n) => [n.name, n.parent])), restX: new Map(b.nodes.map((n) => [n.name, n.rot[0]])), sockets: b.sockets, weakPoints: b.weakPoints, plates: b.plates, wounds: b.wounds,
    pistons: b.pistons, legs: b.legs, arms: b.arms, geometry, detail, ranges, bounds, triangles, coarseTriangles,
  };
}
