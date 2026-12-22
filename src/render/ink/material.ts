import * as THREE from 'three';
import { INK_PALETTES, SIGNAL_COLOR, SIGNAL_HOT, type InkPalette, type InkRamp, type InkRampColors } from './palettes';
import { SurfaceClass, inkFragment, inkVertex } from './shaders';

export type SurfaceRole = 'armour' | 'armourDark' | 'frame' | 'glass' | 'signal' | 'glow';

export interface InkMaterialOptions {
  /** Ink family. 'enemy' and 'hero' also get the contour-and-halo contrast treatment. */
  ramp?: InkRamp;
  /** Its own four inks instead of the biome's, for a titan's cockpit. Takes the contrast treatment of `ramp`. */
  colors?: InkRampColors;
  /** How much distance flattens it, 0..1. Defaults to 1, less for enemies, 0 for hero. */
  fog?: number;
  /** Paint value: shifts tone, about -0.4 (dark) to 0.3 (light). */
  value?: number;
  /** Large worn or snowy patches, 0..1. */
  patch?: number;
  /** Dry-brush strokes on shadow edges, 0..1. */
  hatch?: number;
  /** Below 1 prints as a dot screen instead of blending. Glass defaults to 0.3. */
  opacity?: number;
  /** 'glow' colour (see ELEMENT_COLORS) or 'glass' tint. */
  color?: THREE.ColorRepresentation;
  /** 'glow' and 'signal': 0..1, how small the hot highlight is. 1 removes it, which big flat faces need. */
  core?: number;
  /** One flat normal per triangle. */
  flat?: boolean;
  /** Glue dots to the body instead of the world. Defaults to true for enemy and hero. */
  moving?: boolean;
  /** Outline between parts of one merged geometry, read from a float attribute 'inkPart'. */
  parts?: boolean;
  /** Only its brightness is used, so any texture lands in the palette. */
  map?: THREE.Texture;
  mapStrength?: number;
  side?: THREE.Side;
}

const vec = () => new THREE.Vector3();
const ramp = () => ({ value: [vec(), vec(), vec(), vec()] });

/** Uniform slots shared by every ink material and pass, so one write recolours everything. */
export const shared = {
  ramps: { scenery: ramp(), ground: ramp(), accent: ramp(), enemy: ramp(), hero: ramp() } as Record<
    InkRamp,
    { value: THREE.Vector3[] }
  >,
  glass: { value: vec() },
  line: { value: vec() },
  lineOnInk: { value: vec() },
  key: { value: vec() },
  fogColor: { value: vec() },
  fog: { value: vec() },
  zenith: { value: vec() },
  middle: { value: vec() },
  horizon: { value: vec() },
  cloud: { value: vec() },
  cover: { value: 0 },
  fades: { value: new THREE.Vector4() },
  pixel: { value: 1 },
  dotSize: { value: 17 },
  time: { value: 0 },
};

const scratch = new THREE.Color();
const rgb = { r: 0, g: 0, b: 0 };
/** Shaders work in display colours, because the flat inks are never lit or blended physically. */
function put(target: THREE.Vector3, color: THREE.ColorRepresentation): THREE.Vector3 {
  scratch.set(color).getRGB(rgb as THREE.RGB, THREE.SRGBColorSpace);
  return target.set(rgb.r, rgb.g, rgb.b);
}

/** Recolours every ink material, the sky and the linework at once. No recompiles. */
export function setPalette(p: InkPalette): void {
  for (const name of Object.keys(shared.ramps) as InkRamp[]) {
    p.ramps[name].forEach((c, i) => put(shared.ramps[name].value[i], c));
  }
  put(shared.glass.value, p.glass);
  put(shared.line.value, p.line);
  put(shared.lineOnInk.value, p.lineOnInk);
  put(shared.key.value, p.keyline);
  put(shared.fogColor.value, p.fog.color);
  shared.fog.value.set(p.fog.near, p.fog.far, p.fog.max);
  put(shared.zenith.value, p.sky.zenith);
  put(shared.middle.value, p.sky.middle);
  put(shared.horizon.value, p.sky.horizon);
  put(shared.cloud.value, p.sky.cloud);
  shared.cover.value = p.sky.cloudCover;
  shared.fades.value.set(...p.sky.fades);
}
setPalette(INK_PALETTES.shipyard);

