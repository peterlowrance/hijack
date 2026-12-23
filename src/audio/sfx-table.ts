// How each sound in public/audio/sfx is mixed: priority, limits and reach.
// The samples themselves (and their loudness) come from scripts/assets/sfx.mjs.

export interface SfxDef {
  /** 0 ambience, 1 world, 2 the player's own actions and feedback, 3 must be heard. */
  p: 0 | 1 | 2 | 3;
  /** How many of this sound may ring at once. */
  max: number;
  /** Shortest time between two starts, in seconds. */
  gap: number;
  /** Metres within which a positional sound plays at full level. */
  ref: number;
  /** Random pitch spread, as a fraction. */
  jitter: number;
  /** Never muffled by the titan hull, never quieter than a floor, even far away. */
  clear: boolean;
  /** Interface sound: own bus, no slow-motion pitch. */
  ui: boolean;
  /** Files id_1 .. id_n, picked in turn. */
  variants: number;
  /** Music dip while this plays: [decibels, seconds]. */
  duck?: readonly [number, number];
  /** Plays the recording of another sound, mixed in its own way. */
  file?: string;
}

const s = (p: SfxDef['p'], max: number, o: Partial<SfxDef> = {}): SfxDef =>
  ({ p, max, gap: 0.03, ref: 6, jitter: 0.04, clear: false, ui: false, variants: 1, ...o });
/** A threat warning: the player must hear it through anything. */
const warn = (max: number, o: Partial<SfxDef> = {}) => s(3, max, { clear: true, jitter: 0, ref: 18, gap: 0.12, ...o });
const ui = (o: Partial<SfxDef> = {}) => s(2, 2, { ui: true, jitter: 0, ...o });
/** A note or jingle: pitch must not wander. */
const tune = (p: SfxDef['p'], max: number, o: Partial<SfxDef> = {}) => s(p, max, { jitter: 0, clear: true, ...o });

