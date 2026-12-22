// Who gets to make noise. Pure bookkeeping, no Web Audio: forty rifles must not
// become forty voices, and a warning must never lose to a footstep.

export interface Voice {
  id: string;
  priority: number;
  /** How loud it arrives at the listener, 0..1 and above. */
  level: number;
  start: number;
  end: number;
}

export class VoiceLimiter<V extends Voice = Voice> {
  readonly voices: V[] = [];
  private lastStart = new Map<string, number>();

  constructor(readonly capacity = 32) {}

  /** Forget voices that have finished. */
  prune(now: number): void {
    for (let i = this.voices.length - 1; i >= 0; i--) if (this.voices[i].end <= now) this.voices.splice(i, 1);
  }

  /**
   * May a new voice start at `start`? Returns the voice it replaces, `null` if
   * there is room, or `false` if it should be dropped.
   */
  admit(now: number, id: string, priority: number, level: number, max: number, gap: number, start = now): V | null | false {
    this.prune(now);
    const last = this.lastStart.get(id);
    // Either side: a sound booked for later must not silence one wanted now.
    if (last !== undefined && Math.abs(start - last) < gap - 1e-6) return false;
    let same = 0;
    let victim: V | null = null;
    let oldest: V | null = null;
    for (const v of this.voices) {
      if (v.id !== id) continue;
      same++;
      if (!oldest || v.start < oldest.start) oldest = v;
      // Quietest goes first, the older one on a tie.
      if (!victim || v.level < victim.level || (v.level === victim.level && v.start < victim.start)) victim = v;
    }
    // A must-hear sound is news even when it is further off than the last one.
    if (same >= max) return priority >= 3 ? oldest : level >= victim!.level * 0.9 ? victim : false;
    if (this.voices.length < this.capacity) return null;
    victim = null;
    for (const v of this.voices) {
      if (!victim || v.priority < victim.priority || (v.priority === victim.priority && v.level < victim.level)) victim = v;
    }
    if (!victim || priority < victim.priority || (priority === victim.priority && level < victim.level)) return false;
    return victim;
  }

  add(v: V): void {
    this.voices.push(v);
    this.lastStart.set(v.id, v.start);
  }

  remove(v: V): void {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
  }
}
