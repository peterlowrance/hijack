// Turns what the bot wants into key and mouse events, no faster and no steadier than its skill allows.
import type { Rng } from '../random';
import { DT, ticks } from '../core/tuning';
import { COUNT, type RawInput } from './keys';
import type { Skill } from './skills';

export interface Want {
  /** Where to look, in radians. */
  yaw: number; pitch: number;
  /** World direction to go, length 0 or 1. */
  x: number; z: number;
  /** Keys held down for as long as they are wanted. */
  fire: boolean; jump: boolean; slide: boolean; use: boolean; arms: boolean;
  /** Keys tapped once each time they are asked for. */
  grapple: boolean; dash: boolean; hop: boolean; reload: boolean; swap: boolean; melee: boolean;
  /** The next letter of the code, while typing one. `hatch`: it is the password of an elite, which needs no Q but has to be read first. */
  letter: string | null; hatch: boolean;
}
export const newWant = (): Want => ({
  yaw: 0, pitch: 0, x: 0, z: 0, fire: false, jump: false, slide: false, use: false, arms: false,
  grapple: false, dash: false, hop: false, reload: false, swap: false, melee: false, letter: null, hatch: false,
});

const HOLDS = [['fire', 'Mouse0'], ['jump', 'Space'], ['slide', 'KeyC'], ['use', 'KeyE'], ['arms', 'KeyF']] as const;
const TAPS = [['grapple', 'Mouse2'], ['dash', 'ShiftLeft'], ['hop', 'Space'], ['reload', 'KeyR'], ['swap', 'Wheel'], ['melee', 'KeyF']] as const;
const WALK = ['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const;
const TAP_TICKS = 4;

export const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Hands {
  private readonly down = new Set<string>();
  /** Taps on their way back up, and keys that have to rest before going down again. */
  private readonly liftAt = new Map<string, number>();
  private readonly restUntil = new Map<string, number>();
  /** Presses saved up: a burst of two or three is possible, a steady stream is not. */
  private spare = 2;
  private typeAt = 0;
  /** A password is on the screen. */
  private asked = false;
  private offX = 0; private offY = 0;
  private restX = 0; private restY = 0;
  private tick = 0;

  constructor(private readonly skill: Skill, private readonly rng: Rng) {}

  drive(want: Want, yaw: number, pitch: number): RawInput[] {
    const events: RawInput[] = [];
    this.tick++;
    this.spare = Math.min(3, this.spare + this.skill.presses * DT);
    this.look(want, yaw, pitch, events);
    for (const [code, at] of this.liftAt) if (this.tick >= at) { this.liftAt.delete(code); this.lift(code, events); }

    const typing = want.letter !== null;
    this.hold('KeyQ', typing && !want.hatch, events);
    this.walk(want, yaw, typing, events);
    if (typing) this.type(want.letter, want.hatch, events); else this.asked = false;
    for (const [name, code] of HOLDS) if (!this.liftAt.has(code)) this.hold(code, want[name], events);
    for (const [name, code] of TAPS) if (want[name]) this.tap(code, events);
    return events;
  }

  private look(want: Want, yaw: number, pitch: number, events: RawInput[]): void {
    const { turn, settle, wander } = this.skill, { rng } = this;
    // The aim drifts around the mark instead of jittering on it, as a hand does.
    const pull = 0.06, kick = wander * Math.sqrt(2 * pull) * 1.7;
    this.offX += -this.offX * pull + (rng.next() + rng.next() - 1) * kick * 1.4;
    this.offY += -this.offY * pull + (rng.next() + rng.next() - 1) * kick;
    const gapX = wrap(want.yaw + this.offX - yaw), gapY = want.pitch + this.offY - pitch, most = turn * DT;
    const step = (gap: number): number => Math.max(-most, Math.min(most, gap * settle));
    const x = -step(gapX) / COUNT + this.restX, y = -step(gapY) / COUNT + this.restY, dx = Math.round(x), dy = Math.round(y);
    this.restX = x - dx; this.restY = y - dy;
    if (dx || dy) events.push({ k: 'look', dx, dy });
  }

  /** Eight directions is all a keyboard has. */
  private walk(want: Want, yaw: number, typing: boolean, events: RawInput[]): void {
    const go = !typing && (want.x || want.z);
    // Against the view: forward is (-sin, -cos), right is (cos, -sin).
    const ahead = go ? -want.x * Math.sin(yaw) - want.z * Math.cos(yaw) : 0, right = go ? want.x * Math.cos(yaw) - want.z * Math.sin(yaw) : 0;
    const on = [ahead > 0.38, right < -0.38, ahead < -0.38, right > 0.38];
    WALK.forEach((code, i) => { if (!typing || !this.liftAt.has(code)) this.hold(code, on[i], events, true); });
  }

  private type(letter: string, hatch: boolean, events: RawInput[]): void {
    const { skill } = this, pace = hatch ? skill.reads : 1 / skill.presses;
    // The first letter waits for Q to be down, and every one for the last to come up.
    if (hatch ? !this.asked : !this.down.has('KeyQ')) { this.asked = hatch; this.typeAt = this.tick + ticks(pace + (hatch ? skill.reaction : 0)); return; }
    if (this.tick < this.typeAt) return;
    this.typeAt = this.tick + Math.max(TAP_TICKS + 3, ticks((0.8 + this.rng.next() * 0.5) * pace));
    const code = this.rng.next() < skill.slips ? this.rng.pick(WALK) : `Key${letter}`;
    this.press(code, events);
    this.liftAt.set(code, this.tick + TAP_TICKS);
  }

  /** `free`: walking keys are under resting fingers and do not use up presses. */
  private hold(code: string, on: boolean, events: RawInput[], free = false): void {
    if (on === this.down.has(code)) return;
    if (!on) { this.lift(code, events); return; }
    if (this.tick < (this.restUntil.get(code) ?? 0)) return;
    if (!free) { if (this.spare < 1) return; this.spare--; }
    this.press(code, events);
  }
  private tap(code: string, events: RawInput[]): void {
    if (this.down.has(code) || this.spare < 1 || this.tick < (this.restUntil.get(code) ?? 0)) return;
    this.spare--;
    this.press(code, events);
    this.liftAt.set(code, this.tick + TAP_TICKS);
  }
  private press(code: string, events: RawInput[]): void {
    this.down.add(code);
    events.push({ k: 'down', code });
  }
  private lift(code: string, events: RawInput[]): void {
    if (!this.down.delete(code)) return;
    this.restUntil.set(code, this.tick + 3);
    events.push({ k: 'up', code });
  }
}
