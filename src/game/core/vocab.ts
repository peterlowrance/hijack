// The closed lists. Every content author reads this file; only the core owner edits it.

export const ACTIONS = ['gun', 'move', 'steal', 'titan', 'stomp', 'eject'] as const;
export const ELEMENTS = ['shock', 'fire', 'frost', 'magnet', 'overdrive'] as const;
export const BIOMES = ['shipyard', 'refinery', 'skycity', 'graveyard'] as const;
export const BOSSES = ['icebreaker', 'distiller', 'stormcaller', 'colossus'] as const;
export const TITANS = ['minigun', 'railgun', 'furnace', 'artillery', 'duelist', 'bulwark', 'tesla', 'bomber'] as const;
export const GUNS = ['shotgun', 'burst', 'handcannon', 'nailgun', 'grenade', 'bow'] as const;
export const ENEMIES = ['grunt', 'shield', 'climber', 'rocket', 'drone', 'sniper', 'engineer'] as const;

/** How a glory kill is done. Only looks different: from above it is a stomp, a drone is torn in two, and the rest take turns. */
export type Finisher = 'punch' | 'uppercut' | 'throw' | 'stomp' | 'tear';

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
  'titan.fireRate': { min: 0.25, max: 4 },
  'titan.armour': { min: 0.1, max: 3 },
  'titan.doomTime': { min: 0.25, max: 3 },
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
  'dash.charges': { min: 1, max: 5 },
  'stun.seconds': { min: 1, max: 12 },
} as const;
export type StatId = keyof typeof STATS;
