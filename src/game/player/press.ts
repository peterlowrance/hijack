// Remembering presses, so one made a moment too early still counts.
import type { World } from '../core/world';
import { Btn, type InputFrame } from '../input';

const BITS = Object.values(Btn);

export function remember(w: World, f: InputFrame): void {
  if (f.pressed) for (const b of BITS) if (f.pressed & b) w.player.pressedAt[b] = w.tick;
}
/** This button went down within the last few ticks and nothing has used it. */
export const pressed = (w: World, button: number, within: number): boolean => w.tick - w.player.pressedAt[button] <= within;
/** True once if this button went down within the last few ticks and nothing has used it. */
export function take(w: World, button: number, within: number): boolean {
  if (!pressed(w, button, within)) return false;
  forget(w, button);
  return true;
}
export function forget(w: World, button: number): void {
  w.player.pressedAt[button] = -Infinity;
}
