// A part of a living boss as it is drawn: working, hanging loose, wrenched further off with every arrow, and gone.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { vec } from '../../src/game/core/vec';
import { grabLoose } from '../../src/game/player/tear';
import { looseParts } from '../../src/game/boss/loose';
import type { CodeKey } from '../../src/game/input';
import { CameraRig } from '../../src/render/camera';
import type { Frame } from '../../src/render/part';
import { TitansView } from '../../src/render/titans';
import { Pad } from '../player/pad';
import { duel, threeParts } from '../boss/fight';

const BOSSES = ['icebreaker', 'distiller', 'stormcaller'] as const, SLOTS = ['arm', 'core', 'legs'] as const;

function scene(id: (typeof BOSSES)[number], slot: (typeof SLOTS)[number]) {
  const { w, boss, pilot } = duel(id, { pilotAt: vec(0, 0, 8) }), p = new Pad(w), view = new TitansView(), rig = new CameraRig();
  const part = threeParts(id).find((x) => Content.parts.get(x).slot === slot), point = boss.boss.weak.find((x) => x.part === part);
  rig.partAt = (...a) => view.partAt(...a);
  const draw = () => {
    const f = { w, alpha: 1, dt: 1 / 60, gameDt: 1 / 60, time: w.tick / 60, camera: rig.camera } as unknown as Frame;
    for (const ev of p.events.splice(0)) { rig.event(ev, w); view.event(ev, w); }
    view.sync(f); rig.sync(f, { yaw: pilot.yaw, pitch: pilot.pitch }); view.rob(f);
  };
  const go = (n: number, each = () => {}) => { for (let i = 0; i < n; i++) { p.tick(1); pilot.hp = pilot.maxHp; draw(); each(); } };
  const tops = (what: string) => { const found: THREE.Object3D[] = []; view.group.traverse((o) => { if (new RegExp(`^${what}[LR]?$`).test(o.name) && (o as THREE.Bone).isBone && o.parent?.name.startsWith('socket:seat:')) found.push(o); }); return found.filter((o) => o.scale.x > 0).length; };
  const at = () => { const v = new THREE.Vector3(); expect(view.partAt(boss.id, part, 0, v)).toBe(true); return v; };
  go(30);
  return { w, boss, p, view, rig, part, point, go, tops, at, grab: () => { grabLoose(w, looseParts(w).find((l) => l.part === part)); go(1); go(w.player.mode.k === 'ripPart' ? w.player.mode.lock.from - w.tick : 0); } };
}

describe('a part torn off a living boss, as drawn', () => {
  it.each(BOSSES.flatMap((b) => SLOTS.map((s) => [b, s] as const)))('%s, %s: hangs out of its hole, comes off, and leaves only the hole', (id, slot) => {
    const s = scene(id, slot), places = slot === 'legs' ? 2 : 1, bases = s.tops('base');
    expect(s.tops('hole')).toBe(0);
    s.point.hp = 0; s.go(30);
    expect([s.tops('base'), s.tops('hole')]).toEqual([bases, places]);
    // It works again: back in its place, and no hole.
    s.point.brokenUntil = s.w.tick; s.go(2);
    expect(s.tops('hole')).toBe(0);
    s.point.hp = 0; s.go(5);
    s.grab();
    const { mode } = s.w.player;
    if (mode.k !== 'ripPart') throw new Error('not hanging on');
    for (const k of mode.lock.code) { s.p.key(k as CodeKey); s.go(12); }
    expect([s.tops('base'), s.tops('hole')]).toEqual([bases - places, places]);
    expect(s.view.loose.group.children.filter((o) => o.name === `part:${s.part}`)).toHaveLength(places);
    // The pieces go after a while. The hole stays.
    s.go(800);
    expect(s.view.loose.group.children.filter((o) => o.name === `part:${s.part}`)).toHaveLength(0);
    expect(s.tops('hole')).toBeGreaterThanOrEqual(places);
    s.view.dispose();
  });

  it.each(BOSSES.flatMap((b) => SLOTS.map((s) => [b, s] as const)))('%s, %s: however it thrashes, the part stays in the picture and its fists out of your face', (id, slot) => {
    const s = scene(id, slot), eye = s.rig.camera.position, seen = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), line = new THREE.Line3();
    s.point.hp = 0; s.go(5);
    s.grab(); s.go(20);
    let near = Infinity, fist = Infinity, off = 0;
    s.go(400, () => {
      if (s.w.player.mode.k !== 'ripPart') return;
      near = Math.min(near, s.at().distanceTo(eye));
      seen.copy(s.at()).project(s.rig.camera);
      off = Math.max(off, Math.abs(seen.x), Math.abs(seen.y));
      for (const side of 'LR') {
        const arm = s.view.group.getObjectByName(`foreArm${side}`);
        if (!arm) continue;
        arm.getWorldPosition(a); arm.localToWorld(b.set(0, -1, 0));
        fist = Math.min(fist, line.set(a, b).closestPointToPoint(eye, true, seen).distanceTo(eye));
      }
    });
    expect(s.w.player.mode.k).toBe('foot');
    expect(near).toBeGreaterThan(1);
    expect(off).toBeLessThan(0.8);
    expect(fist).toBeGreaterThan(1.2);
    expect(fist).toBeLessThan(20);
    s.view.dispose();
  });
});
