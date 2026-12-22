import type * as THREE from 'three';
import { inkMaterial } from '../ink';
import type { MaterialFactory, SurfaceRole, TitanRecipe } from './types';

/**
 * One titan's ink materials. Make one factory per titan so a hit flash stays on
 * that titan; all of them share the same GPU programs. Each titan prints in its
 * own inks but keeps the contrast treatment of `family`: 'enemy' for titans to
 * fight, 'hero' for the player's own.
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
      const colors = role === 'armourDark' ? paint.dark ?? paint.body : paint.body;
      m = inkMaterial(role, { ramp: family, colors, parts: true, value: role === 'frame' ? 0 : paint.value });
    }
    made.set(role, m);
    return m;
  };
}
