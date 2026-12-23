import * as THREE from 'three';
import { inkMaterial } from '../ink';
import { shared } from '../ink/material';
import { SurfaceClass } from '../ink/shaders';
import { GEAR, VISOR } from './models/pen';
import type { PoseSet } from './poses';

/** Height above the hips that the upper body tilts around when aiming up or down. */
export const PITCH_PIVOT = 0.36;

// The whole animation system on the GPU side. Every vertex hangs on one bone.
// Its transform is read from the pose texture between two rows, faded from the
// row it was on before the last clip change, and set on the legs' hip joint.
//   rig  = bone, share of aim pitch, cloth looseness, paint
//   iLow = row, previous row, fade, heading of the legs
//   iTop = row, previous row, fade, aim pitch
//   iLook = status colour, strength (below 0: charred)
//   iMisc = flash, heed (1 about to strike, 0 ordinary, -1 dead and part of the ground), id seed, wind
const poseFunctions = /* glsl */ `
uniform highp sampler2D uPoses;
uniform float uClock;
attribute vec4 rig;
attribute vec4 iLow;
attribute vec4 iTop;
attribute vec4 iLook;
attribute vec4 iMisc;

vec3 poseTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 poseMix(vec4 a, vec4 b, float k) { return normalize(mix(a, dot(a, b) < 0.0 ? -b : b, k)); }

void poseBone(vec3 at, int bone, out vec4 q, out vec3 p) {
  int row = int(at.x);
  float k = at.x - float(row);
  int x = bone * 2;
  q = poseMix(texelFetch(uPoses, ivec2(x, row), 0), texelFetch(uPoses, ivec2(x, row + 1), 0), k);
  p = mix(texelFetch(uPoses, ivec2(x + 1, row), 0).xyz, texelFetch(uPoses, ivec2(x + 1, row + 1), 0).xyz, k);
  if (at.z > 0.0) {
    q = poseMix(q, texelFetch(uPoses, ivec2(x, int(at.y)), 0), at.z);
    p = mix(p, texelFetch(uPoses, ivec2(x + 1, int(at.y)), 0).xyz, at.z);
  }
}
vec3 poseHips(vec3 at) {
  int row = int(at.x), x = POSE_HIPS;
  vec3 p = mix(texelFetch(uPoses, ivec2(x, row), 0).xyz, texelFetch(uPoses, ivec2(x, row + 1), 0).xyz, at.x - float(row));
  return at.z > 0.0 ? mix(p, texelFetch(uPoses, ivec2(x, int(at.y)), 0).xyz, at.z) : p;
}

/** Moves a point and a direction from the drawn stance into the pose. */
void pose(inout vec3 point, inout vec3 dir) {
  int bone = int(rig.x + 0.5);
  bool top = bone >= POSE_TOP;
  vec4 q; vec3 p;
  poseBone(top ? iTop.xyz : iLow.xyz, bone, q, p);
  point = poseTurn(q, point) + p;
  dir = poseTurn(q, dir);
  float h = 0.5 * iLow.w;
  vec4 heading = vec4(0.0, sin(h), 0.0, cos(h));
  if (top) {
    float a = -0.5 * iTop.w * rig.y;
    vec4 tilt = vec4(sin(a), 0.0, 0.0, cos(a));
    point.y -= ${PITCH_PIVOT.toFixed(2)};
    point = poseTurn(tilt, point);
    dir = poseTurn(tilt, dir);
    point.y += ${PITCH_PIVOT.toFixed(2)};
    point += poseTurn(heading, poseHips(iLow.xyz));
  } else {
    point = poseTurn(heading, point);
    dir = poseTurn(heading, dir);
  }
  // Loose cloth: hems flutter, more so at speed.
  float beat = uClock * (5.0 + 5.0 * iMisc.w) + iMisc.z * 31.0;
  point.xz += rig.z * (0.012 + 0.045 * iMisc.w) * vec2(sin(beat + point.y * 9.0), sin(beat * 1.3 + point.x * 14.0));
}`;

