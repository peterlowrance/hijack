// Bakes the four trooper sets. Bodies and legs come from the CC0 library; arms
// are solved onto the weapon here, once, so nobody's hands ever slip off a gun.
import { Quaternion } from 'three';
import { openLibrary, LIBRARY } from './infantry-library.mjs';
import { Rig, Sheet, V, clamp, euler, inside, limbFrame, mixPlace, number, outside, place, places, reach, smooth } from './infantry-rig.mjs';

const FPS = 24;
const lib = openLibrary(LIBRARY);
const TAU = Math.PI * 2;
const UP = V(0, 1, 0);

// ---------------------------------------------------------------- skeleton
const SOURCE = {
  pelvis: 'pelvis', thighL: 'thigh_l', calfL: 'calf_l', footL: 'foot_l', ballL: 'ball_l',
  thighR: 'thigh_r', calfR: 'calf_r', footR: 'foot_r', ballR: 'ball_r',
  spine1: 'spine_01', spine2: 'spine_02', spine3: 'spine_03', head: 'Head',
  clavL: 'clavicle_l', armL: 'upperarm_l', foreL: 'lowerarm_l', handL: 'hand_l',
  clavR: 'clavicle_r', armR: 'upperarm_r', foreR: 'lowerarm_r', handR: 'hand_r',
};
const restWorld = lib.solve(lib.sample(null, 0));
const joint = (name) => restWorld[lib.index[SOURCE[name]]].p.clone();
const UPPER_ARM = joint('foreL').distanceTo(joint('armL')), FOREARM = joint('handL').distanceTo(joint('foreL'));

// Canonical stance: standing straight, arms and legs hanging down, palms in.
const J = {};
for (const b of ['pelvis', 'spine1', 'spine2', 'spine3', 'head']) J[b] = joint(b).setX(0);
for (const s of ['L', 'R']) {
  J[`clav${s}`] = joint(`clav${s}`);
  J[`arm${s}`] = joint(`arm${s}`);
  J[`fore${s}`] = J[`arm${s}`].clone().add(V(0, -UPPER_ARM, 0));
  J[`hand${s}`] = J[`fore${s}`].clone().add(V(0, -FOREARM, 0));
  J[`thigh${s}`] = joint(`thigh${s}`);
  J[`calf${s}`] = J[`thigh${s}`].clone().add(V(0, -joint(`calf${s}`).distanceTo(joint(`thigh${s}`)), 0));
  J[`foot${s}`] = J[`calf${s}`].clone().add(V(0, -joint(`foot${s}`).distanceTo(joint(`calf${s}`)), 0));
  J[`ball${s}`] = J[`foot${s}`].clone().add(joint(`ball${s}`).sub(joint(`foot${s}`)));
}
const side = (s) => (s === 'L' ? 1 : -1);
export const rig = new Rig([
  ['pelvis', null, J.pelvis],
  ...['L', 'R'].flatMap((s) => [
    [`thigh${s}`, 'pelvis', J[`thigh${s}`]], [`calf${s}`, `thigh${s}`, J[`calf${s}`]],
    [`foot${s}`, `calf${s}`, J[`foot${s}`]], [`ball${s}`, `foot${s}`, J[`ball${s}`]],
  ]),
  // Coat panels hinge at the waist and are pushed about by the thighs.
  ...['L', 'R'].flatMap((s) => [
    [`skirtF${s}`, 'pelvis', V(side(s) * 0.09, 1.0, 0.1)], [`skirtB${s}`, 'pelvis', V(side(s) * 0.09, 1.0, -0.12)],
  ]),
  ['spine1', 'pelvis', J.spine1], ['spine2', 'spine1', J.spine2], ['spine3', 'spine2', J.spine3], ['head', 'spine3', J.head],
  ...['L', 'R'].flatMap((s) => [
    [`clav${s}`, 'spine3', J[`clav${s}`]], [`arm${s}`, `clav${s}`, J[`arm${s}`]],
    [`fore${s}`, `arm${s}`, J[`fore${s}`]], [`hand${s}`, `fore${s}`, J[`hand${s}`]],
  ]),
  ['cape1', 'spine3', V(0, 1.5, -0.13)], ['cape2', 'cape1', V(0, 1.0, -0.2)],
  // Drawn around their own origin: weapon at its pistol grip, prop at its handle.
  ['weapon', null, V()], ['prop', null, V()],
], 13);
const TOP = rig.names.slice(rig.top, rig.names.indexOf('weapon'));
const LOW = rig.names.slice(0, rig.top);

