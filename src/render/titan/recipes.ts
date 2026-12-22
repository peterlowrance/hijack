import type { TitanRecipe } from './types';

const SIGNAL = 0xff1fa0;

/** The eight titans. Same kit, different modules; ids are the gameplay names. */
export const TITAN_RECIPES = {
  minigun: {
    id: 'minigun', name: 'Minigun brute',
    torso: { kind: 'bulk' }, legs: { kind: 'pillar' },
    armR: { kind: 'minigun', pauldron: 'dome' }, armL: { kind: 'fist', pauldron: 'dome' },
    back: { kind: 'exhausts' }, stance: { hipHeight: 2.92, spread: 1.2, lean: 0.04 },
    palette: { armour: 0xf95d4d, armourDark: 0x7068d4, frame: 0x29234f, glass: 0x8f8cff, signal: SIGNAL, glow: 0xffe27a, shade: 0x5a52b8 },
  },
  railgun: {
    id: 'railgun', name: 'Railgun sniper',
    torso: { kind: 'lean', width: 0.98 }, legs: { kind: 'strider', bulk: 0.95 },
    armR: { kind: 'railgun', pauldron: 'slab' }, armL: { kind: 'fist', pauldron: 'fin' },
    back: { kind: 'mast' }, stance: { hipHeight: 3.35, spread: 0.78, lean: 0.06 },
    palette: { armour: 0xc9c2f0, armourDark: 0x6e62d8, frame: 0x231c52, glass: 0xffee88, signal: SIGNAL, glow: 0xffee66, shade: 0x5a4fc0 },
  },
  furnace: {
    id: 'furnace', name: 'Furnace',
    torso: { kind: 'boiler' }, legs: { kind: 'pillar', bulk: 0.96 },
    armR: { kind: 'flamer', pauldron: 'none' }, armL: { kind: 'flamer', pauldron: 'none' },
    back: { kind: 'tanks' }, stance: { hipHeight: 2.4, spread: 1.1, lean: 0.08 },
    palette: { armour: 0xf2a33c, armourDark: 0x9c3f2b, frame: 0x2a1620, glass: 0xffd27a, signal: SIGNAL, glow: 0xff7a1a, shade: 0x8c3327 },
  },
  artillery: {
    id: 'artillery', name: 'Artillery',
    torso: { kind: 'bulk', width: 0.86 }, legs: { kind: 'pillar', bulk: 1.04, reverse: true },
    armR: { kind: 'fist', pauldron: 'none' }, armL: { kind: 'fist', pauldron: 'none' },
    back: { kind: 'racks' }, stance: { hipHeight: 2.6, spread: 1.2, lean: 0.0 },
    palette: { armour: 0xf0ecd2, armourDark: 0x8a9a4a, frame: 0x20260f, glass: 0xd8e6a0, signal: SIGNAL, glow: 0xffe27a, shade: 0x77873c },
  },
  duelist: {
    id: 'duelist', name: 'Duelist',
    torso: { kind: 'lean', width: 0.94 }, legs: { kind: 'strider', bulk: 1.0 },
    armR: { kind: 'blade', pauldron: 'fin' }, armL: { kind: 'fist', pauldron: 'fin' },
    back: { kind: 'fins' }, stance: { hipHeight: 2.6, spread: 1.45, lean: 0.3 },
    palette: { armour: 0xe5304a, armourDark: 0x6b1a38, frame: 0x240a1c, glass: 0xffb0b0, signal: SIGNAL, glow: 0xfff4e0, shade: 0x641733 },
  },
  bulwark: {
    id: 'bulwark', name: 'Bulwark',
    torso: { kind: 'bulk', width: 0.94 }, legs: { kind: 'pillar', bulk: 1.12 },
    armR: { kind: 'shotgun', pauldron: 'slab' }, armL: { kind: 'shield', pauldron: 'slab' },
    back: { kind: 'exhausts' }, stance: { hipHeight: 2.55, spread: 1.25, lean: 0.05 },
    palette: { armour: 0xa9c4dd, armourDark: 0x3f7bb0, frame: 0x10203a, glass: 0xbfe3ff, signal: SIGNAL, glow: 0xbfe9ff, shade: 0x336a9e },
  },
  tesla: {
    id: 'tesla', name: 'Tesla walker',
    torso: { kind: 'saucer' }, legs: { kind: 'quad' },
    armR: { kind: 'none', pauldron: 'none' }, armL: { kind: 'none', pauldron: 'none' },
    back: { kind: 'coils' }, stance: { hipHeight: 2.7, spread: 2.5, lean: 0.0 },
    palette: { armour: 0x5b58ee, armourDark: 0x3a34b0, frame: 0x130f3c, glass: 0xaab0ff, signal: SIGNAL, glow: 0xfff07a, shade: 0x2f2a98 },
  },
  bomber: {
    id: 'bomber', name: 'Bomber',
    torso: { kind: 'lean', width: 1.12 }, legs: { kind: 'strider', bulk: 1.15, reverse: true },
    armR: { kind: 'bombs', pauldron: 'dome' }, armL: { kind: 'bombs', pauldron: 'dome' },
    back: { kind: 'jets' }, stance: { hipHeight: 2.75, spread: 0.95, lean: 0.12 },
    palette: { armour: 0x35c3a8, armourDark: 0x1c6f78, frame: 0x0c2433, glass: 0xc8fff0, signal: SIGNAL, glow: 0xffb347, shade: 0x18626e },
  },
} as const satisfies Record<string, TitanRecipe>;

export type TitanId = keyof typeof TITAN_RECIPES;
