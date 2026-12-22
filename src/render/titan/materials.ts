import * as THREE from 'three';
import { INK_PALETTES, inkMaterial, type BiomeId, type InkRampColors } from '../ink';
import { shared } from '../ink/material';
import type { MaterialFactory, SurfaceRole, TitanRecipe } from './types';

const rgb = { r: 0, g: 0, b: 0 };
const scratch = new THREE.Color();
/** An ink as the shaders hold it: display colour, not linear. */
function ink(color: number): THREE.Vector3 {
  scratch.set(color).getRGB(rgb as THREE.RGB, THREE.SRGBColorSpace);
  return new THREE.Vector3(rgb.r, rgb.g, rgb.b);
}

/** Each biome is known by its line colour, which is how the palette on screen is read back. */
const BIOMES = (Object.keys(INK_PALETTES) as BiomeId[]).map((id) => ({ id, line: ink(INK_PALETTES[id].line) }));

function biomeOnScreen(): BiomeId | undefined {
  for (const b of BIOMES) if (b.line.equals(shared.line.value)) return b.id;
  return undefined;
}

/** Swaps a material's four inks whenever it is drawn under a biome that needs other ones. */
function repaint(m: THREE.ShaderMaterial, usual: InkRampColors, biomes: Partial<Record<BiomeId, InkRampColors>>): void {
  const plain = usual.map(ink);
  const worn = new Map(BIOMES.map((b) => [b.id, biomes[b.id]?.map(ink) ?? plain]));
  let on = plain;
  m.onBeforeRender = () => {
    const want = worn.get(biomeOnScreen()) ?? plain;
    if (want === on) return;
    on = want;
    const slots = m.uniforms.uRamp.value as THREE.Vector3[];
    for (let i = 0; i < slots.length; i++) slots[i].copy(want[i]);
    m.uniformsNeedUpdate = true;
  };
}

/**
 * One titan's ink materials. Make one factory per titan so a hit flash stays on
 * that titan; all of them share the same GPU programs. Each titan prints in its
 * own inks but keeps the contrast treatment of `family`: 'enemy' for titans to
 * fight, 'hero' for the player's own. A recipe with `paint.biomes` follows the
 * palette on screen by itself.
 */
export function titanMaterials(recipe: TitanRecipe, family: 'enemy' | 'hero' = 'enemy'): MaterialFactory {
  const { paint } = recipe;
  const made = new Map<SurfaceRole, THREE.ShaderMaterial>();
  return (role) => {
    let m = made.get(role);
    if (m) return m;
    if (role === 'signal') m = inkMaterial(role, { ramp: family, parts: true });
    else if (role === 'glow') m = inkMaterial(role, { ramp: family, color: paint.glow, core: 0.82, parts: true });
    else if (role === 'glass') m = inkMaterial(role, { ramp: family, opacity: 0.16 });
    else {
      const colors = (role === 'armourDark' ? paint.dark : role === 'frame' ? paint.frame : null) ?? paint.body;
      m = inkMaterial(role, { ramp: family, colors, parts: true, value: role === 'frame' ? 0 : paint.value });
      if (paint.biomes) repaint(m, colors, paint.biomes);
    }
    made.set(role, m);
    return m;
  };
}