export const SFX = {
  shotgun: s(2, 3), burst: s(2, 5, { gap: 0.025 }), handcannon: s(2, 3), machinegun: s(2, 5, { gap: 0.045, jitter: 0.08 }),
  grenade: s(2, 3), grenade_explode: s(2, 4, { ref: 14 }), bow_draw: s(2, 1), bow: s(2, 2), bow_explode: s(2, 3, { ref: 14 }),
  rpg: s(2, 2), rpg_explode: s(2, 3, { ref: 18 }),
  reload: s(2, 1), swap: s(2, 1), dry: s(2, 1, { gap: 0.15 }),

  t_minigun: s(2, 3, { ref: 12 }), t_minigun_spinup: s(2, 2, { ref: 12 }), t_minigun_spindown: s(1, 2, { ref: 12 }),
  t_rail_charge: s(2, 2, { ref: 16, jitter: 0 }), t_railgun: s(2, 3, { ref: 20 }),
  t_flame: s(2, 3, { ref: 10 }), t_flame_start: s(2, 2, { ref: 10 }), t_missile: s(2, 6, { ref: 14, gap: 0.07 }),
  t_blade: s(2, 2, { ref: 10 }), t_shotgun: s(2, 3, { ref: 16 }), t_shield_charge: s(2, 2, { ref: 12 }),
  t_tesla: s(2, 3, { ref: 12, gap: 0.08 }), t_bomb: s(2, 3, { ref: 12 }), titan_melee: s(2, 2, { ref: 10 }),

  e_rifle: s(1, 4, { gap: 0.05, ref: 8, jitter: 0.1 }), e_rocket: s(1, 3, { ref: 12 }),
  e_shot_generic: s(1, 3, { gap: 0.06, ref: 8 }), e_die: s(1, 4, { gap: 0.04, jitter: 0.18 }),
  e_die_drone: s(1, 3, { jitter: 0.1 }), shield_block: s(2, 3, { gap: 0.06, ref: 16, clear: true }),

  warn_sniper: warn(2), warn_rocket: warn(2), warn_drone: warn(2), warn_titan: warn(2),
  warn_boss: warn(1), warn_swarm: warn(2, { ref: 6, gap: 0.3 }),

  step_foot: s(0, 3, { variants: 3, gap: 0.12, ref: 4, jitter: 0.08 }),
  step_titan: s(1, 5, { variants: 2, gap: 0.09, ref: 16, jitter: 0.06 }),
  jump: s(1, 2), double_jump: s(2, 2), land: s(1, 2), land_titan: s(2, 2, { ref: 20 }),
  slide: s(2, 1), wallrun: s(2, 1), dash: s(2, 2), titan_dash: s(2, 2, { ref: 14 }),
  stomp: s(2, 3, { ref: 18 }), servo: s(0, 2, { gap: 0.25 }),

  grapple_fire: s(2, 2), grapple_attach: s(2, 2), grapple_reel: s(2, 1),
  hatch_rip: s(3, 2, { ref: 16, clear: true, duck: [-7, 1.4] }), hatch_throw: s(3, 2, { clear: true }),
  // A ship's worth of steel under strain: the same metal, without hushing the music every time.
  groan: s(1, 3, { ref: 30, gap: 0.2, jitter: 0.12, file: 'hatch_rip' }),
  // The arena is about to change: a boss's warning, up and down, over the whole place.
  siren: tune(3, 4, { gap: 0, duck: [-6, 2.5], file: 'warn_boss' }),
  // Something breaks the surface of water or acid: the rush of a dash, lower.
  splash: s(1, 4, { ref: 8, gap: 0.07, jitter: 0.18, file: 'dash' }),
  seated: tune(3, 1), chain: tune(3, 2), chain_lost: tune(2, 1), part_rip: tune(3, 1, { duck: [-8, 1.8] }),

  key_up: tune(3, 2, { gap: 0 }), key_left: tune(3, 2, { gap: 0 }), key_right: tune(3, 2, { gap: 0 }), key_down: tune(3, 2, { gap: 0 }),
  wrong_key: tune(3, 1), code_done: tune(3, 1),
  ult: s(3, 2, { ref: 30, clear: true, jitter: 0, duck: [-10, 2.6] }),
  eject: s(3, 1, { clear: true, jitter: 0, duck: [-7, 1.6] }),
  big_explosion: s(3, 2, { ref: 30, duck: [-6, 1.5] }), explosion: s(1, 4, { ref: 14, gap: 0.05, jitter: 0.1 }),
  burst_small: s(1, 3, { gap: 0.06, jitter: 0.1 }),

  alarm_low: tune(3, 1), alarm_mid: tune(3, 1), alarm_critical: tune(3, 1),
  doomed: tune(3, 1, { duck: [-5, 1.8] }), kneel: s(2, 2, { ref: 14 }),
  hull_hit: s(2, 3, { gap: 0.09, clear: true }), glass_crack: s(2, 2, { clear: true, gap: 0.2 }),
  hurt: s(3, 2, { clear: true, gap: 0.15 }), death: tune(3, 1, { duck: [-12, 2.5] }), heal: tune(2, 2, { gap: 0.1 }),

  hit: s(2, 3, { gap: 0.045, clear: true }), hit_weak: s(2, 3, { gap: 0.06, clear: true }),
  hit_armour: s(2, 2, { gap: 0.07, clear: true }), kill: s(2, 3, { gap: 0.04, clear: true }),
  callout: tune(3, 2, { gap: 0.09 }), crunch: s(2, 2, { gap: 0.08, clear: true, jitter: 0.1 }),

  el_shock: s(1, 3, { gap: 0.07 }), el_fire: s(1, 3, { gap: 0.09 }), el_frost: s(1, 3, { gap: 0.08 }),
  el_magnet: s(1, 2, { gap: 0.1 }), el_overdrive: s(1, 2, { gap: 0.15 }), el_melt: s(1, 2, { gap: 0.15 }),
  shatter: s(2, 4, { gap: 0.04, jitter: 0.12 }),

  door_open: s(2, 2, { ref: 12 }), door_close: s(2, 2, { ref: 12 }), spawn: s(1, 3, { gap: 0.1, ref: 10 }),
  prop_break: s(1, 4, { gap: 0.05, ref: 10, jitter: 0.15 }),
  arena_start: tune(2, 1), arena_clear: tune(3, 1), reward: tune(3, 2), boon: tune(3, 1),
  radio_in: tune(2, 1), radio_out: tune(2, 1),
  menu_move: ui({ gap: 0.02 }), menu_select: ui(), menu_back: ui(), pause: ui(),

  wind: s(1, 1), titan_hum: s(1, 1), thruster: s(1, 3, { ref: 10 }), drone_buzz: s(0, 4, { ref: 6 }),
  fire_ground: s(0, 3, { ref: 6 }),
} satisfies Record<string, SfxDef>;

export type SfxId = keyof typeof SFX;

/** The file names behind one id. */
export function filesFor(id: SfxId): string[] {
  const { variants: n, file = id }: SfxDef = SFX[id];
  return n === 1 ? [file] : Array.from({ length: n }, (_, i) => `${id}_${i + 1}`);
}
