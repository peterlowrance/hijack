// Bakes the climber bot and the melee drone. Both are fully keyed here; planted
// feet are solved with the same two-bone IK as the troopers' arms.
import { Quaternion } from 'three';
import { Rig, Sheet, V, clamp, euler, number, reach, smooth } from './infantry-rig.mjs';

const FPS = 24;
const TAU = Math.PI * 2;

function recorder(sheet) {
  return (name, seconds, options, pose) => {
    const count = Math.max(2, Math.round(seconds * FPS));
    const poses = Array.from({ length: count }, (_, i) => pose(options.loop ? i / count : i / (count - 1)));
    sheet.add(name, poses, { fps: +((options.loop ? count : count - 1) / seconds).toFixed(4), ...options });
  };
}

// ---------------------------------------------------------------- climber
const THIGH = 0.36, SHIN = 0.66, HEIGHT = 0.46;
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]];

function bakeClimber() {
  const hip = (sx, sz) => V(sx * 0.2, HEIGHT - 0.02, sz * 0.3);
  const rig = new Rig([
    ['body', null, V(0, HEIGHT, 0)],
    ...LEGS.flatMap(([n, sx, sz]) => [[`hip${n}`, 'body', hip(sx, sz)], [`shin${n}`, `hip${n}`, hip(sx, sz).add(V(0, -THIGH, 0))]]),
    ['neck', 'body', V(0, HEIGHT + 0.03, 0.42)], ['jawT', 'neck', V(0, HEIGHT + 0.07, 0.82)], ['jawB', 'neck', V(0, HEIGHT + 0.0, 0.8)],
  ]);
  const sheet = new Sheet(rig);
  const clip = recorder(sheet);
  const home = (sx, sz) => V(sx * 0.55, 0, sz * 0.58);

  function make({ body = [0, 0, 0], turn = euler(), feet, neck = [-0.85, 0], jaw = 0.15 }) {
    const pose = rig.pose();
    pose.hips.add(V(...body));
    pose.R.body.copy(turn);
    for (const [n, sx, sz] of LEGS) {
      const from = rig.joints(pose)[`hip${n}`];
      // Knees stand up and out, like a spider's.
      const pole = V(sx * 0.6, 1.0, sz * 0.35).applyQuaternion(turn);
      const leg = reach(from, feet(sx, sz, n), THIGH, SHIN, pole, -1);
      pose.R[`hip${n}`].copy(leg.upper);
      pose.R[`shin${n}`].copy(leg.lower);
    }
    pose.R.neck.copy(turn).multiply(euler(neck[0], neck[1], 0));
    const head = pose.R.neck.clone().multiply(euler(-neck[0] * 0.6, 0, 0));
    pose.R.jawT.copy(head).multiply(euler(-jaw, 0, 0));
    pose.R.jawB.copy(head).multiply(euler(jaw * 1.2, 0, 0));
    return pose;
  }

  clip('idle', 2, { loop: true }, (t) => {
    const w = t * TAU;
    return make({
      body: [Math.sin(w) * 0.02, Math.sin(w * 2) * 0.015, 0], turn: euler(0.02 * Math.sin(w * 2), 0, 0.03 * Math.sin(w)),
      feet: home, neck: [-0.95 + Math.sin(w * 2) * 0.08, Math.sin(w) * 0.45], jaw: 0.16 + 0.12 * Math.max(0, Math.sin(w * 4)),
    });
  });
  const STRIDE = 0.95;
  clip('run', 0.42, { loop: true, stride: STRIDE }, (t) => {
    const w = t * TAU;
    return make({
      body: [0, Math.sin(w * 2) * 0.03, 0], turn: euler(0.05 * Math.sin(w * 2 + 1), 0.05 * Math.sin(w), 0.05 * Math.sin(w)),
      feet(sx, sz) {
        const u = (t + (sx * sz > 0 ? 0 : 0.5)) % 1;
        const p = home(sx, sz);
        // Half the loop planted and sliding back, half swinging forward.
        if (u < 0.5) return p.add(V(0, 0, STRIDE / 4 - (u / 0.5) * (STRIDE / 2)));
        const k = (u - 0.5) / 0.5;
        return p.add(V(0, Math.sin(k * Math.PI) * 0.24, -STRIDE / 4 + smooth(k) * (STRIDE / 2)));
      },
      neck: [-0.75 + Math.sin(w * 2) * 0.05, -0.06 * Math.sin(w)], jaw: 0.2 + 0.1 * Math.sin(w * 2),
    });
  });
  // Bites in place: on the ground, or clamped to a titan's leg.
  const lunge = number([[0, 0], [0.35, -0.6], [0.5, 1], [0.7, 0.8], [1, 0]]);
  const gape = number([[0, 0.15], [0.38, 0.75], [0.5, 0], [0.7, 0], [1, 0.15]]);
  clip('bite', 0.7, { loop: true }, (t) => {
    const l = lunge(t);
    return make({
      body: [0, -0.06 * Math.max(l, 0) - l * 0.03, l * 0.14], turn: euler(l * 0.18, 0, t > 0.5 ? Math.sin(t * 40) * 0.05 * (1 - t) : 0),
      feet: home, neck: [-0.85 + l * 0.75, t > 0.5 ? Math.sin(t * 40) * 0.2 * (1 - t) : 0], jaw: gape(t),
    });
  });
  clip('leap', 0.5, {}, (t) => {
    const k = smooth(t * 3);
    return make({
      turn: euler(-0.3 + t * 0.45, 0, 0), neck: [-0.2, 0], jaw: 0.6,
      feet: (sx, sz) => home(sx, sz).lerp(V(sx * 0.5, sz > 0 ? 0.42 : -0.05, sz > 0 ? 0.95 : -1.0), k),
    });
  });
  clip('hit', 0.35, {}, (t) => {
    const k = Math.exp(-t * 4) * Math.cos(t * 9) * (1 - smooth(t * 2 - 1));
    return make({ body: [0, -0.1 * k, -0.1 * k], turn: euler(-0.3 * k, 0.1 * k, 0.25 * k), feet: home, neck: [-0.85 - 0.4 * k, 0.4 * k], jaw: 0.15 + 0.5 * Math.max(k, 0) });
  });
  const paddle = (w, reachOut) => (sx, sz) => {
    const a = w + sx * 1.3 + sz * 0.8;
    return V(sx * (0.45 + reachOut), HEIGHT - 0.35 + Math.sin(a) * 0.25, sz * 0.5 + Math.cos(a) * 0.22);
  };
  clip('thrown', 0.5, { loop: true }, (t) => make({ feet: paddle(t * TAU, 0.15), neck: [-0.3 + 0.3 * Math.sin(t * TAU), 0.4 * Math.cos(t * TAU)], jaw: 0.6 }));
  // Rolls onto its back, legs twitch and fold in.
  clip('dead', 1.1, {}, (t) => {
    const roll = smooth(t / 0.45), curl = smooth((t - 0.3) / 0.5);
    const turn = euler(0, 0, roll * (Math.PI - 0.25));
    const hop = Math.sin(clamp(t / 0.45) * Math.PI) * 0.35;
    const body = V(0, -HEIGHT + 0.46 * (1 - roll) + 0.2 * roll + hop, 0);
    return make({
      body: body.toArray(), turn, neck: [-0.85 + 1.25 * roll, 0.3 * roll], jaw: 0.15 + 0.5 * roll,
      feet(sx, sz) {
        const twitch = Math.sin(t * 60 + sx + sz * 2) * 0.05 * (1 - curl) * roll;
        const local = home(sx, sz).setY(-HEIGHT).lerp(V(sx * 0.22, -0.52 + twitch, sz * 0.2), Math.max(roll * 0.4, curl));
        return local.applyQuaternion(turn).add(V(0, HEIGHT, 0)).add(body);
      },
    });
  });
  return sheet;
}

