import { SurfaceClass } from '../ink/shaders';

// Every effect is an opaque cut-out: shapes are cut with discard and fade by
// eroding or thinning into print dots, never by blending. Each shader writes the
// two outputs the ink pipeline expects.
//
// Instance layout shared by all four pools:
//   a0 = position, birth      a1 = velocity (or end point, normal, floor height), life
//   a2, a4 = per-family numbers     a3 = colour, kind
// A negative red channel means "print in this biome's inks": -1 scenery, -2 ground, -3 soot.

export const Sprite = { star: 0, smoke: 1, fireball: 2, lick: 3, bolt: 4, ring: 5, mote: 6, crystal: 7, chevron: 8 } as const;
export const Ribbon = { tracer: 0, spark: 1, bolt: 2, cable: 3, laser: 4, trail: 5, streak: 6, beam: 7 } as const;
export const Decal = {
  shockwave: 0, crack: 1, scorch: 2, burn: 3, splat: 4, ice: 5, magnet: 6, shock: 7, streaks: 8, flames: 9,
} as const;
export const Solid = { chunk: 0, spike: 1, crystal: 2, shard: 3 } as const;

const defs = (name: string, table: Record<string, number>) =>
  Object.entries(table).map(([k, v]) => `#define ${name}_${k.toUpperCase()} ${v}`).join('\n');

const common = /* glsl */ `
#define TAU 6.2831853
uniform float uTime, uPixel, uDotSize;
float fxHash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float fxEase(float t) { float k = 1.0 - t; return 1.0 - k * k * k; }
`;

const vertexCommon = /* glsl */ `
${common}
attribute vec4 a0, a1, a2, a3, a4;
flat varying vec3 vColor;
flat varying float vSeed, vT, vAge;
flat varying int vKind;
varying vec3 vView;

// World units covered by one pixel at this view depth.
float fxUnitsPerPixel(float z) { return max(z, 0.05) * 2.0 / (projectionMatrix[1][1] * 1080.0 * uPixel); }

vec3 fxMove(vec3 p, vec3 v, float drag, float gravity, float age) {
  float k = max(drag, 1e-3);
  p += v * (1.0 - exp(-k * age)) / k;
  p.y -= 0.5 * gravity * age * age;
  return p;
}
// Shared start of every vertex shader. False means the entry is not alive.
bool fxBegin(float seed) {
  vAge = uTime - a0.w;
  vT = vAge / a1.w;
  vColor = a3.rgb;
  vKind = int(a3.w + 0.5);
  vSeed = seed;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the view: draws nothing
  return vT >= 0.0 && vT < 1.0;
}`;

const fragmentCommon = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
${common}
uniform vec3 uScenery[4];
uniform vec3 uGround[4];
uniform vec3 uInk;
uniform vec3 uFogColor;
uniform vec3 uFog;
uniform vec2 uRoom;
flat varying vec3 vColor;
flat varying float vSeed, vT, vAge;
flat varying int vKind;
varying vec3 vView;

const vec3 CREAM = vec3(1.0, 0.97, 0.84);
const float FLAT_PRINT = ${(SurfaceClass.glass / 255).toFixed(4)};  // no lines, no halo
const float OUTLINED = ${(SurfaceClass.scenery / 255).toFixed(4)};   // the pipeline inks its contour
const float RIM = 1.0;                                                // thin ink edge of a glow: kept out of the plate slip
const float GLOW = 1.0;                                               // no lines, soft halo

