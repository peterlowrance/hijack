// The steal as it is drawn: what the hands hold, and what has left the titan, beat by beat.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { drain } from '../../src/game/core/world';
import { Content } from '../../src/game/core/registry';
import { PILOT } from '../../src/game/player/tuning';
import { AudioCues, type AudioEngine, type PlayOptions } from '../../src/audio';
import { CameraRig } from '../../src/render/camera';
import type { Frame } from '../../src/render/part';
import { TitansView } from '../../src/render/titans';
import { own } from '../../src/game/core/triggers';
import { latch } from '../../src/game/player/steal';
import { stepWorld } from '../../src/game/core/step';
import { Btn } from '../../src/game/input';
import { vec } from '../../src/game/core/vec';
import { play, titan } from '../player/pad';

/** Steals a kneeling titan with one press and calls `each` after every drawn tick. */
function steal(def: string, each: (s: { view: TitansView; rig: CameraRig; age: number | null; middle: THREE.Vector3 }) => void) {
  const at = Content.titans.get(def).hatch, p = play([], vec(at.x, 0, at.z - 1.8)), t = titan(p, vec(), 900, def);
  t.kneelUntil = Infinity;
  const { w } = p, view = new TitansView(), rig = new CameraRig(), middle = new THREE.Vector3();
  rig.stand = (id, deep, from, to) => view.stand(id, deep, from, to);
  const draw = () => {
    const f = { w, alpha: 1, dt: 1 / 60, gameDt: 1 / 60, time: w.tick / 60, camera: rig.camera } as unknown as Frame;
    view.sync(f);
    rig.sync(f, { yaw: Math.PI, pitch: 0 });
    view.rob(f);
  };
  for (let i = 0; i < 60; i++) draw();
  let pressed = Btn.use as number;
  for (let i = 0; i < 90 && w.player.mode.k !== 'titan'; i++) {
    stepWorld(w, { moveX: 0, moveZ: 0, yaw: Math.PI, pitch: 0, held: 0, pressed, keys: [] });
    pressed = 0;
    for (const ev of drain(w)) view.event(ev, w);
    draw();
    const { mode } = w.player;
    middle.set(t.pos.x, t.pos.y + 3, t.pos.z);
    if (mode.k === 'latched' && mode.climb) continue;      // on the way up, before any of it
    each({ view, rig, age: mode.k === 'boarding' ? w.tick - mode.since : null, middle });
  }
  return view;
}

describe('robbing a titan, as drawn', () => {
  it.each(Content.titans.all.map((t) => t.id))('%s: both hands on the hatch, then one on the pilot, then you are in and both lie outside', (def) => {
    const beats: string[] = [], ahead = new THREE.Vector3();
    const view = steal(def, ({ view: { theft: { active, holds, collar, hands }, loose }, rig, age, middle }) => {
      const now = !active ? 'in' : collar ? 'pilot' : holds.R && holds.L ? 'hatch' : 'between';
      if (beats.at(-1) !== now) beats.push(now);
      if (active && age === null) {
        // Hands and titan are in the picture while it strains, not above it or behind the back.
        rig.camera.getWorldDirection(ahead);
        expect(ahead.dot(middle.sub(rig.camera.position).setY(0).normalize())).toBeGreaterThan(0.6);
      }
      if (collar && age < PILOT.seatAt - 5) {
        const { x, y, z } = rig.camera.worldToLocal(hands.R.clone());
        expect(z).toBeLessThan(-0.3);
        expect(Math.abs(x / z)).toBeLessThan(1.3);
        expect(Math.abs(y / z)).toBeLessThan(0.75);
      }
      if (now === 'in') expect(loose.group.children.map((o) => o.name.split(':')[1])).toEqual(expect.arrayContaining(['hatch', 'pilot']));
    });
    expect(beats).toEqual(['hatch', 'pilot', 'between', 'in']);
    view.dispose();
  });
});

