import * as THREE from 'three';
import { CORNER } from '../../../game/content/arenas/graveyard.canyon';
import { newPose, poseOf, STAMP } from '../../../game/sprint/pieces';
import { claw, footprint, lane, strip } from '../../kits/graveyard/changed';
import { mesa, slope } from '../../kits/graveyard/sand';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';
import { changeLook } from '../look';

// The one from the horizon. All through the fight it comes closer behind the exits; when the siren goes it walks
// across the south of the arena towards the west, and only its right front foot comes down inside.

/** The line its body walks along, where its feet go on either side of it, and which way it faces. */
const LINE = 38, RIGHT = CORNER.z, LEFT = 66, WEST = -Math.PI / 2;
/** Where it starts from, and where it waits for the siren. */
const COMES = 215, WAITS = 135, NEARS = 45;
/** Where its body is when the foot comes down, how fast it walks then, and where it ends up. */
const OVER = 40, SPEED = 20, LEAVES = -215, SLOWS = 6.2;
/** Metres its foot is carried over the arena, and the seconds before the stamp at which it hangs over the corner. */
const CARRIED = 36, HANGS = 0.75;
/** Legs, in the order of the model: left front, right hind, right front, left hind. */
const LF = 0, RH = 1, RF = 2, LH = 3, LEGS = [LF, RH, RF, LH];
/** Seconds since the stamp's beginning: [leg, lifts, lands, where along the line, how high]. */
const STEPS = [
  [RH, -2.9, -1.6, 96, 14], [LF, -1.5, 0.1, 35, 18], [LH, -0.7, 0.9, 64, 16],
  [LF, 1.6, 2.7, -45, 18], [RH, 2.2, 5.6, -88, 34], [RF, 2.7, 4.9, -98, 40], [LH, 3.4, 4.8, -30, 18],
  [LF, 5.4, 7, -115, 16], [LH, 7.2, 8.4, -95, 16], [RF, 8, 9.6, -150, 14], [RH, 8.8, 10.4, -130, 14],
  [LF, 10.6, 12.4, -182, 12], [LH, 11.2, 13.2, -160, 12], [RF, 13.4, 15.4, -205, 10], [RH, 14, 16.4, -178, 10], [LF, 17.4, 19.6, -232, 8], [LH, 18.4, 20.6, -196, 8],
] as const;
const BIG = { w: CORNER.w - 3, h: 7, d: CORNER.d - 3 }, UP = { x: 0, y: 1, z: 0 };
const m = new THREE.Matrix4(), p = new THREE.Vector3(), e = new THREE.Euler();