float fxHash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float fxNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fxHash2(i), fxHash2(i + vec2(1, 0)), f.x), mix(fxHash2(i + vec2(0, 1)), fxHash2(i + vec2(1, 1)), f.x), f.y);
}
// Straight-sided star outline: radius at an angle, each spike with its own length.
float fxStar(float a, float n, float seed, float inner, float shortest) {
  float w = 0.5 * TAU / n, s = a / (2.0 * w), i = floor(s);
  float th = abs(fract(s) - 0.5) * 2.0 * w;
  float L = mix(shortest, 1.0, fxHash(i + seed * 57.0));
  return L * inner * sin(w) / (inner * sin(w - th) + L * sin(th));
}
// Print dots on a 45 degree screen. True where a dot of this coverage prints.
bool fxDots(vec2 px, float coverage) {
  vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * px / (uDotSize * uPixel * 0.8);
  return length(fract(p) - 0.5) < sqrt(max(coverage, 0.0)) * 0.72;
}
// Which of the four palette inks, or a shade of the entry's own colour.
vec3 fxTone(int i) {
  if (vColor.r < -2.5) return i < 3 ? uInk : uScenery[1];
  if (vColor.r < -1.5) return uGround[i];
  if (vColor.r < 0.0) return uScenery[i];
  return i == 0 ? uInk : i == 1 ? vColor * 0.55 : i == 2 ? vColor : mix(vColor, vec3(1.0), 0.6);
}
// Whatever is right in front of the eye thins out into print dots, or one explosion would hide the fight.
// With "more" it keeps clear of it by that much more: smoke hangs around for longer than fire.
void fxRoom(float more) {
  float far = length(vView);
  if (far < uRoom.y * more && !fxDots(gl_FragCoord.xy, smoothstep(uRoom.x * more, uRoom.y * more, far) * 1.25)) discard;
}
// Fire is white hot in the middle and has an ink contour, or it would drown in orange sand. Only what enemies
// throw is a plainer red, FX_COLORS.enemyFire, and stays without the white.
bool fxHot() { return vColor.g > 0.35; }
// Between the colour and white: yellow for fire and sparks, paler for everything cold.
vec3 fxWarm(float k) { return mix(vColor, vColor.r > vColor.b * 1.2 ? vec3(1.0, 0.88, 0.33) : vec3(1.0), k); }
vec3 fxDeep() { return vColor.r > vColor.b * 1.2 ? vColor * vec3(0.62, 0.22, 0.2) : vColor * 0.42; }
void fxPrint(vec3 col, float cls, vec2 n) {
  float fog = clamp((length(vView) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0) * uFog.z;
  if (cls < 0.9) col = mix(col, uFogColor, fog);
  gColor = vec4(col, 1.0 - fog);
  gInfo = vec4(n, fract(vSeed * 7.13) * 0.98 + 0.01, cls);
}
void fxPrint(vec3 col, float cls) { fxPrint(col, cls, vec2(0.5)); }
`;

// ------------------------------------------------------------------ sprites
// a2 = size, growth over life, rotation, seed     a4 = drag, gravity, pull to camera, extra
// extra: spikes on a star, loop seconds on a lick, 1 on fire and smoke of your own machine, spin elsewhere

export const spriteVertex = /* glsl */ `
${defs('SPRITE', Sprite)}
${vertexCommon}
varying vec3 vPW; // position on the sprite times w: stays undistorted when a corner is moved in depth
flat varying vec2 vCentre;
flat varying float vExtra;
void main() {
  if (!fxBegin(a2.w)) return;
  vExtra = a4.w;
  vec3 c = vKind == SPRITE_STAR ? a0.xyz : fxMove(a0.xyz, a1.xyz, a4.x, a4.y, vAge);
  float size = a2.x * mix(1.0, a2.y, fxEase(vT));
  float turn = a2.z;
  if (vKind == SPRITE_MOTE) {
    // Endless drift: the box of motes wraps around the camera.
    vec3 box = vec3(26.0, 14.0, 26.0);
    c = cameraPosition + mod(c + vec3(sin(uTime * 0.4 + vSeed * 30.0), 0.0, 0.0) - cameraPosition, box) - box * 0.5;
    turn += uTime * a4.w;
  } else if (vKind == SPRITE_CRYSTAL) turn += vAge * a4.w;
  else if (vKind != SPRITE_STAR) turn = 0.0; // puffs are lit from above, marks stand upright

  vec4 v = viewMatrix * vec4(c, 1.0);
  float keep = max(0.2, 1.0 - a4.z / max(length(v.xyz), 0.01));
  v.xyz *= keep;
  size *= keep;
  // Big in the world, but never so close that one puff is the whole picture.
  float most = vKind == SPRITE_STAR ? 0.6 : vKind == SPRITE_SMOKE ? 0.24 : vKind == SPRITE_FIREBALL || vKind == SPRITE_LICK ? 0.3 : 9.0;
  size = min(size, most * length(v.xyz));

  vec2 q = position.xy;
  if (vKind == SPRITE_LICK) {
    // Stands on its base and leans with world up.
    vec2 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy + vec2(0.0, 0.02));
    q = vec2(up.y, -up.x) * position.x * 0.62 + up * (position.y + 0.9);
  } else {
    float s = sin(turn), k = cos(turn);
    q = mat2(k, s, -s, k) * q;
  }
  vec4 mid = projectionMatrix * v;
  vCentre = (mid.xy / max(mid.w, 0.01) * 0.5 + 0.5) * 1080.0 * uPixel * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
  v.xy += q * size;
  if (vKind == SPRITE_STAR) {
    // Corners under the floor slide up their line of sight until they are above it,
    // so a burst seen from the air is not sliced flat. A star's velocity.y is its floor.
    float high = cameraPosition.y - a1.y - 0.1, low = cameraPosition.y - (c.y + (transpose(mat3(viewMatrix)) * (v.xyz - (viewMatrix * vec4(c, 1.0)).xyz)).y);
    if (high > 0.0 && low > high) v.xyz *= max(high / low, 0.6);
  }
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
  vPW = vec3(position.xy, 1.0) * gl_Position.w;
}`;

export const spriteFragment = /* glsl */ `
${defs('SPRITE', Sprite)}
${fragmentCommon}
varying vec3 vPW; // position on the sprite times w: stays undistorted when a corner is moved in depth
flat varying vec2 vCentre;
flat varying float vExtra;

// Lobed puff. Returns distance; n points out of the lobe we are on.
float puff(vec2 p, float shrink, out vec3 n) {
  float d = length(p) - 0.46 * shrink;
  vec2 k = p / 0.6;
  for (int i = 0; i < 7; i++) {
    float h = fxHash(float(i) + vSeed * 91.0), g = fxHash(float(i) * 3.1 + vSeed * 47.0);
    float a = (float(i) + h * 0.7) * TAU / 7.0;
    vec2 c = vec2(cos(a), sin(a)) * (0.44 + 0.14 * g);
    float r = (0.24 + 0.15 * h) * shrink;
    float e = length(p - c) - r;
    if (e < d) { d = e; k = (p - c) / r * 0.8 + p * 0.4; }
  }
  n = vec3(k, sqrt(max(1.0 - dot(k, k), 0.0)));
  return d;
}
float tri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 u = normalize(b - a), v = normalize(c - b), w = normalize(a - c);
  float s = sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return max(max(s * dot(p - a, vec2(u.y, -u.x)), s * dot(p - b, vec2(v.y, -v.x))), s * dot(p - c, vec2(w.y, -w.x)));
}

