import type { World } from '../core/world';
import type { InputFrame } from '../input';

/** Turns this tick's input into `intent` for the body the player drives. Runs before titans move. Not built yet. */
export function drivePlayer(_w: World, _input: InputFrame): void {}

/** Runs the current mode. Runs after titans move, so hanging on to one is never a tick late. Not built yet. */
export function stepPlayer(_w: World, _input: InputFrame): void {}
