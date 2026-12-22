import * as THREE from 'three';
import { shared } from '../ink/material';
import { SurfaceClass } from '../ink/shaders';

export type RoundShape = 'bolt' | 'ball' | 'shell' | 'rocket';

// A round in flight: a solid head in three flat tones, and a trail of speed lines behind it
// that says where it is going. Everything is an opaque cut-out, like the other effects; the
// ink pipeline draws the contour. Far off it is small and quiet. Close to the aim point it
// is a ring, so whoever you are shooting at shows through it. A rocket never does: its fins and
// the fire between them are what tells you, sitting behind it, that you have just launched one.
//   iRound = trail in lengths of the head, loudness of the contour 0..1, 1 = prints in the enemy's inks

const vertex = /* glsl */ `
attribute vec3 iRound;
attribute float along; // 0 = head, else share of the trail
attribute float tone; // of a rocket: 1 hull, 2 nose and fins, 3 nozzle, 4 fire. Everything else is 0
uniform float uPixel;
flat varying vec3 vColor;
flat varying float vLoud, vPainted, vFar;
flat varying float vHollow; // radius of the hole in it, pixels
flat varying vec2 vCentre;
varying vec3 vView;
varying vec2 vTrail; // along 0..1, across -1..1
flat varying float vTone;
varying float vOut; // how far off the axis

void main() {
  vTone = tone;
  vOut = length(position.xy);
  mat4 toView = modelViewMatrix * instanceMatrix;
  vec4 mid = toView[3];
  float far = max(length(mid.xyz), 0.01);
  vec4 middle = projectionMatrix * mid;
  vec2 screen = middle.xy / max(middle.w, 0.01);
  vec2 half_ = 540.0 * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
  vCentre = (screen + 1.0) * half_ * uPixel;
  vColor = instanceColor;
  vPainted = iRound.z;
  vFar = far;
  vLoud = iRound.y * (1.0 - 0.75 * smoothstep(10.0, 32.0, far));

  // Never thinner than a line, and never a wall in front of your face.
  float tall = length(toView[1].xyz), upp = far / (projectionMatrix[1][1] * 540.0);
  float size = clamp(1.0, 3.4 * upp / tall, max(0.085 * far / tall, 3.4 * upp / tall));
  // Seen from the front, near the aim point, it opens up into a ring.
  float headOn = abs(dot(normalize(toView[2].xyz), mid.xyz / far));
  vHollow = tall * size / upp * uPixel * 0.7 * smoothstep(0.8, 0.96, headOn) * smoothstep(3.5, 7.0, far)
    * step(tone, 0.5) * step(0.0, middle.w) * (1.0 - smoothstep(80.0, 170.0, length(screen * half_)));
  vec4 v;
  vTrail = vec2(along, position.y);
  if (along > 0.0) {
    float u = (along - 0.02) / 0.98;
    vec3 run = toView[2].xyz;
    vec3 p = mid.xyz - run * (0.3 + u * iRound.x);
    vec3 side = cross(run, p);
    side = length(side) > 1e-5 ? normalize(side) : vec3(1.0, 0.0, 0.0);
    v = vec4(p + side * position.y * min(tall, length(toView[0].xyz)) * size * 0.8, 1.0);
    if (iRound.x <= 0.0) v = vec4(0.0, 0.0, 1.0, 1.0);
  } else v = toView * vec4(position.xy * size, position.z, 1.0);
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
}`;

const fragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
uniform vec3 uRamp[4];
uniform float uPixel, uDotSize;
flat varying vec3 vColor;
flat varying float vLoud, vPainted, vFar;
flat varying float vHollow; // radius of the hole in it, pixels
flat varying vec2 vCentre;
varying vec3 vView;
varying vec2 vTrail;
flat varying float vTone;
varying float vOut;