void main() {
  vec2 p = vPW.xy / vPW.z;
  float r = length(p);
  vec2 px = gl_FragCoord.xy - vCentre;
  // Motes drift past your nose, and the flames and smoke of your own weapon start there.
  if (vKind != SPRITE_MOTE && !((vKind == SPRITE_FIREBALL || vKind == SPRITE_SMOKE) && vExtra > 0.5)) fxRoom(vKind == SPRITE_SMOKE ? 1.5 : 1.0);

  if (vKind == SPRITE_STAR) {
    if (r > 1.0) discard;
    float a = atan(p.y, p.x) + 0.5 * TAU;
    float grow = 0.55 + 0.45 * fxEase(min(vT * 3.0, 1.0));
    float d = r / (fxStar(a, vExtra, vSeed, 0.34, 0.42) * grow);
    if (d > 1.0) discard;
    // It empties from the middle, so the points seem to fly outwards.
    if (d < 0.8 * smoothstep(0.45, 1.0, vT)) discard;
    float core = fxStar(a, vExtra, vSeed, 0.3, 0.3) * grow * mix(0.72, 0.4, vT);
    if (d > 0.87) { fxPrint(mix(fxDeep(), uInk, 0.7), RIM); return; }
    fxPrint(r < core ? CREAM : vColor, GLOW);

  } else if (vKind == SPRITE_SMOKE) {
    vec3 n;
    float d = puff(p, 1.0 - 0.45 * vT * vT, n);
    if (d > 0.0) discard;
    float fade = 1.0 - smoothstep(0.55, 1.0, vT);
    if (!fxDots(px, fade * 1.2)) discard;
    float l = dot(n, vec3(-0.42, 0.72, 0.55));
    vec3 col = l > 0.62 ? fxTone(3) : l > 0.18 ? fxTone(2) : l > -0.12 ? fxTone(1) : uInk;
    fxPrint(col, fade < 0.75 ? FLAT_PRINT : OUTLINED);

  } else if (vKind == SPRITE_FIREBALL) {
    // Cools as it ages: cream, yellow, the entry's colour, deep red, soot.
    vec3 n;
    float d = puff(p, 1.0 - 0.6 * vT * vT, n);
    if (d > 0.0) discard;
    if (vT > 0.62 && !fxDots(px, 1.2 - (vT - 0.62) * 3.2)) discard;
    float heat = 1.05 - vT * 1.75 + 0.55 * (dot(n, normalize(vec3(-p.x, 0.45 - p.y, 0.55))) - 0.45);
    if (d > -0.055) fxPrint(uInk, RIM);
    else if (heat > 0.72) fxPrint(fxHot() ? CREAM : fxWarm(0.45), GLOW);
    else if (heat > 0.42) fxPrint(fxHot() ? fxWarm(0.75) : vColor, GLOW);
    else if (heat > 0.05) fxPrint(vColor, GLOW);
    else if (heat > -0.28) fxPrint(fxDeep(), FLAT_PRINT);
    else fxPrint(uInk, FLAT_PRINT);

  } else if (vKind == SPRITE_LICK) {
    float phase = vExtra > 0.0 ? fract(vAge / vExtra + vSeed * 13.0) : vT;
    float wane = vExtra > 0.0 ? smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.85, 1.0, vT)) : 1.0;
    float tall = pow(sin(3.14159 * min(phase * 0.96 + 0.04, 1.0)), 0.6) * wane;
    float y = (p.y + 1.0) * 0.5 / max(tall, 0.02);
    // Late in its life the foot of the flame lets go of the ground.
    float foot = smoothstep(0.62, 1.0, phase) * 0.55;
    y = (y - foot) / (1.0 - foot);
    if (y < 0.0 || y > 1.0) discard;
    float t = uTime * 7.0 + vSeed * 40.0;
    float sway = sin(y * 4.6 - t) * 0.34 * y;
    float wide = 0.92 * pow(y + 0.015, 0.36) * pow(1.0 - y, 0.85) + 0.1 * sin(y * 13.0 - t * 1.6) * y * (1.0 - y) * 3.0;
    float d = abs(p.x - sway) / max(wide * mix(0.6, 1.0, wane), 0.01);
    if (d > 1.0) discard;
    float inside = d + y * 0.5 + phase * 0.2;
    if (d > 0.8 && y > 0.04) fxPrint(uInk, RIM);
    else if (fxHot()) fxPrint(inside < 0.68 ? CREAM : inside < 0.92 ? fxWarm(0.8) : vColor, GLOW);
    else fxPrint(inside < 0.6 ? fxWarm(0.45) : vColor, GLOW);

  } else if (vKind == SPRITE_BOLT) {
    // Redrawn twelve times a second, like hand animation.
    float beat = floor(vAge * 12.0) + vSeed * 50.0;
    float a = (fxHash(beat) - 0.5) * 0.9, s = sin(a), k = cos(a);
    p = mat2(k, s, -s, k) * p * (1.05 + 0.4 * fxHash(beat + 9.0)) * (1.0 + 0.8 * smoothstep(0.7, 1.0, vT));
    float d = min(tri(p, vec2(0.3, 0.95), vec2(-0.5, -0.12), vec2(0.16, -0.02)), tri(p, vec2(-0.3, -0.95), vec2(0.5, 0.12), vec2(-0.16, 0.02)));
    if (d > 0.07) discard;
    if (d > -0.02) fxPrint(uInk, RIM);
    else fxPrint(d < -0.1 ? CREAM : vColor, GLOW);

  } else if (vKind == SPRITE_RING) {
    // Two rings falling inwards, thick on one side like a magnet's field.
    float best = 9.0;
    for (int i = 0; i < 2; i++) {
      float f = fract(vT * 1.6 + float(i) * 0.5);
      float R = 0.92 * (1.0 - f * 0.86);
      float w = (0.045 + 0.05 * (0.5 + 0.5 * p.y / max(r, 0.01))) * smoothstep(0.0, 0.15, f);
      best = min(best, abs(r - R) / max(w, 0.001) - 1.0);
    }
    if (best > 0.45 || vT > 0.97) discard;
    if (best > 0.0) fxPrint(uInk, RIM);
    else fxPrint(best < -0.72 ? mix(vColor, vec3(1.0), 0.65) : vColor, GLOW);

  } else if (vKind == SPRITE_MOTE) {
    if (abs(p.x) * 1.5 + abs(p.y + p.x * 0.4) > 0.9) discard;
    fxPrint(fxHash(vSeed * 9.0) > 0.5 ? fxTone(3) : fxTone(1), FLAT_PRINT);

  } else if (vKind == SPRITE_CRYSTAL) {
    // A cut gem seen side on: three facets.
    float s = 1.0 + 2.0 * smoothstep(0.75, 1.0, vT);
    float d = abs(p.x) * 2.3 * s + abs(p.y) * mix(1.0, 0.72, step(0.0, p.y));
    if (d > 0.72) discard;
    if (d > 0.62) { fxPrint(uInk, RIM); return; }
    fxPrint(p.x < -0.04 ? mix(vColor, vec3(1.0), 0.75) : p.x < 0.1 ? vColor : vColor * vec3(0.3, 0.62, 0.85), GLOW);

  } else {
    // Overdrive: chevrons racing upwards.
    float y = p.y * 1.5 - abs(p.x) * -0.9 - vT * 3.0;
    float f = fract(y);
    if (abs(p.x) > 0.62 || abs(p.y) > 0.9 || f > 0.52) discard;
    fxPrint(f < 0.1 || f > 0.42 || abs(p.x) > 0.54 ? uInk : vec3(1.0), GLOW);
  }
}`;

// ------------------------------------------------------------------ ribbons
// a1 = end point, or velocity for a spark     a2 = half width, length or bend, minimum pixels, seed
// a4 = drag, gravity, extra, unused

export const ribbonVertex = /* glsl */ `
${defs('RIBBON', Ribbon)}
${vertexCommon}
varying vec2 vUV;       // along 0..1, across -1..1
varying float vHalfPx;  // half width in pixels
flat varying float vLen, vExtra;

