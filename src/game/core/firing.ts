import { stat } from './stats';
import { DT, ticks, TICK_RATE, TUNING } from './tuning';
import type { Actor, Holder, Owned, WeaponDef, WeaponState } from './types';
import { fireWeapon } from './use';
import type { World } from './world';

export const newWeapon = (id: string, ammo = 0, mark = 1): WeaponState => ({ id, mark, ammo, heat: 0, charge: 0, readyAt: 0, reloadUntil: 0 });
/** Shots in a full magazine of whoever holds it. 0 for a weapon without one. For the pilot's guns; what a titan carries stays as it is. */
export const magOf = (h: Holder, def: Pick<WeaponDef, 'mag'>): number => (def.mag ? Math.max(1, Math.round(def.mag * stat(h, 'gun.mag'))) : 0);
/** What a gun of this mark does to its damage. */
export const powerOf = (mark: number): number => 1 + (mark - 1) * TUNING.perMark;

/**
 * Rate, ammo, heat, charge and reloading for one carried weapon. Call it every
 * tick for every weapon a body carries, whether or not the trigger is down.
 * Pilots, titans, infantry and boss arms all use this; for an arm, say which.
 * A pilot's empty gun waits for `reload`. Everything else reloads itself.
 */
export function stepWeapon(w: World, body: Actor, s: WeaponState, def: WeaponDef, held: boolean, o: { reload?: boolean; arm?: Owned; faster?: number } = {}): void {
  const h = body.holder, onFoot = body.kind === 'pilot', full = onFoot ? magOf(h, def) : def.mag ?? 0;
  if (s.reloadUntil) {
    if (w.tick < s.reloadUntil) return;
    s.reloadUntil = 0; s.heat = 0; s.ammo = full;
  }
  if (!held) s.heat = Math.max(0, s.heat - TUNING.cooling * DT);
  if (def.mag && (o.reload ? s.ammo < full : s.ammo <= 0)) {
    s.charge = 0;
    if (onFoot && !o.reload) return;
    s.reloadUntil = w.tick + Math.max(1, ticks((def.reload ?? 1) * stat(h, 'gun.reload')));
    return;
  }
  const rate = def.rate * stat(h, onFoot ? 'gun.fireRate' : 'titan.fireRate') * (o.faster ?? 1);
  if (def.trigger === 'charge' && held) { s.charge = Math.min(1, s.charge + rate * DT); return; }
  if (def.trigger === 'charge' ? s.charge <= 0 : !held) return;
  if (w.tick < s.readyAt) return;
  // Keeps the fraction, so 13 shots a second really is 13 and not 12.
  s.readyAt = (w.tick - s.readyAt < 1 ? s.readyAt : w.tick) + TICK_RATE / rate;
  fireWeapon(w, body, s.id, def, { charge: def.trigger === 'charge' ? s.charge : 1, lastInMag: def.mag ? s.ammo === 1 : false, arm: o.arm, power: powerOf(s.mark) });
  s.charge = 0;
  if (def.mag) s.ammo--;
  s.heat += def.heat ?? 0;
  if (s.heat >= 1) s.reloadUntil = w.tick + ticks(TUNING.overheatSeconds);
}
