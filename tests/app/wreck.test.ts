// The body of a dead boss is drawn by the view, and the boxes to climb come from the simulation. They have to agree.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { stepWorld } from '../../src/game/core/step';
import { NO_INPUT } from '../../src/game/input';
import { destroy } from '../../src/game/core/damage';
import { ColossusModel } from '../../src/render/models/bosses/colossus/model';
import type { Body, Frame } from '../../src/render/part';
import { TitansView } from '../../src/render/titans';
import { duel } from '../boss/fight';

describe('a dead boss', () => {
  it.each(['icebreaker', 'distiller', 'stormcaller'] as const)('%s lies on its own wreck, whichever way it faced', (id) => {
    for (const yaw of [0, 1.2, 2.6, -2, -3]) {
      const { w, boss } = duel(id), view = new TitansView();
      const f = { w, alpha: 1, dt: 1 / 60, gameDt: 1 / 60, time: 0, camera: new THREE.PerspectiveCamera() } as unknown as Frame;
      for (let i = 0; i < 30; i++) { stepWorld(w, NO_INPUT); view.sync(f); }
      boss.yaw = yaw;
      boss.titan.legYaw = yaw + 0.9;
      view.sync(f);
      boss.hp = 0; boss.alive = false;
      for (let i = 0; i < 240; i++) { stepWorld(w, NO_INPUT); f.time += 1 / 60; view.sync(f); }
      expect(boss.boss.wreck).toHaveLength(3);
      const chest = new THREE.Vector3();
      expect(view.chest(boss.id, chest)).toBe(true);
      expect(Math.hypot(chest.x - boss.pos.x, chest.z - boss.pos.z), `yaw ${yaw}`).toBeLessThan(2.5);
      expect(chest.y - boss.pos.y).toBeLessThan(4);
      view.dispose();
    }
  });
  it('the Colossus lies with its keep over its bow, and there is a box in every floor of it', () => {
    const { w, boss } = duel('colossus', { pilotAt: { x: 0, y: 0, z: 50 } }), model = new ColossusModel(), at = new THREE.Vector3();
    const f = { w, alpha: 1, dt: 1 / 60, gameDt: 1 / 60, time: 0, camera: new THREE.PerspectiveCamera() } as unknown as Frame;
    for (let i = 0; i < 400; i++) {
      if (i === 30) destroy(w, boss, w.player.holder);
      stepWorld(w, NO_INPUT);
      model.sync(boss as unknown as Body, f);
    }
    for (const up of [5, 7.5, 10]) {
      model.onKeep(up, at);
      const inside = w.solids.query(at, at).some((s) => { const x = at.x - s.c.x, y = at.y - s.c.y, z = at.z - s.c.z; return ([[s.ax, s.h.x], [s.ay, s.h.y], [s.az, s.h.z]] as const).every(([a, h]) => Math.abs(x * a.x + y * a.y + z * a.z) <= h); });
      expect(inside, `${up} m up the keep`).toBe(true);
    }
    model.dispose();
  });
});
