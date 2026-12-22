// A boss comes in: an arrow to it for whoever looks the other way, its name slapped over its head,
// and a tag on each of its three parts as they light up. Reading and drawing side by side.
import { centreOf } from '../../game/boss/weak';
import { Content } from '../../game/core/registry';
import type { Actor, PartSlot } from '../../game/core/types';
import { lerp, turn, vec, add, type Vec } from '../../game/core/vec';
import type { World } from '../../game/core/world';
import { h, live, play, type Live } from '../dom';
import { icon, setIcon } from '../icons';
import { SLOT } from '../look';
import type { Look } from './data';
import { toScreen, type Spot, type ViewMatrix } from './marks';
import type { Widget } from './pilot';
import './entrance.css';

export interface PartTag { id: string; name: string; slot: PartSlot; /** The part itself, 0..1 across the screen, and where its tag goes. */ x: number; y: number; tagX: number; tagY: number }
export interface Entrance {
  name: string; line: string;
  /** Its name has been called. */
  named: boolean;
  /** Over its head, or on the edge of the screen on the side to turn to. */
  spot: Spot;
  /** Those that have lit up so far. Empty while it is out of view. */
  parts: PartTag[];
}

/** The Colossus keeps its core behind the bow. */
const BOW = vec(0, 13, -11);
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Where a point falls on the screen, or null behind the camera. */
function project(m: ViewMatrix, { x, y, z }: Vec): { x: number; y: number } | null {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < 0.5) return null;
  return { x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2 + 0.5, y: 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2 };
}

export function readEntrance(w: World, look: Look): Entrance | null {
  const boss = w.actors.find((a) => a.alive && a.boss?.arrival), go = boss?.boss.arrival;
  if (!go) return null;
  const { def } = boss, at = lerp(boss.prev, boss.pos, look.alpha), above = def === 'stormcaller' && w.tick < go.land;
  // Before it shows, the place it will come out of.
  const feet = above || (def === 'icebreaker' && w.tick < go.burst) ? vec(go.to.x, go.home.y, go.to.z) : vec(at.x, Math.max(at.y, go.home.y), at.z);
  const spot: Spot = { x: 0, y: 0, edge: false, angle: 0 }, body = vec(feet.x, feet.y + boss.height * 0.5, feet.z), seen = project(look.view, body);
  if (seen && seen.x > 0.04 && seen.x < 0.96 && seen.y > -0.3 && seen.y < 1.1) {
    // Across its feet, like the title of a comic: its face stays free.
    spot.x = clamp(seen.x, 0.26, 0.74);
    spot.y = clamp((project(look.view, feet) ?? seen).y, 0.58, 0.68);
  } else { toScreen(look.view, body, look.aspect, spot); spot.x = clamp(spot.x, 0.11, 0.89); }
  return {
    name: Content.bosses.get(def).name, named: w.tick >= go.name, spot, parts: spot.edge ? [] : tags(boss, go.parts.filter((t) => w.tick >= t).length, look),
    line: def === 'colossus' ? 'The last boss. It fights with these three' : 'Kill it, then tear off one of these parts to keep',
  };
}

/** Tags stand left and right of the body, each beside its own part, so no wire crosses another. */
function tags(boss: Actor, lit: number, look: Look): PartTag[] {
  const { parts, weak } = boss.boss, middle = project(look.view, vec(boss.pos.x, boss.pos.y + boss.height * 0.6, boss.pos.z))?.x ?? 0.5;
  const all = parts.map((part): PartTag => {
    const point = weak.find((p) => p.part === part.id), on = project(look.view, point ? centreOf(boss, point.at[0]) : add(boss.pos, turn(BOW, boss.yaw)));
    return { id: part.id, name: part.up.def.name, slot: part.slot, x: clamp(on?.x ?? middle, 0.05, 0.95), y: clamp(on?.y ?? 0.4, 0.06, 0.8), tagX: 0, tagY: 0 };
  });
  const sorted = [...all].sort((a, b) => a.x - b.x), left = sorted.filter((t, i) => i === 0 || (i === 1 && t.x < middle - 0.01)), right = sorted.filter((t) => !left.includes(t));
  for (const [side, x] of [[left, middle - 0.27], [right, middle + 0.27]] as const) {
    side.sort((a, b) => a.y - b.y).forEach((t, i) => { t.tagX = clamp(x, 0.14, 0.86); t.tagY = clamp(t.y, 0.12 + i * 0.13, 0.5 - (side.length - 1 - i) * 0.13); });
  }
  return all.slice(0, lit);
}

export function entranceWidget(): Widget {
  const name = live(h('strong.entrance-name')), line = live(h('span.entrance-line')), arrow = h('span.entrance-arrow', icon('arrow'));
  const head = live(h('div.entrance-head', arrow, h('div.entrance-title', name.el, line.el))), tags = h('div.entrance-tags');
  const root = live(h('div.entrance', tags, head.el)), pool: { root: Live; line: Live; box: Live; text: Live; art: SVGSVGElement }[] = [];
  let named = false, lit = 0;
  const make = () => {
    const art = icon('core'), text = live(h('span')), box = live(h('div.entrance-tag', art, text.el)), wire = live(h('i.entrance-wire')), one = live(h('div', wire.el, box.el));
    tags.append(one.el);
    return { root: one, line: wire, box, text, art };
  };
  return {
    el: root.el,
    update(d) {
      const e = d.entrance;
      root.show(!!e);
      if (!e) { named = false; lit = 0; return; }
      const shown = e.named || e.spot.edge;
      head.show(shown).at(e.spot.x, e.spot.y).flag('edge', e.spot.edge);
      name.text(e.named ? e.name : 'Boss');
      line.show(e.named && !e.spot.edge && e.parts.length > 0).text(e.line);
      if (e.spot.edge) arrow.style.rotate = `${Math.round((e.spot.angle * 180) / Math.PI)}deg`;
      if (e.named && !named) play(name.el, [{ transform: 'scale(3.4) rotate(-9deg)', opacity: 0 }, { transform: 'scale(.9) rotate(1deg)', opacity: 1, offset: 0.5 }, { transform: 'scale(1.06)', offset: 0.72 }, { transform: 'none', opacity: 1 }], 340, 'cubic-bezier(.3,0,.6,1)');
      named = e.named;
      for (let i = 0; i < Math.max(e.parts.length, pool.length); i++) {
        const t = (pool[i] ??= make()), p = e.parts[i];
        t.root.show(!!p);
        if (!p) continue;
        t.text.text(p.name);
        if (t.art.dataset.slot !== p.slot) { t.art.dataset.slot = p.slot; setIcon(t.art, SLOT[p.slot].icon); }
        t.box.at(p.tagX, p.tagY);
        // In hundredths of the screen's height both ways, so the wire has its true length and slope.
        const dx = (p.x - p.tagX) * d.aspect, dy = p.y - p.tagY;
        t.line.at(p.tagX, p.tagY).set('width', `${Math.round(Math.hypot(dx, dy) * 1000) / 10}vh`).set('rotate', `${Math.round((Math.atan2(dy, dx) * 1800) / Math.PI) / 10}deg`);
        if (i >= lit) play(t.box.el, [{ transform: 'translate(-50%, -50%) scale(2.2) rotate(8deg)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(.92) rotate(-3deg)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%, -50%) rotate(-2deg)', opacity: 1 }], 220, 'ease-out');
      }
      lit = e.parts.length;
    },
  };
}
