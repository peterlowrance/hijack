// Keeps score by listening to the events, like the HUD does. Changes nothing.
import type { SimEvent } from '../core/events';
import { Content } from '../core/registry';
import type { World } from '../core/world';
import type { TitanId } from '../core/vocab';

export interface Tally {
  ticks: number;
  kills: number;
  stolen: Partial<Record<TitanId, number>>;
  ults: number; ejects: number;
  /** Damage you dealt, by gun, titan or upgrade id, 'ult' and a titan id, or 'crash'. */
  dealt: Record<string, number>;
  /** Damage you took yourself, and damage your titans took, by whoever did it. */
  taken: Record<string, number>; hull: Record<string, number>;
  /** Who hurt the pilot last. */
  lastHurtBy: string | null;
}
export const newTally = (): Tally => ({ ticks: 0, kills: 0, stolen: {}, ults: 0, ejects: 0, dealt: {}, taken: {}, hull: {}, lastHurtBy: null });

/** Remembers what each body is, because an event may name one that has already gone. */
export class Scorer {
  private readonly names = new Map<number, string>([[0, 'arena']]);
  private readonly mine = new Set<number>();
  constructor(private readonly tally: Tally) {}

  /** Everyone already there when the room opens. */
  meet(w: World): void {
    for (const a of w.actors) this.names.set(a.id, a.def);
  }
  read(w: World, events: readonly SimEvent[]): void {
    const { tally: t } = this, { pilot, holder } = w.player, me = pilot.id;
    t.ticks++;
    if (pilot.seat) this.mine.add(pilot.seat.id);
    for (const ev of events) {
      if (ev.t === 'spawned') this.names.set(ev.who, ev.def);
      else if (ev.t === 'hit') {
        if (ev.target === me || ev.target === holder.body.id) {
          const who = this.names.get(ev.by) ?? 'unknown';
          add(ev.target === me ? t.taken : t.hull, who, ev.amount);
          if (ev.target === me) t.lastHurtBy = who;
        } else if (ev.by === me || ev.by === holder.body.id) {
          add(t.dealt, this.maker(ev), ev.amount);
        }
      } else if (ev.t === 'died') {
        if (ev.target !== me && (ev.by === me || ev.by === holder.body.id)) t.kills++;
      } else if (ev.t === 'stolen') add(t.stolen, ev.def, 1);
      else if (ev.t === 'ult' && ev.strike === 0 && this.mine.has(ev.titan)) t.ults++;
      else if (ev.t === 'eject') t.ejects++;
    }
  }

  /** By gun, titan or upgrade. What a titan does with its feet or its power counts as that titan's. */
  private maker({ action, source, by }: Extract<SimEvent, { t: 'hit' }>): string {
    if (action === 'stomp' || !source) return this.names.get(by) ?? 'titan';
    if (action === 'ult' && Content.titans.has(source)) return `ult ${source}`;
    return source.replace(/\.power$/, '');
  }
}
const add = (to: Record<string, number>, key: string, n: number): void => { to[key] = (to[key] ?? 0) + n; };
