// How each boss comes into its arena: a few seconds in which it shows its size, its name and its
// three parts. Nothing it does here hurts anybody and nothing hurts it; the player is free to move.
//
//   omens   something is coming, and from where
//   burst   it appears: through the ice, loose from the plant, out of the clouds
//   land    its weight comes down, close enough to look up at
//   name    everybody hears what it is called; then its parts light up, one after another
//   ready   the fight begins
import { hurtSolid } from '../core/damage';
import { DT, ticks } from '../core/tuning';
import type { Actor } from '../core/types';
import { copy, set, sub, vec, yawOf, type Vec } from '../core/vec';
import type { BossId } from '../core/vocab';
import { out, type World } from '../core/world';
import type { Solid } from '../collision/solids';
import { standing } from '../director/places';
import { setAct } from './brain';
import { strideIn } from './colossus';
import type { Arrival } from './rig';
import { styleOf } from './style';
import { equip } from './wake';
import { centreOf } from './weak';

/** Seconds from the start of the fight. `apart` is how far from the player it likes to come down. */
interface Cue { omens: readonly number[]; burst: number; land: number; name: number; parts: number; ready: number; apart: number }
const CUES: Record<BossId, Cue> = {
  icebreaker: { omens: [0.15, 0.6, 1, 1.35, 1.65, 1.9, 2.1, 2.25], burst: 2.4, land: 3.3, name: 3.55, parts: 4.3, ready: 6.2, apart: 21 },
  distiller: { omens: [0.5, 1.15, 1.8], burst: 2.5, land: 3.7, name: 3.9, parts: 4.6, ready: 6.4, apart: 21 },
  stormcaller: { omens: [0.2, 0.7, 1.1, 1.45, 1.75, 2], burst: 2.3, land: 2.8, name: 3.3, parts: 4.1, ready: 6, apart: 27 },
  colossus: { omens: [], burst: 0.1, land: 7, name: 7.2, parts: 8, ready: 9.8, apart: 40 },
};
/** Between one part lighting up and the next. */
const EACH = 0.45;
/** Out of sight under the ice, and how high it flies out of it. */
const UNDER = -12.5, OUT_OF_ICE = 7;
/** Where the storm lets go of it. */
const CLOUDS = 70;
/** East of the arena's edge, where the Colossus comes over the horizon, and how deep it still stands behind it. */
const HORIZON = { away: 46, below: 9 };
/** It takes this many metres of the plant's floor in its first steps. */
const LUNGE = 9;
/** Whoever stands this close as it comes down is thrown clear. */
const CLEAR = 7;
const near: Solid[] = [];
const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const share = (now: number, from: number, to: number): number => Math.min(1, Math.max(0, (now - from) / Math.max(1, to - from)));

/** Hides the boss where it will come from. The director calls it on the body it has just placed. */
export function enterBoss(w: World, a: Actor): void {
  const id = a.def as BossId, cue = CUES[id], at = (seconds: number): number => w.tick + ticks(seconds), home = copy(a.pos);
  const go: Arrival = a.boss.arrival = {
    home, from: copy(home), to: copy(home), began: w.tick, omens: cue.omens.map(at), burst: at(cue.burst), land: at(cue.land), name: at(cue.name),
    parts: [0, 1, 2].map((i) => at(cue.parts + i * EACH)), ready: at(cue.ready),
  };
  equip(w, a);
  go.to = spot(w, a, cue.apart);
  if (id === 'icebreaker') go.from.y += UNDER;
  else if (id === 'stormcaller') go.from = vec(go.to.x, home.y + CLOUDS, go.to.z);
  else if (id === 'colossus') go.from = vec(w.arena.size.x / 2 + HORIZON.away, home.y - HORIZON.below, home.z);
  a.pos = copy(go.from); a.prev = copy(go.from);
  a.safeUntil = go.ready;
}

/** On the way from the player to where it waited: `apart` metres off, or the next place with room for it. */
function spot(w: World, a: Actor, apart: number): Vec {
  const { home } = a.boss.arrival, me = w.player.holder.body.pos, d = flat(home, me);
  for (let k = apart; k < d; k += 2) {
    const at = vec(mix(me.x, home.x, k / d), home.y, mix(me.z, home.z, k / d)), room = standing(w.solids, at, a.def === 'colossus' ? 2 : 3.2, 11.5);
    if (room) return room;
  }
  return copy(home);
}

