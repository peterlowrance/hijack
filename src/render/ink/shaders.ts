

// G-buffer layout (one scene pass, two RGBA8 targets plus depth):
//   0: rgb = flat sRGB colour, a = outline strength (fades with fog)
//   1: rg = octahedral view normal, b = object id hash, a = surface class
/**
 * The slice of the depth buffer kept for the foreground (hands or cockpit). It is
 * always in front of the world, and the world's depth survives for its outlines.
 */
export const FRONT_DEPTH = 0.05;

/**
 * Bodies print anywhere from `quiet` to `enemy`: how loud their contour and pale halo are.
 * Titans and whoever is about to strike are at the top, a far-off soldier near the bottom.
 */
export const SurfaceClass = { sky: 0, glass: 30, scenery: 60, quiet: 108, enemy: 152, hero: 160, signal: 210, glow: 255 } as const;

const noise = /* glsl */ `
float inkHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float inkNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(inkHash(i), inkHash(i + vec2(1, 0)), f.x),
             mix(inkHash(i + vec2(0, 1)), inkHash(i + vec2(1, 1)), f.x), f.y);
}`;

// Surface-anchored halftone with a constant size on screen. Dots live in
// surface units, so they cannot swim. Zooming by sqrt(2) turns the lattice 45
// degrees and doubles its density: new dots grow from nothing in the gaps of
// the old lattice while the old ones shrink, so nothing pops.
const halftone = /* glsl */ `
struct InkDots {
  float dOld; float dNew;   // distance to the nearest old / newly growing dot
  float aaOld; float aaNew; // one pixel, in the same units
  float rMax; float grow;
  float dissolve;           // 1 where dots are too squashed to resolve
};

vec2 inkRotate(float level, vec2 p) {
  float a = mod(level, 8.0) * 0.78539816;
  float c = cos(a), s = sin(a);
  return exp2(level * 0.5) * vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
}

// uv in surface units; dx, dy its screen derivatives; pitch in pixels.
InkDots inkDots(vec2 uv, vec2 dx, vec2 dy, float pitch) {
  InkDots D;
  float unitsPerPixel = sqrt(abs(dx.x * dy.y - dx.y * dy.x)) + 1e-9;
  float n = -2.0 * log2(unitsPerPixel * pitch);
  float level = floor(n) + 1.0;
  D.grow = n - floor(n);
  D.rMax = mix(1.0, 0.70710678, D.grow);

  vec2 q = inkRotate(level, uv), qx = inkRotate(level, dx), qy = inkRotate(level, dy);
  vec2 i = floor(q + 0.5);
  vec2 f = q - i;
  vec2 g = abs(f.x) > abs(f.y) ? vec2(f.x - sign(f.x), f.y) : vec2(f.x, f.y - sign(f.y));
  bool even = mod(i.x + i.y, 2.0) < 0.5;
  vec2 vOld = even ? f : g, vNew = even ? g : f;
  D.dOld = length(vOld);
  D.dNew = length(vNew);
  vec2 nOld = vOld / max(D.dOld, 1e-4), nNew = vNew / max(D.dNew, 1e-4);
  D.aaOld = 0.75 * length(vec2(dot(qx, nOld), dot(qy, nOld)));
  D.aaNew = 0.75 * length(vec2(dot(qx, nNew), dot(qy, nNew)));
  D.dissolve = smoothstep(0.2, 0.36, max(length(qx), length(qy)));
  return D;
}

// How much darker ink prints here for a wanted coverage of 0..1.
float inkPrint(InkDots D, float coverage) {
  if (coverage <= 0.0) return 0.0;
  if (coverage >= 1.0) return 1.0;
  float r = pow(coverage, 0.75) * D.rMax * 1.04;
  float rNew = r * D.grow;
  float a = 1.0 - smoothstep(r - D.aaOld, r + D.aaOld, D.dOld);
  float b = rNew > 0.02 ? 1.0 - smoothstep(rNew - D.aaNew, rNew + D.aaNew, D.dNew) : 0.0;
  float edge = smoothstep(0.42, 0.58, coverage);
  return mix(max(a, b), edge, D.dissolve);
}`;

