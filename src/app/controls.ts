import { Btn, type Button, type CodeKey, type InputFrame } from '../game/input';
import type { KeyAction as Bind, Keys } from '../ui';

/** The part of the settings that matters here. */
export interface HandSettings { sensitivity: number; invertY: boolean; keys: Keys }

const LETTERS: Partial<Record<Bind, CodeKey>> = { forward: 'W', left: 'A', back: 'S', right: 'D' };
/** These type a code as well, for whoever reaches for the arrows it is written in. They never walk anybody anywhere. */
const ARROWS: Record<string, CodeKey> = { ArrowUp: 'W', ArrowLeft: 'A', ArrowDown: 'S', ArrowRight: 'D' };
const RADIANS = 0.0022;
const STEEP = 1.5;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Turns raw key and mouse events into one `InputFrame` per tick. No DOM in here,
 * so tests and bots can press the same keys a person does.
 */
export class Controls {
  /** Where the player looks right now. The camera reads this every frame. */
  readonly look = { yaw: 0, pitch: 0 };
  /** Slower in a titan: it is a big machine. */
  scale = 1;
  private readonly down = new Set<string>();
  private readonly held = new Set<Bind>();
  private pressed = 0;
  private letters: CodeKey[] = [];
  private turn: { yaw: number; pitch: number; left: number } | null = null;

  constructor(private settings: HandSettings) {}

  apply(settings: HandSettings): void {
    this.settings = settings;
    this.release();
  }

  private bindsOf(code: string): Bind[] {
    const { keys } = this.settings;
    return (Object.keys(keys) as Bind[]).filter((b) => keys[b] === code);
  }

  press(code: string): void {
    // A held key repeats. That is not a new press.
    if (this.down.has(code)) return;
    if (code !== 'Wheel') this.down.add(code);
    const binds = this.bindsOf(code);
    if (!binds.length && code in ARROWS) this.letters.push(ARROWS[code]);
    for (const bind of binds) {
      if (code !== 'Wheel') this.held.add(bind);
      const letter = LETTERS[bind];
      if (letter) this.letters.push(letter);
      else this.pressed |= Btn[bind as Button];
    }
  }
  lift(code: string): void {
    this.down.delete(code);
    for (const bind of this.bindsOf(code)) this.held.delete(bind);
  }
  /** Lets go of everything: the window lost the keyboard, or a menu opened. */
  release(): void {
    this.down.clear();
    this.held.clear();
    this.pressed = 0;
    this.letters = [];
  }

  /** Presses it once more, for the next tick: it was asked for while time stood still. */
  again(button: Button): void { this.pressed |= Btn[button]; }

  /** The mouse moved by this many counts. */
  move(dx: number, dy: number): void {
    const k = RADIANS * this.settings.sensitivity * this.scale;
    this.look.yaw = wrap(this.look.yaw - dx * k);
    this.look.pitch = Math.max(-STEEP, Math.min(STEEP, this.look.pitch - dy * k * (this.settings.invertY ? -1 : 1)));
  }
  /** What a bot's hand does: counts of the mouse, whatever the settings say. */
  nudge(dx: number, dy: number): void {
    this.look.yaw = wrap(this.look.yaw - dx * RADIANS);
    this.look.pitch = Math.max(-STEEP, Math.min(STEEP, this.look.pitch - dy * RADIANS));
  }
  face(yaw: number, pitch = 0): void {
    this.look.yaw = wrap(yaw);
    this.look.pitch = pitch;
    this.turn = null;
  }
  /** Swings the view round, for example into the seat. The mouse still works on top of it. */
  turnTo(yaw: number, pitch: number, seconds: number): void {
    this.turn = { yaw: wrap(yaw - this.look.yaw), pitch: pitch - this.look.pitch, left: seconds };
  }
  update(dt: number): void {
    const { turn } = this;
    if (!turn || dt <= 0) return;
    const share = Math.min(1, dt / turn.left), dy = turn.yaw * share, dp = turn.pitch * share;
    this.look.yaw = wrap(this.look.yaw + dy);
    this.look.pitch = Math.max(-STEEP, Math.min(STEEP, this.look.pitch + dp));
    turn.yaw -= dy; turn.pitch -= dp; turn.left -= dt;
    if (share === 1) this.turn = null;
  }

  /** What was done since the last tick. Taking it clears the presses. */
  sample(): InputFrame {
    const on = (b: Bind) => (this.held.has(b) ? 1 : 0);
    let held = 0;
    for (const b of this.held) if (b in Btn) held |= Btn[b as Button];
    let moveX = on('right') - on('left'), moveZ = on('forward') - on('back');
    if (moveX && moveZ) { moveX *= Math.SQRT1_2; moveZ *= Math.SQRT1_2; }
    const frame: InputFrame = {
      moveX, moveZ, yaw: this.look.yaw, pitch: this.look.pitch,
      held, pressed: this.pressed, keys: this.letters,
    };
    this.pressed = 0;
    if (this.letters.length) this.letters = [];
    return frame;
  }
}
