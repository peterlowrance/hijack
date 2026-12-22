import { plating } from '../shapes';
import { Pen } from '../pen';
import type { BackdropContext, Prop, V2, V3 } from '../types';
import { Brush, type Rnd, between, blades, cap, clump, crawl, curve, giant, hoop, limb, onWall, overgrow, palm, puff, section, shell, strands, taper, thicket, treefern, wallRoots } from './growth';

// The edge of the arena, the jungle and plant behind it, and the ways out.
// The simulation has a wall exactly on the edge, so each side is drawn as one: flush at z 0, facing +z.

const conc = (rnd: Rnd) => () => `conc${Math.floor(rnd() * 3)}`;
const tanks = (rnd: Rnd) => () => `tank${Math.floor(rnd() * 4)}`;

/** Is this stretch of wall clear of the exits? `gaps` are their places along it. */
const clear = (x: number, r: number, gaps: readonly number[]): boolean => gaps.every((g) => Math.abs(g - x) > r + 4.4);

/** Undergrowth along the foot of a side. Only leaves reach into the arena. */
function verge(b: Brush, l: number, rnd: Rnd, gaps: readonly number[] = []): void {
  for (let x = -l / 2 + 1; x < l / 2 - 1; x += between(rnd, 2.8, 7.5)) {
    if (!clear(x, 0, gaps)) continue;
    const k = rnd();
    if (k < 0.35) blades(b.at(x, 0, 0.2), 7, between(rnd, 1, 2.2), rnd);
    else if (k < 0.7) palm(b.at(x, 0, 0.1), 6, between(rnd, 1.6, 3), rnd, -0.04);
    else crawl(b.at(x, 0, -0.3, -Math.PI / 2 + between(rnd, -0.6, 0.6)), between(rnd, 3, 6), between(rnd, 0.2, 0.34), rnd, 2);
  }
}

/** Concrete with buttresses. */
function retaining(b: Brush, x0: number, x1: number, h: number, rnd: Rnd, value = -0.18): void {
  const l = x1 - x0;
  b.at((x0 + x1) / 2, 0, 0).draw((pen) => {
    plating(pen, l, h - 0.6, Array(9).fill(2.2), conc(rnd), rnd, 4.6, 5);
    pen.ink('main', 0);
    pen.box(l, 0.6, 3, 0, h - 0.6, -1.38, { bevel: 0.08, skip: 'y' });
    pen.ink('main', value);
    const n = Math.max(1, Math.round(l / 8));
    for (let i = 0; i <= n; i++) pen.box(0.9, h - 0.6, 0.14, -l / 2 + 0.45 + ((l - 0.9) * i) / n, 0, 0.04, { skip: 'zyY' });
  });
}

/** A root as thick as a bus pouring down the wall and spreading along its foot. */
function cascade(b: Brush, x: number, top: number, r: number, rnd: Rnd): void {
  const lean = between(rnd, -3, 3);
  limb(b, curve([[x - lean, top + 2, -r * 2.6], [x - lean * 0.6, top, -r * 0.95], [x, top * 0.55, -r * 0.86], [x + lean * 0.4, top * 0.2, -r * 0.8], [x + lean * 1.4, -0.8, -r * 0.55]], 10), (t) => r * (1 - 0.25 * t), { seg: 7, front: true, lumps: 0.16, value: 0.02 });
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1, y = top * between(rnd, 0.25, 0.8), far = s * between(rnd, 2, 5.5), q = r * between(rnd, 0.3, 0.5);
    limb(b, curve([[x, y, -r * 0.4], [x + far * 0.35, y * 0.72, -q * 0.7], [x + far * 0.75, y * 0.25, -q * 0.75], [x + far, -0.4, -q * 0.6]], 6), taper(q, q * 0.4), { seg: 5, front: true, value: between(rnd, -0.08, 0.08) });
  }
}

