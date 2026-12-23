// Things that carry on by themselves: timers, shots, zones, tow lines and buffs.
import { strain } from './guard';
import { moveCapsule } from '../collision/capsule';
import { cast } from '../collision/cast';
import { aimOf, foes } from './holder';
import { clearStatus } from './status';
import { DT, ticks } from './tuning';
import type { Holder } from './types';
import { add, dot, len, scale, set, sub } from './vec';
import { steer } from './verbs';
import { out, type World } from './world';

export function stepEffects(w: World): void {
  stepTimers(w);
  stepTows(w);
  stepShots(w);
  stepZones(w);
  stepMarks(w);
  for (const { holder: h } of w.actors) if (h.buffs.length) h.buffs = h.buffs.filter((b) => b.until > w.tick);
}

/** Everything someone set going stops: shots, zones, marks, timers, and the statuses they gave. */
export function endWork(w: World, h: Holder): void {
  w.shots = w.shots.filter((s) => s.owner !== h);
  w.zones = w.zones.filter((z) => z.owner !== h);
  w.marks = w.marks.filter((m) => m.owner !== h);
  w.timers = w.timers.filter((t) => t.owner !== h);
  for (const a of w.actors) for (const [id, s] of a.status) if (s.by === h) clearStatus(w, a, id);
}

function stepTimers(w: World): void {
  const due = w.timers.filter((t) => t.at <= w.tick);
  if (!due.length) return;
  w.timers = w.timers.filter((t) => t.at > w.tick);
  for (const t of due) t.run();
}

function stepTows(w: World): void {
  for (const a of w.actors) {
    if (!a.tow) continue;
    const to = 'holder' in a.tow.to ? a.tow.to.pos : a.tow.to, line = sub(to, a.pos), gap = len(line);
    if (!a.alive || a.seat || w.tick >= a.tow.until || gap <= a.tow.stopAt) {
      a.vel = scale(a.vel, 0.25);
      a.tow = null;
      continue;
    }
    a.vel = scale(line, Math.min(a.tow.speed, (gap - a.tow.stopAt) / DT + 0.01) / gap);
    moveCapsule(w.solids, a);
  }
}

function stepShots(w: World): void {
  // Shots fired by a landing shot join the list and first move next tick.
  for (const s of [...w.shots]) {
    if (s.homing) steer(w, s);
    s.vel.y -= s.gravity * DT;
    s.prev = s.pos;
    s.pos = add(s.pos, s.vel, DT);
    let spent = false;
    for (const hit of cast(w, s.prev, s.pos, { team: s.owner.team, radius: s.radius, pierce: s.pierce, not: s.struck })) {
      if (hit.target) {
        s.struck.add(hit.target.id);
        s.land(hit.target, hit.at, hit.weak, hit.part);
        if (s.pierce-- > 0) continue;
      } else if (hit.shield?.deflect && w.tick < hit.shield.deflect.until) {
        // It belongs to whoever turned it now, and goes where they are looking.
        const by = hit.shield, { element, land } = by.deflect;
        out(w, { t: 'blocked', who: by.id, at: hit.at, deflected: true });
        Object.assign(s, { owner: by.holder, element, land, struck: new Set(), until: w.tick + ticks(3), pos: hit.at, vel: scale(aimOf(by), len(s.vel)) });
        break;
      } else if (s.bounces-- > 0) {
        s.vel = scale(add(s.vel, hit.normal, -2 * dot(s.vel, hit.normal)), 0.6);
        s.pos = add(hit.at, hit.normal, 0.02);
        break;
      } else s.land(null, hit.at, false, hit.part);
      if (hit.shield) { out(w, { t: 'blocked', who: hit.shield.id, at: hit.at, deflected: false }); if (s.owner.isPlayer) strain(w, hit.shield, s.weight, s.prev); }
      s.pos = hit.at;
      spent = true;
      break;
    }
    if (spent) s.until = 0;
    else if (w.tick >= s.until) s.land(null, s.pos, false, null);
  }
  w.shots = w.shots.filter((s) => s.until > w.tick);
}

function stepZones(w: World): void {
  for (const z of [...w.zones]) {
    if (z.follow?.alive) set(z.at, z.follow.pos);
    if (z.drift) set(z.at, add(z.at, z.drift, DT));
    if (w.tick < z.nextAt) continue;
    z.nextAt = w.tick + z.every;
    const them = foes(w, z.owner, z.at, z.radius);
    if (them.length) z.inside(them);
  }
  w.zones = w.zones.filter((z) => z.until > w.tick);
}

function stepMarks(w: World): void {
  if (!w.marks.length) return;
  for (const m of w.marks) if (m.follow?.alive) set(m.at, m.follow.pos);
  w.marks = w.marks.filter((m) => m.until > w.tick);
}
