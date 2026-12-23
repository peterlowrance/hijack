// What ends this room and how far along it is. A count of enemies alone would jump back up whenever more
// arrive, so the bar measures the whole fight, and enemies are only counted once nobody else is coming.
import { changing, PACE, type Fight } from '../../game/director';
import { Content } from '../../game/core/registry';
import { ticks } from '../../game/core/tuning';
import type { World } from '../../game/core/world';

export interface RoomGoal {
  /** Counted from 1. */
  wave: number; waves: number;
  /** Share of everyone this room will send that is dead. Never goes down. */
  done: number;
  /** How many are left in all, once that is certain. */
  left: { soldiers: number; titans: number } | null;
  /** The place is changing, and the last wave waits for that. */
  held: boolean;
}

/** Share of the bar kept back until the last one is dead. */
const LAST = 0.06;

export class GoalReader {
  private fight: Fight | null = null;
  private readonly goal: RoomGoal = { wave: 1, waves: 1, done: 0, left: null, held: false };

  /** Null when something else ends the room: a boss, or the lesson the first fight begins with. */
  read(w: World): RoomGoal | null {
    const f = w.fight, { goal } = this;
    if (!f || f.stage !== 'fight' || f.bossId !== null || f.opening || !f.waves.length) return null;
    if (f !== this.fight) { this.fight = f; goal.done = 0; }
    let cost = 0, soldiers = 0, titans = 0, total = 0;
    const soldier = (id: string): void => { soldiers++; cost += Content.enemies.has(id) ? Content.enemies.get(id).cost : 0; };
    for (const a of w.actors) if (a.alive && a.team === 'enemy') { if (a.size === 'infantry') soldier(a.def); else titans++; }
    for (const p of f.pods) { if (p.titan) titans++; for (const a of p.squad) soldier(a.def); }
    for (const v of f.waves) total += v.budget;
    goal.held = changing(f);
    goal.wave = f.wave + 1; goal.waves = f.waves.length;
    goal.done = Math.max(goal.done, Math.min(1, Math.max(0, f.spent - cost) / Math.max(1, total)) * (1 - LAST));
    // The director still replaces a stolen titan while there are soldiers to fight with it, for a while.
    const more = f.wave < f.waves.length - 1 || f.purse > 0 || f.owed > 0 || f.eliteDue || f.change?.owes || (soldiers > PACE.stragglers && w.tick - f.waveAt < ticks(PACE.lastTitan + PACE.longestWave));
    goal.left = more ? null : { soldiers, titans };
    return goal;
  }
}

/** The small line: how far, in words. */
export function goalWords({ wave, waves, left, held }: RoomGoal): string {
  if (held) return 'Last wave coming';
  if (!left) return wave < waves ? `Wave ${wave} of ${waves}` : 'Last wave';
  const n = left.soldiers + left.titans;
  if (!n) return 'Clear';
  return left.soldiers ? `${n} ${n > 1 ? 'enemies' : 'enemy'} left` : `${n} ${n > 1 ? 'titans' : 'titan'} left`;
}