const VALUE: Record<SurfaceRole, number> = {
  armour: 0, armourDark: -0.16, frame: -0.32, glass: 0, signal: 0, glow: 0,
};

let salt = 0;
const hot = { value: put(vec(), SIGNAL_HOT) };

/**
 * Works on Mesh, SkinnedMesh, InstancedMesh and BatchedMesh. Reuse materials:
 * every call with the same feature set shares one GPU program.
 *
 * Instance colours: on 'glow' they multiply the colour. On lit roles white is
 * normal and black is a full hit flash.
 */
export function inkMaterial(role: SurfaceRole, options: InkMaterialOptions = {}): THREE.ShaderMaterial {
  const family = options.ramp ?? 'scenery';
  const moving = options.moving ?? (family === 'enemy' || family === 'hero');
  const cls =
    role === 'signal' ? SurfaceClass.signal
    : role === 'glow' ? SurfaceClass.glow
    : role === 'glass' ? SurfaceClass.glass
    : family === 'enemy' ? SurfaceClass.enemy
    : family === 'hero' ? SurfaceClass.hero
    : SurfaceClass.scenery;

  const color =
    role === 'signal' ? { value: put(vec(), SIGNAL_COLOR) }
    : role === 'glass' && options.color === undefined ? shared.glass
    : { value: put(vec(), options.color ?? 0xffffff) };

  return build(role, {
    uRamp: options.colors ? { value: options.colors.map((c) => put(vec(), c)) } : shared.ramps[family],
    uColor: color,
    // Enemies resist fog so they stay dark against pale distance.
    uFogScale: { value: options.fog ?? (family === 'enemy' ? 0.3 : family === 'hero' ? 0 : 1) },
    uValue: { value: VALUE[role] + (family === 'enemy' ? 0.02 : 0) + (options.value ?? 0) },
    uPatch: { value: options.patch ?? (family === 'ground' ? 0.5 : family === 'scenery' || family === 'accent' ? 0.12 : 0) },
    uStudio: { value: family === 'enemy' ? 0.85 : family === 'hero' ? 0.4 : 0 },
    uHatch: { value: options.hatch ?? 1 },
    uOpacity: { value: options.opacity ?? (role === 'glass' ? 0.3 : 1) },
    uCore: { value: options.core ?? 0.75 },
    uClass: { value: cls / 255 },
    uFlat: { value: options.flat ?? false },
    uParts: { value: options.parts ? 1 : 0 },
    uAnchorObject: { value: moving },
    uMap: { value: options.map ?? null },
    uMapStrength: { value: options.map ? options.mapStrength ?? 0.6 : 0 },
  }, options.side);
}

/**
 * Only the surface type is compiled in; every other choice is a uniform. That keeps the
 * number of different shaders small enough to build them all at the loading screen.
 */
function build(
  surface: SurfaceRole | 'screen' | 'crack', uniforms: Record<string, THREE.IUniform>, side: THREE.Side = THREE.FrontSide,
): THREE.ShaderMaterial {
  const lit = surface === 'armour' || surface === 'armourDark' || surface === 'frame';
  return new THREE.ShaderMaterial({
    name: `ink-${surface}`,
    glslVersion: THREE.GLSL3,
    vertexShader: inkVertex,
    fragmentShader: inkFragment,
    defines: lit ? {} : { [`INK_${surface.toUpperCase()}`]: '' },
    lights: true,
    side,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uRamp: shared.ramps.scenery,
      uColor: { value: vec() },
      uColorHot: hot,
      uFogColor: shared.fogColor,
      uFog: shared.fog,
      uKey: shared.key,
      uPixel: shared.pixel,
      uDotSize: shared.dotSize,
      uTime: shared.time,
      uFogScale: { value: 0 },
      uValue: { value: 0 },
      uPatch: { value: 0 },
      uStudio: { value: 0 },
      uHatch: { value: 0 },
      uOpacity: { value: 1 },
      uFlash: { value: 0 },
      uWear: { value: new THREE.Vector2() },
      uCore: { value: 1 },
      uClass: { value: SurfaceClass.scenery / 255 },
      uFlat: { value: false },
      uParts: { value: 0 },
      uAnchorObject: { value: true },
      uSalt: { value: (salt = (salt + 1) % 997) },
      uMap: { value: null },
      uMapStrength: { value: 0 },
      ...uniforms,
    },
  });
}

