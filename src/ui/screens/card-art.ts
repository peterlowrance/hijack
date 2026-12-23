// The picture on a card that has no photograph of its own: what sets the upgrade off, printed in the
// inks of its element, with the lightning, flames or ice drawn over it. Everything is made once.
import type { Element } from '../../game/core/vocab';
import { Rng } from '../../game/random';
import type { Card } from '../../game/run/offers';
import { art } from '../art';
import { CORAL, PAPER, RIP } from '../look';

const W = 480, H = 282;
type P = readonly [number, number];
/** From the shadows to the light, the way the grey plates are printed. */
type Inks = readonly [string, string, string, string];
const INKS: Record<Element | 'glue' | 'gamble', Inks> = {
  shock: ['#0d0a22', '#3b2f9b', '#ffe21f', '#fff9d0'], fire: ['#16070f', '#a3201c', '#ff7a1a', '#ffe3a1'],
  frost: ['#071022', '#14629c', '#3fe6ff', '#f2ffff'], magnet: ['#0f0826', '#4a24a8', '#a56dff', '#f1e4ff'],
  overdrive: ['#12101f', '#6b6584', '#d9d5e4', '#ffffff'],
  glue: ['#071a1e', '#0f6b5c', '#5fe0a4', PAPER], gamble: ['#1c0714', '#8d1d45', '#ff5147', PAPER],
};
const INK = '#0d0a1c';

/** Where things happen in a picture. */
interface Spots {
  /** What it comes out of, and who it reaches. */
  from: P; to: readonly P[];
  /** Where stars go round, if not there. */
  head?: P;
  /** Where flames and ice grow: x, y, which way in degrees (-90 is up), how long. */
  grow: readonly (readonly [number, number, number, number])[];
}
const PLATES = {
  gun: { from: [222, 62], to: [[92, 104], [150, 122], [20, 40]], grow: [[222, 64, 192, 130], [70, 150, -95, 44], [150, 146, -90, 34]] },
  cannon: { from: [98, 92], to: [[16, 40], [30, 180], [190, 24]], grow: [[112, 96, 192, 130]] },
  steal: { from: [212, 46], to: [[40, 250], [440, 250], [216, 120]], grow: [[20, 290, -80, 130], [120, 296, -88, 80], [360, 296, -92, 84], [462, 290, -100, 140]] },
  titan: { from: [86, 186], head: [288, 48], to: [[20, 40], [200, 262], [10, 250]], grow: [[40, 150, 215, 70], [84, 128, -92, 100], [36, 216, 150, 70], [90, 246, 95, 60], [140, 226, 40, 70]] },
  stomp: { from: [150, 218], to: [[20, 150], [300, 250], [452, 170]], grow: [[52, 262, -112, 110], [130, 276, -98, 90], [236, 276, -80, 90], [330, 266, -68, 120], [430, 280, -74, 90]] },
  eject: { from: [206, 118], to: [[80, 28], [336, 60], [282, 250]], grow: [[132, 70, 205, 80], [206, 34, -92, 60], [280, 76, -28, 90], [206, 290, -92, 80], [290, 290, -80, 90]] },
  grapple: { from: [246, 70], to: [[60, 50], [384, 90], [90, 220]], grow: [[80, 270, -100, 110], [150, 40, 215, 90], [320, 80, -40, 110], [250, 40, -90, 60]] },
  air: { from: [236, 104], to: [[150, 220], [320, 220], [236, 170]], grow: [[176, 250, -100, 90], [236, 262, -90, 120], [300, 250, -80, 90]] },
  hands: { from: [240, 110], to: [[120, 176], [360, 176], [240, 60]], grow: [[118, 200, -100, 120], [364, 200, -80, 120]] },
  cockpit: { from: [250, 152], to: [[150, 90], [170, 224], [330, 60]], grow: [[160, 292, -98, 100], [236, 294, -90, 130], [310, 292, -82, 100]] },
  soldier: { from: [352, 66], to: [[196, 116], [300, 226], [456, 190]], grow: [[110, 296, -100, 130], [186, 300, -90, 110], [262, 296, -80, 150], [352, 296, -76, 80]] },
  crowd: { from: [220, 120], to: [[70, 160], [262, 190], [420, 200]], grow: [[50, 296, -96, 120], [140, 296, -88, 90], [252, 296, -92, 130], [400, 296, -86, 140]] },
  move: { from: [176, 150], to: [[52, 112], [44, 232], [140, 246]], grow: [[20, 292, -112, 140], [84, 292, -112, 112], [146, 290, -114, 84]] },
  wall: { from: [262, 220], to: [[120, 60], [430, 120], [330, 30]], grow: [[210, 296, -100, 80], [280, 298, -88, 130], [370, 296, -80, 110]] },
} satisfies Record<string, Spots>;
type Plate = keyof typeof PLATES;
/** The hatch in the plate `steal`. */
const HATCH: readonly P[] = [[124, 14], [292, 12], [356, 78], [282, 52], [126, 50]];
type Effect = Element | 'acid' | 'heal' | 'blast' | 'stun';