/** Side 1: a main twice as tall as a titan, lying along the wall. */
function* mainline(b: Brush, l: number, rnd: Rnd): Generator<void> {
  const low = 4.2, r = 4.6, L = l + 16;
  retaining(b, -L / 2, L / 2, low, rnd);
  const lying = b.along(-L / 2, low + r - 0.5, -r - 0.05), s = section(r, r, 24, 2.3), n = Math.round(L / 9), each = L / n;
  for (let i = 0; i < n; i++) {
    shell(lying, s, [[0, i * each], [0, (i + 1) * each]], { cell: tanks(rnd), tu: 5, value: i % 3 ? 0.02 : -0.05 });
    hoop(lying, s, i * each - 0.4, 0.8, 0.28, -0.24);
    hoop(lying, s, i * each + 0.6, 0.14, 0.1, -0.36);
  }
  b.draw((pen) => {
    pen.ink('main', -0.36);
    for (let i = 0; i <= n; i++) pen.box(1.2, 3, 2 * r, -L / 2 + i * each, low - 0.5, -r - 0.2, { skip: 'yY' });
    // Rail along its crown
    for (const z of [-r - 1.2, -r + 1.2]) pen.one(() => { for (const y of [0.5, 1.1]) pen.box(L, 0.08, 0.08, 0, low + 2 * r - 0.5 + y, z, {}); for (let x = -L / 2; x < L / 2; x += 3.6) pen.box(0.08, 1.2, 0.08, x, low + 2 * r - 0.6, z, { skip: 'yY' }); });
  });
  for (let x = -l / 2 + between(rnd, 4, 9); x < l / 2 - 3; x += between(rnd, 15, 26)) cascade(b, x, low + r * 1.5, between(rnd, 1, 1.6), rnd);
  yield;
  // Leaves spill over the crown and out of the gap below it
  for (let x = -l / 2; x < l / 2; x += between(rnd, 3, 7)) {
    const s2 = between(rnd, 1.6, 3.4);
    clump(b.at(0, 0, 0.1), onWall(l / 2 + 4, 99), x, low + between(rnd, 0.2, 3.4), s2, s2 * 0.6, rnd, 1.8);
    if (rnd() < 0.7) puff(b.at(x, low + 2 * r - 0.8, -r + 0.5, rnd() * 6), between(rnd, 1.6, 3.6), between(rnd, 0.8, 1.6), 2.2, rnd, between(rnd, -0.2, 0.06));
  }
  yield;
  overgrow(b.at(0, 0, 0.1), onWall(l / 2, low), -l / 2, l / 2, low, 1.9, rnd, 0.6, 1.8);
  strands(b, -l / 2, l / 2, low + 1.4, 0.3, 4.4, rnd, 2.4);
  yield;
  verge(b, l, rnd);
}

