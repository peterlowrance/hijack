import * as THREE from 'three';
import { shared } from '../ink/material';
import { SIGNAL_COLOR } from '../ink/palettes';

/**
 * Full-screen comic effects: speed lines, hurt frame, impact frames.
 *
 * They run inside the ink pipeline's composite pass, so they cost no extra pass
 * and are antialiased with everything else.
 */
export const fxScreenUniforms = {
  /** Speed lines 0..1, hurt 0..1, impact progress 0..1 (0 = off), 1 = there is a cockpit in the way: no lines. */
  uFxAmount: { value: new THREE.Vector4() },
  /** Vanishing point of the lines in screen units 0..1, then the direction damage came from. */
  uFxCentre: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
  uFxLineColor: { value: new THREE.Vector3(1, 1, 1) },
  uFxHurtColor: { value: new THREE.Vector3(0.93, 0.13, 0.1) },
  uFxImpactColor: { value: new THREE.Vector3(1, 0.88, 0.12) },
  /** Drawing number: the lines are redrawn 14 times a second, like hand animation. */
  uFxBeat: { value: 0 },
  uFxInk: shared.line,
  uFxPixel: shared.pixel,
};

const SIGNAL_RGB = [16, 8, 0].map((shift) => (((SIGNAL_COLOR >> shift) & 255) / 255).toFixed(3)).join(', ');

export const fxScreenGlsl = /* glsl */ `
uniform vec4 uFxAmount, uFxCentre;
uniform vec3 uFxLineColor, uFxHurtColor, uFxImpactColor, uFxInk;
uniform float uFxBeat, uFxPixel;

float fxsHash(float n) { return fract(sin(n * 91.345 + 1.7) * 47453.5453); }
// Long wedges pointing at the centre. x = inside a wedge, y = its random number. room 0..1 narrows them to nothing.
vec2 fxsWedges(float angle, float r, float count, float open, float density, float seed, float room) {
  float s = angle / 6.2831853 * count, i = mod(floor(s), count);
  float h = fxsHash(i + seed * 17.0), g = fxsHash(i * 3.0 + seed * 5.0);
  if (h > density) return vec2(0.0, g);
  float start = open * (0.75 + 0.65 * g);
  float wide = clamp((r - start) * 1.5, 0.0, 1.0) * (0.35 + 0.65 * fxsHash(i * 7.0 + seed)) * room;
  return vec2(step(abs(fract(s) - 0.5) * 2.0, wide) * step(start, r), g);
}
vec3 fxScreen(vec3 col, vec2 uv, vec2 texel, bool glow) {
  if (uFxAmount.x + uFxAmount.y + uFxAmount.z <= 0.0) return col;
  float aspect = texel.y / texel.x;
  vec2 p = (uv - uFxCentre.xy) * vec2(aspect, 1.0);
  float r = length(p), angle = atan(p.y, p.x) + 3.14159265;

  // Impact: the world drops to two inks. First as a negative, then the right way round.
  if (uFxAmount.z > 0.0) {
    float t = uFxAmount.z, lum = dot(col, vec3(0.3, 0.59, 0.11));
    vec2 w = fxsWedges(angle, r, 76.0, mix(0.3, 0.75, t), 0.75, uFxBeat, 1.0);
    // Magenta stays magenta: it always marks what can be ripped.
    bool rip = distance(col, vec3(${SIGNAL_RGB})) < 0.35;
    bool dark = lum < 0.36;
    vec3 paper = vec3(1.0, 0.98, 0.9);
    // Light sources stay light in both drawings, or the explosion would be a hole.
    if (glow && !rip && t < 0.7) col = lum > 0.62 ? paper : lum > 0.2 ? uFxImpactColor : uFxInk;
    else if (t < 0.36) col = rip ? col : dark ? uFxImpactColor : uFxInk;
    else if (t < 0.7) col = rip ? col : dark ? uFxInk : lum > 0.7 ? paper : uFxImpactColor;
    if (w.x > 0.0 && uFxAmount.w < 0.5) col = t < 0.36 ? paper : uFxInk;
  }

  if (uFxAmount.x > 0.0) {
    float open = mix(1.05, 0.42, uFxAmount.x);
    // Sideways the lines run past you and not away from you: fewer of them, and the middle, where you aim, stays free.
    float aside = clamp(length(uFxCentre.xy - 0.5) * 1.6, 0.0, 1.0), mid = length((uv - 0.5) * vec2(aspect, 1.0));
    float room = clamp((mid - mix(0.4, 0.6, aside)) * 3.0, 0.0, 1.0);
    vec2 w = fxsWedges(angle, r, 150.0, open, (0.2 + 0.36 * uFxAmount.x) * mix(1.0, 0.5, aside), uFxBeat, room);
    // White lines on white paper would vanish, so most of those print black.
    bool pale = dot(col, vec3(0.3, 0.59, 0.11)) > 0.8;
    if (w.x > 0.0) col = w.y > (pale ? 0.3 : 0.72) ? uFxInk : uFxLineColor;
  }

  // Hurt: torn ink from the edges, heaviest on the side the damage came from.
  if (uFxAmount.y > 0.0) {
    vec2 q = (uv * 2.0 - 1.0);
    vec2 box = pow(abs(q), vec2(6.0));
    float edge = pow(box.x + box.y, 1.0 / 6.0);
    float a = atan(q.y, q.x) + 3.14159265, k = a / 6.2831853 * 90.0;
    float side = length(uFxCentre.zw) > 0.0 ? 0.5 + 0.5 * dot(normalize(q + 1e-4), uFxCentre.zw) : 0.6;
    float cell = mod(floor(k), 90.0), tooth = (1.0 - abs(fract(k) - 0.5) * 2.0) * fxsHash(cell + uFxBeat * 13.0);
    float d = edge - 1.0 + uFxAmount.y * (0.02 + 0.22 * side * side) + tooth * 0.13 * uFxAmount.y;
    float reach = 0.16 * uFxAmount.y * (0.35 + 0.65 * side);
    vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (uv / texel) / (15.0 * uFxPixel);
    float dotted = length(fract(g) - 0.5);
    if (d > 0.13) col = uFxInk;
    else if (d > 0.05) col = uFxHurtColor;
    else if (d > -reach && dotted < (d + reach) * 3.2) col = uFxHurtColor;
  }
  return col;
}`;