interface Scene { plate: Plate; inks: keyof typeof INKS; effects: readonly Effect[]; second?: Element }

/** A boon shows its action, then its element. This is what the others show: where it happens, then what comes of it. */
const SCENES: Record<string, readonly [Plate, ...Effect[]]> = {
  // Two boons that begin with the grapple.
  'steal.frost': ['grapple', 'frost'], 'steal.magnet': ['grapple', 'magnet'],
  'fire.frost': ['soldier', 'fire', 'frost'], 'fire.magnet': ['crowd', 'fire', 'magnet'], 'fire.overdrive': ['move', 'fire', 'overdrive'], 'fire.shock': ['soldier', 'fire', 'shock'],
  'frost.magnet': ['crowd', 'frost', 'magnet'], 'frost.overdrive': ['hands', 'frost', 'overdrive'], 'frost.shock': ['soldier', 'frost', 'shock'],
  'magnet.overdrive': ['cannon', 'magnet', 'overdrive'], 'magnet.shock': ['crowd', 'magnet', 'shock'], 'overdrive.shock': ['move', 'overdrive', 'shock'],
  'acid-bath': ['soldier', 'acid'], 'air-mail': ['air', 'blast'], avalanche: ['crowd', 'frost'], 'bigger-battery': ['move', 'heal'], bulldozer: ['move', 'blast'],
  campfire: ['hands', 'fire', 'heal'], chisel: ['gun', 'acid'], 'cold-feet': ['move', 'frost'], 'cold-goodbye': ['cannon', 'frost'], 'cold-reception': ['soldier', 'frost'],
  'crowd-crush': ['crowd', 'magnet', 'blast'], curling: ['wall', 'frost'], 'curtain-call': ['soldier', 'blast'], 'do-not-disturb': ['cockpit', 'overdrive'],
  'dog-pile': ['crowd', 'magnet'], dominoes: ['crowd', 'shock'], 'electric-fence': ['hands', 'shock'], flashpoint: ['soldier', 'fire', 'blast'], 'grim-reacher': ['soldier', 'heal'],
  headache: ['grapple', 'stun'], 'jump-start': ['move', 'shock'], leftovers: ['cannon', 'fire'], 'panic-button': ['hands', 'blast', 'heal'], pinata: ['eject', 'fire'],
  popsicle: ['soldier', 'frost', 'heal'], 'rain-check': ['air'], 'road-runner': ['move', 'overdrive'], 'rush-job': ['gun', 'overdrive'], 'scrap-plating': ['stomp'],
  'shock-absorbers': ['wall', 'shock'], 'siren-song': ['cockpit', 'magnet'], 'speed-loader': ['cannon', 'overdrive'], 'swan-song': ['titan', 'blast'], tailwind: ['wall', 'overdrive'],
  'thrown-magazine': ['gun', 'blast'], 'tin-opener': ['air', 'acid'], 'trickle-charge': ['hands', 'heal'], 'warm-up-act': ['titan', 'stun'], 'winning-streak': ['titan', 'overdrive'],
  'all-or-nothing': ['air', 'overdrive'], 'big-red-button': ['eject', 'blast'], 'cold-blooded': ['soldier', 'frost'], 'death-rattle': ['cockpit', 'fire'], 'glass-hull': ['cockpit', 'blast'],
  'hair-trigger': ['gun', 'overdrive'], 'last-word': ['cannon', 'blast'], pyromaniac: ['soldier', 'fire'], slingshot: ['grapple'], 'thin-skin': ['move', 'overdrive'],
};

