// The closed lists. Every content author reads this file; only the core owner edits it.

export const ACTIONS = ['gun', 'move', 'steal', 'titan', 'stomp', 'eject'] as const;
export const ELEMENTS = ['shock', 'fire', 'frost', 'magnet', 'overdrive'] as const;
export const BIOMES = ['shipyard', 'refinery', 'skycity', 'graveyard'] as const;
export const BOSSES = ['icebreaker', 'distiller', 'stormcaller', 'colossus'] as const;
export const TITANS = ['minigun', 'railgun', 'furnace', 'artillery', 'duelist', 'bulwark', 'tesla', 'bomber'] as const;
export const GUNS = ['shotgun', 'burst', 'handcannon', 'machinegun', 'grenade', 'bow', 'rpg'] as const;
export const ENEMIES = ['grunt', 'shield', 'climber', 'rocket', 'drone', 'sniper', 'engineer', 'jetpack', 'harpooner'] as const;

/**
 * How a finisher is done. They only look different. Where you both stand picks some: from above a stomp, from behind a
 * snap of the neck, with his back to a wall into the wall. A drone is torn in two, and the rest take turns.
 * `jack` plugs your cable into his helmet.
 */
export type Finisher = 'punch' | 'uppercut' | 'throw' | 'stomp' | 'tear' | 'snap' | 'wall' | 'slam' | 'combo' | 'backhand' | 'jack';

export type Action = (typeof ACTIONS)[number];
/** What dealt a blow. Ults and fists have no boons of their own. */
export type BlowAction = Action | 'ult' | 'melee';
export type Element = (typeof ELEMENTS)[number];
export type BiomeId = (typeof BIOMES)[number];
export type BossId = (typeof BOSSES)[number];
export type TitanId = (typeof TITANS)[number];
export type GunId = (typeof GUNS)[number];
export type EnemyId = (typeof ENEMIES)[number];

/** Conditions any body can be in. One per element, plus `melted` for acid. */
export type StatusId = 'shocked' | 'burning' | 'frozen' | 'pulled' | 'hasted' | 'melted';

/** What a build can already do. `gives` and `needs` stop dead cards being offered. */
export type Tag = StatusId | 'shatter' | 'arc' | 'zone' | 'extraUlt';

/** Every number upgrades may change, and the range that stacking can never leave. */
export const STATS = {
  // Multipliers on the thing's own number: base 1.
  'gun.fireRate': { min: 0.25, max: 4 },
  'gun.reload': { min: 0.2, max: 3 },
  'gun.mag': { min: 0.5, max: 4 },
  'titan.fireRate': { min: 0.25, max: 4 },
  'titan.armour': { min: 0.1, max: 3 },
  'titan.doomTime': { min: 0.25, max: 3 },
  'titan.recharge': { min: 0.3, max: 2 },
  'blast.radius': { min: 0.5, max: 2 },
  'move.speed': { min: 0, max: 2.2 },
  'slide.friction': { min: 0, max: 2 },
  'grapple.range': { min: 0.5, max: 3 },
  'rip.time': { min: 0, max: 3 },
  'stun.power': { min: 0.5, max: 4 },
  'glory.reach': { min: 0.5, max: 2.5 },
  'launch.height': { min: 0.5, max: 2 },
  taken: { min: 0.2, max: 3 },
  /** On top of that, for the person and not for a titan. */
  'pilot.taken': { min: 0.1, max: 3 },
  // Absolute counts: pass the base yourself.
  'health.most': { min: 25, max: 250 },
  /** Health a second for the person, once nothing has hurt them for a while. See TUNING.regenAfter. */
  'health.regen': { min: 0, max: 10 },
  'dash.charges': { min: 0, max: 5 },
  'jump.air': { min: 0, max: 4 },
  'stun.seconds': { min: 1, max: 12 },
} as const;
export type StatId = keyof typeof STATS;
