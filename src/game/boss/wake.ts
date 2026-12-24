// A boss comes to life with the parts bolted to it.
import { Content } from '../core/registry';
import { own } from '../core/triggers';
import { ticks } from '../core/tuning';
import type { Actor, BossDef, HitVolume, Owned, PartDef, PartSlot } from '../core/types';
import { copy } from '../core/vec';
import type { World } from '../core/world';
import { startFortress } from './colossus';
import type { WeakPoint } from './rig';
import { styleOf } from './style';
import { dress, nerves } from './weak';

/** Damage a part takes before it goes dark, as a share of the whole boss. */
const SHARE: Record<PartSlot, number> = { arm: 0.08, core: 0.1, legs: 0.09 };

/**
 * Spawned with its hull and parts, it makes its entrance if the director gave it one (`enterBoss`)
 * and then comes for the player. `thinkBoss` calls this for the boss of the current fight.
 */
export function wakeBoss(w: World, a: Actor): void {
  const def = Content.bosses.get(a.def), rig = a.boss, now = w.tick, ready = rig.arrival?.ready ?? now, colossus = def.id === 'colossus';
  rig.awake = true;
  equip(w, a);
  Object.assign(a, styleOf(a).shape);
  a.holder.owned.push(nerves());
  a.intent.yaw = a.yaw;
  a.safeUntil = ready;
  a.act = { id: 'arrive', at: now, ticks: ready - now };
  rig.armour = def.volumes.filter((v) => !v.weak);
  Object.assign(rig.move, { since: now, until: ready });
  rig.ultReadyAt = ready + ticks(def.ultCooldown * 0.7);
  rig.seenAt = rig.wasAt = now;
  rig.was = copy(a.pos);
  rig.floor = rig.arrival?.home.y ?? a.pos.y;
  rig.safe = copy(a.pos);
  const points = mount(def, rig.parts, a.maxHp);
  // On the Colossus only the guns are parts you can shoot off. Its core is deep inside.
  if (colossus) startFortress(w, a, points.filter((p) => p.slot === 'arm'));
  else rig.weak = points;
  dress(a);
}

/** Which parts it carries. Known before its first tick, so that whoever draws it can bolt them on in time. */
export function equip(w: World, a: Actor): void {
  if (a.boss.parts.length) return;
  if (a.def === 'colossus' && !a.fitted.length) a.fitted = borrow(w, Content.bosses.get(a.def));
  a.boss.parts = a.fitted.map((up) => ({ id: up.def.id, slot: (up.def as PartDef).slot, up }));
}

/** A boss with no parts of its own, as the Colossus is, wears two arms and a core taken from the others. */
function borrow(w: World, def: BossDef): Owned[] {
  const mine = Content.parts.all.filter((p) => p.boss === def.id), from = mine.length ? mine : Content.parts.all, { spawn } = w.rng;
  const arms = spawn.sample(from.filter((p) => p.slot === 'arm'), def.parts - 1);
  return [...arms, ...spawn.sample(from.filter((p) => p.slot === 'core'), def.parts - arms.length)].map((p) => own(p));
}

/**
 * One weak point per part, on the def's glowing volumes for that slot in order.
 * Knees are shared out: one legs part glows on both, two take one each.
 */
function mount(def: BossDef, parts: Actor['boss']['parts'], hp: number): WeakPoint[] {
  const points: WeakPoint[] = [];
  for (const slot of ['arm', 'core', 'legs'] as const) {
    const places = def.volumes.filter((v) => v.weak && v.part === slot), mine = parts.filter((p) => p.slot === slot);
    mine.forEach((p, i) => {
      const at: HitVolume[] = slot === 'legs' ? places.filter((_, n) => n % mine.length === i) : places.slice(i, i + 1);
      if (at.length) points.push({ kind: 'part', part: p.id, slot, at, hp: hp * SHARE[slot], maxHp: hp * SHARE[slot], brokenUntil: 0, code: null, open: true });
    });
  }
  return points;
}