type Printed = Pick<Card, 'id' | 'kind' | 'elements' | 'action'>;
export const sceneOf = (c: Printed): Scene => {
  const [plate, ...effects] = SCENES[c.id] ?? [c.action, ...c.elements];
  const [first, second] = c.elements;
  return { plate, effects, inks: first ?? (c.kind === 'gamble' ? 'gamble' : 'glue'), second };
};

// ---------- printing ----------

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Every grey to one of four inks, with a soft edge just wide enough to keep the lines smooth. */
function table(inks: Inks): Uint32Array {
  const c = inks.map(rgb), out = new Uint32Array(256);
  for (let v = 0; v < 256; v++) {
    const step = v < 85 ? 0 : v < 170 ? 1 : 2, t = Math.min(1, Math.max(0, (v - step * 85 - 28) / 28));
    const [r, g, b] = [0, 1, 2].map((k) => Math.round(c[step][k] + (c[step + 1][k] - c[step][k]) * t));
    out[v] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return out;
}

const greys = new Map<Plate, Promise<Uint8Array>>();
/** The greys of a plate, read once. */
function grey(plate: Plate): Promise<Uint8Array> {
  let p = greys.get(plate);
  if (!p) greys.set(plate, p = (async () => {
    const img = new Image();
    img.src = art(`plate-${plate}`);
    await img.decode();
    const g = sheet().getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, W, H);
    const { data } = g.getImageData(0, 0, W, H), out = new Uint8Array(W * H);
    for (let i = 0; i < out.length; i++) out[i] = data[i * 4];
    return out;
  })());
  return p;
}
const sheet = (): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width: W, height: H, className: 'card-art' });

// ---------- drawing ----------