/** Apparent metres at which a body starts to lose its light and shade, is one flat ink, and has no lines inside it. */
const FLAT_FROM = 9, FLAT_AT = 24, PARTS_UNTIL = 14;

const crowdVaryings = /* glsl */ `
flat varying vec4 vLook;
flat varying float vSmall, vFlat, vMeek, vLoud, vDetail, vShade, vHaze;
varying vec3 vMark;`;

/** Hazard yellow, in display colours, and the paint values between which it and a visor are told apart. */
const YELLOW = 'vec3(1.0, 0.77, 0.1)', SPECIAL = ((1 + VISOR) / 2).toFixed(1), GEARED = ((VISOR + GEAR) / 2).toFixed(1);

/** Replaces text in the ink shader and says so if the ink shader has moved on. */
function patch(source: string, swaps: [find: string, put: string][]): string {
  for (const [find, put] of swaps) {
    if (!source.includes(find)) throw new Error(`infantry: the ink shader no longer contains "${find}"`);
    source = source.replace(find, () => put);
  }
  return source;
}

export interface CrowdMaterials {
  ink: THREE.ShaderMaterial;
  depth: THREE.ShaderMaterial;
}

/**
 * The enemy ink look, posed from a texture, and the shadow material that matches it.
 * `meek`, 0..1: how much less than a soldier this kind stands out until it attacks.
 */
