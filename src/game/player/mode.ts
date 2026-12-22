// Changing mode, and what every change has in common.
import { tell } from '../core/triggers';
import { TICK_RATE } from '../core/tuning';
import type { Actor, Facts } from '../core/types';
import { copy, type Vec } from '../core/vec';
import { out, type World } from '../core/world';
import type { PlayerMode } from './state';
import { PILOT } from './tuning';

/** The only way to change mode. */
export function setMode(w: World, next: PlayerMode): void {
  const { player: p } = w, from = p.mode.k;
  p.mode = next;
  if (from === next.k) return;
  if (from === 'foot') stopMoves(w);
  if (next.k === 'foot') {
    // A landing is counted from now: being dragged along the floor was not one.
    p.pilot.grounded = false; p.pilot.groundTicks = 0; p.pilot.airTicks = PILOT.coyote + 1;
    p.own.rising = false;
  }
  out(w, { t: 'mode', from, to: next.k });
}

/** Back to moving freely, still with the current speed. */
export const toFoot = (w: World): void => setMode(w, { k: 'foot' });

/** Breaks off a dash, a slide, a wall-run or a climb. */
export function stopMoves(w: World): void {
  const { player: p } = w;
  if (p.dashUntil) finishDash(w);
  p.sliding = 0; p.wall = null; p.mantle = null; p.dashUntil = 0;
}

/** Tell the build and whoever is watching. */
export function jumped(w: World, what: Facts['jump']['what']): void {
  const { pilot, holder } = w.player;
  out(w, { t: 'move', who: pilot.id, what: what === 'double' ? 'double' : 'jump', speed: Math.hypot(pilot.vel.x, pilot.vel.z) });
  tell(w, holder, 'jump', { at: copy(pilot.pos), what });
}

/** The dash is over, by itself or cut short: tell the build who it passed. */
export function finishDash(w: World): void {
  const { player: p } = w, { pilot, own } = p, to = copy(pilot.pos);
  p.dashUntil = 0;
  const passed = w.actors.filter((a) => a.alive && a.team !== pilot.team && !a.seat && passedBy(a, own.dashFrom, to));
  tell(w, p.holder, 'dash', { from: copy(own.dashFrom), to, passed });
}
function passedBy(a: Actor, from: Vec, to: Vec): boolean {
  const x = to.x - from.x, z = to.z - from.z, l2 = x * x + z * z || 1;
  const t = Math.min(1, Math.max(0, ((a.pos.x - from.x) * x + (a.pos.z - from.z) * z) / l2)), y = from.y + (to.y - from.y) * t;
  const reach = a.radius + PILOT.dashWidth;
  return Math.hypot(a.pos.x - from.x - x * t, a.pos.z - from.z - z * t) <= reach && a.pos.y < y + PILOT.tall && a.pos.y + a.height > y;
}

/** Every move is ready again. */
export function refill(w: World): void {
  const { player: p } = w;
  p.jumps = 0; p.dashes = 0; p.hookReadyAt = 0;
  p.own.lastWall = -1; p.own.dashedAt = -999;
}

/** Slow motion lasting this many seconds of the player's time, so the game runs fewer ticks of it. */
export function slowDown(w: World, seconds: number): void {
  if (seconds <= 0) return;
  w.timeScale = PILOT.slowmo;
  w.player.own.slowUntil = w.tick + Math.round(seconds * TICK_RATE * PILOT.slowmo);
}
export function endSlow(w: World): void {
  if (!w.player.own.slowUntil) return;
  w.player.own.slowUntil = 0;
  w.timeScale = 1;
}

/** The view plays a clip for this long; nothing here waits for it. */
export function show(w: World, id: string, ticks: number): void {
  const { act } = w.player.pilot;
  act.id = id; act.at = w.tick; act.ticks = ticks;
}