/** Side 2: a forest giant has grown through a tank farm. */
function* mangrove(b: Brush, l: number, rnd: Rnd): Generator<void> {
  const h = 6.5;
  retaining(b, -l / 2 - 8, l / 2 + 8, h, rnd, -0.3);
  const heart = l * between(rnd, -0.12, 0.12);
  // Tanks half eaten by it
  for (const [x, r, high] of [[heart - l * 0.36, 7, 15], [heart + l * 0.33, 6, 19]] as const) {
    const t = b.at(x, 0, -r - 1), s = section(r, r, 24, 2.2);
    for (let i = 0; i < 4; i++) { shell(t, s, [[0, (i * high) / 4], [0, ((i + 1) * high) / 4]], { cell: tanks(rnd), tu: 7, value: 0.05 }); hoop(t, s, ((i + 1) * high) / 4 - 0.3, 0.35, 0.16, -0.26); }
    b.pen.ink('main', 0.05);
    cap(t, s, high);
    t.draw((pen) => { pen.ink('main', -0.4); pen.one(() => { for (let i = 0; i < 24; i += 2) { const p = s[i], q = s[i + 2]; for (const y of [0.55, 1.1]) pen.bar([p.x, high + y, p.z], [q.x, high + y, q.z], 0.09); pen.bar([p.x, high, p.z], [p.x, high + 1.1, p.z], 0.09); } }); });
    for (let i = 0; i < 6; i++) clump(b.at(x, 0, -0.7), onWall(r, 99), between(rnd, -0.6, 0.6) * r, between(rnd, h + 1, high), between(rnd, 1.6, 3), between(rnd, 1.2, 2), rnd, 1.7);
    limb(b, curve([[x + r * 1.1, h - 1, -1], [x + r * 0.7, high * 0.6, -0.5], [x - r * 0.1, high * 0.85, -0.5], [x - r, high * 0.98, -2.6]], 14), taper(1, 0.45), { seg: 9, value: 0.05 });
  }
  yield;
  // The giant itself: buttresses down to the wall
  giant(b.at(heart, 0, -11), 4.6, 34, 14, rnd, { crown: 17, roots: 9, seg: 14 });
  for (const k of [-1.6, -0.8, -0.2, 0.5, 1.1, 1.8]) {
    const x = heart + k * 8 + between(rnd, -1, 1), r = between(rnd, 1, 1.7);
    limb(b, curve([[heart + k * 2.2, 15, -9], [heart + k * 4.5, 10, -5.5], [x - k * 0.6, h + 0.6, -r * 1.1], [x, h * 0.5, -r * 0.8], [x + k * 1.3, -0.8, -r * 0.6]], 12), (t) => r * (1.1 - 0.35 * t), { seg: 8, lumps: 0.18, value: between(rnd, -0.06, 0.06) });
  }
  yield;
  for (let x = -l / 2 + 3; x < l / 2 - 2; x += between(rnd, 9, 16)) cascade(b, x, h + 0.4, between(rnd, 0.7, 1.2), rnd);
  for (let x = -l / 2 - 4; x < l / 2 + 4; x += between(rnd, 4, 8)) thicket(b.at(x, h - 0.6, between(rnd, -5, -2.6)), between(rnd, 3, 5), between(rnd, 2, 4), 2.6, rnd, 3, -0.1);
  yield;
  overgrow(b.at(0, 0, 0.08), onWall(l / 2, h), -l / 2, l / 2, h, 2.4, rnd, 0.8, 1.7);
  strands(b.at(heart, 0, 0), -14, 14, 31, -6, 15, rnd, 2, 3);
  yield;
  verge(b, l, rnd);
}

/** Side 3, behind you: the plant. A sealed gate as big as a titan, and columns over the wall. */
function* plant(b: Brush, l: number, rnd: Rnd): Generator<void> {
  const h = 8;
  retaining(b, -l / 2 - 3, l / 2 + 3, h, rnd, -0.26);
  const r = 5.4;
  b.at(0, r * 0.72, 0).draw((pen) => {
    const ring = (q: number, z: number): V3[] => Array.from({ length: 28 }, (_, k): V3 => [Math.cos((k / 28) * Math.PI * 2) * q, Math.max(-r * 0.72, Math.sin((k / 28) * Math.PI * 2) * q), z]);
    pen.ink('main', -0.02); pen.fan(ring(r, 0.05));
    pen.ink('main', -0.3); pen.fan(ring(r - 0.9, 0.065));
    pen.ink('main', -0.16);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39, y = Math.sin(a) * (r - 1); if (y > -r * 0.6) pen.bar([0, 0, 0.06], [Math.cos(a) * (r - 1), y, 0.06], 0.6, 0.1); }
    pen.ink('main', 0.02); pen.fan(ring(1.5, 0.14));
    pen.ink('main', -0.42); pen.fan(ring(0.8, 0.15));
    pen.ink('main', -0.4);
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2, y = Math.sin(a) * (r - 0.45); if (y > -r * 0.66) pen.box(0.34, 0.34, 0.12, Math.cos(a) * (r - 0.45), y - 0.17, 0.08, { skip: 'z' }); }
  });
  for (const s of [-1, 1]) cascade(b, s * between(rnd, 6.5, 8), h, between(rnd, 1, 1.4), rnd);
  yield;
  for (let i = 0; i < 6; i++) {
    const x = -l * 0.44 + (l * 0.88 * i) / 5 + between(rnd, -2, 2), q = between(rnd, 1.6, 3), high = between(rnd, 17, 34);
    tower(b.at(x, 0, -q - between(rnd, 1.2, 4)), q, high, rnd);
  }
  b.draw((pen) => { pen.ink('main', -0.14); for (const [y, z] of [[12, -2.4], [15.5, -3.6]]) pen.tube([[-l / 2, y, z], [l / 2, y, z]], 0.7, 9); });
  for (let x = -l / 2 + 4; x < l / 2 - 4; x += between(rnd, 5, 11)) if (Math.abs(x) > 8) wallRoots(b.at(0, 0, 0.03), x, h, 3, between(rnd, 0.4, 0.7), rnd, 0.26);
  yield;
  for (let x = -l / 2; x < l / 2; x += between(rnd, 6, 11)) thicket(b.at(x, h - 0.4, -1.9), between(rnd, 2.4, 4), between(rnd, 1.4, 2.6), 1.8, rnd, 3, -0.08);
  overgrow(b.at(0, 0, 0.08), onWall(l / 2, h), -l / 2, l / 2, h, 2.2, rnd, 0.75, 1.8);
  yield;
  verge(b, l, rnd, [-2, 2]);
}