export function crowdMaterials(set: PoseSet, texture: THREE.DataTexture, clock: { value: number }, meek: number): CrowdMaterials {
  const uniforms = { uPoses: { value: texture }, uClock: clock, uMeek: { value: meek }, uGround: shared.ramps.ground };
  const defines = { POSE_TOP: String(set.top), POSE_HIPS: String(set.bones.length * 2), POSE_HELD: String(set.muzzle ? set.bones.indexOf('weapon') : 999) };

  const ink = inkMaterial('armour', { ramp: 'enemy', parts: true });
  Object.assign(ink.uniforms, uniforms);
  Object.assign(ink.defines, defines);
  ink.name = 'ink-crowd';
  ink.vertexShader = patch(ink.vertexShader, [
    ['varying vec3 vViewPos;', `${poseFunctions}\n${crowdVaryings}\nuniform float uMeek;\nvarying vec3 vViewPos;`],
    ['#include <skinbase_vertex>', 'vec3 posed = position;\n  pose(posed, objectNormal);\n  vLook = iLook;\n  vMark = vec3(rig.w, iMisc.xy);'],
    ['#include <skinnormal_vertex>', ''],
    ['#include <skinning_vertex>', 'transformed = posed;'],
    // Ids must not change as a body moves, or lines between its parts flicker. Far off, the
    // parts share one id: a figure that small would be all outline. Their lines are gone by then.
    ['vId = fract(', `// How far away it looks, in metres through a normal 72 degree lens.
  vSmall = length((modelViewMatrix * instanceMatrix[3]).xyz) * 1.376 / projectionMatrix[1][1];
  float heed = max(iMisc.y, 0.0), gone = max(-iMisc.y, 0.0), far = smoothstep(${FLAT_FROM.toFixed(1)}, ${FLAT_AT.toFixed(1)}, vSmall);
  vFlat = far * (1.0 - 0.75 * heed);
  vMeek = uMeek * (1.0 - heed);
  vLoud = mix((0.75 - 0.75 * far) * (1.0 - vMeek), 1.0, heed) * (1.0 - gone);
  vShade = 0.34 * fract(iMisc.z * 7.3);
  vHaze = vFlat * (0.24 + 0.34 * smoothstep(20.0, 60.0, vSmall));
  vDetail = (1.0 - 0.35 * vMeek) * (1.0 - smoothstep(${(PARTS_UNTIL * 0.45).toFixed(1)}, ${(PARTS_UNTIL * 0.95).toFixed(1)}, vSmall * (1.0 + uMeek)));
  float near = step(vSmall, ${PARTS_UNTIL.toFixed(1)});
  vId = fract(sin(iMisc.z * 91.7 + inkPart * near * 34.1 + (int(rig.x + 0.5) >= POSE_HELD ? 5.3 : 0.0)) * 4375.85);
  float unusedId = fract(`],
  ]);
  ink.fragmentShader = patch(ink.fragmentShader, [
    ['varying vec3 vViewPos;', `${crowdVaryings}\nuniform vec3 uGround[4];\nvarying vec3 vViewPos;`],
    ['float cls = uClass;', `float cls = vMark.z < -0.5 ? CLASS_SCENERY : mix(${(SurfaceClass.quiet / 255).toFixed(4)}, uClass, vLoud);`],
    // Far off, dark cloth lightens and folds stop drawing creases, so enemies stay red instead of black.
    ['+ uValue;', `+ uValue + (vMark.x < ${SPECIAL} ? vMark.x * (vMark.x > -0.5 ? 1.0 - 0.55 * smoothstep(7.0, 15.0, vSmall) : 1.0) : 0.0);\n    tone = max(tone, 0.0);`],
    ['inkOct(N)', 'inkOct(normalize(mix(N, vec3(0.0, 0.0, 1.0), smoothstep(6.0, 12.0, vSmall) * 0.85)))'],
    // Highlights go first, then the blacks, then the shade: what is left is one flat ink.
    ['inkPrint(D, toMid));', 'max(inkPrint(D, toMid), max(vMeek, vFlat)));'],
    ['uRamp[1], inkPrint(D, toShade));', 'uRamp[1], inkPrint(D, toShade) * (1.0 - vFlat));'],
    ['black * (1.0 - clamp(fog, 0.0, 1.0))', 'black * (1.0 - max(vFlat, 0.6 * vMeek))'],
    ['lineStrength = 1.0 - fog;', 'lineStrength = (1.0 - fog) * vDetail;'],
    ['col = mix(col, uKey, max(uFlash, 1.0 - vInstance.r));', `
    float geared = step(${GEARED}, vMark.x);
    if (geared > 0.5) {
      float lit = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(uRamp[0], mix(${YELLOW} * 0.7, ${YELLOW}, max(vFlat, smoothstep(0.3, 0.5, lit))), step(0.1, lit));
    } else if (vMark.x > ${SPECIAL}) col = mix(uRamp[0], uKey, step(0.5, vMark.z));
    // A status repaints the body in two tones of its colour and leaves the blacks alone.
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    vec3 dyed = mix(vLook.rgb * mix(0.62, 0.82, max(vMeek, vFlat)), mix(vLook.rgb, vec3(1.0), 0.65), smoothstep(0.45, 0.6, lum));
    // Negative strength chars it: black, with the colour glowing on what faces the light.
    if (vLook.a < 0.0) dyed = mix(uRamp[0], mix(vLook.rgb, vec3(1.0, 0.95, 0.6), 0.5 + 0.5 * vLook.a), smoothstep(0.5, 0.58, lum));
    col = mix(col, dyed, (vLook.a < 0.0 ? 1.0 : vLook.a) * step(0.1, lum));
    // One flat ink is not quite the same from body to body, so a far-off squad stays a number of people.
    col = mix(col, uRamp[1], vFlat * vShade * (1.0 - geared) * (1.0 - min(abs(vLook.a) * 3.0, 1.0)));
    // Air between here and there, and vermin a little duller than soldiers at any distance.
    col = mix(col, mix(uFogColor, uKey, 0.4), max(vHaze * (1.0 - 0.6 * geared), 0.42 * vMeek));
    // The dead print in the inks of the ground they lie on.
    if (vMark.z < 0.0) col = mix(col, lum > 0.5 ? uGround[2] : lum > 0.12 ? uGround[1] : uGround[0], -vMark.z);
    col = mix(col, uKey, vMark.y);`],
  ]);

  const depth = new THREE.ShaderMaterial({
    name: 'crowd-shadow', uniforms, defines,
    vertexShader: /* glsl */ `
      ${poseFunctions}
      void main() {
        vec3 posed = position, unused = vec3(0.0, 1.0, 0.0);
        pose(posed, unused);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(posed, 1.0);
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  return { ink, depth };
}