export default changeLook({
  // The shin is its own. The rock is among the extras, drawn where it stands: its sand has to be one with the sand around it until it goes.
  draw: { foot: claw, shin: () => {}, print: () => {}, ramp: (pen, box) => { slope(pen, box); pen.at(0, box.h + 0.05, 0, () => lane(pen, box.w, box.d)); } },
  // The foot is what everybody should look at, not the armour it tears off.
  lands: { wallrun: 'quiet' },
  extras: (rnd, plan) => [
    { key: 'shade', draw: (pen) => { pen.ink('main', -0.5); pen.at(0, 0, 0, () => pen.shape(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, k = i % 2 ? 1 : 0.88; return [(Math.cos(a) * BIG.w * k) / 2, (Math.sin(a) * BIG.d * k) / 2] as const; })), 0, -Math.PI / 2); }, at: new THREE.Matrix4() },
    // Beside the ramp, with its front claws out on the floor of the canyon: whoever comes along there runs over it.
    { key: 'print', draw: (pen) => { footprint(pen, 12, BIG.d + 2, rnd); }, at: new THREE.Matrix4().makeTranslation(CORNER.x + 2.9 * Math.sign(CORNER.x - plan.pieces.find((q) => q.id === 'ramp').to.at.x), 0, CORNER.z - 4) },
    { key: 'rock', draw: (pen) => pen.at(CORNER.x, 0, CORNER.z, () => mesa(pen, { w: CORNER.w, h: 9, d: CORNER.d, rnd, atlas: pen.atlas, occupied: () => false })), at: new THREE.Matrix4() },
    // Armour on the two cliffs away from the ramp: the way round the print.
    ...(() => {
      const away = Math.sign(CORNER.x - plan.pieces.find((q) => q.id === 'ramp').to.at.x), south = CORNER.z + CORNER.d / 2, x = CORNER.x + (away * CORNER.w) / 2, long = away < 0 ? 19 : 9;
      return [
        { key: 'cliff', draw: (pen: Pen) => strip(pen, long, 4.4, rnd), at: new THREE.Matrix4().makeRotationY((-away * Math.PI) / 2).setPosition(x - away * 0.06, 2.6, south - 1 - long / 2) },
        { key: 'end', draw: (pen: Pen) => strip(pen, 7.6, 4.4, rnd), at: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(CORNER.x + away * 4.6, 2.6, south - 0.06) },
      ];
    })(),
  ],
  beats({ change, pieces, extras, horizon, fx, quake }) {
    const print = change.pieces.findIndex((q) => q.def.id === 'print'), pose = newPose();
    const foot = change.pieces.findIndex((q) => q.def.id === 'foot'), down = change.pieces[foot].def.seconds * STAMP.down, up = change.pieces[foot].def.seconds * STAMP.up;
    horizon.bare(RF);
    const side = (leg: number): number => (leg === LF || leg === LH ? LEFT : RIGHT);
    const feet = LEGS.map((leg) => new THREE.Vector3(COMES + [22, -26, 14, 30][leg], 0, side(leg)));
    const swings = LEGS.map(() => ({ from: 0, to: 0, lifts: 0, lands: -1, high: 0 }));
    let next = 0, siren = COMES, body = COMES, dips = 0, stamped = false, before = 0;
    const lift = (leg: number, to: number, lifts: number, lands: number, high: number): void => { Object.assign(swings[leg], { from: feet[leg].x, to, lifts, lands, high }); };
    /** It walks at its own pace: whichever foot is furthest behind goes next. */
    const stroll = (now: number): void => {
      let last = -1, far = 13;
      for (const leg of LEGS) { if (swings[leg].lands > now) return; const hip = body + (leg === LF || leg === RF ? -18 : 18), behind = feet[leg].x - hip; if (behind > far) { far = behind; last = leg; } }
      if (last >= 0) lift(last, feet[last].x - far - 16, now, now + 2.4, 9);
    };
    const land = (leg: number): void => {
      dips = leg === RF ? 2.2 : 1.2;
      const { x, z } = feet[leg], near = clamp01(1.3 - Math.abs(x) / 170);
      if (near <= 0) return;
      quake(p.set(x, 0, z), 0.75 * near, 260);
      fx.dustWall(p, 8, 24, 4, 14);
    };
    return {
      event(ev) {
        if (ev.t !== 'gone' || stamped || ev.look !== 'mesa') return;
        stamped = true;
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fx.debris(p.set(CORNER.x + Math.cos(a) * 9, 9.2, CORNER.z + Math.sin(a) * 12), UP, 5, i % 2 ? 1.5 : 0.7, 15, 9); }
      },
      sync(f, warned, moved) {
        const now = f.time, dt = f.gameDt, t = moved > -Infinity ? moved : -Infinity;
        if (warned < 0) {
          body = WAITS + (COMES - WAITS) * Math.exp(-now / NEARS);
          siren = body;
          stroll(now);
        } else {
          const starts = -change.def.warn;
          body = t < down ? siren + (OVER - siren) * clamp01((t - starts) / (down - starts)) : OVER - SPEED * (Math.min(t, SLOWS) - down);
          if (t > SLOWS) { const left = body - LEAVES; body = LEAVES + left * Math.exp((-SPEED * (t - SLOWS)) / left); }
          for (; next < STEPS.length && t >= STEPS[next][1]; next++) { const [leg, lifts, lands, to, high] = STEPS[next]; lift(leg, to, now + lifts - t, now + lands - t, high); }
        }
        for (const leg of LEGS) {
          const s = swings[leg], at = feet[leg];
          if (leg === RF && warned >= 0 && t < up) {
            // The one you see coming: slowly over the whole arena, and then straight down.
            const starts = -change.def.warn, over = down - HANGS, k = smooth(clamp01((t - starts) / (over - starts))), falls = clamp01((t - over) / HANGS);
            if (before < starts || s.lands !== Infinity) { s.from = at.x; s.lands = Infinity; }
            at.set(s.from + (CORNER.x - s.from) * k, CARRIED * smooth(clamp01((t - starts) / 1.4)) * (1 - falls * falls * falls), RIGHT);
            if (before < down && t >= down) dips = 3;
            continue;
          }
          if (now >= s.lands) { if (at.y > 0) { at.set(s.to, 0, side(leg)); land(leg); } continue; }
          if (s.lands === Infinity) continue;
          const k = clamp01((now - s.lifts) / (s.lands - s.lifts));
          at.set(s.from + (s.to - s.from) * smooth(k), Math.max(0.01, Math.sin(Math.PI * k) * s.high), side(leg));
        }
        before = t;
        dips *= Math.exp(-2.6 * dt);
        horizon.stand(body, LINE, WEST, Math.sin(now * 0.7) * 0.6 - dips, feet, now);
        horizon.mesh.castShadow = warned >= 0 && t < SLOWS;
        const at = feet[RF];
        pieces.show(foot, true);
        pieces.put(foot, m.makeRotationFromEuler(e.set(0, 0, -0.2 * clamp01(at.y / 12))).setPosition(at.x, at.y, at.z));
        // Its shadow says where, before you look up.
        const shade = clamp01((t + 2) / (down + 2));
        extras.show(0, shade > 0 && t < down - 0.1);
        extras.put(0, m.makeTranslation(CORNER.x, 9.07, CORNER.z).scale(p.set(0.2 + 0.8 * shade, 1, 0.2 + 0.8 * shade)));
        extras.show(1, t >= down);
        extras.show(3, t >= down);
        extras.show(4, t >= down);
        const { at: rock } = poseOf(change.pieces[print], f.w.tick + f.alpha, pose);
        extras.show(2, rock.y > -9);
        extras.put(2, m.makeTranslation(0, rock.y, 0));
      },
    };
  },
});
