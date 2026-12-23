// The one move everything is built round, explained once: out of one titan and into the next before you land.
// The second time you are thrown up with a stunned titan in reach the picture stops, shows which one and says how.
// You look round freely meanwhile, and the grapple goes off from right there. The first time up nothing is said.
import { stat } from '../../game/core/stats';
import type { Actor } from '../../game/core/types';
import { dist, dot, forward, len, sub } from '../../game/core/vec';
import { eyeOf, type World } from '../../game/core/world';
import { canSteal, hatchOf } from '../../game/player/steal';
import { isElite } from '../../game/titan/spawn';
import { PILOT } from '../../game/player/tuning';
import { TICK_RATE } from '../../game/core/tuning';
import { h, live, play } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import type { Spot } from './marks';
import type { Widget } from './pilot';
import './leap.css';
import type { Teacher } from './teach';

export interface LeapData extends Spot { /** How big it is on the screen, as a share of its height. */ size: number; /** The grapple would catch it. */ aimed: boolean; worth: string }

/** Seconds after the launch before the picture stops: the wreck has gone off by then. How far off the middle counts as in view, in radians. Seconds it still has to kneel. */
const AFTER = 0.7, IN_VIEW = 0.6, KNEELS = 1.5;
/** Out of view it waits for the top of the flight, but not until you are nearly down again: metres a second. */
const TOP = 2, FALLING = -10;

const offAim = (w: World, t: Actor, yaw: number, pitch: number): { off: number; away: number } => {
  const line = sub(hatchOf(t), eyeOf(w.player.pilot)), away = len(line);
  return { off: Math.acos(Math.min(1, Math.max(-1, dot(line, forward(yaw, pitch)) / away))), away };
};
/** Whether the grapple would catch this titan with the view turned this way. */
export function aimsAt(w: World, t: Actor, yaw: number, pitch: number): boolean {
  const { off, away } = offAim(w, t, yaw, pitch);
  return off < PILOT.hookCone + 1.2 / away;
}

/** The titan to stop the picture for on this tick, or null. `launchedAt`: tick of the last eject. */
export function leapDue(w: World, launchedAt: number, done: Teacher['done']): Actor | null {
  const { pilot, mode, holder } = w.player, since = w.tick - launchedAt;
  if (done.leap || done.stayup || (done.launch ?? 0) < 2 || mode.k !== 'foot' || pilot.grounded || !pilot.alive || since < AFTER * TICK_RATE || pilot.vel.y < FALLING) return null;
  const eye = eyeOf(pilot), reach = PILOT.hookRange * stat(holder, 'grapple.range') * 0.95;
  let best: Actor | null = null, least = pilot.vel.y > TOP ? IN_VIEW : Infinity;
  for (const t of w.actors) {
    if (t.kind !== 'titan' || !t.alive || t.team === pilot.team || isElite(t) || !canSteal(w, t) || t.kneelUntil - w.tick < KNEELS * TICK_RATE) continue;
    if (dist(hatchOf(t), eye) > reach || !w.solids.clear(eye, hatchOf(t))) continue;
    const { off } = offAim(w, t, pilot.yaw, pilot.pitch);
    if (off < least) { least = off; best = t; }
  }
  return best;
}

export function leapWidget(): Widget {
  const ring = live(h('div.leap-ring', icon('arrow'))), worth = live(h('b.leap-worth')), grab = live(h('div.leap-key')), skip = live(h('div.leap-skip'));
  const panel = h('div.leap-words.slab.cut-a', h('b.leap-title', 'Grab the next titan!'), h('p', 'It is stunned. Grapple to it before you land: ', worth.el), grab.el, skip.el);
  const el = h('div.leap', ring.el, panel), root = live(el);
  let shown = '';
  return {
    el,
    update(d, keys) {
      const l = d.leap;
      root.show(!!l);
      if (!l) { shown = ''; return; }
      const now = `${l.aimed}${l.edge}${keys.alt}${keys.jump}`;
      if (!shown) play(panel, [{ transform: 'translate(-50%, -1.5rem) scale(.92)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], 220);
      if (now !== shown) {
        shown = now;
        grab.el.replaceChildren(...(l.aimed ? [keyCap(keys.alt), 'Grapple now'] : [l.edge ? 'Follow the arrow and aim at it' : 'Aim at it']));
        skip.el.replaceChildren(keyCap(keys.jump), 'Keep falling');
      }
      worth.text(l.worth);
      root.flag('aimed', l.aimed).flag('edge', l.edge);
      ring.el.style.left = `${l.x * 100}%`; ring.el.style.top = `${l.y * 100}%`;
      ring.set('--size', `${Math.round(Math.max(24, l.size * 115))}vh`).set('--turn', `${Math.round((l.angle * 180) / Math.PI)}deg`);
    },
  };
}