/**
 * A television on the dash. `map` is shown in one colour with scan lines and tearing.
 * Set `uniforms.uSignal` from 0 (static) to 1 (clear), or above 1 for words: those never tear. Video and canvas textures must keep
 * the default NoColorSpace.
 */
export function inkScreenMaterial(o: { map?: THREE.Texture; color: THREE.ColorRepresentation; lines?: number }): THREE.ShaderMaterial {
  return build('screen', {
    uMap: { value: o.map ?? null },
    uColor: { value: put(vec(), o.color) },
    uSignal: { value: 1 },
    uLines: { value: o.lines ?? 60 },
  });
}

/**
 * Broken glass. The geometry's uv says when each point breaks (x, 0..1) and how densely it is
 * dotted (y, 1 for a solid crack). Raise `uniforms.uDamage` from 0 to 1 and the cracks grow.
 */
export function inkCrackMaterial(color?: THREE.ColorRepresentation): THREE.ShaderMaterial {
  return build('crack', {
    uColor: color === undefined ? shared.glass : { value: put(vec(), color) },
    uClass: { value: SurfaceClass.glass / 255 },
    uDamage: { value: 0 },
  }, THREE.DoubleSide);
}

/** 0..1 white-out for a hit. Use one material per unit, or instance colours for crowds. */
export function setInkFlash(material: THREE.ShaderMaterial, amount: number): void {
  material.uniforms.uFlash.value = amount;
}

/**
 * 0..1 burns and chipped paint on a lit material, wherever the geometry's 'inkBurn' is not 0.
 * That attribute, a whole number, and `seed` decide where; more only ever adds to what is there.
 */
export function setInkWear(material: THREE.ShaderMaterial, amount: number, seed: number): void {
  (material.uniforms.uWear.value as THREE.Vector2).set(amount, seed);
}

/** Recolours a 'glow' material, for example when its element changes. */
export function setInkColor(material: THREE.ShaderMaterial, color: THREE.ColorRepresentation): void {
  put(material.uniforms.uColor.value, color);
}

/** Reprints a material made with its own `colors` in four other inks. */
export function setInkRamp(material: THREE.ShaderMaterial, colors: InkRampColors): void {
  colors.forEach((c, i) => put(material.uniforms.uRamp.value[i], c));
}

/** Replaces every material on a loaded model. `pick` chooses the look for each original. */
export function inkify(
  root: THREE.Object3D,
  pick: (material: THREE.Material, mesh: THREE.Mesh) => { role: SurfaceRole; options?: InkMaterialOptions },
): void {
  const made = new Map<THREE.Material, THREE.ShaderMaterial>();
  const swap = (old: THREE.Material, mesh: THREE.Mesh) => {
    let ink = made.get(old);
    if (!ink) {
      const { role, options } = pick(old, mesh);
      const map = (old as THREE.MeshStandardMaterial).map ?? undefined;
      made.set(old, (ink = inkMaterial(role, { map, side: old.side, ...options })));
    }
    return ink;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => swap(m, mesh)) : swap(mesh.material, mesh);
  });
  made.forEach((_, old) => old.dispose());
}

const calm = new WeakMap<THREE.Material, THREE.ShaderMaterial>();
/**
 * The same surface once it has come off its owner: a thin contour, no halo, and no magenta,
 * because there is nothing left to rip. Everything else stays shared with the original.
 */
export function quietInk(material: THREE.ShaderMaterial): THREE.ShaderMaterial {
  let m = calm.get(material);
  if (m) return m;
  calm.set(material, (m = material.clone()));
  m.uniforms = { ...material.uniforms, uClass: { value: SurfaceClass.quiet / 255 } };
  if ('INK_SIGNAL' in material.defines) {
    const plain = { value: shared.ramps.hero.value[1] };
    Object.assign(m.uniforms, { uColor: plain, uColorHot: plain });
  }
  calm.set(m, m);
  material.addEventListener('dispose', () => m.dispose());
  return m;
}