/** One tick of it. */
export function stepArrival(w: World, a: Actor): void {
  const go = a.boss.arrival, now = w.tick, id = a.def as BossId;
  const me = w.player.holder.body, face = yawOf(sub(me.pos, a.pos));
  a.vel = vec();
  a.grounded = true;
  if (id !== 'colossus') {
    a.intent.yaw = face;
    a.titan.legYaw = a.titan.torsoYaw;
    a.tow = { to: copy(a.pos), speed: 0, stopAt: Infinity, until: now + 1 };
  }
  if (id === 'icebreaker') throughTheIce(w, a, go);
  else if (id === 'stormcaller') outOfTheClouds(w, a, go);
  else if (id === 'distiller') offTheWall(w, a, go);
  else {
    // It bears towards whoever runs, as long as it is far enough off for that to look like nothing.
    if (go.land - now > ticks(2)) { const at = spot(w, a, CUES.colossus.apart); go.to.x += (at.x - go.to.x) * 0.03; go.to.z += (at.z - go.to.z) * 0.03; }
    strideIn(w, a, go);
  }

  const tell = (stage: 'omen' | 'burst' | 'land' | 'name' | 'part' | 'ready', at: Vec, part: string | null = null): void => out(w, { t: 'arrival', who: a.id, stage, at: copy(at), part });
  const omen = go.omens.indexOf(now);
  if (omen >= 0) tell('omen', id === 'stormcaller' ? bolt(go, omen) : vec(a.pos.x, go.home.y, a.pos.z));
  if (now === go.burst) { if (id === 'icebreaker') crush(w, go.to, 6); else if (id === 'distiller') crush(w, go.home, 9); tell('burst', vec(a.pos.x, go.to.y, a.pos.z)); if (id === 'icebreaker') setAct(w, a, 'pound', ((go.land - go.burst) * DT) / 0.6); }
  if (now === go.land) { crush(w, a.pos, 6); makeRoom(w, a); tell('land', a.pos); }
  if (now === go.name) { tell('name', a.pos); setAct(w, a, 'shake', 1.3); }
  go.parts.forEach((tick, i) => {
    const part = a.boss.parts[i], weak = part && a.boss.weak.find((p) => p.part === part.id);
    if (now === tick && part) tell('part', weak ? centreOf(a, weak.at[0]) : vec(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), part.id);
  });
  if (now < go.ready) return;
  tell('ready', a.pos);
  settle(w, a, go);
}

function settle(w: World, a: Actor, go: Arrival): void {
  const rig = a.boss;
  rig.arrival = null;
  a.tow = null;
  rig.floor = go.to.y;
  rig.safe = vec(a.pos.x, go.to.y, a.pos.z);
  rig.was = copy(a.pos); rig.wasAt = rig.seenAt = w.tick;
  set(a.titan.safe, rig.safe);
  const f = rig.fortress;
  if (f) { f.round = Math.atan2(a.pos.z - f.home.z, a.pos.x - f.home.x); f.nextFoot = 0; f.nextStepAt = w.tick; }
}

/** Something under the ice comes at you, breaks out of it and lands on both feet. */
function throughTheIce(w: World, a: Actor, go: Arrival): void {
  const now = w.tick;
  if (now < go.burst) {
    // It follows whoever runs, until just before it breaks through.
    if (go.burst - now > ticks(0.5) && now % 10 === 0) go.to = spot(w, a, CUES.icebreaker.apart);
    const left = Math.max(1, go.burst - ticks(0.35) - now);
    a.pos.x += (go.to.x - a.pos.x) / left; a.pos.z += (go.to.z - a.pos.z) / left;
    a.pos.y = go.to.y + UNDER;
    return;
  }
  const t = share(now, go.burst, go.land), up = 0.42;
  a.pos.x = go.to.x; a.pos.z = go.to.z;
  a.pos.y = go.to.y + (t < up ? mix(UNDER, OUT_OF_ICE, 1 - (1 - t / up) ** 2) : OUT_OF_ICE * (1 - ((t - up) / (1 - up)) ** 2));
  if (now >= go.land) lean(w, a, go);
}