export const inkVertex = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>

uniform float uSalt;
uniform float uParts;
uniform bool uAnchorObject;
attribute float inkPart; // these two read as 0 where the geometry has none
attribute float inkBurn;

varying vec3 vViewPos;
varying vec3 vWorldPos;
varying vec3 vNormalV;
varying vec3 vAnchor;
varying vec3 vAnchorN;
varying vec3 vInstance;
varying vec2 vMapUv;
flat varying float vId;
flat varying float vBurn;

void main() {
  vBurn = inkBurn;
  #include <batching_vertex>
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>

  mat4 place = modelMatrix;
  #ifdef USE_BATCHING
    place = place * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    place = place * instanceMatrix;
  #endif
  vec4 worldPosition = place * vec4(transformed, 1.0);
  #include <shadowmap_vertex>

  vViewPos = mvPosition.xyz;
  vWorldPos = worldPosition.xyz;
  vNormalV = transformedNormal;

  if (uAnchorObject) {
    // Rest pose, so dots stay glued to a moving or skinned body.
    vec3 scale = vec3(length(place[0].xyz), length(place[1].xyz), length(place[2].xyz));
    vAnchor = position * scale;
    vAnchorN = normal / scale;
  } else {
    vAnchor = worldPosition.xyz;
    vAnchorN = transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);
  }

  vInstance = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vInstance = instanceColor;
  #endif
  vMapUv = uv;

  float part = uSalt + inkPart * uParts * 0.3719;
  vId = fract(sin(dot(place[3].xyz, vec3(12.9898, 78.233, 37.719)) + part * 91.7) * 4375.85);
}`;

export const inkFragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;

#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>

uniform vec3 uRamp[4];
uniform vec3 uColor;
uniform vec3 uColorHot;
uniform vec3 uFogColor;
uniform vec3 uFog;       // near, far, max
uniform vec3 uKey;
uniform float uFogScale;
uniform float uValue;    // paint: shifts tone lighter or darker
uniform float uPatch;    // strength of large worn or snowy patches
uniform float uHatch;
uniform float uStudio;
uniform float uOpacity;
uniform float uFlash;
uniform vec2 uWear;      // battle damage: how much, and a seed for where
uniform float uPixel;    // screen height / 1080
uniform float uDotSize;
uniform float uClass;
uniform float uTime;
uniform float uCore;
uniform bool uFlat;
uniform sampler2D uMap;
uniform float uMapStrength; // 0 = no map
#ifdef INK_SCREEN
uniform float uSignal;   // 0 = static, 1 = clean picture
uniform float uLines;    // scan lines down the screen
#endif
#ifdef INK_CRACK
uniform float uDamage;
#endif

varying vec3 vViewPos;
varying vec3 vWorldPos;
varying vec3 vNormalV;
varying vec3 vAnchor;
varying vec3 vAnchorN;
varying vec3 vInstance;
varying vec2 vMapUv;
flat varying float vId;
flat varying float vBurn;

const float CLASS_SCENERY = ${(SurfaceClass.scenery / 255).toFixed(4)};

${noise}
${halftone}

vec3 inkEncode(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }

vec2 inkOct(vec3 n) {
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return (n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * s) * 0.5 + 0.5;
}

// Long thin brush noise, 0..1, at a steady size on screen.
float inkStreak(vec2 uv, float unitsPerPixel) {
  vec2 p = vec2(0.94 * uv.x + 0.34 * uv.y, -0.34 * uv.x + 0.94 * uv.y);
  float n = -log2(unitsPerPixel * uPixel * 9.0 + 1e-9);
  float l = floor(n);
  float a = exp2(l);
  return mix(inkNoise(p * a * vec2(0.07, 1.0)), inkNoise(p * a * vec2(0.14, 2.0)), n - l);
}

vec4 inkHash4(vec3 c) {
  vec4 p = fract(c.xyzx * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}

// Burns glued to a body: ragged balls of soot scattered through its space, cut open by its surface.
// 1 in the middle, 0 at the rim, below that how far outside.
float inkBurnt(vec3 at) {
  vec3 q = at / 1.5 + vec3(vBurn * 7.31, uWear.y, vBurn * 3.17);
  vec3 base = floor(q - 0.5);
  float most = -1.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = base + vec3(i & 1, (i >> 1) & 1, i >> 2);
    vec4 h = inkHash4(c);
    float grown = uWear.x - h.w;
    if (grown <= 0.0) continue;
    vec3 d = q - c - 0.22 - 0.56 * h.xyz;
    float l = length(d) + 1e-4;
    vec3 way = d / l;
    float ragged = inkNoise(vec2(way.x * 2.6 + way.z * 1.7, way.y * 2.6 - way.z * 1.3) * 1.5 + h.xy * 40.0);
    float r = (0.22 + 0.3 * min(1.0, grown * 1.6)) * (0.45 + 1.1 * ragged);
    most = max(most, 1.0 - l / r);
  }
  return most;
}

#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
// x = crisp shadow with a dry-brush edge, y = wide soft one that drives the dots.
vec2 inkShadow(float streak) {
  vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
  vec3 cx = dFdx(c), cy = dFdy(c);
  if (any(lessThan(c.xy, vec2(0.002))) || any(greaterThan(c.xy, vec2(0.998))) || c.z > 1.0) return vec2(1.0);
  #ifdef SHADOWMAP_TYPE_PCF
    // Depth slope of the receiving plane, so a wide kernel does not shadow itself.
    float det = cx.x * cy.y - cx.y * cy.x;
    vec2 slope = abs(det) > 1e-14 ? vec2(cx.z * cy.y - cy.z * cx.y, cy.z * cx.x - cx.z * cy.x) / det : vec2(0.0);
    slope = clamp(slope, -4.0, 4.0);
    vec2 texel = 1.0 / directionalLightShadows[0].shadowMapSize;
    float z = c.z + directionalLightShadows[0].shadowBias;
    vec2 o = (streak - 0.5) * texel * 4.0 * uHatch;
    float crisp = texture(directionalShadowMap[0], vec3(c.xy + o, z + dot(o, slope)));
    float soft = crisp;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.78539816 + 0.39;
      vec2 k = vec2(cos(a), sin(a)) * texel * (i % 2 == 0 ? 11.0 : 5.5);
      soft += texture(directionalShadowMap[0], vec3(c.xy + k, z + dot(k, slope) - 0.0004));
    }
    return vec2(crisp, soft / 9.0);
  #else
    float s = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0,
      directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    return vec2(s);
  #endif
}
#endif

void main() {
  #ifdef INK_CRACK
    // uv.x = the damage at which this bit of glass breaks, uv.y = dot coverage, 1 for a crack line.
    if (uDamage <= vMapUv.x) discard;
  #endif
  vec3 N = normalize(vNormalV);
  #ifdef DOUBLE_SIDED
    N *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
  vec3 AN = vAnchorN;
  if (uFlat) {
    N = normalize(cross(dFdx(vViewPos), dFdy(vViewPos)));
    AN = cross(dFdx(vAnchor), dFdy(vAnchor));
  }
  vec3 V = normalize(-vViewPos);
  float dist = length(vViewPos);

  // Print coordinates: whichever plane the surface faces most.
  vec3 ax = dFdx(vAnchor), ay = dFdy(vAnchor), an = abs(AN);
  vec2 uv, dx, dy;
  if (an.y >= an.x && an.y >= an.z) { uv = vAnchor.xz; dx = ax.xz; dy = ay.xz; }
  else if (an.x >= an.z) { uv = vAnchor.zy; dx = ax.zy; dy = ay.zy; }
  else { uv = vAnchor.xy; dx = ax.xy; dy = ay.xy; }
  InkDots D = inkDots(uv, dx, dy, uDotSize * uPixel);
  float unitsPerPixel = sqrt(abs(dx.x * dy.y - dx.y * dy.x)) + 1e-6;

  if (uOpacity < 1.0 && inkPrint(D, uOpacity) < 0.5) discard;

  vec3 col;
  float lineStrength = 1.0;
  float cls = uClass;

  #if defined(INK_GLOW)
    // Two flat tones: a hot core facing the viewer and the element colour.
    vec3 base = uColor * inkEncode(vInstance);
    float lit = step(0.5, max(base.r, max(base.g, base.b)));
    col = mix(base, mix(base, vec3(1.0), mix(0.25, 0.8, lit)), step(uCore, dot(N, V)));
    cls = mix(CLASS_SCENERY, uClass, lit); // a lamp that is off is plain coloured plastic
  #elif defined(INK_SCREEN)
    // A broken television printed in three inks: black, the element colour and paper.
    float tick = floor(uTime * 14.0);
    float loss = 1.0 - uSignal;
    vec2 p = vMapUv;
    float strip = floor(p.y * 16.0 + tick * 0.37);
    float torn = step(0.965 - 0.55 * loss, inkHash(vec2(strip, tick)));
    p.x += torn * (inkHash(vec2(tick, strip)) - 0.5) * (0.12 + 0.5 * loss);
    float sweep = fract(p.y * 0.8 + uTime * 0.23);
    p.x += 0.02 * smoothstep(0.93, 1.0, sweep) * step(uSignal, 1.0);
    float lum = dot(texture(uMap, clamp(p, 0.0, 1.0)).rgb, vec3(0.3, 0.59, 0.11));
    float snow = inkHash(floor(vMapUv * vec2(64.0, 56.0)) + tick * 7.13);
    lum = mix(lum, snow * snow * 0.85, clamp(loss * 1.15, 0.0, 1.0)) + 0.07 * smoothstep(0.9, 1.0, sweep);
    float beam = fract(vMapUv.y * uLines);
    float thin = clamp(1.0 - fwidth(vMapUv.y * uLines) * 1.6, 0.0, 1.0); // no moire on a small screen
    lum -= 0.13 * thin * step(0.55, beam);
    float aa = fwidth(lum) * 0.7 + 0.015;
    col = mix(uFogColor * 0.05, uColor * 0.5, smoothstep(0.24 - aa, 0.24 + aa, lum));
    col = mix(col, uColor, smoothstep(0.47 - aa, 0.47 + aa, lum));
    col = mix(col, mix(uColor, vec3(1.0), 0.75), smoothstep(0.93 - aa, 0.93 + aa, lum));
  #elif defined(INK_CRACK)
    bool line = vMapUv.y > 0.995;
    if (!line && inkPrint(D, vMapUv.y) < 0.5) discard;
    // The tip of a growing crack is still fresh, so it prints white.
    col = mix(uColor, uKey, line ? 0.55 + 0.45 * step(uDamage - 0.05, vMapUv.x) : 0.0);
  #elif defined(INK_SIGNAL)
    // Pure magenta with a hot pink light on top that pulses in size, never in hue.
    float beat = 0.5 + 0.5 * sin(uTime * 5.0);
    col = mix(uColor, uColorHot, step(0.9 - 0.08 * beat, dot(N, normalize(V + vec3(0.0, 0.9, 0.0)))) * step(uCore, 0.99));
  #else
    float streak = inkStreak(uv, unitsPerPixel);
    float nl = 0.0;
    #if NUM_DIR_LIGHTS > 0
      nl = dot(N, directionalLights[0].direction);
    #endif
    // Enemies keep a studio light over the viewer's shoulder, so they show
    // their own colour even when the sun is behind them.
    nl = mix(nl, 1.25 * dot(N, vec3(-0.3, 0.9, 0.31)), uStudio);
    vec2 sh = vec2(1.0);
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if (receiveShadow) sh = inkShadow(streak);
      // Faces turned from the sun shade themselves; the map is only noise there.
      sh *= smoothstep(0.02, 0.14, dot(N, directionalLights[0].direction));
    #endif
    float tone = 0.5 + 0.5 * nl + uValue;
    if (uMapStrength > 0.0) {
      vec3 tex = inkEncode(texture(uMap, vMapUv).rgb);
      tone += (dot(tex, vec3(0.3, 0.59, 0.11)) - 0.5) * uMapStrength;
    }
    float worn = inkNoise(uv * 0.11 + 7.0) * 0.65 + inkNoise(uv * 0.31) * 0.35;
    tone += (worn - 0.5 + (streak - 0.5) * 0.35 * uHatch) * uPatch;

    // Below about -0.3 the curve that follows turns round, and black would print white.
    tone = max(tone, 0.0);
    float shaded = mix(0.65 * tone / (tone + 0.3) - 0.06, tone * 0.94, uStudio);
    float soft = mix(shaded, tone, sh.y);
    float crisp = mix(shaded, tone, sh.x);

    // Dots print the falloff, crisp bands print the shape.
    float toMid = clamp((0.75 - soft) / 0.09, 0.0, 1.0);
    float toShade = clamp((0.56 - min(soft + 0.06, crisp + 0.02)) / 0.1, 0.0, 1.0);
    col = mix(uRamp[3], uRamp[2], inkPrint(D, toMid));
    col = mix(col, uRamp[1], inkPrint(D, toShade));

    // Distance prints in three flat steps with dotted seams, like layers of cut paper.
    float fog = clamp((dist - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0) * uFogScale * 3.0;
    fog = min(floor(fog) + inkPrint(D, smoothstep(0.75, 1.0, fract(fog))), 3.0);

    // Solid blacks, with brush strokes dragged across the edge.
    float w = fwidth(crisp) + 0.004;
    float black = smoothstep(0.27 + w, 0.27 - w, crisp + (streak - 0.5) * 0.16 * uHatch);
    col = mix(col, uRamp[0], black * (1.0 - clamp(fog, 0.0, 1.0))); // no black in the distance

    if (uWear.x * vBurn > 0.0) {
      float burnt = inkBurnt(vAnchor);
      // Soot in dots, then paint chipped to bright metal, then a hole burnt solid black.
      col = mix(col, uRamp[0], inkPrint(D, clamp((burnt + 0.45) * 1.1, 0.0, 0.5)));
      col = mix(col, uRamp[3], step(0.0, burnt));
      col = mix(col, uRamp[0], step(0.13, burnt + (streak - 0.5) * 0.12));
    }

    // Coloured light from muzzle flashes and explosions: one flat wash, dotted at the rim.
    #if NUM_POINT_LIGHTS > 0
      vec3 wash = vec3(0.0);
      IncidentLight il;
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
        getPointLightInfo(pointLights[i], vViewPos, il);
        wash += il.color * max(dot(N, il.direction), 0.0);
      }
      #pragma unroll_loop_end
      wash *= 1.0 - 0.6 * uStudio;
      float power = max(wash.r, max(wash.g, wash.b));
      vec3 tint = inkEncode(wash / max(power, 1e-4));
      float level = clamp(log2(power + 1e-5) * 0.4 + 0.5, 0.0, 1.0);
      col = mix(col, mix(col, tint, 0.72 - 0.42 * uStudio), inkPrint(D, clamp((level - 0.15) / 0.3, 0.0, 1.0)));
      col = mix(col, mix(tint, vec3(1.0), 0.55), step(0.92, level) * (1.0 - uStudio));
    #endif

    fog *= uFog.z / 3.0;
    col = mix(col, uFogColor, fog);
    lineStrength = 1.0 - fog;

    col = mix(col, uKey, max(uFlash, 1.0 - vInstance.r));
    #ifdef INK_GLASS
      float glint = step(0.62, fract((uv.x + uv.y) * 0.45));
      col = mix(uColor, uKey, glint * step(0.8, fract((uv.x + uv.y) * 0.45 + 0.1) + 0.35));
    #endif
  #endif

  gColor = vec4(col, lineStrength);
  gInfo = vec4(inkOct(N), vId * 0.98 + 0.01, cls);
}`;

