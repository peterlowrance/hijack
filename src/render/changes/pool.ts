import * as THREE from 'three';
import type { LiquidDef } from '../../game/core/types';
import { shared } from '../ink/material';
import { SurfaceClass } from '../ink/shaders';
import type { PlanSolid } from '../kits/types';
import { FAR, fieldOf, shoreOf } from './shore';

const RINGS = 16;
/** How far its sides go down and out where it ends in the open, and how long a ring runs. */
const DEEP = 1.2, OUT = 1.6, RUNS = 1.3;

const common = /* glsl */ `
uniform float uTime;
// Where the front of a wave is that runs from west to east, and how high it stands. 0: no wave.
uniform vec2 uWave;
// Where it pours out, how far it has come and how high its front is; and how it is wound up round four drains.
uniform vec4 uSpill;
uniform vec3 uSwirl;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

const vertex = /* glsl */ `
uniform float uRush;
varying vec3 vWorld;
varying vec3 vView;
varying float vDeep;
varying float vCrest;
${common}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  // It heaves while it comes in. After that it is flat, so that what looks dry is dry.
  if (position.y > -0.5) w.y += (noise(w.xz * 0.16 + uTime * 0.9) - 0.5) * 0.7 * uRush + (noise(w.xz * 0.3 - uTime * 0.5) - 0.5) * 0.05;
  vCrest = 0.0;
  if (uWave.y > 0.0) {
    // Nothing yet in front of it, a steep face, and a long back that sinks to where the water will stand.
    float behind = uWave.x - w.x + (noise(vec2(w.z * 0.11, uTime * 0.7)) - 0.5) * 9.0 + (noise(vec2(w.z * 0.4, uTime)) - 0.5) * 2.0;
    float face = smoothstep(-3.0, 2.0, behind);
    vCrest = face * exp(-max(behind - 1.5, 0.0) * 0.3);
    w.y += mix(-2.5, uWave.y * exp(-max(behind - 2.0, 0.0) * 0.1), face);
  }
  if (uSpill.z > 0.0) {
    // A swell runs ahead of what pours out of one place.
    float back = uSpill.z - distance(w.xz, uSpill.xy) + (noise(w.xz * 0.3 + uTime) - 0.5) * 2.0;
    vCrest = max(vCrest, smoothstep(-1.5, 1.0, back) * exp(-max(back - 1.0, 0.0) * 0.45));
    if (position.y > -0.5) w.y += vCrest * uSpill.w;
  }
  vWorld = w.xyz; vDeep = -position.y;
  vec4 v = viewMatrix * w;
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
}`;

const fragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
uniform vec3 uScenery[4];
uniform vec3 uGround[4];
uniform vec3 uAcid, uInk, uFogColor, uFog;
uniform vec4 uField;
uniform sampler2D uShore;
uniform float uIsAcid, uRush, uSettled, uOpen;
uniform vec4 uRings[${RINGS}];
varying vec3 vWorld;
varying vec3 vView;
varying float vDeep;
varying float vCrest;
${common}
// Surface types of the ink pipeline: without lines, and glowing.
const float PLAIN = ${(SurfaceClass.glass / 255).toFixed(4)}, GLOW = 1.0;
float cut(float at, float v) { float w = fwidth(v) + 1e-4; return smoothstep(at - w, at + w, v); }
void main() {
  vec2 p = vWorld.xz, shore = texture(uShore, (p - uField.xy) * uField.zw).rg * ${FAR.toFixed(1)};
  float far = length(vView), fine = 1.0 - smoothstep(22.0, 80.0, far);
  // What has floated or fallen in gets its foam once it is there.
  vec2 rim_ = min(p - uField.xy, 1.0 / uField.zw - (p - uField.xy));
  float d = min(min(shore.r, mix(${FAR.toFixed(1)}, shore.g, uSettled)), min(rim_.x, rim_.y) + uOpen * ${FAR.toFixed(1)});
  float torn = noise(p * 1.1 + uTime * 0.35) * 0.62 + noise(p * 2.7 - uTime * 0.5) * 0.38;
  if (uSpill.z > 0.0) {
    float run = uSpill.z - distance(p, uSpill.xy) + (torn - 0.5) * 2.6;
    if (run < 0.0) discard;
    d = min(d, run * 0.6);
  }
  // Round a drain everything is drawn out into arms. The rings and the shore stay where they are.
  vec2 hub = uSwirl.xy * sign(p), arm = p - hub;
  float wound = uSwirl.z / (1.0 + dot(arm, arm) * 0.012), ws = sin(wound), wc = cos(wound);
  vec2 s = uSwirl.z > 0.0 ? hub + vec2(arm.x * wc - arm.y * ws, arm.x * ws + arm.y * wc) : p;
  vec2 bent = s + vec2(noise(s * 0.35 + uTime * 0.12), noise(s * 0.35 + 19.0 - uTime * 0.1)) * 2.4;
  float n = noise(bent * vec2(0.16, 0.3) + uTime * vec2(0.1, 0.04)) * 0.56 + noise(bent * vec2(0.5, 0.95) - uTime * 0.14) * 0.3 + noise(bent * vec2(1.4, 2.5) + uTime * 0.3) * 0.14 * fine;
  // Rings run out from whatever has disturbed it: foam on water, a dark line in acid.
  float ring = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    float t = (uTime - uRings[i].z) / ${RUNS.toFixed(1)}, size = uRings[i].w;
    if (t < 0.0 || t >= 1.0) continue;
    float at = distance(p, uRings[i].xy) + (torn - 0.5) * 0.22 * size, k = 1.0 - (1.0 - t) * (1.0 - t), wide = (0.05 + 0.12 * size) * (1.0 - t);
    ring = max(ring, max(1.0 - smoothstep(wide * 0.7, wide, abs(at - size * k)), 1.0 - smoothstep(wide * 0.5, wide * 0.7, abs(at - size * k * 0.55))));
  }
  vec3 col;
  float cls = 0.0;
  if (uIsAcid > 0.5) {
    // It gives off light. Dark contour lines drift through it, and it boils: each bubble grows, bursts and leaves a ring.
    float line = abs(fract(n * 5.0 + uTime * 0.06) - 0.5), dark = (1.0 - cut(0.085, line)) * cut(0.4, noise(s * 0.45 - uTime * 0.05)) * smoothstep(70.0, 30.0, far);
    vec2 cell = floor(p / 1.7), in_ = fract(p / 1.7) - 0.5;
    float own = hash(cell), beat = uTime * (0.35 + own * 0.3) + own * 9.0, age = fract(beat), turn = hash(cell + floor(beat));
    vec2 o = in_ - (vec2(turn, fract(turn * 17.0)) - 0.5) * 0.5;
    float r = length(o), big = 0.05 + 0.15 * fract(turn * 5.0), grown = big * min(age * 1.6, 1.0);
    float rim = age < 0.7 ? step(abs(r - grown), 0.036) : step(abs(r - big - (age - 0.7) * 0.5), 0.036 * (1.0 - age) * 3.3);
    dark = max(dark, max(rim * step(own, 0.55 + 0.45 * uRush), ring) * fine);
    float bright = age < 0.7 ? step(length(o - vec2(-0.3, 0.35) * grown), grown * 0.28) * step(own, 0.55) * fine : 0.0;
    col = mix(uAcid, vec3(1.0), max(bright, cut(0.76, n) * 0.55));
    // A thick black lip where it ends, and pale froth right behind it.
    float lip = d + (torn - 0.5) * 0.3;
    col = mix(col, vec3(1.0, 1.0, 0.86), cut(0.6, vCrest * 0.85 + torn * 0.3));
    col = mix(col, vec3(1.0, 1.0, 0.86), (1.0 - cut(1.05, lip)) * step(0.4, torn));
    dark = max(dark, 1.0 - cut(0.46, lip));
    col = mix(col, uInk, dark);
    cls = dark > 0.5 ? PLAIN : GLOW;
    // Where nothing holds it, it creeps over the floor: froth on the way down, black where it ends.
    if (vDeep > 0.02) { col = mix(mix(vec3(1.0, 1.0, 0.86), uAcid, step(0.05 + torn * 0.12, vDeep)), uInk, step(0.17 + torn * 0.08, vDeep)); cls = vDeep > 0.17 + torn * 0.08 ? PLAIN : GLOW; }
  } else {
    // Dark, so that everything dry stands out white: two flat inks, and light on the crests.
    col = mix(uScenery[0], uScenery[1], cut(0.33, n));
    col = mix(col, uScenery[2], cut(0.64, n));
    float lap = 0.5 + 0.5 * sin(uTime * 1.1 + noise(p * 0.2) * 6.0), edge = d + (torn - 0.5) * 0.7;
    float foam = 1.0 - cut(0.24 + 0.12 * lap, edge);
    // A second line of it runs out from the first and thins.
    float out_ = 0.62 + lap * 0.5;
    foam = max(foam, (1.0 - cut(0.07, abs(edge - out_))) * step(0.42, torn));
    // A wave stays dark but for its crest, or it would be one white wall.
    foam = max(foam, max(ring, cut(mix(0.9, uWave.y > 0.0 ? 0.76 : 0.66, uRush), n * 0.7 + torn * 0.36)));
    col = mix(col, uInk, 1.0 - cut(0.36 + 0.12 * lap, edge));
    foam = max(foam, cut(0.88, vCrest * 0.8 + noise(vec2(p.y * 1.3, vWorld.y * 0.9 - uTime * 1.6)) * 0.36));
    col = mix(col, uGround[3], foam);
    if (vDeep > 0.05) col = mix(uScenery[1], uGround[3], step(0.62, noise(vec2((p.x + p.y) * 1.6, vWorld.y * 0.6 + uTime * 2.0))));
  }
  float fog = clamp((far - uFog.y * 0.55) / (uFog.y * 1.6), 0.0, 1.0) * uFog.z;
  gColor = vec4(cls > 0.9 ? col : mix(col, uFogColor, fog), 1.0 - fog);
  gInfo = vec4(0.5, 0.5, 0.0, cls);
}`;

