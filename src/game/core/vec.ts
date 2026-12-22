/** Plain vectors, structurally compatible with THREE.Vector3Like. x right, y up, metres. */
export interface Vec { x: number; y: number; z: number }

export const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z });
export const copy = (a: Vec): Vec => ({ x: a.x, y: a.y, z: a.z });
export const set = (out: Vec, a: Vec): Vec => { out.x = a.x; out.y = a.y; out.z = a.z; return out; };
/** a + b * k */
export const add = (a: Vec, b: Vec, k = 1): Vec => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: Vec): number => Math.sqrt(dot(a, a));
export const dist = (a: Vec, b: Vec): number => len(sub(a, b));
export const norm = (a: Vec): Vec => scale(a, 1 / (len(a) || 1));
export const lerp = (a: Vec, b: Vec, t: number): Vec => add(a, sub(b, a), t);

/** Yaw 0 looks along -z, like a three.js camera. Positive yaw turns left, positive pitch looks up. */
export const forward = (yaw: number, pitch = 0): Vec =>
  ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export const yawOf = (dir: Vec): number => Math.atan2(-dir.x, -dir.z);
export const pitchOf = (dir: Vec): number => Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
/** Turn a body-space offset (x right, y up, -z forward) into world axes. */
export const turn = (v: Vec, yaw: number): Vec => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: v.x * c + v.z * s, y: v.y, z: v.z * c - v.x * s };
};