/** Side 4: the wall with the exits. Kept calm round them. */
function* gatewall(b: Brush, l: number, gaps: readonly number[], rnd: Rnd): Generator<void> {
  const h = 8.5;
  retaining(b, -l / 2 - 3, l / 2 + 3, h, rnd, -0.24);
  b.draw((pen) => {
    // A pipe rack runs along the top; every exit is a mouth in the same main
    for (const [y, r, v] of [[h + 1.1, 1.1, -0.06], [h + 3, 0.7, -0.2]] as const) pen.tube([[-l / 2 - 3, y, -1.6], [l / 2 + 3, y, -1.6]], r, 12);
    pen.ink('main', -0.34);
    for (let x = -l / 2 + 2; x < l / 2; x += 7.5) { pen.box(0.5, 4.4, 0.5, x, h, -0.3, {}); pen.box(0.5, 0.4, 3, x, h + 4.2, -1.5, {}); }
  });
  for (let x = -l / 2 + 3; x < l / 2 - 2; x += between(rnd, 7, 12)) {
    if (clear(x, 2.5, gaps)) { if (rnd() < 0.55) cascade(b, x, h, between(rnd, 0.9, 1.4), rnd); else wallRoots(b.at(0, 0, 0.03), x, h, 3, between(rnd, 0.4, 0.7), rnd, 0.26); }
  }
  for (let x = -l / 2; x < l / 2; x += between(rnd, 2.4, 5)) {
    const s = between(rnd, 1.4, 2.6), near = !clear(x, s, gaps);
    clump(b.at(0, 0, 0.08), onWall(l / 2 + 2, h), x, h - s * 0.2, s, s * 0.6, rnd, near ? 1 : 2);
  }
  yield;
  for (let i = 0; i < 4; i++) { const q = between(rnd, 1.8, 3); tower(b.at(-l * 0.42 + (l * 0.84 * i) / 3 + between(rnd, -4, 4), 0, -q - between(rnd, 7, 14)), q, between(rnd, 20, 36), rnd); }
  giant(b.at(l * (rnd() < 0.5 ? -0.42 : 0.42), 0, -10), 2.6, 27, 9, rnd, { crown: 12 });
  yield;
  verge(b, l, rnd, gaps);
}

