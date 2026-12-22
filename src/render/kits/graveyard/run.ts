import { bandOf, runBand, runSides } from '../industrial';
import type { Look, V2 } from '../types';
import { between, boss, cells, socket } from './steel';

/**
 * What you run on in the graveyard: a plate torn off a titan, standing on edge in the sand. Its rim is
 * ripped to teeth all the way round, claws have gone through it, and the socket it hung from still shows.
 */
export const wallrun: Look = (pen, { w, h, d, rnd, occupied }) => {
  const band = bandOf(h), e = d / 2, rust = cells(pen, 'rust', rnd), open = !occupied(0, h + 0.8, 0), lean = rnd() < 0.5 ? 1 : -1;
  // The shape of the whole plate, x along it: highest over one shoulder, a bite out of the other
  const bite = -lean * e * between(rnd, 0.35, 0.6), rise = (x: number) => 0.35 + 1.15 * Math.max(0, Math.sin(((x * lean) / d + 0.62) * Math.PI * 0.85)) - 1.1 * Math.max(0, 1 - Math.abs(x - bite) / 1.8);
  const rim: V2[] = [];
  const side = (s: 1 | -1) => { const n = Math.round(h / 1.1), out: V2[] = []; for (let i = 0; i < n; i++) out.push([s * (e + (i % 2 ? between(rnd, 0.25, 0.6) : 0.04)), (h * i) / n]); return s > 0 ? out : out.reverse(); };
  rim.push(...side(1));
  // Long clean tears between short splintered ones, never an even saw
  for (let x = e, up = true; x > -e; up = !up) {
    rim.push([x, h + (open ? Math.max(0.05, rise(x) + (up ? between(rnd, 0, 0.55) : -between(rnd, 0.1, 0.5))) : 0.05)]);
    x -= up ? between(rnd, 0.25, 0.7) : between(rnd, 0.5, 2.4);
  }
  rim.push(...side(-1));
  pen.at(0, 0, 0, () => { pen.ink('main', -0.12); pen.slab(rim, -w / 2 + 0.06, w / 2 - 0.06, true); }, Math.PI / 2);

  runSides(pen, w, d, (l) => {
    pen.ink('main');
    for (const [y0, y1] of [[0, band.low], [band.high, h]]) pen.tiled([-l / 2, y0, 0], [l / 2, y0, 0], [l / 2, y1, 0], [-l / 2, y1, 0], 3, rust, rnd);
    // A second layer of armour over the upper part, its lower edge straight and its upper one torn
    const over = h - band.high, layer = (x0: number, x1: number, v: number): void => {
      const out: V2[] = [[x0, band.high + 0.06], [x1, band.high + 0.06]], n = Math.max(2, Math.round((x1 - x0) / 0.8));
      for (let i = n; i >= 0; i--) out.push([x0 + ((x1 - x0) * (i + (i && i < n ? between(rnd, -0.35, 0.35) : 0))) / n, band.high + over * between(rnd, i % 2 ? 0.55 : 0.78, i % 2 ? 0.8 : 0.97)]);
      pen.ink('main', v);
      pen.slab(out, 0, 0.12);
    };
    layer(-l / 2 + 0.2, -l * 0.06, 0.02);
    layer(l * 0.08, l / 2 - 0.3, -0.2);
    // The number it wore, still legible: this was somebody's titan
    const nx = l * 0.3, nh = Math.min(over * 0.62, 1.5), ny = band.high + over * 0.14;
    pen.ink('main');
    pen.quad([nx - nh * 0.62, ny, 0.13], [nx + nh * 0.62, ny, 0.13], [nx + nh * 0.62, ny + nh, 0.13], [nx - nh * 0.62, ny + nh, 0.13], pen.atlas.cell(`no${['04', '17', '32', '58'][Math.floor(rnd() * 4)]}`));
    // Three claws went through it on the way down
    const cx = between(rnd, -0.3, -0.05) * l;
    for (let k = 0; k < 3; k++) {
      const x = cx + (k - 1) * 0.75, y0 = band.high + over * 0.08, y1 = h - 0.1 + (open ? 0.1 : 0), cut = (t: number, z: number): void => pen.shape([[x - 0.75, y0], [x - 0.35, y0 + over * 0.3 - t], [x + 0.55 + t, y1], [x + 0.2 - t, y1], [x - 0.62 - t, y0 + over * 0.34]], z);
      pen.ink('main', 0.24); cut(0.09, 0.128);
      pen.ink('accent', -0.5); cut(0, 0.136);
    }
    // Below: bolts as big as heads, and the socket of the joint it was torn from
    if (band.low > 0.9) {
      const r = Math.min(0.62, band.low * 0.36);
      socket(pen, -l * 0.3, band.low * 0.56, r, rnd, 2);
      for (const x of [-0.08, 0.1, 0.28, 0.44]) boss(pen, l * x, band.low * 0.62, r * 0.42, 0.02, 0.12);
    }
    runBand(pen, l, band, rnd);
  });
};
