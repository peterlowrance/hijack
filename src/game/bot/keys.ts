// Raw keys and mouse counts, and what the simulation makes of them. The bots
// produce exactly what a keyboard and mouse would, so a code or a quick dash
// costs them the same time and trouble it costs a person.
import { Btn, type CodeKey, type InputFrame } from '../input';

/** Codes are those of KeyboardEvent.code; the mouse buttons are 'Mouse0' and 'Mouse2'. */
export type RawInput = { k: 'down' | 'up'; code: string } | { k: 'look'; dx: number; dy: number };

export const BINDINGS: Record<string, number> = {
  Mouse0: Btn.fire, Mouse2: Btn.alt, Space: Btn.jump, ShiftLeft: Btn.dash, KeyC: Btn.slide, KeyE: Btn.use, KeyF: Btn.melee, KeyQ: Btn.code, KeyR: Btn.reload, Wheel: Btn.swap,
};
/** Radians for one count of the mouse. */
export const COUNT = 0.0022;
const STEEPEST = 1.54;

export class Keyboard {
  private readonly down = new Set<string>();
  private pressed = 0;
  private keys: CodeKey[] = [];
  yaw = 0; pitch = 0;

  push(e: RawInput): void {
    if (e.k === 'look') {
      this.yaw -= e.dx * COUNT;
      this.pitch = Math.max(-STEEPEST, Math.min(STEEPEST, this.pitch - e.dy * COUNT));
    } else if (e.k === 'up') this.down.delete(e.code);
    else if (!this.down.has(e.code)) {
      this.down.add(e.code);
      this.pressed |= BINDINGS[e.code] ?? 0;
      if (/^Key[WASD]$/.test(e.code)) this.keys.push(e.code[3] as CodeKey);
    }
  }
  /** Once per tick. Presses are handed over and forgotten. */
  frame(): InputFrame {
    const on = (code: string): number => (this.down.has(code) ? 1 : 0);
    let x = on('KeyD') - on('KeyA'), z = on('KeyW') - on('KeyS');
    if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; }
    let held = 0;
    for (const code of this.down) held |= BINDINGS[code] ?? 0;
    const f: InputFrame = { moveX: x, moveZ: z, yaw: this.yaw, pitch: this.pitch, held, pressed: this.pressed, keys: this.keys };
    this.pressed = 0;
    if (this.keys.length) this.keys = [];
    return f;
  }
}