/** Fractionating tower with gangways; the shape this skyline is made of. */
function tower(b: Brush, r: number, h: number, rnd: Rnd, value = -0.08, rails = true): void {
  const pen = b.pen, bands = Math.max(3, Math.round(h / 6.5));
  b.draw(() => {
    pen.ink('main', value);
    pen.lathe([[r * 1.12, 0], [r, 1.4], [r, h * 0.62], [r * 0.78, h * 0.66], [r * 0.78, h - r * 0.6], [r * 0.45, h]], rails ? 14 : 9);
    pen.ink('main', value - 0.22);
    for (let i = 1; i < bands; i++) {
      const y = (h * i) / bands, q = y > h * 0.64 ? r * 0.78 : r;
      pen.lathe([[q * 1.02, y - 0.5], [q + 0.75, y], [q + 0.75, y + 0.22], ...(rails ? [[q, y + 0.22] as V2] : [])], rails ? 11 : 9, false);
      if (rails) pen.one(() => {
        // Flat strips facing out and in: nobody ever gets near enough to see they have no thickness
        for (const way of [1, -1]) pen.lathe(way > 0 ? [[q + 0.7, y + 1.14], [q + 0.7, y + 1.26]] : [[q + 0.69, y + 1.26], [q + 0.69, y + 1.14]], 11, false);
        for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, x = Math.sin(a) * (q + 0.7), z = Math.cos(a) * (q + 0.7); pen.tube([[x, y + 0.2, z], [x, y + 1.2, z]], 0.055, 3); }
      });
    }
    const a = rnd() * 6, c = Math.cos(a) * (r + 0.6), s = Math.sin(a) * (r + 0.6);
    pen.ink('main', value - 0.12);
    pen.tube([[c, 0, s], [c, h * 0.9, s], [c * 0.5, h + 1.4, s * 0.5], [0, h - 0.6, 0]], r * 0.17, 7);
  });
  if (rails && rnd() < 0.6) limb(b, Array.from({ length: 20 }, (_, i): V3 => { const t = i / 19, q = t * 7; return [Math.cos(q) * r * 1.1, t * h * 0.6, Math.sin(q) * r * 1.1]; }), taper(r * 0.26, r * 0.1), { seg: 6 });
}

/** Ball tank on legs. */
function sphere(b: Brush, r: number, value: number): void {
  b.draw((pen) => {
    pen.ink('main', value);
    pen.at(0, r * 1.45, 0, () => pen.lathe(Array.from({ length: 8 }, (_, i): V2 => [Math.max(0.02, Math.sin((i / 7) * Math.PI) * r), -Math.cos((i / 7) * Math.PI) * r]), 13, false));
    pen.ink('main', value - 0.2);
    pen.lathe([[r * 1.04, r * 1.4], [r * 1.04, r * 1.55]], 16);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pen.bar([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.9, r * 1.5, Math.sin(a) * r * 0.9], r * 0.1); }
  });
}

/** Treetops to the horizon: a ridge whose edge is leaves. */
function ridge(pen: Pen, radius: number, height: number, value: number, rnd: Rnd): void {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd() * 0.4) / n) * Math.PI * 2, w = (radius * Math.PI * 2.7) / n;
    pen.ink('main', value + between(rnd, -0.04, 0.04));
    pen.at(-Math.sin(a) * radius, 0, -Math.cos(a) * radius, () => {
      const top: V2[] = [[w / 2, -3], [-w / 2, -3]], crowns = 7, lift = between(rnd, 0.55, 1);
      for (let k = 0; k < crowns; k++) {
        const x = -w / 2 + (w * (k + 0.5)) / crowns, r = (w / crowns) * 0.62, y = height * lift * (0.55 + 0.45 * Math.sin((k / (crowns - 1)) * Math.PI)) * between(rnd, 0.8, 1.15);
        for (let j = 0; j <= 10; j++) { const t = Math.PI * (1 - j / 10), tip = (j % 2 ? 1.07 : 0.96) + between(rnd, -0.03, 0.03); top.push([x + Math.cos(t) * r * tip, y + Math.sin(t) * r * 0.62 * tip]); }
      }
      pen.shape(top);
    }, a);
  }
}

/** Hands a finished side over in stretches of about 30 m, whole parts at a time, so the ones out of sight and out of the shadow are skipped. */
function deal(side: Pen, axis: 0 | 2, long: number, piece: (i: number) => Pen): void {
  const n = Math.max(1, Math.round(long / 30));
  for (const [surface, b] of side.buckets) {
    const sum = new Map<number, [number, number]>();
    b.part.forEach((part, i) => { const s = sum.get(part) ?? [0, 0]; s[0] += b.p[i * 3 + axis]; s[1]++; sum.set(part, s); });
    const moved = new Map<number, number>(), of = (part: number): number => { const [total, count] = sum.get(part); return Math.max(0, Math.min(n - 1, Math.floor((total / count / long + 0.5) * n))); };
    for (const i of b.index) {
      const to = piece(of(b.part[i])).ink(surface).buckets.get(surface);
      if (!moved.has(i)) {
        moved.set(i, to.part.length);
        to.p.push(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]);
        to.n.push(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]);
        to.uv.push(b.uv[i * 2], b.uv[i * 2 + 1]);
        to.part.push(b.part[i]);
      }
      to.index.push(moved.get(i));
    }
  }
}

