import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';
import { inkMaterial } from '../ink';
import { Atlas } from './atlas';
import { Debris, type DebrisLimits } from './debris';
import { fracture, type Chunk } from './fracture';
import { Pen, bucketGeometry } from './pen';
import type { ArenaPlan, BitKind, Kit, Look, PlanSolid, Prop, Surface, Xyz } from './types';

export interface ArenaOptions {
  seed?: number; debris?: DebrisLimits; dressing?: SetDressing;
  /** Boxes, by index, that will move or go during the fight. They are left out of every mesh here: whoever moves them draws them with `sketch`. */
  loose?: ReadonlySet<number>;
  /** Boxes that stay but look different once a loose one beside them has gone. Left out as well. */
  redrawn?: ReadonlySet<number>;
}
/** What a place that is not an ordinary arena wears instead of its kit's floor paint and backdrop. */
export interface SetDressing {
  paintGround: Kit['paintGround'];
  backdrop: Kit['backdrop'];
}

/** Longest stretch of building between two breaths, in milliseconds. */
const SLICE = 10;

const reach = new THREE.Sphere(), STILL = new THREE.Matrix4();
type Batched = 'main' | 'accent';
interface Piece { key: string; place: THREE.Matrix4 }

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

/** Where a collision box's floor-centre sits. Same axes as toSolid in src/game/collision/solids.ts. */
function placeOf(s: PlanSolid): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(s.pitch ?? 0, s.yaw ?? 0, 0, 'YXZ'))
    .setPosition(s.c.x, s.c.y, s.c.z)
    .multiply(new THREE.Matrix4().makeTranslation(0, -s.h.y, 0));
}

/** Everything one kit needs on the GPU that does not depend on the arena. Keep it while the biome lasts. */
export class KitAssets {
  readonly atlas = new Atlas();
  readonly materials: Record<Batched | 'lamp' | 'door', THREE.ShaderMaterial>;
  /** Drawings and broken pieces of things that look the same in every arena. The next arena reuses them. */
  readonly drawings = new Map<string, Pen>();
  readonly chunks = new Map<string, Chunk[]>();
  constructor(readonly kit: Kit) {
    kit.paintAtlas(this.atlas);
    const paint = { map: this.atlas.texture, mapStrength: 1, parts: true };
    this.materials = {
      main: inkMaterial('armour', { ...paint, patch: 0.16 }),
      accent: inkMaterial('armour', { ...paint, ramp: 'accent', patch: 0.12 }),
      lamp: inkMaterial('glow', { color: kit.lamp, core: 1 }),
      door: inkMaterial('glow', { core: 1 }), // coloured per door
    };
  }
  dispose(): void {
    this.atlas.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
  }
}

/** One arena, drawn. Everything here is display only. */
export class ArenaView {
  readonly group = new THREE.Group();
  debris: Debris;
  /** Look names the kit does not know. They were drawn as plain blocks. */
  readonly unknown: string[] = [];
  private readonly batches: Record<Batched, THREE.BatchedMesh | null> = { main: null, accent: null };
  private readonly pieces: Piece[] = [];
  /** Instance ids per piece in each batch. */
  private readonly ids: Partial<Record<Batched, number>>[] = [];
  private readonly bySolid = new Map<number, { piece: number; rubble: number; chunks: Chunk[]; bits: BitKind }>();
  private readonly doors: { place: THREE.Matrix4; frame: number; leaves: { piece: number; closed: THREE.Matrix4 }[] }[] = [];
  private doorSigns: THREE.InstancedMesh;
  private doorLights: THREE.InstancedMesh;
  private readonly owned: { dispose(): void }[] = [];
  private readonly pens = new Map<string, Pen>();
  /** Boxes that rubble falls straight through: broken, or gone some other way. */
  private readonly broken = new Set<number>();
  private readonly boxes: { m: THREE.Matrix4; inv: THREE.Matrix4; s: PlanSolid }[];
  private readonly loose: ReadonlySet<number>;
  private seed = 0;
  /** Set once it is built: see `Floor` in sprint/stage.ts. */
  floor: { ink: THREE.ShaderMaterial; paint(g: THREE.BufferGeometry, place: THREE.Matrix4): void };