// Library rest pose -> canonical stance, per bone.
const restQ = {}, toRest = {};
for (const b of Object.keys(SOURCE)) {
  restQ[b] = restWorld[lib.index[SOURCE[b]]].q.clone().invert();
  toRest[b] = new Quaternion();
}
for (const s of ['L', 'R']) {
  const hang = V(0, -1, 0), out = V(side(s), 0, 0);
  const lift = euler(0, 0, side(s) * Math.PI / 2);
  for (const [b, end] of [['arm', 'fore'], ['fore', 'hand']]) {
    const dir = joint(end + s).sub(joint(b + s)).normalize();
    toRest[b + s] = new Quaternion().setFromUnitVectors(out, dir).multiply(lift);
  }
  toRest[`hand${s}`] = lift.clone();
  for (const [b, end] of [['thigh', 'calf'], ['calf', 'foot']]) {
    toRest[b + s] = new Quaternion().setFromUnitVectors(hang, joint(end + s).sub(joint(b + s)).normalize());
  }
}

/** One library frame in our own terms. */
function body(clip, seconds) {
  const world = lib.solve(lib.sample(clip, seconds));
  const pose = rig.pose();
  for (const [b, src] of Object.entries(SOURCE)) {
    pose.R[b].copy(world[lib.index[src]].q).multiply(restQ[b]).multiply(toRest[b]);
  }
  pose.hips.copy(world[lib.index.pelvis].p);
  return pose;
}

/** Legs of one pose under the upper body of another. */
function join(legs, torso) {
  const out = rig.pose();
  out.hips.copy(legs.hips);
  for (const b of LOW) out.R[b].copy(legs.R[b]);
  for (const b of TOP) out.R[b].copy(torso.R[b]);
  return out;
}

function blend(a, b, k) {
  const out = rig.pose();
  out.hips.copy(a.hips).lerp(b.hips, k);
  for (const n of rig.names) out.R[n].copy(a.R[n]).slerp(b.R[n], k);
  return out;
}

/** Turns the chest, spread over the spine, taking shoulders and arms along. */
function twist(pose, q) {
  const share = { spine1: 0.33, spine2: 0.66 };
  for (const b of TOP) {
    if (b === 'head') continue;
    pose.R[b].premultiply(new Quaternion().slerp(q, share[b] ?? 1));
  }
}

// ---------------------------------------------------------------- weapons
// Weapon space: origin at the pistol grip, +Z out of the barrel, +Y up.
// Hands are fists: the grip runs through a point 8.5 cm past the wrist.
const FIST = 0.085;
/** Fingers point along `fingers`, the palm faces `palm`. Returns a wrist place around `at`. */
function hold(s, at, fingers, palm) {
  const y = fingers.clone().normalize().negate();
  // Canonical left palm faces -X, right palm +X.
  const x = palm.clone().multiplyScalar(-side(s));
  x.addScaledVector(y, -x.dot(y)).normalize();
  const q = limbFrame(fingers, x.clone().cross(y));
  return { p: at.clone().sub(V(0, -FIST, 0).applyQuaternion(q)), q };
}
const pistolGrip = hold('R', V(0, -0.045, 0), V(0.1, -0.12, 1), V(1, 0, 0));
const under = (z, y = 0) => hold('L', V(0, y, z), V(-0.75, 0.25, 0.65), V(-0.1, 1, 0));
const post = (z, y) => hold('L', V(0, y, z), V(-0.45, 0.1, 0.9), V(-1, 0, 0));

export const WEAPONS = {
  rifle: { left: under(0.36, 0.015), muzzle: [0, 0.075, 0.84] },
  sniper: { left: under(0.4, 0.015), muzzle: [0, 0.075, 1.32] },
  rocket: { left: post(0.3, -0.05), muzzle: [0, 0.2, 0.86] },
  baton: { muzzle: [0, 0.05, 0.42] },
};

