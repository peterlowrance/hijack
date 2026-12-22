// How loud a body prints: attackers over soldiers, soldiers over climbers, the dead not at all.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { InfantryView, loadPoses, type InfantryAction, type InfantryInput, type InfantryKind, type PoseLibrary } from '../../src/render/infantry';
import { Rounds } from '../../src/render/fx/rounds';
import { SurfaceClass } from '../../src/render/ink/shaders';

let poses: PoseLibrary;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (path: string) => new Response(new Uint8Array(readFileSync(`public/${path}`))));
  poses = await loadPoses();
  vi.unstubAllGlobals();
});

const DT = 1 / 60;
const body = (action: InfantryAction, warn = false, kind: InfantryKind = 'grunt'): InfantryInput =>
  ({ id: 7, kind, x: 0, y: 0, z: 0, yaw: 0, action, actionTime: 0, warn });
const heed = (view: InfantryView, kind = 'grunt'): number =>
  ((view.group.getObjectByName(`infantry-${kind}`) as THREE.InstancedMesh).geometry.getAttribute('iMisc').array as Float32Array)[1];
function play(view: InfantryView, seconds: number, i: InfantryInput | null): number[] {
  const seen: number[] = [];
  for (let t = 0; t < seconds; t += DT) {
    view.begin(DT);
    if (i) view.show(i);
    view.end();
    seen.push(heed(view, i?.kind));
  }
  return seen;
}
const largestStep = (v: number[]): number => Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i])));

describe('who stands out', () => {
  it('a soldier lights up within a tenth of a second of its warning, and calms down again', () => {
    const view = new InfantryView(poses);
    expect(play(view, 0.2, body('run')).at(-1)).toBe(0);
    expect(play(view, 0.12, body('aim', true)).at(-1)).toBeGreaterThan(0.8);
    expect(play(view, 1.5, body('run')).at(-1)).toBeLessThan(0.02);
  });

  it('a bite is a warning too', () => {
    const view = new InfantryView(poses);
    expect(play(view, 0.2, body('fire', false, 'climber')).at(-1)).toBeGreaterThan(0.9);
  });

  it('a body fades into the ground without a jump, whatever it was doing when it died', () => {
    const view = new InfantryView(poses);
    const before = play(view, 0.5, body('fire', true)).at(-1);
    view.kill(7);
    const fading = [before, ...play(view, 3, null)];
    expect(fading.at(-1)).toBe(-1);
    expect(largestStep(fading)).toBeLessThan(0.1);
  });

  it('every loudness is still a body to the outline pass, and never a hatch', () => {
    const { glass, scenery, quiet, enemy, hero, signal } = SurfaceClass;
    expect(Math.max(glass, scenery) / 255).toBeLessThan(0.4);
    expect(quiet / 255).toBeGreaterThan(0.4);
    expect(quiet).toBeLessThan(enemy);
    expect(Math.max(enemy, hero) / 255).toBeLessThan(0.75);
    expect(signal / 255).toBeGreaterThan(0.75);
  });
});

describe('rounds in flight', () => {
  it('keep their trail behind the head, in one draw call', () => {
    const rounds = new Rounds('bolt', 4), along = rounds.geometry.getAttribute('along');
    expect(Math.max(...along.array)).toBe(1);
    rounds.count = 1;
    rounds.setMatrixAt(0, new THREE.Matrix4());
    rounds.dress(0, null, 2.5, 1);
    rounds.flush();
    expect(rounds.visible).toBe(true);
    expect([...rounds.geometry.getAttribute('iRound').array].slice(0, 3)).toEqual([2.5, 1, 1]);
  });
});