export function* backdrop({ size, doors, rnd, near, far }: BackdropContext): Generator<void> {
  const hx = size.x / 2, hz = size.z / 2;
  const edges = [
    { x: 0, z: -hz, yaw: 0, l: size.x }, { x: 0, z: hz, yaw: Math.PI, l: size.x },
    { x: -hx, z: 0, yaw: Math.PI / 2, l: size.z }, { x: hx, z: 0, yaw: -Math.PI / 2, l: size.z },
  ];
  // Exits decide which side is which: the plant faces them, the pipe and the tree flank them.
  const along = (e: (typeof edges)[number]) => doors.map((d) => { const dx = d.at.x - e.x, dz = d.at.z - e.z; return { out: dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw), x: dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw) }; }).filter((p) => p.out < 4).map((p) => p.x);
  const exit = Math.max(0, edges.findIndex((e) => along(e).length > 1)), flanks = exit < 2 ? [2, 3] : [0, 1];
  const sides: [string, number, (b: Brush, l: number) => Generator<void>][] = [
    ['gate', exit, (b, l) => gatewall(b, l, along(edges[exit]), rnd)],
    ['plant', exit ^ 1, (b, l) => plant(b, l, rnd)],
    ['main', flanks[0], (b, l) => mainline(b, l, rnd)],
    ['tree', flanks[1], (b, l) => mangrove(b, l, rnd)],
  ];
  for (const [name, i, build] of sides) {
    const { x, z, yaw, l } = edges[i], pen = new Pen(far.atlas);
    yield* build(new Brush(pen).at(x, 0, z, yaw), l);
    yield;
    deal(pen, i < 2 ? 0 : 2, l, (k) => near(`${name} ${k}`));
    yield;
  }

  // The ground goes on outside, in a frame, because the pools inside lie below it
  far.ink('ground', -0.3);
  const o = 330, y = -0.2;
  for (const [x0, x1, z0, z1] of [[-o, o, -o, -hz], [-o, o, hz, o], [-o, -hx, -hz, hz], [hx, o, -hz, hz]]) far.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);

  const all = new Brush(far), ring = (a: number, r: number) => all.at(Math.sin(a) * r, 0, Math.cos(a) * r, a + rnd() * 3), clearOf = Math.hypot(hx, hz);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.2, r = clearOf + between(rnd, 4, 34), k = i % 4;
    if (k === 0) giant(ring(a, r + 6), between(rnd, 2.4, 3.6), between(rnd, 30, 44), 11, rnd, { crown: between(rnd, 14, 20), roots: 5, seg: 8, value: -0.12 });
    else if (k === 2) sphere(ring(a, r), between(rnd, 5, 8), -0.1);
    else { const q = between(rnd, 2, 3.6); tower(ring(a, r), q, between(rnd, 26, 50), rnd, -0.16, false); tower(ring(a + 0.07, r + 5), q * 0.7, between(rnd, 18, 34), rnd, -0.1, false); if (k === 3) treefern(ring(a - 0.08, r - 3), between(rnd, 13, 20), between(rnd, 7, 10), rnd, -0.2); }
    yield;
  }
  // Chimneys, thin and very tall, so every arena has a direction
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + rnd();
    ring(a, clearOf + 50).draw((pen) => {
      pen.ink('main', -0.1);
      pen.lathe([[4, 0], [2.6, 30], [2.1, 68]], 12);
      pen.ink('main', -0.4);
      for (const h of [44, 52, 60, 66]) pen.lathe([[2.75 - h * 0.004, h], [2.7 - h * 0.004, h + 1.6]], 12);
    });
  }
  yield;
  ridge(far, clearOf + 38, 11, -0.24, rnd);
  ridge(far, clearOf + 85, 22, -0.06, rnd);
  ridge(far, clearOf + 140, 34, 0.1, rnd);
}