type G = CanvasRenderingContext2D;
const shape = (points: readonly P[]): Path2D => {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};
/** A flat colour in a thick line, with the second plate showing where it was laid a little off. */
function ink(g: G, path: Path2D, fill: string, plate?: string, line = 7): void {
  if (plate) { g.save(); g.translate(5, 5); g.fillStyle = plate; g.fill(path); g.restore(); }
  g.lineWidth = line; g.strokeStyle = INK; g.stroke(path);
  g.fillStyle = fill; g.fill(path);
}
const between = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A zigzag that is thick where it starts and ends in a point. */
function bolt(a: P, b: P, rng: Rng, wide: number): Path2D {
  const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy), nx = -dy / long, ny = dx / long, n = Math.max(3, Math.round(long / 34));
  const left: P[] = [], right: P[] = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = between(a, b, i / n), off = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * rng.range(8, 15), w = wide * (1 - (i / n) * 0.85) * 0.5;
    left.push([x + nx * (off + w), y + ny * (off + w)]); right.unshift([x + nx * (off - w), y + ny * (off - w)]);
  }
  return shape([...left, ...right]);
}
function star([x, y]: P, r: number, points: number, rng: Rng, inner = 0.45): Path2D {
  return shape(Array.from({ length: points * 2 }, (_, i): P => {
    const a = (i / points) * Math.PI - Math.PI / 2, d = i % 2 ? r * inner : r * rng.range(0.75, 1.1);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  }));
}
/** Draws something that grows along +x at a place, turned the way it grows. */
function growing(g: G, [x, y, degrees]: readonly number[], draw: () => void): void {
  g.save(); g.translate(x, y); g.rotate((degrees * Math.PI) / 180); draw(); g.restore();
}
/** Tongues of flame side by side, the long ones in the middle, and what flies off them. */
function flames(g: G, size: number, rng: Rng): void {
  const tongues = [-0.62, -0.3, 0.02, 0.33, 0.62].map((k) => ({ y: k * size * 0.62, long: size * (1.1 - Math.abs(k) * 0.8) * rng.range(0.75, 1.15), bend: rng.range(-0.2, 0.2) * size }));
  const layer = (scale: number, w: number): Path2D => {
    const p = new Path2D();
    for (const { y, long, bend } of tongues) {
      const l = long * scale, b = size * w;
      p.moveTo(-size * 0.1, y * 0.4 - b);
      p.bezierCurveTo(l * 0.35, y - b * 1.5, l * 0.5, y - b * 0.1 + bend * 0.3, l, y + bend);
      p.bezierCurveTo(l * 0.62, y + b * 0.4 + bend * 0.5, l * 0.4, y + b * 1.6, -size * 0.1, y * 0.4 + b);
    }
    return p;
  };
  ink(g, layer(1, 0.17), '#e8321a', undefined, 8);
  g.fillStyle = '#ffc21e'; g.fill(layer(0.7, 0.13));
  g.fillStyle = '#fff1c4'; g.fill(layer(0.4, 0.09));
  for (let i = 0; i < 3; i++) { const x = size * rng.range(0.9, 1.35), y = size * rng.range(-0.5, 0.5), r = size * 0.06; ink(g, shape([[x - r, y], [x, y - r * 0.6], [x + r * 1.8, y], [x, y + r * 0.6]]), '#ffc21e', undefined, 4); }
}
/** Spikes of ice, each with a lit and a dark side. The long ones stand in front. */
function ice(g: G, size: number, rng: Rng): void {
  for (const k of [-1, 0.9, -0.55, 0.5, 0.05]) {
    const a = k * 0.72 + rng.range(-0.1, 0.1), long = size * (1.15 - Math.abs(k) * 0.45) * rng.range(0.85, 1.12), w = size * 0.13, c = Math.cos(a), s = Math.sin(a), base = k * size * 0.24;
    const q = (along: number, side: number): P => [c * along - s * side, base + s * along + c * side], tip = q(long, 0);
    ink(g, shape([q(-8, -w * 0.8), q(long * 0.7, -w), tip, q(long * 0.58, w), q(-8, w * 0.8)]), '#f2ffff', undefined, 6);
    g.fillStyle = '#2f9fdc'; g.fill(shape([q(-8, w * 0.1), q(long * 0.66, w * 0.1), tip, q(long * 0.58, w), q(-8, w * 0.8)]));
  }
}
/** A pilot in full stride, 14 across and 13 high: the outline, then where the light catches the back of him. */
const flat = (n: readonly number[]): P[] => Array.from({ length: n.length / 2 }, (_, i): P => [n[i * 2] / 100 - 7, n[i * 2 + 1] / 100 - 7]);
const RUNNER = [
  905, 180, 905, 120, 940, 75, 1000, 58, 1060, 75, 1100, 120, 1122, 205, 1085, 215, 1085, 245, 1070, 265, 1060, 315, 1035, 318, 1010, 290, 1020, 345, 1120, 350, 1200, 335, 1255, 365, 1262, 430, 1240, 480,
  1190, 505, 1110, 560, 1040, 565, 990, 540, 975, 590, 945, 615, 900, 625, 940, 680, 900, 695, 990, 780, 1060, 850, 1100, 920, 1085, 1000, 1095, 1060, 1080, 1130, 1085, 1195, 1120, 1220, 1190, 1212, 1240, 1250,
  1258, 1290, 1250, 1335, 1100, 1335, 1015, 1330, 1012, 1245, 1000, 1170, 955, 1120, 940, 1030, 945, 950, 930, 940, 860, 905, 830, 980, 800, 1060, 770, 1140, 700, 1170, 600, 1160, 500, 1155, 490, 1130, 370, 1118,
  270, 1155, 210, 1250, 180, 1272, 115, 1260, 120, 1190, 150, 1100, 185, 1085, 215, 1040, 195, 1010, 230, 955, 260, 955, 350, 995, 490, 995, 500, 965, 640, 975, 655, 960, 650, 870, 660, 800, 650, 765, 600, 730,
  610, 690, 650, 655, 580, 635, 580, 600, 600, 535, 650, 510, 670, 480, 660, 420, 660, 370, 700, 300, 800, 200, 880, 190,
];
const LIT = [
  [660, 380, 690, 310, 800, 205, 860, 200, 790, 270, 740, 380], [585, 625, 610, 540, 660, 515, 690, 540, 640, 600], [200, 1030, 240, 960, 270, 960, 215, 1110, 160, 1250, 115, 1255, 125, 1180, 155, 1100],
  [655, 965, 655, 860, 685, 800, 685, 940, 705, 1000], [905, 170, 910, 115, 960, 72, 1010, 62, 950, 100, 940, 160], [905, 700, 990, 780, 1090, 900, 1050, 875, 960, 790], [945, 950, 972, 950, 975, 1080, 1000, 1110, 960, 1125, 942, 1040],
  [1020, 350, 1080, 440, 1110, 500, 1085, 420, 1100, 375],
];
function runner(g: G, [x, y]: P, size: number, turn: number, body: string, light?: string): void {
  g.save();
  g.translate(x, y); g.rotate(turn); g.scale(size, size);
  const p = shape(flat(RUNNER));
  if (light) { g.lineWidth = 7 / size; g.strokeStyle = light; g.stroke(p); }
  g.fillStyle = body; g.fill(p);
  if (light) { g.fillStyle = light; for (const l of LIT) g.fill(shape(flat(l))); }
  g.restore();
}

