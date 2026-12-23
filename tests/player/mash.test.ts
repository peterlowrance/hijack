// Someone mashing every key in a real arena full of enemies: nothing may break, get stuck or leave the map.
import { expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { Content } from '../../src/game/core/registry';
import { createWorld, spawn } from '../../src/game/core/world';
import { Btn, type Button, type CodeKey } from '../../src/game/input';
import { giveGun, hatchOf } from '../../src/game/player';
import { Rng } from '../../src/game/random';
import { spawnTitan } from '../../src/game/titan/spawn';
import { Pad } from './pad';

it('a minute of mashing, eight times over', { timeout: 60_000 }, () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 8; seed++) {
    const arena = layoutArena(Content.arenas.get('shipyard.drydock')), r = new Rng(seed, 'test');
    const p = new Pad(createWorld({ seed, arena, hp: 1e6 })), { titan: spots, infantry } = arena.spawns;
    giveGun(p.w, 'machinegun');
    for (let i = 0; i < 12; i++) spawn(p.w, { kind: 'trooper', def: 'grunt', team: 'enemy', at: infantry[i % infantry.length], hp: 30 });
    for (let i = 0; i < 3600; i++) {
      const foes = p.w.actors.filter((a) => a.kind === 'titan' && a.alive && a.team === 'enemy');
      if (foes.length < 2 && i % 120 === 0) spawnTitan(p.w, 'minigun', spots[r.int(spots.length)]);
      if (i % 9 === 0) p.go(r.int(3) - 1, r.int(3) - 1);
      if (i % 5 === 0) { const b = r.pick(Object.keys(Btn)) as Button; if (r.next() < 0.6) p.down(b); else p.up(b); }
      if (r.next() < 0.05) p.key(r.pick(['W', 'A', 'S', 'D']) as CodeKey);
      if (i % 60 < 20 && foes.length) p.look(hatchOf(foes[0])); else p.yaw += r.range(-0.1, 0.1);
      p.tick();
      const { pos, vel, seat } = p.me, { mode } = p.p, where = `seed ${seed}, tick ${i}, ${mode.k}`;
      seen.add(mode.k);
      if (!Number.isFinite(pos.x + pos.y + pos.z + vel.x + vel.y + vel.z)) throw new Error(`lost the pilot: ${where}`);
      if (pos.y < -30 || pos.y > 90) throw new Error(`left the map at ${pos.y}: ${where}`);
      const inside = mode.k === 'titan' || mode.k === 'ult' || mode.k === 'boarding' || mode.k === 'climbout';
      if (inside !== !!seat || (p.p.holder.body !== (seat ?? p.me))) throw new Error(`the seat and the mode disagree: ${where}`);
    }
  }
  for (const k of ['foot', 'hooked', 'latched', 'boarding', 'titan', 'climbout']) expect(seen, k).toContain(k);
});
