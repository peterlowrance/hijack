// Who a build belongs to, and what happens to it when a titan changes hands.
import { gapTo } from '../collision/capsule';
import { endWork } from './effects';
import { clearStatus } from './status';
import { plan, tell } from './triggers';
import { ticks, TUNING } from './tuning';
import type { Actor, Holder } from './types';
import { add, copy, forward, type Vec } from './vec';
import { newIntent, out, type World } from './world';

export const newHolder = (body: Actor, isPlayer: boolean): Holder =>
  ({ isPlayer, team: body.team, body, owned: [], buffs: [], chain: 0, lostChain: 0, lostUntil: 0 });

/** A titan gets a new driver. Nothing the last one asked for carries over. */
function handOver(titan: Actor, to: Holder): void {
  titan.holder = to; titan.team = to.team;
  titan.intent = newIntent();
  titan.ultAt = null; titan.deflect = null; titan.tow = null;
}

/**
 * The player takes a titan. Only the driver changes: its hull, cooldowns and
 * elite special stay. Whatever the old driver had running ends. Statuses go, or
 * freezing a titan to steal it would leave you sitting in a frozen titan.
 */
export function takeTitan(w: World, titan: Actor): void {
  const { holder, pilot } = w.player;
  const had = [...titan.status.keys()], lost = w.tick < holder.lostUntil ? holder.lostChain : 0;
  const { chain } = plan(w, holder, 'steal', { titan, had, lost, chain: holder.chain + 1 });
  endWork(w, titan.holder);
  for (const id of had) clearStatus(w, titan, id);
  titan.buildup = {};
  handOver(titan, holder);
  titan.stagger = 0; titan.kneelUntil = 0;
  pilot.seat = titan;
  holder.body = titan;
  holder.chain = chain; holder.lostChain = 0;
  w.player.bestChain = Math.max(w.player.bestChain, holder.chain);
  out(w, { t: 'stolen', titan: titan.id, def: titan.def, chain: holder.chain });
  tell(w, holder, 'steal', { titan, at: copy(titan.pos), chain, had });
}

/**
 * The player is out of this titan, standing at the seat; nothing happens if they
 * were not in it. The wreck keeps its elite special but none of the build. The
 * caller decides the launch and what becomes of the titan.
 */
export function leaveTitan(w: World, titan: Actor): void {
  const { holder, pilot } = w.player;
  if (pilot.seat !== titan) return;
  handOver(titan, newHolder(titan, false));
  pilot.seat = null;
  holder.body = pilot;
  pilot.pos = add(titan.pos, { x: 0, y: titan.eye, z: 0 });
  pilot.prev = copy(pilot.pos);
  pilot.vel = copy(titan.vel);
}

/** The pilot's own feet have been on something solid long enough to count. Walking inside a titan never calls this. */
export function landed(w: World, at: Vec): void {
  const h = w.player.holder;
  if (!h.chain || !plan(w, h, 'touch', { at, breaksChain: true }).breaksChain) return;
  out(w, { t: 'chainLost', count: h.chain });
  h.lostChain = h.chain; h.lostUntil = w.tick + ticks(TUNING.chainRestore);
  h.chain = 0;
}

/** Bodies on the other side near a point, nearest first. */
export function foes(w: World, h: Holder, at: Vec, radius: number): Actor[] {
  const near: { a: Actor; gap: number }[] = [];
  for (const a of w.actors) {
    if (!a.alive || a.seat || a.team === h.team) continue;
    const gap = gapTo(a, at);
    if (gap <= radius) near.push({ a, gap });
  }
  return near.sort((x, y) => x.gap - y.gap || x.a.id - y.a.id).map((n) => n.a);
}

export const aimOf = (a: Actor): Vec => forward(a.intent.yaw, a.intent.pitch);
