// Every arena is checked as a place to fight in, not just as data.
import { describe, expect, it } from 'vitest';
import { arenaProblems, layoutArena } from '../../src/game/arena/layout';
import { SolidGrid } from '../../src/game/collision/solids';
import { Content } from '../../src/game/core/registry';
import { dist, vec } from '../../src/game/core/vec';
import { BIOMES } from '../../src/game/core/vocab';
import { PACE } from '../../src/game/director';
import { blocked, standing } from '../../src/game/director/places';
import { BOSS, PILOT, Reach, SOLDIER, TITAN, wallLinks } from './reach';

const arenas = Content.arenas.all.map((def) => ({ def, a: layoutArena(def), boss: !def.waves.length }));

describe('the set of arenas', () => {
  it('has at least three ordinary arenas and one for the boss in every biome', () => {
    for (const b of BIOMES) {
      expect(arenas.filter((x) => x.def.biome === b && !x.boss).length, b).toBeGreaterThanOrEqual(3);
      expect(arenas.filter((x) => x.def.biome === b && x.boss).length, b).toBe(1);
    }
  });
});

describe.each(arenas)('$def.id', ({ def, a, boss }) => {
  const g = new SolidGrid(a.solids);

  it('passes the basic checks', () => {
    expect(arenaProblems(a)).toEqual([]);
    for (const s of a.solids) expect(Math.min(s.h.x, s.h.y, s.h.z)).toBeGreaterThan(0);
    for (const [i, at] of a.props.entries()) expect(Number.isFinite(at.yaw), `prop ${i}`).toBe(true);
  });

  it('puts nobody inside a box or over a drop', () => {
    const bad: string[] = [];
    const check = (what: string, list: { x: number; y: number; z: number }[], r: number, h: number) => {
      for (const p of list) if (!standing(g, p, r, h, 0.3)) bad.push(`${what} ${p.x},${p.y},${p.z}`);
    };
    check('pilot', a.spawns.pilot, 0.4, 1.8);
    check('infantry', a.spawns.infantry, 0.45, 1.8);
    check('titan', a.spawns.titan, 1.7, 6);
    check('door', a.doors.map((d) => d.at), 0.45, 1.8);
    if (boss) check('boss', [a.spawns.titan[0]], 3.2, 11.5);
    for (const p of a.spawns.air) if (blocked(g, vec(p.x, p.y - 0.5, p.z), 1, 2)) bad.push(`air ${p.x},${p.y},${p.z}`);
    expect(bad).toEqual([]);
  });

  it('opens on a view: nothing tall in your face as you come in', () => {
    const [p] = a.spawns.pilot, ahead = Math.atan2(-p.z, -p.x), eye = vec(p.x, p.y + 1.65, p.z);
    for (const off of [-0.12, -0.06, 0, 0.06, 0.12]) {
      const hit = g.ray(eye, vec(Math.cos(ahead + off), 0.03, Math.sin(ahead + off)), 60);
      expect(hit?.dist ?? 60, `${off}`).toBeGreaterThan(16);
    }
  });

  if (def.biome === 'skycity' && !boss) it('opens on a drop: part of what lies below eye level is open air', () => {
    const [p] = a.spawns.pilot, ahead = Math.atan2(-p.z, -p.x), eye = vec(p.x, p.y + 1.65, p.z);
    let open = 0, all = 0;
    for (let turn = -0.7; turn <= 0.7; turn += 0.05) for (let down = 0.15; down <= 0.5; down += 0.05, all++) {
      if (!g.ray(eye, vec(Math.cos(ahead + turn) * Math.cos(down), -Math.sin(down), Math.sin(ahead + turn) * Math.cos(down)), 200)) open++;
    }
    expect(open / all).toBeGreaterThan(0.12);
  });

  it('has no hollow under a dune that somebody could stand in', () => {
    for (const [i, s] of a.solids.entries()) {
      if (a.looks[i] !== 'dune') continue;
      const yaw = s.yaw ?? 0;
      for (const end of [1, -1]) for (let across = -s.h.x * 2; across <= s.h.x * 2; across += 0.4) {
        const along = end * (s.h.z - 0.5), at = vec(s.c.x + Math.cos(yaw) * across + Math.sin(yaw) * along, 0, s.c.z - Math.sin(yaw) * across + Math.cos(yaw) * along);
        const roof = g.ray({ ...at, y: 0.05 }, vec(0, 1, 0), 8), inside = blocked(g, at, 0.35, 1);
        expect(!roof || inside, `${at.x.toFixed(1)},${at.z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('leaves the sky open above every titan, so an eject never hits a ceiling', () => {
    for (const t of a.spawns.titan) expect(g.ray(vec(t.x, t.y + 6, t.z), vec(0, 1, 0), 24), `${t.x},${t.z}`).toBeNull();
  });

  it('has somewhere to drop the next titan within reach, wherever the pilot is', () => {
    const places = [...a.spawns.infantry, ...a.spawns.pilot, ...a.doors.map((d) => d.at)];
    const few = places.filter((p) => a.spawns.titan.filter((t) => { const d = Math.hypot(t.x - p.x, t.z - p.z); return d >= PACE.titan && d <= PACE.steal - 4; }).length < 2);
    expect(few.map((p) => `${p.x},${p.z}`)).toEqual([]);
  });

  it('lets the pilot jump from the way in to every exit and every place an enemy can stand', () => {
    const r = new Reach(a, PILOT), here = r.from(a.spawns.pilot[0]);
    expect(a.doors.filter((d) => !r.reaches(here, d.at)).map((d) => d.at)).toEqual([]);
    expect(a.spawns.infantry.filter((p) => !r.reaches(here, p))).toEqual([]);
  }, 60_000);

  it('has no pit you cannot get out of, on foot or in a titan', () => {
    // The pilot is only allowed to jump here. Grapple and wall-runs come on top.
    for (const [m, start, goals] of [[PILOT, a.spawns.pilot[0], a.doors.map((d) => d.at)], [TITAN, a.spawns.titan[1], a.spawns.titan]] as const) {
      const r = new Reach(a, m), all = [...r.from(start)], low = all.filter((n) => n.y < 3.5);
      const stuck: string[] = [];
      for (let i = 0; i < 12; i++) {
        const n = low[Math.floor(((i + 0.5) / 12) * low.length)];
        if (!n) break;
        const here = r.from(n);
        if (!goals.some((g) => r.reaches(here, g))) stuck.push(`${n.x},${n.y.toFixed(1)},${n.z}`);
      }
      expect(stuck, `radius ${m.radius}`).toEqual([]);
    }
  }, 120_000);

  it('lets soldiers walk from every spawn to the way in', () => {
    const r = new Reach(a, SOLDIER);
    // Whoever is posted up high may have to drop down. Nobody may be shut in.
    expect(a.spawns.infantry.filter((p) => !r.reaches(r.from(p), a.spawns.pilot[0]))).toEqual([]);
  }, 60_000);

  it('lets a titan walk from every spawn to every other, and near every exit', () => {
    const r = new Reach(a, TITAN);
    for (const p of a.spawns.titan) {
      const here = r.from(p);
      expect(a.spawns.titan.filter((q) => !r.reaches(here, q)), `from ${p.x},${p.z}`).toEqual([]);
      for (const d of a.doors) expect([...here].some((n) => dist(n, d.at) < 14), `door ${d.at.z}`).toBe(true);
    }
  }, 60_000);

  it('gives the pilot a wall-run route of linked walls', () => {
    const { walls, longest } = wallLinks(a);
    expect(walls).toBeGreaterThanOrEqual(4);
    expect(longest).toBeGreaterThanOrEqual(3);
  });

  it('has cover for a person and for a titan, and enough places to come from', () => {
    const tall = a.solids.filter((s) => s.h.y * 2 >= 5.5 && s.c.y + s.h.y >= 5.5 && s.h.x + s.h.z > 1.5), low = a.solids.filter((s) => s.h.y * 2 >= 1 && s.h.y * 2 < 5.5);
    expect(tall.length).toBeGreaterThanOrEqual(5);
    expect(low.length).toBeGreaterThanOrEqual(6);
    expect(a.spawns.infantry.length).toBeGreaterThanOrEqual(12);
    expect(a.spawns.titan.length).toBeGreaterThanOrEqual(5);
    expect(a.spawns.air.length).toBeGreaterThanOrEqual(3);
    expect(a.spawns.infantry.filter((p) => p.y >= 3).length).toBeGreaterThanOrEqual(3);
  });

  if (boss) it('lets the boss walk the whole middle', () => {
    const r = new Reach(a, BOSS), here = r.from(a.spawns.titan[0]);
    expect(here.size).toBeGreaterThan(1800);
    expect(Math.max(...[...here].map((n) => n.x)) - Math.min(...[...here].map((n) => n.x))).toBeGreaterThan(50);
  }, 60_000);
});
