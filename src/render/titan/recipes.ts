import type { InkRampColors } from '../ink';
import type { TitanRecipe } from './types';

/** Warm paints for the two blue titans, worn where the scenery is blue as well. */
const RUST: InkRampColors = [0x1c0803, 0x7c2a08, 0xe0660e, 0xffd27a];
const CRIMSON: InkRampColors = [0x1c030a, 0x6a0c24, 0xc81e3c, 0xff9466];

/** The eight titans. Same kit, different modules; ids are the gameplay names. */
export const TITAN_RECIPES = {
  minigun: {
    id: 'minigun', name: 'Minigun brute',
    torso: { kind: 'bulk' }, legs: { kind: 'pillar' },
    armR: { kind: 'minigun', pauldron: 'dome' }, armL: { kind: 'fist', pauldron: 'dome' },
    back: { kind: 'exhausts' }, stance: { hipHeight: 2.92, spread: 1.2, lean: 0.04 },
    paint: { body: [0x161036, 0x3f3690, 0x6c63d6, 0xfa5c4c], glow: 0xffe27a, value: 0.1 },
  },
  railgun: {
    id: 'railgun', name: 'Railgun sniper',
    torso: { kind: 'lean', width: 1.04 }, legs: { kind: 'strider', bulk: 1.04 },
    armR: { kind: 'railgun', pauldron: 'disc' }, armL: { kind: 'bracer', pauldron: 'disc' },
    back: { kind: 'mast' }, stance: { hipHeight: 3.35, spread: 1.35, lean: 0.08, crouch: 0.3, stride: 0.25 },
    paint: { body: [0x17103f, 0x34258c, 0x6e62d8, 0xcdc6f4], glow: 0xffee66, value: 0.08 },
  },
  furnace: {
    id: 'furnace', name: 'Furnace',
    torso: { kind: 'boiler' }, legs: { kind: 'pillar', bulk: 0.9 },
    armR: { kind: 'flamer', pauldron: 'none' }, armL: { kind: 'flamer', pauldron: 'none' },
    back: { kind: 'tanks' }, stance: { hipHeight: 2.3, spread: 1.4, lean: 0.08, crouch: 0.4 },
    paint: { body: [0x240c16, 0x7c1a22, 0xd23c28, 0xf8a232], glow: 0xff9422, value: 0.08 },
  },
  artillery: {
    id: 'artillery', name: 'Artillery',
    torso: { kind: 'bulk', width: 0.78 }, legs: { kind: 'pillar', bulk: 1.06 },
    armR: { kind: 'claw', pauldron: 'none' }, armL: { kind: 'claw', pauldron: 'none' },
    back: { kind: 'racks' }, seats: { arm0: { pos: [-1.05, 2.1, 0.55] }, arm1: { pos: [1.05, 2.1, 0.55] } }, stance: { hipHeight: 2.4, spread: 1.65, lean: 0.02, crouch: 0.45 },
    paint: { body: [0x12160a, 0x47541f, 0x8a9a4a, 0xf0ecd2], glow: 0xffe27a, value: 0.08 },
  },
  duelist: {
    id: 'duelist', name: 'Duelist',
    torso: { kind: 'lean', width: 0.94 }, legs: { kind: 'strider', bulk: 1.05 },
    armR: { kind: 'blade', pauldron: 'fin' }, armL: { kind: 'talon', pauldron: 'fin' },
    back: { kind: 'fins' }, stance: { hipHeight: 2.3, spread: 1.3, lean: 0.46, crouch: 0.9, stride: 0.95 },
    paint: { body: [0x1a0614, 0x48102e, 0x84163a, 0xe82e48], glow: 0xfff2dc, value: -0.13 },
  },
  bulwark: {
    id: 'bulwark', name: 'Bulwark',
    torso: { kind: 'bulk', width: 0.94 }, legs: { kind: 'pillar', bulk: 1.14 },
    armR: { kind: 'shotgun', pauldron: 'slab' }, armL: { kind: 'shield', pauldron: 'slab' },
    back: { kind: 'exhausts' }, stance: { hipHeight: 2.55, spread: 1.35, lean: 0.05, crouch: 0.15 },
    paint: { body: [0x070d18, 0x1d385a, 0x46749f, 0xd4dde8], glow: 0xbfe9ff, value: -0.035, biomes: { shipyard: RUST, skycity: RUST } },
  },
  tesla: {
    id: 'tesla', name: 'Tesla walker',
    torso: { kind: 'saucer' }, legs: { kind: 'quad' },
    armR: { kind: 'none', pauldron: 'none' }, armL: { kind: 'none', pauldron: 'none' },
    back: { kind: 'coils' }, stance: { hipHeight: 2.6, spread: 2.65, lean: 0.0 },
    paint: { body: [0x0d0932, 0x241c78, 0x443cc4, 0x7a74f6], glow: 0xfff6c0, value: 0.08, biomes: { shipyard: CRIMSON, skycity: CRIMSON } },
  },
  bomber: {
    id: 'bomber', name: 'Bomber',
    torso: { kind: 'lean', width: 1.12 }, legs: { kind: 'strider', bulk: 1.2, reverse: true },
    armR: { kind: 'bombs', pauldron: 'bombs' }, armL: { kind: 'bombs', pauldron: 'bombs' },
    back: { kind: 'jets' }, seats: { core0: { pos: [0, 0.62, -1.15], rot: [0.25, Math.PI, 0], scale: 0.95 } }, stance: { hipHeight: 2.75, spread: 1.15, lean: 0.12, crouch: 0.2 },
    paint: { body: [0x11102c, 0x8c2a3c, 0xee5a3a, 0xffc436], glow: 0xfff0a0, value: 0.08 },
  },
} as const satisfies Record<string, TitanRecipe>;

export type TitanId = keyof typeof TITAN_RECIPES;