/** The one scene there is no plate for: a dash across open ground, with where he was a moment ago behind him. */
function dash(g: G, [dark, low, mid, light]: Inks): void {
  g.fillStyle = mid; g.fillRect(0, 0, W, H);
  g.fillStyle = low;
  for (let y = 0; y < 11; y++) for (let x = 0; x < 50; x++) { g.beginPath(); g.arc(x * 10 + (y % 2) * 5, y * 9, 5.4 - y * 0.5, 0, 7); g.fill(); }
  g.fill(shape([[0, 168], [70, 150], [76, 120], [112, 118], [118, 146], [300, 138], [306, 96], [350, 92], [354, 134], [480, 128], [480, 282], [0, 282]]));
  g.fillStyle = mid; g.fill(shape([[0, 222], [480, 200], [480, 282], [0, 282]]));
  g.fillStyle = light;
  for (const [y, x, long] of [[232, 250, 230], [246, 40, 260], [262, 200, 280], [274, 0, 170]]) g.fill(shape([[x, y], [x + long, y - 3], [x + long, y + 3]]));
  g.fillStyle = dark; g.fill(shape([[250, 262], [420, 250], [450, 262], [330, 272]]));
}

const EFFECTS: Record<Effect, (g: G, s: Spots, rng: Rng) => void> = {
  shock(g, { from, to }, rng) {
    for (const t of to) {
      const end = between(from, t, 1.25), side = between(from, t, 0.5);
      ink(g, bolt(side, [side[0] + rng.range(-90, 90), side[1] + rng.range(-70, 60)], rng, 13), '#ffe21f', undefined, 5);
      ink(g, bolt(from, end, rng, 30), '#fffbe0', '#ffe21f');
    }
    ink(g, star(from, 38, 9, rng), '#fffbe0', '#ffe21f');
  },
  fire(g, { grow }, rng) { for (const at of grow) growing(g, at, () => flames(g, at[3], rng)); },
  frost(g, { grow }, rng) { for (const at of grow) growing(g, at, () => ice(g, at[3], rng)); },
  magnet(g, { from, to }, rng) {
    // Everything bends towards one place.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng.range(-0.15, 0.15), far = rng.range(150, 230), near = rng.range(40, 56);
      const at = (r: number, k: number): P => [from[0] + Math.cos(a + k) * r * 1.3, from[1] + Math.sin(a + k) * r], p = new Path2D();
      p.moveTo(...at(near, 0.9)); p.quadraticCurveTo(...at(far * 0.59, 0.74), ...at(far, 0)); p.quadraticCurveTo(...at(far * 0.645, 0.82), ...at(near, 0.9));
      ink(g, p, '#f1e4ff', undefined, 5);
    }
    for (const t of to) {
      const back = between(from, t, 1.8);
      g.fillStyle = '#f1e4ff';
      for (const k of [-20, 0, 20]) g.fill(shape([[t[0], t[1] + k - 5], [t[0], t[1] + k + 5], [back[0], back[1] + k * 1.6]]));
      runner(g, t, 6.6, Math.atan2(from[1] - t[1], from[0] - t[0]) + 1.9 + rng.range(-0.4, 0.4), INK, '#f1e4ff');
    }
  },
  overdrive(g, _, rng) {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rng.range(-0.05, 0.05), w = i % 4 ? rng.range(0.01, 0.028) : 0.055, near = i % 4 ? rng.range(120, 165) : rng.range(96, 130), at = (d: number, k: number): P => [W / 2 + Math.cos(a + k) * d * 1.6, H / 2 + Math.sin(a + k) * d];
      g.fillStyle = i % 4 === 0 ? CORAL : i % 2 ? INK : '#ffffff';
      g.fill(shape([at(near, 0), at(420, -w), at(420, w)]));
    }
  },
  acid(g, _, rng) {
    // It runs down from the top of the picture.
    const p = new Path2D(), n = 12, step = W / n;
    p.moveTo(-10, -10);
    for (let i = 0; i <= n; i++) {
      const x = i * step, y = rng.range(i % 2 ? 56 : 24, i % 2 ? 104 : 40);
      p.lineTo(x - step * 0.32, 14); p.lineTo(x - step * 0.26, y); p.arc(x, y, step * 0.27, Math.PI, 0, true); p.lineTo(x + step * 0.32, 14);
    }
    p.lineTo(W + 10, -10);
    ink(g, p, '#b8f23a', '#4f8a1c');
  },
  heal(g, { to }) {
    [...to].reverse().forEach(([x, y], i) => { const r = i ? 17 : 34, k = r * 0.36; ink(g, shape([[x - k, y - r], [x + k, y - r], [x + k, y - k], [x + r, y - k], [x + r, y + k], [x + k, y + k], [x + k, y + r], [x - k, y + r], [x - k, y + k], [x - r, y + k], [x - r, y - k], [x - k, y - k]]), PAPER, '#5fe0a4', 8); });
  },
  blast(g, { from }, rng) {
    ink(g, star(from, 96, 11, rng, 0.55), '#ff5147', undefined, 9);
    g.fillStyle = '#ffc21e'; g.fill(star(from, 66, 10, rng, 0.55));
    g.fillStyle = PAPER; g.fill(star(from, 36, 9, rng, 0.55));
  },
  stun(g, { from, head: [x, y] = from }, rng) {
    for (let i = 0; i < 5; i++) ink(g, star([x + Math.cos(i * 1.257) * 80, y - 10 + Math.sin(i * 1.257) * 30], 22, 5, rng, 0.42), '#ffe21f', PAPER);
  },
};