bool dots(float coverage) {
  vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy - vCentre) / (uDotSize * uPixel * 0.6);
  return length(fract(p) - 0.5) < sqrt(max(coverage, 0.0)) * 0.72;
}
void main() {
  // The last metres before it hits: it thins out instead of blinding you.
  if (vFar < 2.4 && !dots(smoothstep(0.6, 2.4, vFar) * 1.25)) discard;
  if (length(gl_FragCoord.xy - vCentre) < vHollow) discard;
  vec3 light = vPainted > 0.5 ? uRamp[3] : mix(vColor, vec3(1.0, 0.98, 0.86), 0.72);
  vec3 body = vPainted > 0.5 ? uRamp[2] : vColor;
  vec3 shade = vPainted > 0.5 ? uRamp[1] : vColor * vec3(0.55, 0.42, 0.42);

  if (vTrail.x > 0.0) {
    // Three tapering strokes that break up towards the end.
    float u = vTrail.x, lane = vTrail.y * 1.5, stroke = abs(fract(lane) - 0.5) * 2.0, id = floor(lane);
    float reach = id == 0.0 || id == -1.0 ? 1.0 : 0.6;
    if (u > reach || stroke > 1.0 - 0.75 * u / reach) discard;
    if (fract(u * 5.0 + id * 0.37) > 1.15 - u * 0.6) discard;
    // The strokes are bare colour: a contour would fill them in.
    gColor = vec4(u < 0.3 ? mix(body, light, 0.5) : body, 0.0);
    gInfo = vec4(0.5, 0.5, 0.5, vFar < 25.0 && vHollow < 1.0 ? 1.0 : ${(SurfaceClass.glass / 255).toFixed(4)});
    return;
  }
  if (!gl_FrontFacing) discard; // nothing shows through the hole but the world
  if (vTone > 3.5) {
    // White hot in the middle, whichever side you see it from.
    gColor = vec4(vOut < 0.34 ? vec3(1.0, 0.98, 0.86) : vOut < 0.62 ? vec3(1.0, 0.82, 0.3) : vec3(1.0, 0.45, 0.12), 0.0);
    gInfo = vec4(0.5, 0.5, 0.5, 1.0);
    return;
  }
  if (vTone > 2.5) { light = body = shade; shade *= 0.35; }
  else if (vTone > 1.5) light = mix(body, light, 0.35);
  else if (vTone > 0.5) { shade = mix(light, shade, 0.6); body = light; }
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  float l = dot(n, vec3(-0.3, 0.86, 0.42));
  vec3 col = l > 0.8 ? light : l > 0.55 ? (dots((l - 0.55) / 0.25) ? light : body) : l > -0.05 ? body : l > -0.4 ? (dots((-0.05 - l) / 0.35) ? shade : body) : shade;
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  // No lines on it, only the contour the pipeline prints around it: it is too small to hold both.
  gColor = vec4(col, 0.0);
  gInfo = vec4(n.xy * 0.5 + 0.5, 0.5, mix(${(SurfaceClass.quiet / 255).toFixed(4)}, ${(SurfaceClass.enemy / 255).toFixed(4)}, vLoud));
}`;

const outline = (...points: [number, number][]): THREE.Vector2[] => points.map(([r, z]) => new THREE.Vector2(r, z));
/** A cigar with a pointed nose, four fins as thick as planks so they show from dead astern, and its own fire. */
function rocket(): { position: number[]; tone: number[] } {
  const position: number[] = [], tone: number[] = [];
  const add = (g: THREE.BufferGeometry, ink: number): void => {
    const p = (g.index ? g.toNonIndexed() : g).getAttribute('position');
    position.push(...p.array);
    for (let i = 0; i < p.count; i++) tone.push(ink);
    g.dispose();
  };
  const turned = (points: [number, number][], sides = 9): THREE.BufferGeometry => new THREE.LatheGeometry(outline(...points), sides).rotateX(Math.PI / 2);
  add(turned([[0.62, -0.42], [1, -0.4], [1, 0.16]]), 1);
  add(turned([[1.06, 0.16], [0.86, 0.32], [0.5, 0.44], [0, 0.5]]), 2);
  add(turned([[0.55, -0.5], [0.86, -0.5], [0.7, -0.4]]), 3);
  add(turned([[0, -1.35], [0.34, -0.98], [0.7, -0.66], [0.55, -0.48]], 7), 4);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.BoxGeometry(1.1, 0.3, 0.3), at = fin.getAttribute('position');
    // Swept back: the outer end sits further aft.
    for (let k = 0; k < at.count; k++) if (at.getX(k) > 0) at.setZ(k, at.getZ(k) * 0.7 - 0.12);
    add(fin.translate(1.35, 0, -0.32).rotateZ(Math.PI / 4 + (i * Math.PI) / 2), 2);
  }
  return { position, tone };
}
/** One unit in radius and one long, nose at +z. */
function head(shape: Exclude<RoundShape, 'rocket'>): THREE.BufferGeometry {
  if (shape === 'ball') return new THREE.IcosahedronGeometry(1, 1);
  const lathe = shape === 'bolt'
    ? new THREE.LatheGeometry(outline([0, -0.5], [0.5, -0.46], [1, 0.02], [0.72, 0.3], [0, 0.5]), 7)
    : new THREE.LatheGeometry(outline([0, -0.5], [0.8, -0.5], [1, -0.4], [1, 0.12], [0.55, 0.36], [0, 0.5]), 9);
  return lathe.rotateX(Math.PI / 2).toNonIndexed();
}

function shapeOf(shape: RoundShape): THREE.BufferGeometry {
  const { position, tone } = shape === 'rocket' ? rocket() : { position: [...head(shape).getAttribute('position').array], tone: [] };
  const along = new Array<number>(position.length / 3).fill(0);
  const STEPS = 4;
  for (let i = 0; i < STEPS; i++) {
    const a = 0.02 + (0.98 * i) / STEPS, b = 0.02 + (0.98 * (i + 1)) / STEPS;
    for (const [u, y] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]]) { position.push(0, y, 0); along.push(u); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  while (tone.length < along.length) tone.push(0);
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  return g;
}

let ink: THREE.ShaderMaterial | null = null;
const material = (): THREE.ShaderMaterial => (ink ??= new THREE.ShaderMaterial({
  name: 'fx-round', glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: vertex, fragmentShader: fragment,
  uniforms: { uRamp: shared.ramps.enemy, uPixel: shared.pixel, uDotSize: shared.dotSize },
}));

/** Every round of one shape, in one draw call. Place them with `setMatrixAt`: x and y are its radius, z its length. */
export class Rounds extends THREE.InstancedMesh {
  private readonly round: THREE.InstancedBufferAttribute;

  constructor(shape: RoundShape, most: number) {
    super(shapeOf(shape), material(), most);
    this.setColorAt(0, new THREE.Color(1, 1, 1));
    this.round = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.geometry.setAttribute('iRound', this.round);
    for (const a of [this.instanceMatrix, this.instanceColor, this.round]) a.setUsage(THREE.DynamicDrawUsage);
    this.frustumCulled = false;
    this.count = 0;
  }

  /** `trail` in lengths of the head. `loud` 1 gets the thick contour of something that is after you, 0 a thin one. No colour prints in the enemy's inks. */
  dress(i: number, color: THREE.Color | null, trail: number, loud: number): void {
    if (color) this.setColorAt(i, color);
    this.round.setXYZ(i, trail, loud, color ? 0 : 1);
  }

  /** Sends this frame's rounds to the graphics card. */
  flush(): void {
    this.visible = this.count > 0;
    if (!this.count) return;
    for (const a of [this.instanceMatrix, this.instanceColor, this.round]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/** A six-pointed spark, one unit from the middle to each tip: the flare on a weapon that is about to go off. */
export function flareShape(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(1, 1), at = g.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    // The six corners of the octahedron stay, everything between them is drawn in.
    if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 0.99) at.setXYZ(i, v.x * 0.36, v.y * 0.36, v.z * 0.36);
  }
  return g;
}