vec3 e1, e2; // two directions across the line

vec3 corner(float k, float beat) {
  if (k < 0.5 || k > 13.5) return vec3(0.0);
  float turn = vLen < 12.0 ? k * 0.5 : k;
  float swing = (mod(turn, 2.0) * 2.0 - 1.0) * (0.35 + 0.65 * fxHash(k + beat * 1.7));
  return (e1 * swing + e2 * (fxHash(k * 2.3 + beat) - 0.5)) * a2.y;
}
vec3 at(float u) {
  vec3 A = a0.xyz, B = a1.xyz;
  if (vKind == RIBBON_SPARK) return fxMove(A, B, a4.x, a4.y, max(vAge - (1.0 - u) * a2.y, 0.0));
  if (vKind == RIBBON_TRACER || vKind == RIBBON_STREAK) {
    float head = vT * (vLen + a2.y);
    return A + (B - A) * clamp((head - (1.0 - u) * a2.y) / vLen, 0.0, 1.0);
  }
  vec3 p = mix(A, B, u);
  if (vKind == RIBBON_BOLT) {
    // Short arcs get few, bold corners.
    float k = floor(u * 14.0 + 0.5), beat = floor(vAge * 18.0) + vSeed * 60.0;
    bool mid = vLen < 12.0 && mod(k, 2.0) > 0.5;
    p += mid ? 0.5 * (corner(k - 1.0, beat) + corner(k + 1.0, beat)) : corner(k, beat);
  } else if (vKind == RIBBON_CABLE) {
    // extra 1 = just fired and whipping about, 0 = taut
    float w = sin(u * vLen * 1.1 - uTime * 34.0) * a4.z * 0.5 * sin(3.14159 * u);
    p += e1 * w + e2 * w * 0.5;
    p.y -= a2.y * 4.0 * u * (1.0 - u);
  }
  return p;
}
float profile(float u) {
  if (vKind == RIBBON_TRACER) return u < 0.93 ? pow(u / 0.93, 0.8) : (1.0 - u) / 0.07;
  if (vKind == RIBBON_SPARK) return (u < 0.86 ? u / 0.86 : (1.0 - u) / 0.14) * (1.0 - vT * 0.7);
  if (vKind == RIBBON_BOLT) return (0.6 + 0.4 * fxHash(u * 14.0 + floor(vAge * 18.0))) * (1.0 - vT * vT) * min(1.0, (1.0 - u) * 7.0 + 0.1);
  if (vKind == RIBBON_TRAIL) return (1.0 - u) * (1.0 - vT * vT);
  if (vKind == RIBBON_STREAK) return sin(3.14159 * u);
  if (vKind == RIBBON_BEAM) return (1.0 - vT) * (1.0 - vT) * min(1.0, u * 14.0 + 0.3);
  return 1.0;
}
void main() {
  if (!fxBegin(a2.w)) return;
  vExtra = a4.z;
  vec3 run = a1.xyz - a0.xyz;
  if (vKind == RIBBON_SPARK) run = a1.xyz * a2.y;
  vLen = max(length(run), 0.01);
  vec3 dir = run / vLen;
  e1 = normalize(cross(dir, abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  // Lightning zigzags across the view, not towards it, where nobody would see it.
  if (vKind == RIBBON_BOLT) {
    vec3 across = cross(dir, cameraPosition - (a0.xyz + a1.xyz) * 0.5);
    if (length(across) > 1e-3) e1 = normalize(across);
  }
  e2 = cross(dir, e1);

  float u = position.x;
  vec3 v = (viewMatrix * vec4(at(u), 1.0)).xyz;
  vec3 a = (viewMatrix * vec4(at(max(u - 0.05, 0.0)), 1.0)).xyz, b = (viewMatrix * vec4(at(min(u + 0.05, 1.0)), 1.0)).xyz;
  // A zigzag keeps one direction, so its corners stay sharp.
  if (vKind == RIBBON_BOLT) { a = (viewMatrix * vec4(a0.xyz, 1.0)).xyz; b = (viewMatrix * vec4(a1.xyz, 1.0)).xyz; }
  vec3 side = cross(b - a, v);
  side = length(side) > 1e-6 ? normalize(side) : vec3(1.0, 0.0, 0.0);
  float upp = fxUnitsPerPixel(-v.z);
  float w = max(a2.x, a2.z * uPixel * upp) * profile(u);
  vHalfPx = w / upp;
  v += side * position.y * w;
  vUV = position.xy;
  vView = v;
  gl_Position = projectionMatrix * vec4(v, 1.0);
}`;

export const ribbonFragment = /* glsl */ `
${defs('RIBBON', Ribbon)}
${fragmentCommon}
varying vec2 vUV;
varying float vHalfPx;
flat varying float vLen, vExtra;
void main() {
  if (vKind == RIBBON_SPARK) fxRoom(1.0);
  float u = vUV.x, v = abs(vUV.y);
  float metres = u * vLen;
  // An ink rim of constant thickness, dropped when the line is too thin to hold one.
  float rim = vHalfPx > 3.6 * uPixel ? 1.0 - 1.5 * uPixel / vHalfPx : 2.0;

  if (vKind == RIBBON_CABLE) {
    bool lay = fract(metres * 5.0 + vUV.y * 0.35) < 0.42;
    fxPrint(v > rim ? uInk : lay ? vColor : vColor * 0.35, GLOW);
    return;
  }
  if (vKind == RIBBON_LASER) {
    // Broken while aiming, solid once it has you.
    if (vExtra < 0.98 && fract(metres * 0.5 - uTime * 3.0) > 0.35 + vExtra * 0.65) discard;
    fxPrint(v < 0.4 ? mix(vColor, vec3(1.0), 0.75) : vColor, GLOW);
    return;
  }
  if (vKind == RIBBON_BEAM) {
    float tear = fxNoise(vec2(metres * 0.9 - uTime * 9.0, vUV.y * 1.5 + vSeed * 40.0));
    if (v > 1.0 - tear * 0.4) discard;
    if (vT > 0.3 && tear < (vT - 0.3) * 1.1) discard;
    if (v > 0.8 - tear * 0.4) { fxPrint(uInk, RIM); return; }
    fxPrint(v < 0.42 ? CREAM : vColor, GLOW);
    return;
  }
  if (vKind == RIBBON_TRAIL) {
    float notch = abs(fract(metres * 1.3 - uTime * 11.0 + step(0.0, vUV.y) * 0.5) - 0.5) * 2.0;
    if (v > 1.0 - notch * 0.5 * u) discard;
    fxPrint(v + u * 0.7 < 0.55 ? CREAM : v < 0.62 ? fxWarm(0.6) : vColor, GLOW);
    return;
  }
  if (v > rim) { fxPrint(uInk, RIM); return; }
  if (vColor.r < 0.0) { fxPrint(uInk, FLAT_PRINT); return; } // flying ink
  bool core = v < (vKind == RIBBON_STREAK ? 2.0 : 0.45);
  fxPrint(core ? mix(vColor, CREAM, vKind == RIBBON_STREAK ? 0.0 : 0.85) : vColor, GLOW);
}`;

// ------------------------------------------------------------------ decals
// a1 = surface normal     a2 = radius, unused, rotation, seed     a4 = spokes

export const decalVertex = /* glsl */ `
${defs('DECAL', Decal)}
${vertexCommon}
varying vec2 vP;
varying vec3 vWorld;
flat varying float vRadius, vExtra;
flat varying vec2 vNormal;
void main() {
  if (!fxBegin(a2.w)) return;
  vP = position.xy;
  vRadius = a2.x;
  vExtra = a4.x;
  vec3 n = a1.xyz;
  vec3 x = normalize(cross(n, abs(n.y) > 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)));
  vec3 y = cross(n, x);
  float s = sin(a2.z), k = cos(a2.z);
  vec2 q = mat2(k, s, -s, k) * position.xy * a2.x;
  vWorld = a0.xyz + x * q.x + y * q.y + n * 0.03;
  vec4 v = viewMatrix * vec4(vWorld, 1.0);
  vec3 nv = (viewMatrix * vec4(n, 0.0)).xyz;
  nv /= abs(nv.x) + abs(nv.y) + abs(nv.z);
  vNormal = nv.xy * 0.5 + 0.5; // it always faces us, so the back half never comes up
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
}`;

export const decalFragment = /* glsl */ `
${defs('DECAL', Decal)}
${fragmentCommon}
varying vec2 vP;
varying vec3 vWorld;
flat varying float vRadius, vExtra;
flat varying vec2 vNormal;

void ink(vec3 c) { fxPrint(c, FLAT_PRINT, vNormal); }
void rim(vec3 c) { fxPrint(c, RIM, vNormal); }
void lit(vec3 c) { fxPrint(c, GLOW, vNormal); }

// Jagged line through an angular cell: straight runs between random corners.
float wander(float r, float id) {
  float s = r * 7.0, i = floor(s);
  return mix(fxHash(i + id * 19.0), fxHash(i + 1.0 + id * 19.0), s - i) - 0.5;
}
// Distance to the nearest of n crack arms, and that arm's length left.
vec2 arms(float a, float r, float n, float id, float from) {
  float s = a / TAU * n, i = floor(s), w = TAU / n;
  float reach = mix(0.45, 1.0, fxHash(i + id * 31.0));
  float off = (s - i - 0.5) * w - wander(r, i + id) * w * 0.75 - (fxHash(i * 5.0 + id) - 0.5) * w * 0.3;
  float left = r < from ? 0.0 : 1.0 - r / reach;
  return vec2(off * r, left);
}

void main() {
  float r = length(vP);
  if (r > 1.0) discard;
  float a = atan(vP.y, vP.x) + 0.5 * TAU;
  float e = fxEase(vT);
  float m = 1.0 / vRadius; // one metre, in decal units

  if (vKind == DECAL_SHOCKWAVE) {
    float R = mix(0.06, 1.0, e), th = 0.34 * (1.0 - vT) * R + 0.01;
    if (r > R) discard;
    float s = a / TAU * floor(clamp(vRadius * 11.0, 60.0, 260.0)), f = abs(fract(s) - 0.5) * 2.0, h = fxHash(floor(s) + vSeed * 77.0);
    float inner = R - th * (0.22 + 1.5 * h * h * (1.0 - f));
    if (r < inner) discard;
    if (r > R - min(0.10 * m, th * 0.2)) ink(uInk);
    else if (r > R - th * 0.24) lit(CREAM);
    else if (h > 0.72 && r < R - th * 0.45) ink(uInk);
    else lit(vColor);

  } else if (vKind == DECAL_CRACK) {
    // It tears outwards from the middle, as fast as an eye can follow.
    float open = clamp((vAge * 7.0 - r) * 8.0 + 0.4, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, vT));
    vec2 A = arms(a, r, vExtra, vSeed * 13.0, 0.0), B = arms(a, r, vExtra * 2.0 + 1.0, vSeed * 29.0 + 5.0, 0.3);
    float wa = max(A.y, 0.0) * 0.055 * open, wb = max(B.y, 0.0) * 0.022 * open;
    float pit = 0.13 * open * (0.7 + 0.6 * fxHash(floor(a / TAU * 13.0) + vSeed));
    if (abs(A.x) < wa || abs(B.x) < wb || r < pit) ink(uInk);
    else if ((A.x > 0.0 && A.x < wa * 1.6 + 0.02 * m * step(0.01, wa)) || (B.x > 0.0 && B.x < wb * 1.9) || r < pit * 1.18) ink(uGround[1]);
    else discard;

  } else if (vKind == DECAL_SCORCH || vKind == DECAL_BURN) {
    bool burning = vKind == DECAL_BURN;
    float edge = fxStar(a, 26.0, vSeed, 0.62, 0.55) * (1.0 - smoothstep(0.9, 1.0, vT)) * min(vAge * 8.0 + 0.3, 1.0);
    float d = r / max(edge, 0.01);
    if (d > 1.0) discard;
    float drag = fxNoise(vec2(a * 17.0, r * 2.0 + vSeed * 20.0));
    if (burning) {
      float n = fxNoise(vWorld.xz * 1.5 + vec2(uTime * 0.7, vSeed * 30.0)) * 0.65 + fxNoise(vWorld.xz * 3.4 - vec2(0.0, uTime * 1.1)) * 0.35;
      float hot = n + smoothstep(0.55, 1.0, d) * 0.12;
      if (abs(hot - 0.52) < 0.045) { lit(hot > 0.52 ? vColor : (fxHot() ? CREAM : fxWarm(0.4))); return; }
      if (d > 0.86) { lit(vColor); return; }
      if (d > 0.76) { ink(uInk); return; }
    }
    float cover = (1.0 - smoothstep(0.42, 1.0, d)) * 1.5 + (drag - 0.5) * 0.7;
    if (cover < 1.0) {
      vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vWorld.xz * 6.0;
      if (length(fract(g) - 0.5) > sqrt(max(cover, 0.0)) * 0.7) discard;
    }
    ink(uInk);

  } else if (vKind == DECAL_SPLAT) {
    float grow = min(vAge * 14.0 + 0.25, 1.0) * (1.0 - smoothstep(0.9, 1.0, vT));
    float w = 0.5 + 0.5 * cos(a * 9.0 + 5.0 * fxNoise(vec2(a * 1.6, vSeed * 40.0)));
    float body = mix(0.3, 0.62, w * w * fxHash(floor(a / TAU * 9.0) + vSeed * 9.0)) * grow;
    float d = r - body;
    for (int i = 0; i < 6; i++) {
      float h = fxHash(float(i) + vSeed * 63.0), t = h * TAU;
      vec2 c = vec2(cos(t), sin(t)) * (0.6 + 0.3 * fxHash(float(i) * 7.0 + vSeed)) * grow;
      d = min(d, length(vP - c) - 0.075 * fxHash(float(i) * 3.0 + vSeed * 5.0) * grow - 0.012);
    }
    if (d > 0.0) discard;
    float glint = length(vP - vec2(-0.1, 0.12));
    ink(glint < 0.07 * grow ? uScenery[2] : uInk);

  } else if (vKind == DECAL_ICE) {
    // A star of split blades, each half in its own tone.
    float n = 13.0, open = min(vAge * 7.0, 1.0) * (1.0 - smoothstep(0.88, 1.0, vT));
    float d = r / max(fxStar(a, n, vSeed, 0.4, 0.45) * open, 0.01);
    if (d > 1.0) discard;
    float s = fract(a / TAU * n);
    if (d > 0.93 || abs(s - 0.5) < 0.012) { rim(uInk); return; }
    float band = fract(d * 2.6 + fxHash(floor(a / TAU * n) + vSeed));
    if (band < 0.07) { lit(vec3(1.0)); return; }
    lit(s < 0.5 ? mix(vColor, vec3(1.0), 0.72) : vColor);

  } else if (vKind == DECAL_MAGNET) {
    // Rings that close in on the middle.
    float best = 9.0;
    for (int i = 0; i < 3; i++) {
      float f = fract(vT * 1.4 + float(i) / 3.0), R = 0.95 * (1.0 - f);
      float w = (0.012 + 0.05 * R) * smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.85, 1.0, vT));
      best = min(best, abs(r - R) / max(w, 1e-3) - 1.0);
    }
    if (best > 0.4) discard;
    if (best > 0.0) rim(uInk);
    else lit(best < -0.7 ? mix(vColor, vec3(1.0), 0.65) : vColor);

  } else if (vKind == DECAL_SHOCK) {
    // A zigzag ring, redrawn at a new angle on every beat.
    float beat = floor(vAge * 16.0), R = mix(0.15, 0.86, e);
    float z = a / TAU * 15.0 + fxHash(beat + vSeed);
    float tooth = (abs(fract(z) - 0.5) * 4.0 - 1.0) * (0.07 + 0.06 * fxHash(mod(floor(z), 15.0) + beat * 3.0));
    float d = abs(r - R - tooth) / (0.125 * (1.0 - vT * vT) + 0.002);
    if (d > 1.0) discard;
    if (d > 0.7) rim(uInk);
    else lit(d < 0.28 ? CREAM : vColor);

  } else if (vKind == DECAL_STREAKS) {
    // Separate thin blades rushing outwards.
    float n = 26.0, s = a / TAU * n, i = floor(s), h = fxHash(i + vSeed * 33.0);
    float head = min(e * (0.75 + 0.35 * h), 1.0), tail = head * mix(0.35, 0.96, vT);
    float u = (r - tail) / max(head - tail, 0.01);
    if (u < 0.0 || u > 1.0 || h < 0.3) discard;
    float d = abs(s - i - 0.5) * 2.0 / (sin(3.14159 * pow(u, 1.6)) * 0.7 + 0.01);
    if (d > 1.0) discard;
    if (d > 0.62) rim(uInk);
    else lit(vColor);

  } else {
    // Tongues of flame curling as they spread.
    float R = mix(0.2, 1.0, e), n = 17.0;
    float curl = a + (r - R) * 1.6 + 0.16 * sin(r * 14.0 - uTime * 9.0);
    float s = mod(curl, TAU) / TAU * n, h = fxHash(floor(s) + vSeed * 21.0), f = abs(fract(s) - 0.5) * 2.0;
    float outer = R * (0.72 + 0.28 * h * pow(1.0 - f, 0.7)), inner = R * mix(0.25, 0.85, vT);
    if (r > outer || r < inner) discard;
    float d = (r - inner) / max(outer - inner, 0.01);
    if (d > 0.9) ink(uInk);
    else lit(d > 0.45 ? vColor : (fxHot() ? CREAM : fxWarm(0.4)));
  }
}`;

// ------------------------------------------------------------------ solids
// a2 = length, half width, spin, seed     a4 = drag, gravity, floor height, 1 = your own doing: whole however near

export const solidVertex = /* glsl */ `
${defs('SOLID', Solid)}
${vertexCommon}
flat varying float vOwn;
vec3 rotate(vec3 v, vec3 k, float a) {
  float c = cos(a);
  return v * c + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - c);
}
void main() {
  if (!fxBegin(a2.w)) return;
  vOwn = a4.w;
  vec3 v = a1.xyz, q = position, c;
  float speed = length(v);
  vec3 dir = speed > 1e-4 ? v / speed : vec3(0.0, 1.0, 0.0);
  float leave = 1.0 - smoothstep(0.85, 1.0, vT);

  if (vKind == SOLID_CHUNK) {
    // Broken lump: every corner is pushed in or out.
    float id = dot(position, vec3(3.1, 7.7, 5.3)) + a2.w * 90.0;
    q *= 0.55 + 0.75 * fxHash(id);
    float age = vAge, turned = vAge;
    float g = max(a4.y, 1e-3), drop = a0.y - a4.z;
    float land = (v.y + sqrt(max(v.y * v.y + 2.0 * g * drop, 0.0))) / g;
    c = fxMove(a0.xyz, v, a4.x, a4.y, age);
    if (a4.y > 0.0 && age > land) {
      // One small bounce, then it lies still.
      float up = 0.32 * (g * land - v.y), again = 2.0 * up / g, after = min(age - land, again);
      c = fxMove(a0.xyz, v, a4.x, a4.y, land);
      c.xz += v.xz * 0.35 * after;
      c.y = a4.z + up * after - 0.5 * g * after * after;
      turned = land + after;
    }
    vec3 axis = normalize(vec3(fxHash(a2.w * 11.0), fxHash(a2.w * 13.0), fxHash(a2.w * 17.0)) - 0.5);
    q = rotate(q * vec3(a2.y, a2.x, a2.y), axis, a2.w * 20.0 + a2.z * turned) * leave;
  } else {
    float grow, thin = 1.0, start = 0.0;
    c = a0.xyz;
    if (vKind == SOLID_SPIKE) {
      // Shoots out, then thins while its foot follows its tip.
      grow = 1.0 - exp(-vT * 7.0);
      thin = 1.0 - vT * vT;
      start = smoothstep(0.2, 1.0, vT) * 0.9;
      q.y = q.y < 0.0 ? start : max(q.y, start + (1.0 - start) * 0.28);
      q.y *= grow;
    } else if (vKind == SOLID_CRYSTAL) {
      float x = min(vAge * 8.0, 1.0);
      grow = x * (1.0 + 0.5 * sin(x * 3.14159)) * leave;
      // A slab of floor is widest where it breaks out of the ground.
      if (vColor.r < 0.0) q.y = (q.y < 0.0 ? -0.4 : q.y > 0.5 ? 0.9 : 0.18) * grow;
      else q.y = (q.y < 0.0 ? -0.1 : q.y > 0.5 ? 1.0 : 0.62) * grow;
      thin = min(grow, 1.0) * mix(0.8, 1.0, step(0.0, position.y));
    } else {
      c = fxMove(a0.xyz, v, a4.x, a4.y, vAge);
      dir = normalize(v * exp(-a4.x * vAge) - vec3(0.0, a4.y * vAge, 0.0) + vec3(0.0, 1e-4, 0.0));
      thin = leave;
      q.y *= 0.5 * leave;
    }
    vec3 x = normalize(cross(dir, abs(dir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 z = cross(x, dir);
    float s = sin(a2.w * 40.0), k = cos(a2.w * 40.0);
    q.xz = mat2(k, s, -s, k) * q.xz;
    q = (x * q.x + z * q.z) * a2.y * thin + dir * q.y * a2.x;
  }
  vec4 view = viewMatrix * vec4(c + q, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

export const solidFragment = /* glsl */ `
${defs('SOLID', Solid)}
${fragmentCommon}
flat varying float vOwn;
void main() {
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  if (vOwn < 0.5) fxRoom(1.0);
  vec3 o = n / (abs(n.x) + abs(n.y) + abs(n.z));
  vec2 e = o.xy * 0.5 + 0.5;
  float l = dot(n, normalize((viewMatrix * vec4(0.35, 0.85, 0.4, 0.0)).xyz));
  if (vKind == SOLID_SPIKE) {
    fxPrint(l > 0.15 ? mix(vColor, CREAM, 0.55) : vColor, GLOW, e);
  } else if (vKind == SOLID_CRYSTAL && vColor.r < 0.0) {
    // Slabs of the floor, standing on end.
    fxPrint(l > 0.5 ? fxTone(3) : l > 0.1 ? fxTone(2) : l > -0.35 ? fxTone(1) : uInk, OUTLINED, e);
  } else if (vKind == SOLID_CHUNK) {
    fxPrint(l > 0.55 ? fxTone(2) : l > -0.05 ? fxTone(1) : uInk, OUTLINED, e);
  } else {
    fxPrint(l > 0.5 ? vec3(1.0) : l > 0.1 ? vColor : vColor * vec3(0.12, 0.45, 0.62), GLOW, e);
  }
}`;