export const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

export const skyFragment = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gInfo;
#include <common>
uniform vec3 uZenith, uMiddle, uHorizon, uCloud;
uniform vec4 uFades;
uniform float uCover, uPixel, uDotSize;
uniform vec2 uTan;
uniform mat3 uCameraToWorld;
uniform float uHeight;
varying vec2 vUv;
${noise}
${halftone}
void main() {
  vec3 d = normalize(uCameraToWorld * vec3((vUv * 2.0 - 1.0) * uTan, -1.0));
  // Mercator is conformal, so dots fixed to the sky stay round.
  float el = clamp(asin(clamp(d.y, -1.0, 1.0)), -1.4, 1.4);
  vec2 uv = vec2(atan(d.x, -d.z), log(tan(PI * 0.25 + el * 0.5))) * (16.0 / PI);
  float centre = dot(d, uCameraToWorld * vec3(0.0, 0.0, -1.0));
  float px = 2.0 * uTan.y / uHeight * centre * centre / cos(el) * (16.0 / PI);
  InkDots D = inkDots(uv, vec2(px, 0.0), vec2(0.0, px), uDotSize * uPixel);

  float deg = el * 57.29578;
  vec3 col = mix(uHorizon, uMiddle, inkPrint(D, clamp((deg - uFades.x) / (uFades.y - uFades.x), 0.0, 1.0)));
  col = mix(col, uZenith, inkPrint(D, clamp((deg - uFades.z) / (uFades.w - uFades.z), 0.0, 1.0)));

  // Cut-paper clouds. Azimuth wraps, so noise is read from the direction itself.
  vec2 c = d.xz / max(length(d.xz), 1e-3) * 5.0;
  float n = inkNoise(c + vec2(0.0, el * 14.0)) * 0.6 + inkNoise(c * 2.7 + vec2(4.0, el * 34.0)) * 0.27 + inkNoise(c * 7.0 + el * 60.0) * 0.13;
  float low = 1.0 - smoothstep(2.0, 34.0, deg);
  float cloud = n * low + low * 0.18;
  float cut = mix(0.95, 0.42, uCover);
  float w = fwidth(cloud) + 1e-4;
  col = mix(col, uCloud, smoothstep(cut - w, cut + w, cloud));

  gColor = vec4(col, 1.0);
  gInfo = vec4(0.5, 0.5, 0.0, 0.0);
}`;

/** Quarter size: picks out signal and glow colour for the halo. */
export const haloPickFragment = /* glsl */ `
uniform sampler2D tColor, tInfo;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec2 p = vUv + (vec2(x, y) * 2.0 - 1.0) * uTexel;
    float on = step(0.75, texture2D(tInfo, p).a);
    sum += vec4(texture2D(tColor, p).rgb * on, on);
  }
  gl_FragColor = sum * 0.25;
}`;

export const haloBlurFragment = /* glsl */ `
uniform sampler2D tHalo;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec4 s = texture2D(tHalo, vUv) * 0.2;
  for (int i = 1; i <= 5; i++) {
    float w = 0.4 * exp(-float(i * i) * 0.09) / 2.3;
    s += (texture2D(tHalo, vUv + uStep * float(i)) + texture2D(tHalo, vUv - uStep * float(i))) * w;
  }
  gl_FragColor = s;
}`;

export const compositeFragment = /* glsl */ `
uniform sampler2D tColor, tInfo, tDepth, tHalo;
uniform vec2 uTexel;
uniform vec2 uInvZ;      // 1/z = x - y * depth, in metres
uniform vec2 uInvZFront; // the same for the foreground, which has its own camera
uniform float uPixel, uLine, uKeyWidth, uMisregister, uHalo, uContrast;
uniform vec3 uLineColor, uLineOnInk, uKey;
varying vec2 vUv;

