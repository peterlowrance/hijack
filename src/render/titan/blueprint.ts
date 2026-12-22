import * as THREE from 'three';
import { Pen } from './pen';
import { SURFACE_ROLES } from './types';
import type { ArmDef, LegDef, NodeDef, PistonDef, Side, SocketDef, SurfaceRole, TitanRecipe, V3, WeakPointDef } from './types';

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
  readonly pen = new Pen();
  readonly nodes: NodeDef[] = [];
  readonly sockets: SocketDef[] = [];
  readonly weakPoints: WeakPointDef[] = [];
  readonly plates: string[] = [];
  readonly pistons: PistonDef[] = [];
  readonly legs: LegDef[] = [];
  readonly arms: ArmDef[] = [];

  constructor(readonly recipe: TitanRecipe) {}

  node(name: string, parent: string | null, pos: V3, rot: V3 = [0, 0, 0]): string {
    this.nodes.push({ name, parent, pos, rot });
    return name;
  }

  /** A node whose geometry can be broken off on its own. */
  plate(name: string, parent: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): string {
    this.plates.push(name);
    return this.node(name, parent, pos, rot);
  }

  socket(name: string, node: string, pos: V3, rot: V3 = [0, 0, 0]): void {
    this.sockets.push({ name, node, pos, rot });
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
  sockets: SocketDef[];
  weakPoints: WeakPointDef[];
  plates: string[];
  pistons: PistonDef[];
  legs: LegDef[];
  arms: ArmDef[];
  geometry: Map<SurfaceRole, THREE.BufferGeometry>;
  /** Vertex range of each node inside each role's geometry. */
  ranges: Map<SurfaceRole, Map<string, NodeRange>>;
  /** Node-local bounds, for hit tests and debris. */
  bounds: Map<string, THREE.Box3>;
  triangles: number;
}

export function finish(b: Builder): TitanBlueprint {
  const geometry = new Map<SurfaceRole, THREE.BufferGeometry>();
  const ranges = new Map<SurfaceRole, Map<string, NodeRange>>();
  const bounds = new Map<string, THREE.Box3>();
  let triangles = 0;

  for (const role of SURFACE_ROLES) {
    const p: number[] = [];
    const n: number[] = [];
    const bone: number[] = [];
    const weight: number[] = [];
    const byNode = new Map<string, NodeRange>();
    b.nodes.forEach((node, index) => {
      const bucket = b.pen.nodes.get(node.name)?.get(role);
      if (!bucket) return;
      const count = bucket.p.length / 3;
      byNode.set(node.name, { start: p.length / 3, count });
      const box = bounds.get(node.name) ?? new THREE.Box3();
      bounds.set(node.name, box);
      for (let i = 0; i < bucket.p.length; i++) {
        p.push(bucket.p[i]);
        n.push(bucket.n[i]);
      }
      for (let i = 0; i < count; i++) {
        box.expandByPoint(new THREE.Vector3(bucket.p[i * 3], bucket.p[i * 3 + 1], bucket.p[i * 3 + 2]));
        bone.push(index, 0, 0, 0);
        weight.push(1, 0, 0, 0);
      }
    });
    if (!p.length) continue;
    triangles += p.length / 9;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4));
    g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weight, 4));
    geometry.set(role, g);
    ranges.set(role, byNode);
  }

  return {
    recipe: b.recipe, nodes: b.nodes, sockets: b.sockets, weakPoints: b.weakPoints, plates: b.plates,
    pistons: b.pistons, legs: b.legs, arms: b.arms, geometry, ranges, bounds, triangles,
  };
}