function paint(g: G, s: Scene, from: Uint8Array | null, rng: Rng): void {
  const inks = [INKS[s.inks], ...(s.second ? [INKS[s.second]] : [])], half = shape([[270, 0], [W, 0], [W, H], [206, H]]);
  g.lineJoin = 'round';
  if (from) {
    const [a, b = a] = inks.map(table), img = g.createImageData(W, H), out = new Uint32Array(img.data.buffer);
    // Two elements share the picture along a slanted line.
    for (let y = 0, i = 0; y < H; y++) { const cut = 270 - y * 0.227; for (let x = 0; x < W; x++, i++) out[i] = (x < cut ? a : b)[from[i]]; }
    g.putImageData(img, 0, 0);
    if (s.plate === 'steal') { g.globalCompositeOperation = 'multiply'; g.fillStyle = RIP; g.fill(shape(HATCH)); g.globalCompositeOperation = 'source-over'; }
  } else inks.forEach((k, i) => { g.save(); if (i) g.clip(half); dash(g, k); g.restore(); });
  // Flames and ice both stand on the ground, so they share it.
  const spots: Spots = PLATES[s.plate], both = s.effects.includes('fire') && s.effects.includes('frost'), { grow } = spots;
  s.effects.forEach((e, i) => EFFECTS[e](g, both ? { ...spots, grow: grow.filter((_, k) => Number(k * 2 >= grow.length) === i) } : spots, rng));
  if (from) return;
  const [dark, low, , light] = inks[0];
  for (const [x, colour] of [[238, light], [276, low]] as const) runner(g, [x, 142], 17, 0.2, colour);
  runner(g, [322, 142], 17, 0.2, dark, light);
}

const made = new Map<string, HTMLCanvasElement>();
/** One picture a frame, so that a new deal costs no slow one. */
let last: Promise<unknown> = Promise.resolve();

/** The picture for a card. It is on the page at once and printed a moment later, the first time. */
export function cardArt(c: Printed): HTMLCanvasElement {
  let el = made.get(c.id);
  if (el) return el;
  made.set(c.id, el = sheet());
  const s = sceneOf(c), g = el.getContext('2d');
  // One that could not be read must not stop the ones after it.
  last = last.catch(() => {}).then(async () => {
    const from = s.plate === 'move' ? null : await grey(s.plate);
    await new Promise(requestAnimationFrame);
    paint(g, s, from, new Rng(7, c.id));
  });
  return el;
}
