// The body of a dead boss is drawn by the view, and the boxes to climb come from the simulation. They have to agree.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { stepWorld } from '../../src/game/core/step';
import { NO_INPUT } from '../../src/game/input';
import type { Frame } from '../../src/render/part';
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
});