// Without a mip level to work out, the compiler can really skip a branch.
#define tap(map, p) textureLod(map, p, 0.0)
vec3 unOct(vec2 e) {
  e = e * 2.0 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  float t = max(-n.z, 0.0);
  n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t);
  return normalize(n);
}
float invZ(vec2 p) {
  const float SPLIT = ${FRONT_DEPTH.toFixed(3)};
  float d = tap(tDepth, p).r;
  return d < SPLIT ? uInvZFront.x - uInvZFront.y * d / SPLIT : uInvZ.x - uInvZ.y * (d - SPLIT) / (1.0 - SPLIT);
}
// 1 where p is in front of depth z, giving way over the last \`ease\` metres.
// The foreground is in front of the world whatever its distance.
float isNearer(vec2 p, float z, float ease, bool front) {
  bool f = tap(tDepth, p).r < ${FRONT_DEPTH.toFixed(3)};
  return f != front ? float(f) : clamp((z - 1.0 / invZ(p)) / ease, 0.0, 1.0);
}
bool isGlass(float c) { return c > 0.06 && c < 0.18; }
bool isSubject(float c) { return c > 0.4 && c < 0.9; } // enemy, hero, signal
float loudness(float c) { return clamp((c * 255.0 - ${SurfaceClass.quiet.toFixed(1)}) / ${(SurfaceClass.enemy - SurfaceClass.quiet).toFixed(1)}, 0.0, 1.0); }

