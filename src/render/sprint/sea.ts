import * as THREE from 'three';
import { shared } from '../ink/material';

/** Height of the water, and how far out it goes. It follows the player, so there is always enough. */
export const SEA = -9;
const REACH = 340, STEPS = 90;

const common = /* glsl */ `
uniform float uTime, uOffset;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

const vertex = /* glsl */ `
uniform vec2 uCentre;
varying vec2 vShip; // metres on the ship
varying vec3 vView;
${common}
void main() {
  vShip = position.xz + uCentre;
  vec2 p = vec2(vShip.x + uOffset, vShip.y);
  float out_ = smoothstep(11.0, 30.0, abs(vShip.y));
  float y = (noise(p * 0.045 + uTime * 0.25) - 0.5) * 2.6 * out_ + (noise(p * 0.13 - uTime * 0.4) - 0.5) * 0.8;
  vec4 v = modelViewMatrix * vec4(vShip.x, y, vShip.y, 1.0);
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
}`;

const fragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
uniform vec3 uScenery[4];
uniform vec3 uGround[4];
uniform vec3 uFogColor, uFog;
uniform float uShore, uBow, uRush;
varying vec2 vShip;
varying vec3 vView;
${common}
float cut(float at, float v) { float w = fwidth(v) + 1e-4; return smoothstep(at - w, at + w, v); }
void main() {
  vec2 p = vec2(vShip.x + uOffset, vShip.y);
  // It laps at the end of the slipway, and is not there further up.
  if (p.x < uShore + noise(vec2(p.y * 0.3, uTime)) * 3.0) discard;
  float far = length(vView);
  // Crests lie across the wind; the small stuff is gone before it is too fine to print.
  float fine = 1.0 - smoothstep(40.0, 150.0, far);
  float n = noise(p * vec2(0.085, 0.05) + uTime * vec2(0.12, 0.05)) * 0.6 + noise(p * vec2(0.3, 0.16) - uTime * 0.3) * 0.28 * fine + noise(p * vec2(0.9, 0.42) + uTime * 0.5) * 0.14 * fine;
  vec3 col = mix(uScenery[0], uScenery[1], cut(0.36, n));
  col = mix(col, uScenery[2], cut(0.64, n));
  // White water: along the hull, wider the further behind the bow, and thrown off the bow itself.
  float behind = uBow - vShip.x, side = abs(vShip.y) - 11.0;
  float wide = behind > 0.0 ? mix(1.2, 3.0 + min(behind, 110.0) * 0.13, uRush) : 7.0 * uRush - length(vec2(behind, max(side + 7.0, 0.0)));
  float torn = noise(p * vec2(0.22, 0.5)) * 0.6 + noise(p * vec2(0.7, 1.3) + uTime) * 0.4;
  float foam = 1.0 - (side + 1.0) / max(wide, 0.4);
  float white = foam > 0.0 ? cut(0.62 - 0.45 * min(foam, 1.0), torn) : 0.0;
  // Right under the ship it boils.
  if (side < 0.0) white = cut(0.62 - 0.2 * uRush, torn);
  white = max(white, cut(0.83, n + 0.12 * torn));
  col = mix(col, uGround[3], white);
  // Dark water is what makes the ship high and the ice white, so it stays dark for longer than land does.
  float fog = clamp((far - uFog.y * 0.7) / (uFog.y * 2.2), 0.0, 1.0) * uFog.z;
  gColor = vec4(mix(col, uFogColor, fog), 1.0 - fog);
  // As plain as the sky: no lines on water.
  gInfo = vec4(0.5, 0.5, 0.0, 0.0);
}`;

/** Open water that a ship runs over. One mesh and one shader, made once for the whole game. */
export class Sea {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly own = { uOffset: { value: 0 }, uCentre: { value: new THREE.Vector2() }, uShore: { value: 0 }, uBow: { value: 0 }, uRush: { value: 0 } };

  constructor() {
    const material = new THREE.ShaderMaterial({
      name: 'sea', vertexShader: vertex, fragmentShader: fragment, glslVersion: THREE.GLSL3,
      uniforms: { ...this.own, uTime: shared.time, uScenery: shared.ramps.scenery, uGround: shared.ramps.ground, uFogColor: shared.fogColor, uFog: shared.fog },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(REACH * 2, REACH * 2, STEPS, STEPS).rotateX(-Math.PI / 2), material);
    this.mesh.position.y = SEA;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'sea';
    this.mesh.visible = false;
  }

  /** `shore` is where it begins in the world outside, `bow` where the ship ends. */
  open(shore: number, bow: number): void {
    this.own.uShore.value = shore; this.own.uBow.value = bow;
    this.mesh.visible = true;
  }

  /** Metres the ship has come, its speed as a share of its best, and where the player is. */
  flow(offset: number, rush: number, x: number): void {
    this.own.uOffset.value = offset; this.own.uRush.value = rush;
    this.own.uCentre.value.set(x, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