const ahead = new THREE.Vector3();

/** Drives the uniforms above. Runs on real time, so it keeps moving through hit-stop. */
export class ScreenFx {
  /** Accessibility: no negatives and no full-screen flashes, only lines at the edges. */
  reduced = false;
  /** Continuous speed lines 0..1, for falling, sliding and dashing. Set it every frame or leave it. */
  speed = 0;
  /** Behind glass. The lines would be printed over the dash and its screens, so there are none: speed shows outside, see `Fx.rush`. */
  seated = false;
  /** Continuous hurt frame 0..1, for low health. */
  danger = 0;

  private kick = 0;
  private hurtLeft = 0;
  private impactAge = -1;
  private impactLength = 0.2;
  private shown = 0;
  private clock = 0;

  /** A short burst of speed lines on top of `speed`. */
  burst(amount = 1): void {
    this.kick = Math.max(this.kick, amount);
  }

  lineColor(color: number): void {
    rgb(fxScreenUniforms.uFxLineColor.value, color);
  }

  /** Points the lines at where you are heading. Looking backwards, they stream from where you came from. */
  heading(velocity: { x: number; y: number; z: number }, camera: THREE.PerspectiveCamera): void {
    const c = fxScreenUniforms.uFxCentre.value;
    ahead.set(velocity.x, velocity.y, velocity.z);
    if (ahead.lengthSq() < 1e-6) return void c.setX(0.5).setY(0.5);
    ahead.transformDirection(camera.matrixWorldInverse);
    // Sideways there is no vanishing point on screen: keep it at a finite distance.
    const z = Math.max(Math.abs(ahead.z), 0.35) * (ahead.z > 0 ? -1 : 1);
    const e = camera.projectionMatrix.elements;
    c.x = THREE.MathUtils.clamp(0.5 + (0.5 * ahead.x * e[0]) / z, -0.3, 1.3);
    c.y = THREE.MathUtils.clamp(0.5 + (0.5 * ahead.y * e[5]) / z, -0.3, 1.3);
  }

  /** `angle` is where the damage came from relative to the view: 0 = ahead, positive = right. Omit for all round. */
  hurt(amount: number, angle?: number): void {
    this.hurtLeft = Math.min(1, Math.max(this.hurtLeft, amount));
    const c = fxScreenUniforms.uFxCentre.value;
    if (angle === undefined) c.z = c.w = 0;
    else {
      c.z = Math.sin(angle);
      c.w = Math.cos(angle);
    }
  }

  /** Two drawings in pure ink and colour. Save it for the biggest hits: hatch rip, ult, eject. */
  impact(color = 0xffe21f, seconds = 0.2): void {
    if (this.reduced) return this.burst(1);
    rgb(fxScreenUniforms.uFxImpactColor.value, color);
    this.impactAge = 0;
    this.impactLength = seconds;
  }

  update(realDt: number): void {
    this.clock += realDt;
    this.kick = Math.max(0, this.kick - realDt * 2.6);
    this.hurtLeft = Math.max(0, this.hurtLeft - realDt * 1.7);
    const want = Math.min(1, Math.max(this.speed, this.kick));
    if (this.seated) this.kick = this.shown = 0;
    else this.shown += (want - this.shown) * (1 - Math.exp(-realDt * (want > this.shown ? 30 : 9)));
    if (this.shown < 0.01) this.shown = 0;
    const u = fxScreenUniforms.uFxAmount.value;
    u.x = this.shown;
    u.y = Math.max(this.hurtLeft, this.danger * (0.8 + 0.2 * Math.sin(this.clock * 6)));
    u.z = 0;
    u.w = this.seated ? 1 : 0;
    if (this.impactAge >= 0) {
      u.z = Math.max(this.impactAge / this.impactLength, 0.001);
      if (u.z >= 1) {
        u.z = 0;
        this.impactAge = -1;
      } else this.impactAge += realDt;
    }
    fxScreenUniforms.uFxBeat.value = Math.floor(this.clock * 14) % 512;
  }

  clear(): void {
    this.speed = this.danger = this.kick = this.hurtLeft = this.shown = 0;
    this.impactAge = -1;
    this.update(0);
  }
}

function rgb(target: THREE.Vector3, hex: number): void {
  target.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}