// ---------- exits ----------

/** Doorway, and the radius and middle of the pipe mouth it is set into. */
const OPEN = 3.4, TALL = 3.8, MOUTH = 3, MID = 1.75;
export const DOOR_TRAVEL = 1.45;
const round = (r: number, a: number): V2 => [Math.cos(a) * r, Math.max(0, MID + Math.sin(a) * r)];

/** A blanked-off main, with a door cut in the blank. The player comes from -z. */
export const doorFrame: Prop = (pen, { rnd }) => {
  const half = OPEN / 2, brush = new Brush(pen), face = brush.at(0, 0, 0, Math.PI);
  pen.ink('main', -0.5);
  pen.quad([half + 0.2, 0, 0.42], [-half - 0.2, 0, 0.42], [-half - 0.2, TALL + 0.2, 0.42], [half + 0.2, TALL + 0.2, 0.42]);
  // Barrel of the pipe back to the wall, and its heavy flange
  const n = 26, start = -0.62, arc = Array.from({ length: n + 1 }, (_, i) => start + ((Math.PI - start * 2) * i) / n);
  const rim = (r: number, z: number) => arc.map((a) => { const [x, y] = round(r, a); return { p: [x, y, z] as V3, n: [Math.cos(a), Math.sin(a), 0] as V3 }; });
  face.skin([rim(MOUTH + 0.3, 0.2), rim(MOUTH + 0.3, -1.1)].reverse(), { value: -0.16 });
  face.skin([rim(MOUTH + 0.75, 0.2), rim(MOUTH + 0.75, 0.62)].reverse().reverse(), { value: -0.1 });
  const plate = (r0: number, r1: number, z: number, value: number) => face.draw((p) => {
    p.ink('main', value);
    p.one(() => { for (let i = 0; i < n; i++) { const [a, b, c, d] = [round(r0, arc[i]), round(r1, arc[i]), round(r1, arc[i + 1]), round(r0, arc[i + 1])]; p.quad([a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z], [d[0], d[1], z]); } });
  });
  plate(MOUTH - 0.02, MOUTH + 0.75, 0.62, 0.02);
  face.draw((p) => {
    p.ink('main', -0.42);
    for (let i = 1; i < 14; i++) { const [x, y] = round(MOUTH + 0.38, start + ((Math.PI - start * 2) * i) / 14); if (y > 0.3) p.box(0.26, 0.26, 0.14, x, y - 0.13, 0.67, { skip: 'z' }); }
    // The blank: everything inside the ring that is not the doorway
    p.ink('main', -0.24);
    p.one(() => {
      for (const s of [-1, 1]) {
        const side: V2[] = [[s * half, 0], ...Array.from({ length: 9 }, (_, i): V2 => { const [x, y] = round(MOUTH, start + (i / 8) * (Math.asin((TALL - MID) / MOUTH) - start)); return [s * x, y]; }), [s * half, TALL]];
        p.shape(side, 0.34);
      }
      const from = Math.asin((TALL - MID) / MOUTH);
      p.shape([...Array.from({ length: 9 }, (_, i) => round(MOUTH, from + ((Math.PI - from * 2) * i) / 8))], 0.34);
    });
    p.ink('main', -0.02);
    for (const s of [-1, 1]) p.box(0.28, TALL, 0.5, s * (half + 0.14), 0, 0.2, { skip: 'yzY' });
    p.box(OPEN + 0.56, 0.28, 0.5, 0, TALL, 0.2, { skip: 'z' });
    p.ink('main', 0);
    for (const s of [-1, 1]) p.quad([s * 2.45 - 0.32, 1.7, 0.36], [s * 2.45 + 0.32, 1.7, 0.36], [s * 2.45 + 0.32, 2.6, 0.36], [s * 2.45 - 0.32, 2.6, 0.36], p.atlas.cell('stripes'));
  });
  // Overgrown on top, clear below
  for (const a of [0.75, 1.15, 1.6, 2.1, 2.5]) { const [x, y] = round(MOUTH + 0.6, a); clump(face.at(0, 0, 0.62), onWall(9, 99), x, y + 0.25, between(rnd, 0.7, 1.1), 0.5, rnd, 1.1); }
  for (const s of [-1, 1]) {
    limb(face, curve([[s * 1.2, MID + MOUTH + 0.9, -0.2], [s * 2.6, MID + MOUTH * 0.85, 0.75], [s * 3.7, 2, 0.6], [s * 3.8, 0.4, 0.8], [s * 4.6, -0.2, 1.4]], 14), taper(0.34, 0.16), { seg: 8 });
    blades(face.at(s * 3.7, 0, 0.9), 8, 1.3, rnd);
  }
};