// How much the body at p, of class c, is in front of a pixel at depth z.
float inFront(vec2 p, float c, float z, bool onBody, float mine, bool front) {
  return onBody ? isNearer(p, z - 0.4 - 2.6 * min(mine, loudness(c)), 0.4, front) : isNearer(p, z + 0.4, 1e-3, front);
}

void main() {
  vec4 info = tap(tInfo, vUv);
  vec4 mid = texture2D(tColor, vUv);
  float w0 = invZ(vUv);
  float z0 = 1.0 / w0;
  vec3 n0 = unOct(info.rg);
  bool subject = isSubject(info.a);
  bool glow = info.a > 0.9;
  bool pure = info.a > 0.75; // signal and glow: no lines, no slip

  // Colour plates slip against each other; the black plate below does not.
  vec2 slip = vec2(1.0, -0.6) * uMisregister * uPixel * uTexel;
  vec3 col = vec3(texture2D(tColor, vUv + slip).r, texture2D(tColor, vUv - slip).g, mid.b);

  // Nearer things get heavier lines.
  float weight = clamp(pow(10.0 / max(z0, 0.1), 0.35), 0.7, 1.5);
  float r = max(uLine * uPixel * weight, 0.75);
  float outline = 0.0, crease = 0.0;
  if (subject) r = max(uLine * uPixel * clamp(9.0 / z0, 0.35, 1.2), 0.55);
  // Lines between an enemy's own parts drop out before they fill it in.
  float detail = subject ? smoothstep(42.0, 20.0, z0) : 1.0;
  bool besideGlass = isGlass(info.a);
  bool besideGlow = false, besidePure = pure, besideBody = false;
  for (int i = 0; i < 4; i++) {
    vec2 o = (i == 0 ? vec2(1, 0) : i == 1 ? vec2(0, 1) : i == 2 ? vec2(0.7, 0.7) : vec2(0.7, -0.7)) * r * uTexel;
    vec4 a = tap(tInfo, vUv + o), b = tap(tInfo, vUv - o);
    // 1/z is linear across any plane on screen, so this is zero on flat ground.
    float wa = invZ(vUv + o), wb = invZ(vUv - o);
    float bend = abs(wa + wb - 2.0 * w0) / w0;
    float jump = smoothstep(0.025, 0.05, bend);
    bool foreign = isSubject(a.a) != subject || isSubject(b.a) != subject;
    float id = max(abs(a.b - info.b), abs(b.b - info.b)) > 0.006 ? detail : 0.0;
    float edge = max(jump, id);
    if (a.a > 0.9 || b.a > 0.9) besideGlow = true;
    if (isGlass(a.a) || isGlass(b.a)) besideGlass = true;
    if (a.a > 0.75 || b.a > 0.75) besidePure = true;
    if (foreign) besideBody = true;
    // An enemy's contour is printed outside it, so thin limbs keep their colour.
    if (foreign && subject) edge = 0.0;
    outline = max(outline, edge);
    float turn = min(dot(n0, unOct(a.rg)), dot(n0, unOct(b.rg)));
    crease = max(crease, smoothstep(0.9, 0.78, turn));
  }
  if (info.a < 0.1) crease = 0.0;

  // Contour and halo: ink, then bare paper, around anything that matters. A quiet body gets
  // a grey contour and no paper. A body in front of another one gets both as well, or a crowd
  // of the same colour runs together; a titan's own limbs are too close to its chest for that.
  float near = 0.0, halo = 0.0;
  bool front = tap(tDepth, vUv).r < ${FRONT_DEPTH.toFixed(3)};
  if (!glow && !(subject && (front || pure)) && uContrast > 0.0) {
    float mine = loudness(info.a);
    // The wide ring first: most of the picture has no body near it and is done after that.
    bool beside = false;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      vec2 p = vUv + vec2(cos(a), sin(a)) * uPixel * uTexel * (uLine * 1.5 + uKeyWidth);
      vec4 there = tap(tInfo, p);
      if (!isSubject(there.a) || (subject && abs(there.b - info.b) < 0.003)) continue;
      float over = inFront(p, there.a, z0, subject, mine, front);
      halo = max(halo, over * smoothstep(0.3, 0.9, loudness(there.a)));
      if (over > 0.0) beside = true;
    }
    if (beside || (besideBody && !subject)) for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec2 p = vUv + vec2(cos(a), sin(a)) * uPixel * uTexel * uLine * 1.5;
      float c = tap(tInfo, p).a;
      if (isSubject(c)) near = max(near, inFront(p, c, z0, subject, mine, front) * (0.4 + 0.6 * smoothstep(0.0, 0.6, loudness(c))));
    }
  }

  float line = max(outline, crease * detail) * mid.a;
  if (pure || besideGlow || besideGlass) line = 0.0; // glass is a dot screen; outlining each dot fills it in
  if (besidePure) col = mid.rgb;
  bool onInk = dot(mid.rgb, vec3(0.3, 0.59, 0.11)) < 0.1 && !subject;
  col = mix(col, onInk ? uLineOnInk : uLineColor, onInk ? line * 0.85 : line);
  col = mix(col, uKey, halo * uContrast);
  col = mix(col, uLineColor, near);

  vec4 h = texture2D(tHalo, vUv);
  if (info.a < 0.75) {
    float a = smoothstep(0.04, 0.5, h.a) * uHalo * (subject ? 0.5 : 1.0); // the shape of a body matters more than its glow
    col = mix(col, h.rgb / max(h.a, 1e-3), a * (1.0 - 0.65 * max(near, line)));
  }
  gl_FragColor = vec4(col, 1.0);
}`;


