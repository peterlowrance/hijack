// Pose maths shared by the infantry bakes.
//
// A pose is { hips, R }: where the first bone's joint is, and one rotation per
// bone in model space that turns the drawn (canonical) stance into the pose.
// Joints follow from the bone lengths, so any rotation can be replaced without
// anything coming apart.
import { DataUtils, Euler, Matrix4, Quaternion, Vector3 } from 'three';

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const euler = (x = 0, y = 0, z = 0, order = 'YXZ') => new Quaternion().setFromEuler(new Euler(x, y, z, order));
export const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** bones: [name, parent, joint position in the canonical stance][] */
export class Rig {
  constructor(bones, topFrom = bones.length) {
    this.bones = bones.map(([name, parent, joint]) => ({ name, parent, joint }));
    this.names = this.bones.map((b) => b.name);
    this.at = Object.fromEntries(this.names.map((n, i) => [n, i]));
    /** Index of the first bone that belongs to the upper body. */
    this.top = topFrom;
  }

  pose() {
    return { hips: this.bones[0].joint.clone(), R: Object.fromEntries(this.names.map((n) => [n, new Quaternion()])), free: {} };
  }

  /** Joint positions. Bones in `free` (dropped weapons, magazines) carry their own position. */
  joints(pose) {
    const out = {};
    for (const b of this.bones) {
      if (pose.free[b.name]) { out[b.name] = pose.free[b.name].clone(); continue; }
      if (!b.parent) { out[b.name] = pose.hips.clone(); continue; }
      const from = this.bones[this.at[b.parent]].joint;
      out[b.name] = b.joint.clone().sub(from).applyQuaternion(pose.R[b.parent]).add(out[b.parent]);
    }
    return out;
  }
}

/** Rotation whose -Y runs along `dir` and whose +Z is as close to `front` as it can be. */
export function limbFrame(dir, front) {
  const y = dir.clone().normalize().negate();
  const x = y.clone().cross(front).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

/**
 * Two-bone IK. Returns the two rotations and where the end really landed.
 * `pole` is the direction the middle joint is pushed. `bend` is +1 when the
 * lower bone folds towards the front (elbow) and -1 when it folds back (knee).
 */
export function reach(from, to, a, b, pole, bend) {
  const line = to.clone().sub(from);
  const d = clamp(line.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998);
  const dir = line.normalize();
  const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const along = (a * a + d * d - b * b) / (2 * d);
  const mid = from.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(a * a - along * along, 0)));
  const end = from.clone().addScaledVector(dir, d);
  const front = out.clone().multiplyScalar(-bend);
  return { upper: limbFrame(mid.clone().sub(from), front), lower: limbFrame(end.clone().sub(mid), front), mid, end };
}

/** keys: [time 0..1, value][]; blends values with `mix(a, b, k)`. */
export function track(keys, mix) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, b] = keys[i], [t0, a] = keys[i - 1];
      if (t <= t1) return mix(a, b, smooth((t - t0) / Math.max(t1 - t0, 1e-6)));
    }
    return keys[keys.length - 1][1];
  };
}
export const number = (keys) => track(keys, (a, b, k) => a + (b - a) * k);
/** A place: { p, q }. */
export const place = (x, y, z, rx = 0, ry = 0, rz = 0) => ({ p: V(x, y, z), q: euler(rx, ry, rz) });
export const mixPlace = (a, b, k) => ({ p: a.p.clone().lerp(b.p, k), q: a.q.clone().slerp(b.q, k) });
export const places = (keys) => track(keys, mixPlace);
/** Child place inside a parent place. */
export const inside = (parent, child) => ({
  p: child.p.clone().applyQuaternion(parent.q).add(parent.p),
  q: parent.q.clone().multiply(child.q),
});
/** The parent that puts `child` (given relative to it) at `world`. */
export const outside = (world, child) => {
  const q = world.q.clone().multiply(child.q.clone().invert());
  return { p: world.p.clone().sub(child.p.clone().applyQuaternion(q)), q };
};

/**
 * Collects posed frames as texture rows. Every bone takes two texels:
 * rotation, then position. The last texel of a row is the posed hip joint.
 * Upper-body positions are stored relative to that joint, so any legs can
 * carry any upper body.
 */
export class Sheet {
  constructor(rig) {
    this.rig = rig;
    this.width = rig.names.length * 2 + 1;
    this.rows = [];
    this.clips = {};
  }

  add(name, poses, { fps, loop = false, stride = 0 }) {
    const first = this.rows.length;
    // One spare row, so the shader may always read the row after the current one.
    const all = [...poses, loop ? poses[0] : poses[poses.length - 1]];
    for (const pose of all) this.rows.push(this.row(pose));
    this.clips[name] = { first, frames: poses.length, fps, loop, stride: +stride.toFixed(3) };
  }

  row(pose) {
    const out = [];
    const joints = this.rig.joints(pose);
    const hip = joints[this.rig.names[0]];
    this.rig.bones.forEach((b, i) => {
      const q = pose.R[b.name].clone().normalize();
      const p = joints[b.name].clone().sub(b.joint.clone().applyQuaternion(q));
      if (i >= this.rig.top) p.sub(hip);
      out.push(q.x, q.y, q.z, q.w, p.x, p.y, p.z, 0);
    });
    out.push(hip.x, hip.y, hip.z, 0);
    return out;
  }

  meta(offset) {
    const r = (v) => v.toArray().map((x) => +x.toFixed(4));
    return {
      offset, width: this.width, height: this.rows.length, top: this.rig.top, bones: this.rig.names,
      joints: Object.fromEntries(this.rig.bones.map((b) => [b.name, r(b.joint)])), clips: this.clips,
    };
  }

  halves() {
    return Uint16Array.from(this.rows.flat(), (x) => DataUtils.toHalfFloat(x));
  }
}
