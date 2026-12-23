import * as THREE from 'three';
import { createSeededRandom } from '../../../game/random';
import { shared } from '../../ink/material';
import type { Xyz } from '../types';

// The sea of cloud the city stands in, and a storm too far away to matter.
//
// One mesh, one draw call, its own small shader: it prints flat palette inks and
// no outlines, like the sky behind it, and moves on the ink pipeline's clock, so
// nobody has to update it.

/** Metres below the lowest deck, and how far out it goes. The camera sees 420 m. */
const LEVEL = -50, RADIUS = 320;
/** For a place that travels: where the player is, and how many metres it has gone towards +x. Whoever sets it puts it back to 0. */
export const AIR = { value: new THREE.Vector2() };
const RINGS = 46, STEPS = 128;
/** Which part of the mesh a corner belongs to. */
const SEA = 0, STORM = 1, BOLT = 2;

const common = /* glsl */ `
uniform float uTime;
uniform vec2 uGone; // where its middle is, and how far it has gone past
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Round heads with sharp valleys between them.
float puff(vec2 p) { float n = noise(p) * 2.0 - 1.0; return 1.0 - abs(n); }
vec2 drift(vec2 p) { return p + uTime * vec2(-2.6, 1.1) + vec2(uGone.y, 0.0); }
/** Height of the cloud tops, 0..1, large shapes only. */
float heaps(vec2 p) { return noise(p * 0.011) * 0.55 + puff(p * 0.027 + 9.0) * 0.45; }
/** When storm cell k last struck: 1 at the strike, 0 for most of the time. */
float strike(float k) {
  float t = uTime / (11.0 + k * 4.3) + k * 0.37, since = fract(t) * (11.0 + k * 4.3);
  return since < 0.55 ? 1.0 - since / 0.55 : 0.0;
}`;

const vertex = /* glsl */ `
attribute vec3 aKind; // which part, storm cell, place along the bolt
varying vec3 vWorld;
varying vec2 vCard;
varying vec3 vKind;
${common}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.x += uGone.x;
  if (aKind.x < 0.5) {
    float r = length(position.xz) / ${RADIUS.toFixed(1)};
    // The far rim climbs to the horizon, so the sea never ends in a line.
    w.y += heaps(drift(w.xz)) * mix(15.0, 34.0, r * r) + 26.0 * r * r * r;
  } else if (aKind.x > 1.5) {
    // A bolt is there for a moment and then it is nowhere.
    w.xyz = mix(w.xyz, vec3(w.x, -60.0, w.z), step(strike(aKind.y), 0.45));
  }
  vWorld = w.xyz; vCard = uv; vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * w;
  // The horizon and the storm take the sky's depth, or the outline pass would ink their edges.
  float away = aKind.x > 0.5 ? 1.0 : smoothstep(0.88, 0.94, length(position.xz) / ${RADIUS.toFixed(1)});
  gl_Position.z = mix(gl_Position.z, gl_Position.w, away);
}`;

const fragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
uniform vec3 uZenith, uMiddle, uHorizon, uCloud, uDeep;
uniform float uPixel, uDotSize;
varying vec3 vWorld;
varying vec2 vCard;
varying vec3 vKind;
${common}
/** Heaps plus the small stuff that gives them torn edges. Detail goes where it is too far away to see. */
float relief(vec2 p, float fine) {
  return heaps(p) + (puff(p * 0.075) - 0.5) * 0.28 + ((puff(p * vec2(0.19, 0.24)) - 0.5) * 0.17 + (noise(p * 0.62) - 0.5) * 0.08) * fine;
}
void main() {
  vec3 col = uCloud;
  // A plain dot screen fixed to the page: these shapes are too far away to give it depth.
  vec2 g = mat2(0.7071, 0.7071, -0.7071, 0.7071) * gl_FragCoord.xy / (uDotSize * uPixel * 0.8);
  float dots = length(fract(g) - 0.5);
  if (vKind.x < 0.5) {
    vec2 p = drift(vWorld.xz);
    float far = length(vWorld - cameraPosition);
    // Bend the lookup, so edges curl instead of running like contour lines.
    p += vec2(noise(p * 0.045 + 3.0), noise(p * 0.045 + 17.0)) * 16.0;
    float fine = 1.0 - smoothstep(90.0, 260.0, far);
    float here = relief(p, fine), sun = here - relief(p + vec2(4.0, 13.0), fine);
    float lit = here * 0.75 + sun * 1.9 - 0.1;
    float w = fwidth(lit) + 1e-4;
    col = mix(uHorizon, uCloud, smoothstep(0.4 - w, 0.4 + w, lit));
    col = mix(uMiddle, col, smoothstep(0.255 - w, 0.255 + w, lit));
    // The deepest gaps print a screen of the darkest blue.
    float gap = smoothstep(0.17, 0.0, lit) * (1.0 - smoothstep(110.0, 230.0, far));
    col = mix(col, uDeep, step(dots, gap * 0.62));
    float haze = smoothstep(190.0, 330.0, far);
    col = mix(col, mix(uHorizon, uCloud, step(0.36, lit)), step(dots, haze * 0.75));
  } else if (vKind.x < 1.5) {
    // Storm cloud: flat layers of cut paper, lit from inside when it strikes. Its foot runs out in rain.
    vec2 p = vCard * vec2(5.0, 2.6) + vKind.y * 13.0 + vec2(uTime * 0.004, 0.0);
    p += vec2(noise(p * 1.7), noise(p * 1.7 + 8.0)) * 0.5;
    float n = puff(p) * 0.45 + puff(p * 2.3 + 5.0) * 0.3 + puff(p * 5.2) * 0.16 + noise(p * 11.0) * 0.09;
    float x = abs(vCard.x * 2.0 - 1.0), y = vCard.y;
    float head = n * 0.8 + 0.5 - x * x * 0.75 - y * y * 0.85 - smoothstep(0.34, 0.2, y) * 0.9;
    float rain = noise(vec2(vCard.x * 46.0 - y * 7.0, 3.0 + vKind.y)) * 0.5 + 0.62 - x * x * 1.5 - smoothstep(0.16, 0.0, y) * 0.5 - smoothstep(0.34, 0.46, y);
    if (head < 0.44 && rain < 0.5) discard;
    float glow = strike(vKind.y) * smoothstep(0.7, 0.0, length((vCard - vec2(0.5, 0.62)) * vec2(1.8, 2.6)));
    vec3 dark = mix(uMiddle, uDeep, 0.6);
    col = head < 0.44 ? mix(uMiddle, dark, step(dots, y * 0.9)) : mix(uMiddle, dark, step(dots, (head - 0.46) * 3.4));
    col = mix(col, uHorizon, step(dots, glow * 0.8));
  } else if (abs(vCard.x) > 0.55) col = uMiddle; // a thin blue rim keeps the bolt readable on white cloud
  // Class 0 is sky: no outline, no halo, no crease.
  gColor = vec4(col, 0.0);
  gInfo = vec4(0.5, 0.5, 0.0, 0.0);
}`;

export function cloudSea(size: Xyz): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const p: number[] = [], uv: number[] = [], kind: number[] = [], index: number[] = [];
  const corner = (x: number, y: number, z: number, u: number, v: number, k: readonly [number, number, number]) => { p.push(x, y, z); uv.push(u, v); kind.push(...k); return p.length / 3 - 1; };
  const rnd = createSeededRandom(77), R = (a: number, b: number) => a + rnd() * (b - a);
  // Storm cells stand at the edge of the world: left of the way in, behind, and beyond the sunny side.
  [[-0.4, 1.15], [2.5, 0.9], [1.05, 0.8]].forEach(([at, big], cell) => {
    const away = 335 - Math.max(size.x, size.z) * 0.12, cx = Math.cos(at) * away, cz = Math.sin(at) * away, tx = -Math.sin(at), tz = Math.cos(at);
    const put = (along: number, y: number, u: number, v: number, k: readonly [number, number, number]) => corner(cx + tx * along, y, cz + tz * along, u, v, k);
    const w = 150 * big, low = 0, high = low + 118 * big, k = [STORM, cell, 0] as const;
    const q = [put(-w, low, 0, 0, k), put(w, low, 1, 0, k), put(w, high, 1, 1, k), put(-w, high, 0, 1, k)];
    index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    // Bolts hang from the middle of the cloud into the sea
    const ribbon = (x: number, y: number, end: number, width: number, lean: number, forks: number) => {
      let last: number[] | null = null;
      for (let t = 0, n = Math.max(3, Math.round((y - end) / 7)); t <= n; t++) {
        const s = width * (1 - (t / n) * 0.75), b = [BOLT, cell, t / n] as const, yy = y - ((y - end) * t) / n;
        const now = [put(x - s, yy, -1, 0, b), put(x + s, yy, 1, 0, b)];
        if (last) index.push(last[0], now[0], now[1], last[0], now[1], last[1]);
        last = now;
        if (forks && t > 1 && t < n - 1 && rnd() < 0.5) ribbon(x, yy, yy - R(14, 30), width * 0.5, R(-1, 1) * 2.2, 0);
        x += R(-5, 5) + lean * 2;
      }
    };
    ribbon(R(-20, 20), low + 66 * big, -34, 2.6, R(-0.6, 0.6), 1);
  });
  // Drawn in this order at one depth: clouds, their bolts, then the sea in front.
  const first = p.length / 3;
  // Rings get wider with distance, about the way perspective shrinks them.
  for (let i = 0; i <= RINGS; i++) {
    const r = RADIUS * Math.pow(i / RINGS, 1.45);
    for (let k = 0; k <= STEPS; k++) { const a = (k / STEPS) * Math.PI * 2; corner(Math.cos(a) * r, LEVEL, Math.sin(a) * r, 0, 0, [SEA, 0, 0]); }
  }
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < STEPS; k++) {
    const a = first + i * (STEPS + 1) + k, b = a + STEPS + 1;
    index.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'skycity-air', glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide,
    uniforms: {
      uTime: shared.time, uGone: AIR, uPixel: shared.pixel, uDotSize: shared.dotSize,
      uZenith: shared.zenith, uMiddle: shared.middle, uHorizon: shared.horizon, uCloud: shared.cloud, uDeep: shared.zenith,
    },
  }));
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1; // after the city, which hides most of it
  mesh.name = 'skycity-air';
  return mesh;
}
