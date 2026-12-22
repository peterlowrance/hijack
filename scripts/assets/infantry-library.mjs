// Reads the CC0 humanoid library (glTF binary) and samples its clips in Node.
import { readFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

const COMPONENTS = { SCALAR: 1, VEC3: 3, VEC4: 4 };

export function openLibrary(path) {
  const file = readFileSync(path);
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'));
  const bin = file.subarray(20 + jsonLength + 8);
  const floats = (index) => {
    const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView];
    if (a.componentType !== 5126) throw new Error('expected float animation data');
    const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const bytes = a.count * COMPONENTS[a.type] * 4;
    return new Float32Array(bin.buffer.slice(start, start + bytes));
  };

  const parent = new Array(gltf.nodes.length).fill(-1);
  gltf.nodes.forEach((n, i) => n.children?.forEach((c) => (parent[c] = i)));
  const names = gltf.nodes.map((n) => n.name);
  const order = [];
  const visit = (i) => { order.push(i); gltf.nodes[i].children?.forEach(visit); };
  gltf.scenes[0].nodes.forEach(visit);
  const rest = gltf.nodes.map((n) => ({
    t: new Vector3(...(n.translation ?? [0, 0, 0])),
    r: new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
  }));

  const clips = new Map();
  for (const a of gltf.animations) {
    const tracks = [];
    let duration = 0;
    for (const c of a.channels) {
      if (c.target.path === 'scale') continue; // always 1 in this pack
      const s = a.samplers[c.sampler];
      const times = floats(s.input);
      duration = Math.max(duration, times[times.length - 1]);
      tracks.push({ node: c.target.node, path: c.target.path, times, values: floats(s.output) });
    }
    clips.set(a.name, { duration, tracks });
  }

  /** Local transforms by bone name, at a time in seconds. */
  function sample(clipName, time) {
    const pose = rest.map((r) => ({ t: r.t.clone(), r: r.r.clone() }));
    if (clipName) {
      const clip = clips.get(clipName);
      if (!clip) throw new Error(`no clip ${clipName}`);
      const at = Math.min(Math.max(time, 0), clip.duration);
      for (const { node, path, times, values } of clip.tracks) {
        let i = 0;
        while (i < times.length - 2 && times[i + 1] < at) i++;
        const j = Math.min(i + 1, times.length - 1);
        const k = j > i ? Math.min(Math.max((at - times[i]) / (times[j] - times[i]), 0), 1) : 0;
        if (path === 'rotation') {
          pose[node].r.fromArray(values, i * 4).slerp(new Quaternion().fromArray(values, j * 4), k).normalize();
        } else {
          pose[node].t.fromArray(values, i * 3).lerp(new Vector3().fromArray(values, j * 3), k);
        }
      }
    }
    return pose;
  }

  /** Forward kinematics: position and rotation of every node in model space. */
  function solve(pose) {
    const world = new Array(pose.length);
    const one = new Vector3(1, 1, 1);
    for (const i of order) {
      const m = new Matrix4().compose(pose[i].t, pose[i].r, one);
      if (parent[i] >= 0) m.premultiply(world[parent[i]].m);
      const p = new Vector3(), q = new Quaternion();
      m.decompose(p, q, new Vector3());
      world[i] = { m, p, q };
    }
    return world;
  }

  const index = Object.fromEntries(names.map((n, i) => [n, i]));
  return { sample, solve, index, parent, duration: (name) => clips.get(name).duration };
}

export const LIBRARY = 'assets-src/universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb';