/** Lit tube round the mouth: dark glass while shut. */
export const doorSign: Prop = (pen) => {
  pen.ink('lamp');
  pen.at(0, 0, 0, () => pen.one(() => {
    const n = 18, from = -0.2, to = Math.PI + 0.2;
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, [p, q, r, s] = [round(MOUTH - 0.28, a), round(MOUTH - 0.06, a), round(MOUTH - 0.06, b), round(MOUTH - 0.28, b)];
      pen.quad([p[0], p[1], 0.42], [q[0], q[1], 0.42], [r[0], r[1], 0.42], [s[0], s[1], 0.42]);
    }
  }), Math.PI);
};

/** Sun behind the leaves, falling out through the doorway in one ragged stroke. */
export const doorLight: Prop = (pen, { rnd }) => {
  const half = OPEN / 2, wide = (z: number) => half * (0.95 + z * 0.12), n = 13;
  pen.ink('lamp');
  pen.quad([half, 0, 0.4], [-half, 0, 0.4], [-half, TALL, 0.4], [half, TALL, 0.4]);
  pen.at(0, 0.03, 0, () => pen.one(() => {
    pen.shape([[-wide(0.4), 0.4], [wide(0.4), 0.4], [wide(2.2), 2.2], [-wide(2.2), 2.2]]);
    for (let i = 0; i < n; i++) {
      const far = 2.8 + rnd() * 1.2 + (i % 3 ? 0 : 0.7), x = (k: number, z: number) => ((k / n) * 2 - 1) * wide(z);
      pen.shape([[x(i, 2.2), 2.2], [x(i + 1, 2.2), 2.2], [x(i + 0.9, far), far], [x(i + 0.5, far + 0.15), far + 0.15], [x(i + 0.05, far - 0.25), far - 0.25]]);
    }
  }), 0, -Math.PI / 2);
};

/** Half a bulkhead door with a wheel split down the middle. */
export const doorLeaf: Prop = (pen) => {
  pen.ink('main', 0.04);
  pen.box(half2, TALL, 0.18, half2 / 2, 0, 0, { skip: 'yY' });
  pen.ink('main', -0.24);
  for (const y of [0.12, TALL - 0.4]) pen.box(half2 - 0.05, 0.28, 0.3, half2 / 2, y, 0, {});
  pen.box(0.12, TALL, 0.28, 0.06, 0, 0, { skip: 'yY' });
  pen.box(half2 - 0.2, 0.55, 0.24, half2 / 2, 0.75, 0, { skip: 'yYxX', cell: pen.atlas.cell('hazard') });
  for (const z of [-0.14, 0.14]) pen.at(0, TALL * 0.58, z, () => {
    const at = (i: number, r: number): V3 => [Math.sin((i / 8) * Math.PI) * r + 0.02, Math.cos((i / 8) * Math.PI) * r, 0];
    pen.ink('accent', 0.2);
    pen.one(() => { for (let i = 0; i < 8; i++) pen.bar(at(i, 0.72), at(i + 1, 0.72), 0.12); for (const i of [1, 4, 7]) pen.bar([0.02, 0, 0], at(i, 0.72), 0.09); });
  });
};
const half2 = OPEN / 2;