  /** Builds everything at once, which blocks for a few frames. In the game, use `load`. */
  constructor(readonly plan: ArenaPlan, private readonly assets: KitAssets, options: ArenaOptions = {}, atOnce = true) {
    // The edge walls have no look: the backdrop is what you see there.
    this.boxes = plan.solids.slice(0, plan.looks.length).map((s) => { const m = placeOf(s); return { m, inv: m.clone().invert(), s }; });
    this.loose = options.loose ?? new Set();
    if (atOnce) for (const _ of this.assemble(options));
  }

  /** Builds in short slices, so music, menus and transitions keep running meanwhile. */
  static async load(plan: ArenaPlan, assets: KitAssets, options: ArenaOptions = {}): Promise<ArenaView> {
    const view = new ArenaView(plan, assets, options, false);
    let since = performance.now();
    for (const _ of view.assemble(options)) {
      if (performance.now() - since < SLICE) continue;
      await new Promise((done) => setTimeout(done));
      since = performance.now();
    }
    return view;
  }

  /** The whole build. Every yield is a point where it may pause. */
  private *assemble(options: ArenaOptions): Generator<void> {
    const { plan, assets } = this, { kit, atlas } = assets;
    const seed = (this.seed = options.seed ?? hash(plan.id));
    const rnd = createSeededRandom(seed);
    const baked = new Pen(atlas), far = new Pen(atlas);
    const chunkSets = new Map<string, Chunk[]>();

    /** Remembers a drawing and where to put it. Ground and lamps are welded in place straight away. */
    const put = (key: string, place: THREE.Matrix4, draw: () => Pen, keep = false): number => {
      if (!this.pens.has(key)) {
        const pen = assets.drawings.get(key) ?? draw();
        if (keep) assets.drawings.set(key, pen);
        this.pens.set(key, pen);
      }
      baked.stamp(this.pens.get(key), place, ['ground', 'lamp']);
      this.pieces.push({ key, place });
      return this.pieces.length - 1;
    };
    const drawn = (f: (pen: Pen) => void) => (): Pen => { const pen = new Pen(atlas); f(pen); return pen; };

    for (const [i, { s }] of this.boxes.entries()) {
      yield;
      const look = plan.looks[i], size = { w: s.h.x * 2, h: s.h.y * 2, d: s.h.z * 2 };
      const place = this.boxes[i].m;
      if (this.loose.has(i) || options.redrawn?.has(i)) continue;
      if (s.hp !== undefined) {
        const def = kit.breakables[look] ?? kit.breakables.crate;
        if (!kit.breakables[look]) this.miss(look);
        // Same size, same few drawings: they share geometry and chunks.
        const variant = Math.floor(rnd() * 3), key = `${look}|${size.w}|${size.h}|${size.d}|${variant}`;
        const own = createSeededRandom(hash(key));
        const piece = put(key, place, drawn((pen) => def.draw(pen, { ...size, rnd: own, atlas, occupied: () => false })), true);
        yield;
        if (!assets.chunks.has(key)) assets.chunks.set(key, fracture(this.pens.get(key), size.w, size.h, size.d, def.chunks, own, { surface: 'main', value: def.bits === 'metal' ? -0.3 : 0.05 }));
        chunkSets.set(key, assets.chunks.get(key));
        const rubble = put(`rubble|${key}`, place, drawn((pen) => this.rubble(pen, size.w, size.d, def.bits, own)), true);
        this.bySolid.set(i, { piece, rubble, chunks: chunkSets.get(key), bits: def.bits });
        continue;
      }
      if (!kit.solids[look]) this.miss(look);
      put(`solid${i}`, place, drawn(this.sketch(i)));
    }

    for (const p of plan.props) {
      yield;
      const draw = kit.props[p.look];
      if (!draw) { this.miss(p.look); continue; }
      const key = `prop|${p.look}|${Math.floor(rnd() * 3)}`, own = createSeededRandom(hash(key));
      this.props.push({ look: p.look, at: p.at, piece: put(key, new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.at.x, p.at.y, p.at.z), drawn((pen) => draw(pen, { rnd: own, atlas })), true) });
    }