/** Weapon place from a table entry. 'root' keeps the barrel level while the chest moves. */
function weaponPlace(entry, pose, joints) {
  const chest = entry.on === 'chest' ? pose.R.spine3 : new Quaternion();
  return inside({ p: joints.spine3, q: chest }, entry);
}
const root = (...a) => ({ ...place(...a), on: 'root' });
const chest = (...a) => ({ ...place(...a), on: 'chest' });

/** Puts one hand on a wrist place. */
function arm(pose, s, wrist, pole) {
  const from = rig.joints(pose)[`arm${s}`];
  const solved = reach(from, wrist.p, UPPER_ARM, FOREARM, pole, 1);
  pose.R[`arm${s}`].copy(solved.upper);
  // The forearm takes part of the wrist's roll, as real ones do.
  const across = V(1, 0, 0).applyQuaternion(wrist.q);
  const along = V(0, -1, 0).applyQuaternion(solved.lower);
  const rolled = limbFrame(along, across.clone().cross(along.clone().negate()));
  pose.R[`fore${s}`].copy(solved.lower).slerp(rolled, 0.45);
  pose.R[`hand${s}`].copy(wrist.q);
}

function put(pose, bone, at) {
  pose.free[bone] = at.p.clone();
  pose.R[bone].copy(at.q);
}
const wristOf = (pose, s) => ({ p: rig.joints(pose)[`hand${s}`], q: pose.R[`hand${s}`].clone() });

// ---------------------------------------------------------------- finishing
/** Coat panels are pushed up and apart by the thighs. Smoothed over time so they trail. */
function skirts(poses, loop) {
  const angle = (pose, s) => {
    const d = V(0, -1, 0).applyQuaternion(pose.R[`thigh${s}`]).applyQuaternion(pose.R.pelvis.clone().invert());
    return Math.atan2(d.z, -d.y);
  };
  for (const s of ['L', 'R']) {
    for (const [name, sign] of [['skirtF', 1], ['skirtB', -1]]) {
      let a = sign * 0.12;
      for (let pass = 0; pass < (loop ? 2 : 1); pass++) {
        for (const pose of poses) {
          const push = sign * clamp(sign * angle(pose, s) * 0.6 + 0.1, 0.1, 0.75);
          // Pushed out at once, falling back late.
          a += (push - a) * (sign * push > sign * a ? 0.85 : 0.35);
          pose.R[name + s].copy(pose.R.pelvis).multiply(euler(-a, 0, 0)).multiply(euler(0, 0, side(s) * Math.abs(a) * 0.45));
        }
      }
    }
  }
}

/** Cape: hangs, streams out behind with `wind`, ripples a whole number of times per loop. */
function cape(poses, wind) {
  poses.forEach((pose, i) => {
    const t = (i / poses.length) * TAU;
    const standing = clamp(UP.clone().applyQuaternion(pose.R.spine3).y);
    const yaw = V(0, 0, 1).applyQuaternion(pose.R.spine3);
    const hang = euler(0.06 + wind * 0.75 + Math.sin(t) * (0.03 + wind * 0.05), Math.atan2(yaw.x, yaw.z) * 0.7, 0);
    pose.R.cape1.copy(pose.R.spine3).slerp(hang, standing);
    pose.R.cape2.copy(pose.R.cape1).multiply(euler(standing * (0.04 + wind * 0.3 + Math.sin(t * 2 - 1) * (0.05 + wind * 0.14)), 0, 0));
  });
}

/** Lifts a pose whose limbs went through the floor. */
function ground(pose) {
  const j = rig.joints(pose);
  const reachDown = { head: 0.13, spine3: 0.14, pelvis: 0.12, calfL: 0.07, calfR: 0.07, footL: 0.06, footR: 0.06, handL: 0.05, handR: 0.05, foreL: 0.05, foreR: 0.05 };
  const lowest = Math.min(...Object.entries(reachDown).map(([b, r]) => j[b].y - r));
  if (lowest < 0) pose.hips.y -= lowest;
}

// ---------------------------------------------------------------- gaits
/** When the left foot lands and leaves the ground, as shares of the loop. The right does so half a loop later. */
const WALK = { clip: 'Walk_Loop', lands: 0.07, leaves: 0.55 }, RUN = { clip: 'Jog_Fwd_Loop', lands: 0.03, leaves: 0.19 };
/**
 * The library walks at 1 m/s and runs at 6, and troopers mostly move in between.
 * Mixing the two clips gives the paces between. `mix` 0 walks, 1 runs.
 */