describe('an elite that fights to shake you off, as drawn', () => {
  /** Lets the time for its password run out. How far the view turned, and how far off the middle of the picture the padlock got. */
  function struggle(def: string, shake: number) {
    const p = play([], vec(0, 0, -8)), t = titan(p, vec(), 900, def), { w } = p, view = new TitansView(), rig = new CameraRig(), lock = new THREE.Vector3(), yaws: number[] = [];
    t.fitted = [own(Content.upgrades.all.find((u) => u.id.startsWith(`${def}.`) && u.kind === 'elite'))];
    t.kneelUntil = Infinity;
    rig.stand = (id, deep, from, to) => view.stand(id, deep, from, to);
    rig.shake = shake; view.vigour = 0.35 + 0.65 * shake;
    let off = 0, near = Infinity, up = 0, low = Infinity;
    const draw = () => {
      const f = { w, alpha: 1, dt: 1 / 60, gameDt: 1 / 60, time: w.tick / 60, camera: rig.camera } as unknown as Frame;
      view.sync(f); rig.tilt = view.tilt(w); rig.sync(f, { yaw: Math.PI, pitch: 0 }); view.rob(f);
    };
    for (let i = 0; i < 60; i++) draw();
    latch(w, t);
    for (let i = 0; i < 400 && w.player.mode.k === 'latched'; i++) {
      p.tick(1);
      for (const ev of p.events.splice(0)) view.event(ev, w);
      draw();
      const { mode } = w.player;
      if (mode.k !== 'latched' || !mode.lock || w.tick < mode.lock.from + 30) continue;
      view.stand(t.id, 0, new THREE.Vector3(), lock);
      up = Math.max(up, lock.y); low = Math.min(low, lock.y);
      near = Math.min(near, rig.camera.position.distanceTo(lock));
      const seen = lock.project(rig.camera);
      off = Math.max(off, Math.abs(seen.x));
      yaws.push(Math.atan2(Math.sin(rig.camera.rotation.y - Math.PI), Math.cos(rig.camera.rotation.y - Math.PI)));
    }
    expect(p.p.mode.k).toBe('foot');
    view.dispose();
    return { turned: Math.max(...yaws) - Math.min(...yaws), off, near, rose: up - low };
  }
  it.each(Content.titans.all.map((t) => t.id))('%s: the hatch stays in front of you, and the view hardly turns with the shaking switched off', (def) => {
    const wild = struggle(def, 1), calm = struggle(def, 0);
    for (const s of [wild, calm]) { expect(s.off).toBeLessThan(0.35); expect(s.near).toBeGreaterThan(0.6); }
    expect(wild.turned).toBeGreaterThan(0.25);
    expect(calm.turned).toBeLessThan(wild.turned * 0.35);
    // It gets up with you hanging on it.
    expect(wild.rose).toBeGreaterThan(0.25);
  });
});

describe('robbing a titan, as heard', () => {
  it('gives when the hatch does, however long the pull', () => {
    for (const ticks of [0, 18, 36, 90]) {
      const heard: ({ id: string } & PlayOptions)[] = [];
      const engine = { ctx: { currentTime: 0 }, play: (id: string, o: PlayOptions = {}) => { heard.push({ id, ...o }); return true; }, stop: () => {}, duck: () => {} };
      const cues = new AudioCues(engine as unknown as AudioEngine, { isPlayer: () => false, defOf: () => undefined, posOf: () => undefined });
      cues.event({ t: 'hatch', titan: 1, stage: 'ripping', ticks });
      const strain = heard.splice(0);
      cues.event({ t: 'hatch', titan: 1, stage: 'open' });
      expect(heard).toEqual([{ id: 'hatch_rip', from: 0.7 }]);
      if (!ticks) { expect(strain).toEqual([]); continue; }
      const [{ from, until, pitch }] = strain;
      expect(until).toBe(0.7);
      expect((until - from) / pitch).toBeGreaterThan(Math.min(1.4, ticks / 60) - 1e-6);
      expect((until - from) / pitch).toBeLessThanOrEqual(ticks / 60 + 1e-6);
    }
  });
});