    for (const d of plan.doors) {
      const place = new THREE.Matrix4().makeRotationY(d.yaw).setPosition(d.at.x, d.at.y, d.at.z), own = createSeededRandom(5);
      const frame = put('door|frame', place, drawn((pen) => kit.door.frame(pen, { rnd: own, atlas })), true);
      const leaves = [1, -1].map((way) => {
        const closed = way > 0 ? place : place.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        return { piece: put('door|leaf', closed, drawn((pen) => kit.door.leaf(pen, { rnd: own, atlas })), true), closed };
      });
      this.doors.push({ place, frame, leaves });
    }
    const perDoor = (draw: Prop): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(bucketGeometry(drawn((pen) => draw(pen, { rnd: createSeededRandom(6), atlas }))().buckets.get('lamp')), assets.materials.door, Math.max(1, plan.doors.length));
      mesh.count = plan.doors.length;
      mesh.frustumCulled = false;
      this.doors.forEach((d, i) => mesh.setMatrixAt(i, d.place));
      this.owned.push(mesh, mesh.geometry);
      this.group.add(mesh);
      return mesh;
    };
    this.doorSigns = perDoor(kit.door.sign);
    this.doorLights = perDoor(kit.door.light);
    const bright = new THREE.Color(kit.door.colors.light);
    for (let i = 0; i < Math.max(1, plan.doors.length); i++) this.doorLights.setColorAt(i, bright);

    const sections = new Map<string, Pen>();
    const near = (section: string): Pen => {
      if (!sections.has(section)) sections.set(section, new Pen(atlas));
      return sections.get(section);
    };
    yield* (options.dressing ?? kit).backdrop({ id: plan.id, size: plan.size, doors: plan.doors, rnd: createSeededRandom(seed + 1), atlas, near, far });
    for (const [name, pen] of sections) this.edges.set(name, put(`edge|${name}`, new THREE.Matrix4(), () => pen));

    yield* this.build(baked, far, rnd, options.dressing);
    const air = kit.air?.(plan.size);
    if (air) { this.group.add(air); this.owned.push(air.geometry, air.material); }
    this.debris = new Debris(chunkSets.values(), atlas, assets.materials, this.groundAt, options.debris ?? { chunks: 220, bits: 420 });
    this.group.add(this.debris.group);
    yield;
    for (const b of this.bySolid.values()) this.show(b.rubble, false);
    this.setDoors(0);
    this.pens.clear();
  }

  private readonly props: { look: string; at: Xyz; piece: number }[] = [];
  private readonly edges = new Map<string, number>();
  /** Hides a prop, or shows it again. Which ones: by look, and where they are if that matters. What glows on them stays. */
  showProps(look: string, on: boolean, near: (at: Xyz) => boolean = () => true): void {
    for (const p of this.props) if (p.look === look && near(p.at)) this.show(p.piece, on);
  }
  /** The same for a named section of the backdrop, a dock gate for one. */
  showEdge(name: string, on: boolean): void {
    if (this.edges.has(name)) this.show(this.edges.get(name), on);
  }

  /** Hides the exits, or shows them again. */
  showDoors(on: boolean): void {
    this.doorSigns.visible = this.doorLights.visible = on;
    for (const { frame, leaves } of this.doors) { this.show(frame, on); for (const l of leaves) this.show(l.piece, on); }
  }

  /** Draws box `i` as it stands in this arena, from its own foot. `whole`: as if nothing around it will ever go. */
  sketch(i: number, whole = false): (pen: Pen) => void {
    const { s } = this.boxes[i], { solids } = this.assets.kit, look = solids[this.plan.looks[i]] ?? solids.block;
    return (pen) => look(pen, {
      w: s.h.x * 2, h: s.h.y * 2, d: s.h.z * 2, rnd: createSeededRandom(this.seed + i * 7919), atlas: this.assets.atlas,
      occupied: (x, y, z) => this.occupied(i, x, y, z, whole),
    });
  }
  /** Where box `i` stands: the middle of its foot. */
  placeOf(i: number): THREE.Matrix4 {
    return this.boxes[i].m;
  }
  /** Rubble no longer lands on box `i`; it does on `s`, once something has come to rest there. */
  opened(i: number): void {
    this.broken.add(i);
  }
  landed(s: PlanSolid): void {
    const m = placeOf(s);
    this.boxes.push({ m, inv: m.clone().invert(), s });
  }

  private miss(look: string): void {
    if (!this.unknown.includes(look)) this.unknown.push(look);
  }

  /** Low scraps left where a prop stood. Flat enough to run over. */
  private rubble(pen: Pen, w: number, d: number, bits: BitKind, rnd: () => number): void {
    pen.ink('main', bits === 'metal' ? -0.18 : 0.12);
    const n = Math.min(10, Math.max(4, Math.round((w * d) / 1.4)));
    for (let i = 0; i < n; i++) {
      const s = 0.25 + rnd() * 0.55;
      pen.at((rnd() - 0.5) * w * 0.95, 0.02, (rnd() - 0.5) * d * 0.95, () => pen.box(s * 1.6, 0.08 + rnd() * 0.16, s, 0, 0, 0, { skip: 'y' }), rnd() * 6, (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35);
    }
  }

  private *build(baked: Pen, far: Pen, rnd: () => number, dressing?: SetDressing): Generator<void> {
    const { materials } = this.assets;
    for (let i = 0; i < this.pieces.length; i++) this.ids.push({});
    for (const surface of ['main', 'accent'] as const) {
      const bucket = (key: string) => { const b = this.pens.get(key).buckets.get(surface); return b?.index.length ? b : null; };
      const keys = [...this.pens.keys()].filter(bucket), used = this.pieces.filter((p) => bucket(p.key));
      if (!used.length) continue;
      const sum = (f: 'part' | 'index') => keys.reduce((n, k) => n + bucket(k)[f].length, 0);
      const mesh = new THREE.BatchedMesh(used.length, sum('part'), sum('index'), materials[surface]);
      const geometry = new Map<string, number>();
      for (const k of keys) {
        const g = bucketGeometry(bucket(k));
        geometry.set(k, mesh.addGeometry(g));
        // Worked out here, a piece at a time. Left alone, three.js does all of them during the first picture.
        mesh.getBoundingSphereAt(geometry.get(k), reach);
        g.dispose();
        yield;
      }
      this.pieces.forEach((p, i) => {
        if (!geometry.has(p.key)) return;
        const id = mesh.addInstance(geometry.get(p.key));
        mesh.setMatrixAt(id, p.place);
        this.ids[i][surface] = id;
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.name = `kit-${surface}`;
      this.batches[surface] = mesh;
      this.owned.push(mesh);
      this.group.add(mesh);
    }
    const weld = (pen: Pen, surface: Surface, material: THREE.Material, shadow: boolean) => {
      const b = pen.buckets.get(surface);
      if (!b?.index.length) return;
      const g = bucketGeometry(b);
      if (surface === 'ground') {
        this.projectGround(g);
      }
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = shadow;
      mesh.matrixAutoUpdate = false;
      mesh.name = `kit-${surface}`;
      this.owned.push(g);
      this.group.add(mesh);
    };
    yield;
    const paper = this.paintGround(rnd, dressing);
    yield;
    const ground = inkMaterial('armour', { ramp: 'ground', map: paper, mapStrength: 1, parts: true, patch: 0.3 });
    this.owned.push(paper, ground);
    this.floor = { ink: ground, paint: (g, place) => this.projectGround(g, place) };
    weld(baked, 'ground', ground, true);
    weld(baked, 'lamp', materials.lamp, false);
    yield;
    weld(far, 'ground', ground, false);
    weld(far, 'main', materials.main, false);
    weld(far, 'lamp', materials.lamp, false);
  }

  /** Metres of painted floor beyond the arena on each side. */
  private static readonly MARGIN = 6;

  private paintGround(rnd: () => number, dressing?: SetDressing): THREE.CanvasTexture {
    // A long narrow place gets a long picture, or its paint would be a blur.
    const { size } = this.plan, w = size.x + ArenaView.MARGIN * 2, d = size.z + ArenaView.MARGIN * 2, scale = (dressing ? 4096 : 2048) / Math.max(w, d);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(d * scale);
    const g = canvas.getContext('2d', { alpha: false });
    g.fillStyle = 'rgb(128,128,128)';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    (dressing ?? this.assets.kit).paintGround(g, this.plan, rnd);
    // The outermost pixels repeat for ever, so they must be plain.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = 'rgb(128,128,128)';
    g.lineWidth = 6;
    g.strokeRect(0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.flipY = false; // turning 3 million pixels over doubles the upload
    return texture;
  }

  /** Floor and drifts share one painting seen from above. */
  private projectGround(g: THREE.BufferGeometry, place = STILL): void {
    const { size } = this.plan, w = size.x + ArenaView.MARGIN * 2, d = size.z + ArenaView.MARGIN * 2;
    const p = g.attributes.position, uv = g.attributes.uv, at = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i).applyMatrix4(place); uv.setXY(i, at.x / w + 0.5, 0.5 + at.z / d); }
    g.attributes.inkPart.array.fill(0); // snow lies on ice without a line between them
  }

  private occupied(self: number, x: number, y: number, z: number, whole = false): boolean {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.boxes[self].m), q = new THREE.Vector3();
    return this.boxes.some(({ inv, s }, i) => {
      // What is not there for good fills no gap: a road has to have an edge once the piece beside it has fallen.
      // A deck that was built to end under a railing keeps its clean side without it.
      if (i === self || (!whole && this.loose.has(i) && this.plan.looks[i] !== 'parapet')) return false;
      q.copy(p).applyMatrix4(inv);
      return Math.abs(q.x) <= s.h.x + 0.05 && Math.abs(q.z) <= s.h.z + 0.05 && q.y >= -0.05 && q.y <= s.h.y * 2 + 0.05;
    });
  }

  private readonly groundAt = (x: number, y: number, z: number): number => {
    let top = -2;
    for (let i = 0; i < this.boxes.length; i++) {
      if (this.broken.has(i)) continue;
      const { s, m } = this.boxes[i], e = m.elements;
      const dx = x - s.c.x, dz = z - s.c.z;
      const lx = dx * e[0] + dz * e[2];
      if (Math.abs(lx) > s.h.x) continue;
      // Tilted boxes are ramps: walk along the slope instead of the box.
      const run = Math.cos(s.pitch ?? 0), lz = (dx * Math.sin(s.yaw ?? 0) + dz * Math.cos(s.yaw ?? 0)) / run;
      if (Math.abs(lz) > s.h.z) continue;
      const t = s.c.y - Math.sin(s.pitch ?? 0) * lz + s.h.y * run;
      if (t <= y + 0.35) top = Math.max(top, t);
      else if (y > s.c.y - s.h.y) return Infinity;
    }
    return top;
  };

  private show(piece: number, on: boolean): void {
    for (const k of ['main', 'accent'] as const) {
      const id = this.ids[piece][k];
      if (id !== undefined) this.batches[k].setVisibleAt(id, on);
    }
  }

  /** Bursts a breakable. `dir` is where the blow was heading (length 1), `force` about 4 (bullets) to 14 (an ult). */
  break(solid: number, dir: Xyz = { x: 0, y: 0, z: 0 }, force = 6): void {
    const b = this.bySolid.get(solid);
    if (!b || this.broken.has(solid)) return;
    this.broken.add(solid);
    this.show(b.piece, false);
    this.show(b.rubble, true);
    const s = this.plan.solids[solid];
    this.debris.shatter(b.chunks, this.boxes[solid].m, dir, force);
    this.debris.burst(s.c, dir, force * 1.1, b.bits, 18, Math.max(s.h.x, s.h.z) * 0.7);
  }

  /** Slides the exits open: 0 shut, 1 open. The signs turn and the way out lights up as soon as they move. */
  setDoors(open: number, only?: number): void {
    const { colors, travel } = this.assets.kit.door;
    const slide = new THREE.Matrix4(), t = Math.min(1, Math.max(0, open)), sign = new THREE.Color(t > 0 ? colors.open : colors.shut);
    this.doors.forEach(({ place, leaves }, i) => {
      if (only !== undefined && only !== i) return;
      this.doorSigns.setColorAt(i, sign);
      this.doorLights.setMatrixAt(i, slide.makeScale(t, t > 0 ? 1 : 0, t > 0 ? 1 : 0).premultiply(place));
      for (const { piece, closed } of leaves) {
        slide.makeTranslation(travel * t, 0, 0).premultiply(closed);
        for (const k of ['main', 'accent'] as const) if (this.ids[piece][k] !== undefined) this.batches[k].setMatrixAt(this.ids[piece][k], slide);
      }
    });
    if (this.doorSigns.instanceColor) this.doorSigns.instanceColor.needsUpdate = true;
    this.doorLights.instanceMatrix.needsUpdate = true;
  }

  /** Puts every broken prop back, for a restart. */
  reset(): void {
    for (const i of this.broken) {
      const b = this.bySolid.get(i);
      if (b) { this.show(b.piece, true); this.show(b.rubble, false); }
    }
    this.broken.clear();
    this.debris.clear();
    this.setDoors(0);
  }

  update(dt: number): void {
    this.debris.update(dt);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.debris.dispose();
    for (const o of this.owned) o.dispose();
  }
}