const GAITS = {
  walk: { mix: 0, seconds: lib.duration(WALK.clip), lean: 0.08, wind: 0.25, head: 0.05, bounce: 0.008 },
  march: { mix: 0.3, seconds: 1, lean: 0.08, wind: 0.35, head: 0.05, bounce: 0.011 },
  trot: { mix: 0.64, seconds: 0.92, lean: 0.08, wind: 0.5, head: 0.04, bounce: 0.014 },
  jog: { mix: 0.86, seconds: 0.92, lean: 0.08, wind: 0.65, head: 0.03, bounce: 0.017 },
  run: { mix: 1, seconds: lib.duration(RUN.clip), lean: 0.08, wind: 0.8, head: 0.02, bounce: 0.02 },
};

/** A gait at a share of its loop. Each clip is retimed so that both have the same foot on the ground. */
function stepping(t, mix) {
  const lands = WALK.lands + (RUN.lands - WALK.lands) * mix, leaves = WALK.leaves + (RUN.leaves - WALK.leaves) * mix;
  const half = Math.floor((t - lands) * 2) / 2, u = t - half;
  const at = (gait) => {
    const s = u < leaves
      ? gait.lands + ((u - lands) / (leaves - lands)) * (gait.leaves - gait.lands)
      : gait.leaves + ((u - leaves) / (lands + 0.5 - leaves)) * (gait.lands + 0.5 - gait.leaves);
    return body(gait.clip, ((s + half + 1) % 1) * lib.duration(gait.clip));
  };
  return blend(at(WALK), at(RUN), mix);
}
/**
 * Ground covered by one loop: how fast planted feet slide back under the body.
 * And how far to raise the body so that mixing two clips does not push them through the floor.
 */
function footing(mix) {
  const n = 120, speeds = [];
  const poses = Array.from({ length: n }, (_, i) => rig.joints(stepping(i / n, mix)));
  const low = Math.min(...poses.flatMap((p) => [p.ballL.y, p.ballR.y]));
  for (const foot of ['ballL', 'ballR']) {
    for (let i = 0; i < n; i++) {
      const a = poses[i][foot], b = poses[(i + 1) % n][foot];
      if (a.y < low + 0.02 && b.y < low + 0.02) speeds.push((a.z - b.z) * n);
    }
  }
  speeds.sort((a, b) => a - b);
  return { stride: speeds[speeds.length >> 1], lift: J.ballL.y - low };
}

// ---------------------------------------------------------------- the sets
const ELBOW = { L: V(0.45, -1, -0.1), R: V(-0.8, -0.75, -0.25) };

const SETS = {
  rifle: {
    weapon: WEAPONS.rifle, blade: -0.5,
    idle: chest(-0.15, -0.1, 0.27, 0.35, 0.75, -0.1),
    carry: chest(-0.17, -0.06, 0.27, 0.02, 0.62, -0.2),
    aim: root(-0.1, 0.1, 0.34),
    kick: [0, 0.012, -0.05, -0.07],
    mag: place(0, -0.02, 0.16), aimHead: euler(0.1, -0.05, -0.16),
  },
  sniper: {
    weapon: WEAPONS.sniper, blade: -0.6,
    idle: chest(-0.16, -0.08, 0.27, 0.3, 0.75, -0.1),
    carry: chest(-0.17, -0.04, 0.27, -0.05, 0.75, -0.2),
    aim: root(-0.1, 0.12, 0.33),
    kick: [0, 0.03, -0.1, -0.16],
    mag: place(0, -0.02, 0.16), aimHead: euler(0.12, -0.05, -0.2),
  },
  rocket: {
    weapon: WEAPONS.rocket, blade: -0.25,
    idle: root(-0.2, 0.02, 0.3, -0.12, 0.1, 0),
    carry: root(-0.2, 0.02, 0.29, -0.2, 0.12, 0),
    aim: root(-0.2, 0.04, 0.34),
    kick: [0, 0.02, -0.09, -0.12],
    mag: place(0, 0.2, 0.52), aimHead: euler(0.02, 0, -0.04),
  },
  shield: {
    weapon: WEAPONS.baton, blade: 0.35,
    idle: chest(-0.3, -0.27, 0.22, 0.35, 0.15, 0),
    carry: chest(-0.3, -0.25, 0.2, 0.2, 0.1, 0),
    aim: root(-0.29, -0.06, 0.4),
    kick: [0, 0.02, -0.07, -0.25],
    aimHead: euler(0.1, -0.1, 0),
    // Where the shield's handle is, from the chest joint.
    guard: { idle: root(0.33, -0.36, 0.3, 0.02, 0.35, -0.06), carry: root(0.2, -0.3, 0.4, -0.08, 0.12, 0), aim: root(0.13, -0.24, 0.45, -0.05, 0, 0) },
  },
};
/** Left hand on the shield's handle, which is a level bar. */
const shieldGrip = hold('L', V(), V(-0.3, 0.25, 0.9), V(0, -1, 0));