/** Water or acid lying over the floor. One mesh and one shader for the whole game; each room lays it out anew. */
export class Pool {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0));
  private readonly own = {
    uField: { value: new THREE.Vector4() }, uShore: { value: null as THREE.DataTexture | null }, uRings: { value: this.rings }, uAcid: { value: new THREE.Vector3() },
    uIsAcid: { value: 0 }, uRush: { value: 0 }, uSettled: { value: 0 }, uOpen: { value: 0 }, uTime: { value: 0 }, uWave: { value: new THREE.Vector2() }, uSpill: { value: new THREE.Vector4() }, uSwirl: { value: new THREE.Vector3() },
  };
  private next = 0;

  constructor() {
    this.mesh = new THREE.Mesh(slab(4, 4), new THREE.ShaderMaterial({
      name: 'pool', vertexShader: vertex, fragmentShader: fragment, glslVersion: THREE.GLSL3,
      uniforms: { ...this.own, uScenery: shared.ramps.scenery, uGround: shared.ramps.ground, uInk: shared.line, uFogColor: shared.fogColor, uFog: shared.fog },
    }));
    this.own.uShore.value = texture(new Uint8Array(2).fill(255), 1, 1);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'pool';
    this.mesh.visible = false;
  }

  /** `stays` are the boxes it stands around, `comes` those that will have moved in by the time it is as high as it gets. */
  *lay(def: LiquidDef, area: { x: number; z: number; w: number; d: number }, acid: THREE.ColorRepresentation, stays: readonly PlanSolid[], comes: readonly PlanSolid[]): Generator<void> {
    const f = fieldOf(area.x, area.z, area.w, area.d), high = Math.max(def.from, def.to), a = yield* shoreOf(f, stays, high), b = yield* shoreOf(f, comes, high), both = new Uint8Array(a.length * 2);
    for (let i = 0; i < a.length; i++) { both[i * 2] = a[i]; both[i * 2 + 1] = b[i]; }
    this.own.uShore.value.dispose();
    this.own.uShore.value = texture(both, f.across, f.down);
    this.own.uField.value.set(f.x, f.z, 1 / f.w, 1 / f.d);
    this.own.uIsAcid.value = def.look === 'acid' ? 1 : 0;
    this.own.uOpen.value = def.area && def.to > def.from ? 1 : 0;
    new THREE.Color(acid).getRGB(rgb as THREE.RGB, THREE.SRGBColorSpace);
    this.own.uAcid.value.set(rgb.r, rgb.g, rgb.b);
    this.mesh.geometry.dispose();
    this.mesh.geometry = slab(area.w, area.d);
    this.mesh.position.set(area.x, def.from, area.z);
    for (const r of this.rings) r.set(0, 0, -99, 0);
    this.own.uWave.value.set(0, 0);
    this.own.uSpill.value.set(0, 0, 0, 0);
    this.own.uSwirl.value.set(0, 0, 0);
    yield;
  }

  /** `rush` 1 while it comes in, 0 once it lies still; `settled` 1 once everything that floats in it is where it stays. */
  flow(level: number, rush: number, settled: number, time: number): void {
    this.mesh.visible = true;
    this.mesh.position.y = level;
    this.own.uRush.value = rush; this.own.uSettled.value = settled; this.own.uTime.value = time;
  }

  /** Something broke the surface here: a ring that runs out to `size` metres. */
  ring(x: number, z: number, size: number, time: number): void {
    this.rings[this.next++ % RINGS].set(x, z, time, size);
  }

  /** It comes in as one wave, from west to east: nothing yet beyond `x`, and `high` metres more than its level there. 0 ends it. */
  wave(x: number, high: number): void {
    this.own.uWave.value.set(x, high);
  }

  /** It pours out of one place: nothing yet further than `reach` metres from there, and a swell `high` metres tall at the front. A reach of 0 ends it. */
  spill(x: number, z: number, reach: number, high: number): void {
    this.own.uSpill.value.set(x, z, reach, high);
    // Over the floor at once, however low it still stands by the rules.
    if (reach > 0) this.mesh.position.y = Math.max(this.mesh.position.y, 0.06);
  }

  /** It runs out down four drains, at `x`, `z` and mirrored: wound up by `turn` radians next to them. 0 ends it. */
  swirl(x: number, z: number, turn: number): void {
    this.own.uSwirl.value.set(x, z, turn);
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.own.uShore.value.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const rgb = { r: 0, g: 0, b: 0 };

function texture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** A sheet with sides, so that it has an edge where no wall holds it. */
function slab(w: number, d: number): THREE.BufferGeometry {
  const nx = Math.max(1, Math.min(70, Math.round(w / 1.6))), nz = Math.max(1, Math.min(70, Math.round(d / 1.6))), top = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2);
  const p = [...top.attributes.position.array], index = [...top.index.array], o = [[-w, d], [w, d], [w, -d], [-w, -d]].map(([x, z]) => [x / 2, z / 2]);
  top.dispose();
  for (let i = 0; i < 4; i++) {
    const [ax, az] = o[i], [bx, bz] = o[(i + 1) % 4], n = p.length / 3;
    const out = (v: number): number => v + Math.sign(v) * OUT;
    p.push(out(ax), -DEEP, out(az), out(bx), -DEEP, out(bz), bx, -0.01, bz, ax, -0.01, az);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}