/** Lightning walks closer; then it falls down the last bolt, and climbs back into the air it lives in. */
function outOfTheClouds(w: World, a: Actor, go: Arrival): void {
  const now = w.tick, { hover } = styleOf(a);
  if (go.burst - now > ticks(0.6) && now % 10 === 0) go.to = spot(w, a, CUES.stormcaller.apart);
  a.pos.x = go.to.x; a.pos.z = go.to.z;
  if (now < go.burst) { a.pos.y = go.to.y + CLOUDS; return; }
  if (now < go.land) { a.pos.y = go.to.y + CLOUDS * (1 - share(now, go.burst, go.land) ** 1.4); return; }
  const t = share(now, go.land + ticks(0.6), go.ready - ticks(0.6));
  a.pos.y = go.to.y + hover * t * t * (3 - 2 * t);
}

/** Where the bolts strike before it falls: from far behind the spot towards it, left and right in turn. */
function bolt(go: Arrival, n: number): Vec {
  const left = 1 - (n + 1) / go.omens.length, side = (n % 2 ? 1 : -1) * 9 * left, x = go.home.x - go.to.x, z = go.home.z - go.to.z, l = Math.hypot(x, z) || 1;
  return vec(go.to.x + (x / l) * left * 30 - (z / l) * side, go.home.y, go.to.z + (z / l) * left * 30 + (x / l) * side);
}

/** Bolted to the plant until it is not. */
function offTheWall(w: World, a: Actor, go: Arrival): void {
  const now = w.tick;
  if (now < go.burst) {
    // It throws itself from side to side, harder every time, on legs that are still welded down.
    const t = share(now, go.began, go.burst), square = yawOf(sub(go.to, go.home));
    a.intent.yaw = square + Math.sin((now - go.began) * (0.1 + t * 0.12)) * 0.7 * t;
    a.titan.legYaw = square;
    return;
  }
  if (now === go.burst) {
    const me = w.player.holder.body.pos, d = flat(me, go.home) || 1, far = Math.min(LUNGE, Math.max(0, d - 13)) / d;
    const at = vec(mix(go.home.x, me.x, far), go.home.y, mix(go.home.z, me.z, far));
    crush(w, at, 4);
    go.to = standing(w.solids, at, 3, 11.5) ?? go.home;
  }
  const t = share(now, go.burst, go.land), k = t * t * (3 - 2 * t);
  a.pos.x = mix(go.home.x, go.to.x, k); a.pos.z = mix(go.home.z, go.to.z, k);
  if (now >= go.land) lean(w, a, go);
}

/** While its parts are being called out it takes one slow step at you. */
function lean(w: World, a: Actor, go: Arrival): void {
  const me = w.player.holder.body.pos, d = flat(me, a.pos);
  if (d < 15 || w.tick < go.name) return;
  const x = (me.x - a.pos.x) / d, z = (me.z - a.pos.z) / d;
  if (w.solids.ray(vec(a.pos.x, a.pos.y + 2.2, a.pos.z), vec(x, 0, z), a.radius + 2)) return;
  a.pos.x += x * 1.6 * DT; a.pos.z += z * 1.6 * DT;
}

function crush(w: World, at: Vec, r: number): void {
  w.solids.query({ x: at.x - r, y: at.y + 0.2, z: at.z - r }, { x: at.x + r, y: at.y + 12, z: at.z + r }, near);
  for (const s of near) if (s.hp !== undefined) hurtSolid(w, s.id, Infinity, vec(s.c.x - at.x, 3, s.c.z - at.z));
}
function makeRoom(w: World, a: Actor): void {
  for (const t of w.actors) {
    const d = flat(t.pos, a.pos);
    if (t === a || !t.alive || t.seat || d > CLEAR + t.radius || t.pos.y - a.pos.y > 12) continue;
    t.vel = vec(((t.pos.x - a.pos.x) / (d || 1)) * 13, 7, ((t.pos.z - a.pos.z) / (d || 1)) * 13);
    t.grounded = false;
  }
}
