// What a person, or a bot, did during one tick. src/app/ turns DOM events into this.

export const Btn = {
  fire: 1, alt: 2, jump: 4, dash: 8, slide: 16, use: 32, code: 64, reload: 128, swap: 256, melee: 512, gun1: 1024, gun2: 2048,
} as const;
export type Button = keyof typeof Btn;
/** One letter of a titan's code. */
export type CodeKey = 'W' | 'A' | 'S' | 'D';

export interface InputFrame {
  /** Relative to where the player looks: x right, z forward. -1..1. */
  moveX: number; moveZ: number;
  /** Where the player looks right now, in radians. */
  yaw: number; pitch: number;
  /** Btn bits. `pressed` = went down since the last tick, so a very short tap still counts. */
  held: number; pressed: number;
  /** WASD presses in order. A bit mask would lose the order of two presses in one tick. */
  keys: readonly CodeKey[];
}

export const NO_INPUT: InputFrame = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, held: 0, pressed: 0, keys: [] };