function bakeSet(name) {
  const set = SETS[name];
  const sheet = new Sheet(rig);
  const hasMag = !!set.mag;

  /** Weapon, both arms and the prop, onto a finished body. */
  function equip(pose, weaponEntry, { wrist, prop, guard } = {}) {
    const joints = rig.joints(pose);
    const weapon = weaponEntry.on ? weaponPlace(weaponEntry, pose, joints) : weaponEntry;
    put(pose, 'weapon', weapon);
    arm(pose, 'R', inside(weapon, pistolGrip), ELBOW.R);
    if (set.guard) {
      const shield = weaponPlace(guard ?? set.guard.aim, pose, joints);
      arm(pose, 'L', inside(shield, shieldGrip), V(0.7, -1, 0));
      // If the arm could not reach, the shield follows the hand.
      const landed = wristOf(pose, 'L');
      put(pose, 'prop', outside(landed, shieldGrip));
    } else {
      put(pose, 'prop', prop ? inside(weapon, prop) : inside(weapon, set.mag));
      arm(pose, 'L', wrist ? wrist(weapon) : inside(weapon, set.weapon.left), ELBOW.L);
    }
  }

  function clip(clipName, seconds, options, pose) {
    const count = Math.max(2, Math.round(seconds * FPS));
    const poses = [];
    for (let i = 0; i < count; i++) {
      const t = options.loop ? i / count : i / (count - 1);
      poses.push(pose(t, t * seconds));
    }
    skirts(poses, options.loop);
    cape(poses, options.wind ?? 0);
    sheet.add(clipName, poses, { fps: +(options.loop ? count / seconds : (count - 1) / seconds).toFixed(4), ...options });
  }

  const standing = (seconds) => {
    const d = lib.duration('Pistol_Idle_Loop');
    const pose = body('Pistol_Idle_Loop', seconds % d);
    twist(pose, euler(0.12, set.blade, 0));
    return pose;
  };
  const lookAhead = (pose, q, share = 1) => pose.R.head.slerp(q, share);

  // --- loops
  const idleLength = lib.duration('Idle_Loop');
  clip('idle', idleLength, { loop: true }, (t) => {
    const pose = body('Idle_Loop', t * idleLength);
    // Feet a little wider than the library's civilian.
    for (const s of ['L', 'R']) for (const b of ['thigh', 'calf']) pose.R[b + s].premultiply(euler(0, 0, side(s) * 0.09));
    twist(pose, euler(0.08, set.blade * 0.35, 0));
    // Scans left and right once per loop.
    lookAhead(pose, euler(0.06, Math.sin(t * TAU) * 0.35, 0), 0.8);
    equip(pose, set.idle, { guard: set.guard?.idle });
    return pose;
  });

  for (const [clipName, { mix, seconds, lean, wind, head, bounce }] of Object.entries(GAITS)) {
    const { stride, lift } = footing(mix);
    clip(clipName, seconds, { loop: true, wind, stride }, (t) => {
      const pose = stepping(t, mix);
      pose.hips.y += lift;
      twist(pose, euler(lean, 0, 0));
      lookAhead(pose, euler(head, 0, 0), 0.85);
      const carry = { ...set.carry, p: set.carry.p.clone().add(V(0, Math.sin(t * TAU * 2 + 0.6) * bounce, 0)) };
      equip(pose, carry, { guard: set.guard?.carry });
      return pose;
    });
  }

  // --- aiming, firing
  const kneels = name === 'rocket';
  const stance = (seconds) => {
    const top = standing(seconds);
    if (!kneels) return top;
    const legs = body('Fixing_Kneeling', 1);
    legs.R.pelvis.slerp(euler(0.05, -0.1, 0), 0.7);
    return join(legs, top);
  };
  const aimLength = lib.duration('Pistol_Idle_Loop');
  clip('aim', aimLength, { loop: true }, (t) => {
    const pose = stance(t * aimLength);
    lookAhead(pose, set.aimHead);
    equip(pose, set.aim);
    return pose;
  });

  const [kx, ky, kz, kr] = set.kick;
  const heavy = name === 'rocket' || name === 'sniper';
  clip('fire', heavy ? 0.6 : 0.2, {}, (t) => {
    const pose = stance(0);
    const k = Math.exp(-t * (heavy ? 5 : 3.5)) * Math.sin(Math.min(t * (heavy ? 12 : 9), Math.PI / 2)) * (1 - smooth(t * 1.0) * (t > 0.7 ? 1 : 0.6));
    twist(pose, euler(-k * (heavy ? 0.16 : 0.07), 0, 0));
    lookAhead(pose, set.aimHead);
    const shot = { on: set.aim.on, p: set.aim.p.clone().add(V(kx, ky, kz).multiplyScalar(k)), q: set.aim.q.clone().multiply(euler(kr * k, 0, 0)) };
    const guard = set.guard && { ...set.guard.aim, p: set.guard.aim.p.clone().add(V(0.05 * k, 0, 0)) };
    // The rocket leaves the tube at once.
    equip(pose, shot, { guard, prop: name === 'rocket' ? place(0, 0.2, t > 0 ? -0.2 : 0.52) : undefined });
    return pose;
  });

  // --- reload
  if (hasMag && name !== 'rocket') {
    const grab = hold('L', V(0, -0.13, 0), V(-0.55, 0.1, 0.8), V(-0.4, 0.9, 0));
    const tilt = places([[0, set.aim], [0.18, root(-0.12, 0.02, 0.32, -0.35, 0.35, 0.5)], [0.75, root(-0.12, 0.02, 0.32, -0.3, 0.35, 0.45)], [1, set.aim]]);
    const mag = places([[0.2, set.mag], [0.34, place(0, -0.2, 0.14, 0.2)], [0.46, place(0.2, -0.42, -0.1, 0.8)], [0.62, place(0, -0.2, 0.15, 0.15)], [0.72, set.mag]]);
    const onMag = number([[0.05, 0], [0.18, 1], [0.76, 1], [0.92, 0]]);
    clip('reload', 1.8, {}, (t) => {
      const pose = standing(0);
      lookAhead(pose, euler(0.12 + 0.3 * onMag(t), 0.1 * onMag(t), -0.05));
      const bump = Math.exp(-(((t - 0.72) / 0.03) ** 2)) * 0.02;
      const weapon = { ...tilt(t), on: 'root' };
      weapon.p = weapon.p.clone().add(V(0, bump, 0));
      equip(pose, weapon, { prop: mag(t), wrist: (w) => mixPlace(inside(w, set.weapon.left), inside(inside(w, mag(t)), grab), onMag(t)) });
      return pose;
    });
  } else if (name === 'rocket') {
    const grab = hold('L', V(0, -0.02, -0.06), V(-0.5, 0.5, 0.4), V(-0.3, 0.8, 0));
    const tilt = places([[0, set.aim], [0.2, root(-0.2, -0.1, 0.24, 0.35, 0.4, 0)], [0.8, root(-0.2, -0.1, 0.24, 0.35, 0.4, 0)], [1, set.aim]]);
    // A fresh rocket comes from the pack, round the front, and in.
    const shell = places([[0.12, place(0, 0.2, -0.2)], [0.22, place(0.5, -0.1, -0.2, -1.2)], [0.45, place(0.3, 0.1, 0.55, -0.5)], [0.62, place(0, 0.2, 0.8)], [0.76, set.mag]]);
    const hidden = (t) => t < 0.24;
    const onShell = number([[0.06, 0], [0.22, 1], [0.78, 1], [0.93, 0]]);
    clip('reload', 2.4, {}, (t) => {
      const pose = stance(0);
      twist(pose, euler(0.05 * onShell(t), -0.35 * onShell(t), 0));
      lookAhead(pose, euler(0.05 + 0.2 * onShell(t), 0.25 * onShell(t), 0));
      const weapon = { ...tilt(t), on: 'root' };
      const at = hidden(t) ? place(0, 0.2, -0.2) : shell(t);
      equip(pose, weapon, { prop: at, wrist: (w) => mixPlace(inside(w, set.weapon.left), inside(inside(w, shell(t)), grab), onShell(t)) });
      return pose;
    });
  } else {
    // One hand only: tuck in behind the shield, slap the breech shut on its edge.
    const tuck = places([[0, set.aim], [0.25, root(-0.16, -0.16, 0.3, -0.9, 0.5, 0)], [0.55, root(-0.12, -0.12, 0.34, -0.8, 0.7, 0)], [0.63, root(-0.06, -0.1, 0.38, -0.6, 0.7, 0)], [1, set.aim]]);
    clip('reload', 1.6, {}, (t) => {
      const pose = standing(0);
      const low = Math.sin(clamp(t) * Math.PI);
      twist(pose, euler(0.18 * low, 0, 0));
      lookAhead(pose, euler(0.12 + 0.35 * low, -0.1, 0));
      equip(pose, { ...tuck(t), on: 'root' });
      return pose;
    });
  }

  // --- knocks
  const hitLength = 0.42;
  clip('hit', hitLength, {}, (t) => {
    const jolt = Math.sin(Math.min(t * 5, 1) * Math.PI / 2) * (1 - smooth((t - 0.2) / 0.8));
    const pose = standing(0);
    twist(pose, euler(-0.5 * jolt, 0.35 * jolt, 0.12 * jolt));
    pose.hips.z -= 0.09 * jolt;
    pose.hips.y -= 0.05 * jolt;
    lookAhead(pose, euler(-0.35 * jolt + 0.1, 0.3 * jolt, 0.1 * jolt));
    const held = weaponPlace(set.aim, standing(0), rig.joints(standing(0)));
    // The gun swings with the chest instead of staying level.
    const j = rig.joints(pose);
    const off = held.p.clone().sub(rig.joints(standing(0)).spine3).applyQuaternion(euler(-0.5 * jolt, 0.35 * jolt, 0));
    equip(pose, { p: off.add(j.spine3), q: euler(-0.6 * jolt, 0.4 * jolt, 0) }, { guard: set.guard && { ...set.guard.aim, q: euler(-0.4 * jolt, 0.2 * jolt, 0) } });
    return pose;
  });

  // Limbs flailing; the caller tumbles the whole body.
  clip('thrown', 1, { loop: true, wind: 0.5 }, (t) => {
    const w = t * TAU;
    const pose = body('Jump_Loop', 0.4);
    pose.hips.set(0, 0.95, 0);
    twist(pose, euler(-0.25 + Math.sin(w) * 0.12, Math.sin(w) * 0.3, 0));
    pose.R.head.copy(pose.R.spine3).multiply(euler(-0.2 + Math.cos(w) * 0.2, 0, Math.sin(w) * 0.2));
    for (const s of ['L', 'R']) {
      const a = w + (s === 'L' ? 0 : Math.PI);
      const thigh = pose.R.pelvis.clone().multiply(euler(-0.45 + Math.sin(a) * 0.65, 0, side(s) * 0.25));
      pose.R[`thigh${s}`].copy(thigh);
      pose.R[`calf${s}`].copy(thigh).multiply(euler(0.8 + Math.cos(a) * 0.5, 0, 0));
      pose.R[`foot${s}`].copy(pose.R[`calf${s}`]).multiply(euler(0.5, 0, 0));
      pose.R[`ball${s}`].copy(pose.R[`foot${s}`]);
      const upper = pose.R.spine3.clone().multiply(euler(-0.3 + Math.sin(a + 1) * 0.8, 0, side(s) * (1.35 + Math.cos(a) * 0.45)));
      pose.R[`arm${s}`].copy(upper);
      pose.R[`fore${s}`].copy(upper).multiply(euler(-0.7 - Math.sin(a) * 0.4, 0, 0));
      pose.R[`hand${s}`].copy(pose.R[`fore${s}`]);
    }
    put(pose, 'weapon', outside(wristOf(pose, 'R'), pistolGrip));
    put(pose, 'prop', set.guard ? outside(wristOf(pose, 'L'), shieldGrip) : inside({ p: pose.free.weapon, q: pose.R.weapon }, set.mag));
    return pose;
  });

  // --- deaths: the hands let go and the gear lands flat beside the body
  const fall = (clipName, seconds, bodyAt, gunRest, shieldRest) => {
    clip(clipName, seconds, {}, (t, s) => {
      const pose = bodyAt(t, s);
      ground(pose);
      const free = smooth((t - 0.3) / 0.45);
      const start = standing(0);
      equip(start, set.aim);
      const held = outside(wristOf(pose, 'R'), pistolGrip);
      const early = mixPlace({ p: start.free.weapon, q: start.R.weapon }, held, smooth(t / 0.3));
      const gun = mixPlace(early, gunRest, free);
      put(pose, 'weapon', gun);
      if (set.guard) {
        const grip = outside(wristOf(pose, 'L'), shieldGrip);
        const from = mixPlace({ p: start.free.prop, q: start.R.prop }, grip, smooth(t / 0.3));
        put(pose, 'prop', mixPlace(from, shieldRest, smooth((t - 0.35) / 0.5)));
      } else put(pose, 'prop', inside(gun, set.mag));
      // Arms leave the gun over the first moments instead of snapping off it.
      const let_go = smooth(t / 0.25);
      for (const b of ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR']) pose.R[b].copy(start.R[b].clone().slerp(pose.R[b], let_go));
      return pose;
    });
  };
  const drop = name === 'rocket' ? 0.13 : 0.06;
  fall('dead', 1.5, (t) => body('Death01', 0.25 + smoothFall(t) * (lib.duration('Death01') - 0.25)),
    place(-0.75, drop, -0.7, 0, 0.5, 1.5), place(0.75, 0.06, -0.35, Math.PI / 2, 0, 0.4));

  // Knees go, then face down. The library only falls backwards.
  const lying = rig.pose();
  for (const b of rig.names) lying.R[b].copy(euler(Math.PI / 2, 0, 0));
  lying.hips.set(0.02, 0.14, 0.25);
  const bend = (b, x, y, z) => lying.R[b].copy(euler(Math.PI / 2, 0, 0)).multiply(euler(x, y, z));
  bend('armL', 0, 0, 2.3); bend('foreL', 0, 0, 3.1); bend('handL', 0, 0, 3.1);
  bend('armR', 0, 0, -0.6); bend('foreR', 0, 0, -0.25); bend('handR', 0, 0, -0.25);
  bend('thighL', 0, 0, 0.12); bend('calfL', 0, 0, 0.2); bend('thighR', 0, 0, -0.5); bend('calfR', 0, 0, 0.5);
  bend('head', 0, 0.8, 0); bend('footL', 0.9, 0, 0.3); bend('footR', 0.9, 0, 0.3); bend('ballL', 0.9, 0, 0.3); bend('ballR', 0.9, 0, 0.3);
  const kneeling = join(body('Fixing_Kneeling', 1), standing(0));
  twist(kneeling, euler(-0.2, 0.3, 0));
  kneeling.R.head.copy(euler(0.5, 0.2, 0.2));
  const hang = euler(0.1, 0, 0);
  for (const s of ['L', 'R']) for (const b of ['arm', 'fore', 'hand']) kneeling.R[b + s].copy(hang);
  fall('deadFront', 1.3, (t) => {
    const down = smooth(t / 0.38), over = smooth((t - 0.32) / 0.4) ** 1.5;
    return blend(blend(standing(0), kneeling, down), lying, over);
  }, place(-0.7, drop, 0.75, 0, -0.4, 1.5), place(0.5, 0.06, 1.1, -Math.PI / 2, 0, 0.3));

  return sheet;
}
/** Hits the floor early in the clip, then settles. */
const smoothFall = (t) => 1 - (1 - t) ** 1.6;

export const bakeTroopers = () => Object.fromEntries(Object.keys(SETS).map((n) => [n, bakeSet(n)]));