// ---------------------------------------------------------------- drone
function bakeDrone() {
  // The origin is the middle of the body: a drone has no feet.
  const rig = new Rig([
    ['body', null, V()], ['jets', 'body', V(0, -0.12, 0)],
    ...[['L', 1], ['R', -1]].flatMap(([n, s]) => [[`arm${n}`, 'body', V(s * 0.17, -0.02, 0.02)], [`blade${n}`, `arm${n}`, V(s * 0.44, 0.02, 0.02)]]),
  ]);
  const sheet = new Sheet(rig);
  const clip = recorder(sheet);

  /** spread: blades out from hanging. sweep: + forward, - back. lift: whole arm up. */
  function make({ at = [0, 0, 0], turn = euler(), jets = 0, blades }) {
    const pose = rig.pose();
    pose.hips.set(...at);
    pose.R.body.copy(turn);
    pose.R.jets.copy(turn).multiply(euler(jets, 0, 0));
    for (const [n, s] of [['L', 1], ['R', -1]]) {
      const { spread, sweep, lift = 0 } = blades(s);
      pose.R[`arm${n}`].copy(turn).multiply(euler(0, -s * sweep * 0.35, s * lift));
      pose.R[`blade${n}`].copy(pose.R[`arm${n}`]).multiply(new Quaternion().multiply(euler(-sweep, 0, 0)).multiply(euler(0, 0, s * spread)));
    }
    return pose;
  }

  clip('idle', 1.6, { loop: true }, (t) => {
    const w = t * TAU;
    return make({
      at: [Math.sin(w) * 0.03, Math.sin(w * 2) * 0.04, 0], turn: euler(0.08 + 0.03 * Math.sin(w * 2), 0, 0.06 * Math.sin(w)), jets: 0.1 * Math.sin(w * 2),
      blades: (s) => ({ spread: 0.72 + 0.1 * Math.sin(w * 2 + 0.7), sweep: 0.12 + 0.08 * Math.sin(w + s), lift: 0.08 * Math.sin(w * 2) }),
    });
  });
  clip('run', 0.6, { loop: true, stride: 6 }, (t) => {
    const w = t * TAU;
    return make({
      at: [0, Math.sin(w) * 0.03, 0], turn: euler(0.5, 0, 0.05 * Math.sin(w)), jets: 0.7,
      blades: () => ({ spread: 0.85 + 0.04 * Math.sin(w * 2), sweep: -0.75, lift: 0.1 + 0.05 * Math.sin(w) }),
    });
  });
  // The tell: blades up and back, body cocked.
  clip('aim', 0.8, { loop: true }, (t) => {
    const shake = Math.sin(t * TAU * 6) * 0.025;
    return make({ at: [shake * 0.4, 0.08, -0.1], turn: euler(-0.25 + shake, 0, 0), jets: -0.3, blades: (s) => ({ spread: 1.9 + shake * s, sweep: -0.35, lift: 0.5 }) });
  });
  const cut = number([[0, 0], [0.12, -0.15], [0.4, 1], [0.6, 1], [1, 0.25]]);
  clip('fire', 0.42, {}, (t) => {
    const k = cut(t);
    return make({
      at: [0, 0.08 - 0.12 * k, -0.1 + 0.45 * Math.max(k, 0)], turn: euler(-0.25 + 0.75 * k, 0, 0), jets: 0.6 * k,
      blades: () => ({ spread: 1.9 - 1.95 * k, sweep: -0.35 + 1.5 * k, lift: 0.5 - 0.5 * k }),
    });
  });
  clip('hit', 0.4, {}, (t) => {
    const k = Math.exp(-t * 3.5) * Math.cos(t * 8) * (1 - smooth(t * 2 - 1));
    return make({ at: [0, 0.05 * k, -0.18 * k], turn: euler(-0.7 * k, 0.5 * k, 0.45 * k), blades: (s) => ({ spread: 0.72 + 0.7 * k, sweep: 0.12 + 0.5 * k * s, lift: 0.3 * k }) });
  });
  clip('thrown', 0.6, { loop: true }, (t) => {
    const w = t * TAU;
    return make({ turn: euler(0.3 * Math.sin(w), 0, 0.3 * Math.cos(w)), jets: Math.sin(w), blades: (s) => ({ spread: 1.2 + 0.5 * Math.sin(w * 2 + s), sweep: 0.6 * Math.cos(w * 2 - s), lift: 0.4 * Math.sin(w + s * 2) }) });
  });
  // Power off: everything goes limp and it comes to rest on its belly.
  clip('dead', 0.9, {}, (t) => {
    const k = smooth(t / 0.6), jolt = Math.exp(-t * 6) * Math.sin(t * 30) * 0.2;
    return make({ at: [0, 0.2 * k, 0], turn: euler(0.25 * k + jolt, 0, 0.35 * k), jets: 0.5 * k, blades: (s) => ({ spread: 0.72 + (s > 0 ? 0.75 : 0.35) * k, sweep: 0.12 - 0.9 * k * s, lift: -0.15 * k }) });
  });
  return sheet;
}

export const bakeMachines = () => ({ climber: bakeClimber(), drone: bakeDrone() });
