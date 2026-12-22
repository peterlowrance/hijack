import * as THREE from 'three';
import { INK_PALETTES, SIGNAL_COLOR, SIGNAL_HOT, type InkPalette, type InkRamp } from './palettes';
import { SurfaceClass, inkFragment, inkVertex } from './shaders';

export type SurfaceRole = 'armour' | 'armourDark' | 'frame' | 'glass' | 'signal' | 'glow';

export interface InkMaterialOptions {
  /** Ink family. 'enemy' and 'hero' also get the contour-and-halo contrast treatment. */
  ramp?: InkRamp;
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
  /** 'glow' only: 0..1, how small the white-hot core is. 1 removes it. */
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
  const defines: Record<string, string> = {};
  if (role === 'glow') defines.INK_GLOW = '';
  if (role === 'signal') defines.INK_SIGNAL = '';
  if (role === 'glass') defines.INK_GLASS = '';
  if (options.flat) defines.INK_FLAT = '';
  if (options.parts) defines.INK_PARTS = '';
  if (options.map) defines.INK_MAP = '';
  if (moving) defines.INK_ANCHOR_OBJECT = '';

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

  const material = new THREE.ShaderMaterial({
    name: `ink-${role}`,
    glslVersion: THREE.GLSL3,
    vertexShader: inkVertex,
    fragmentShader: inkFragment,
    defines,
    lights: true,
    side: options.side ?? THREE.FrontSide,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uRamp: shared.ramps[family],
      uColor: color,
      uColorHot: { value: put(vec(), SIGNAL_HOT) },
      uFogColor: shared.fogColor,
      uFog: shared.fog,
      uKey: shared.key,
      uPixel: shared.pixel,
      uDotSize: shared.dotSize,
      uTime: shared.time,
      // Enemies resist fog so they stay dark against pale distance.
      uFogScale: { value: family === 'enemy' ? 0.3 : family === 'hero' ? 0 : 1 },
      uValue: { value: VALUE[role] + (family === 'enemy' ? 0.02 : 0) + (options.value ?? 0) },
      uPatch: { value: options.patch ?? (family === 'ground' ? 0.5 : family === 'scenery' || family === 'accent' ? 0.12 : 0) },
      uStudio: { value: family === 'enemy' ? 0.85 : family === 'hero' ? 0.4 : 0 },
      uHatch: { value: options.hatch ?? 1 },
      uOpacity: { value: options.opacity ?? (role === 'glass' ? 0.3 : 1) },
      uFlash: { value: 0 },
      uCore: { value: options.core ?? 0.75 },
      uClass: { value: cls / 255 },
      uSalt: { value: (salt = (salt + 1) % 997) },
      uMap: { value: options.map ?? null },
      uMapStrength: { value: options.mapStrength ?? 0.6 },
    },
  });
  return material;
}

/** 0..1 white-out for a hit. Use one material per unit, or instance colours for crowds. */
export function setInkFlash(material: THREE.ShaderMaterial, amount: number): void {
  material.uniforms.uFlash.value = amount;
}

/** Recolours a 'glow' material, for example when its element changes. */
export function setInkColor(material: THREE.ShaderMaterial, color: THREE.ColorRepresentation): void {
  put(material.uniforms.uColor.value, color);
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
