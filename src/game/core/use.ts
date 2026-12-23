// "Use this", for whoever is holding it. None of these ask who is driving,
// which is why one harpoon file serves the boss and the player's titan.
import { tell, plan, active, ctx, direct } from './triggers';
import { Find } from './find';
import { aimOf } from './holder';
import { LIMITS, ticks } from './tuning';
import type { Actor, ArmUse, Owned, PartDef, UltDef, UltUse, Use, WeaponDef } from './types';
import { copy, type Vec } from './vec';
import { Verbs } from './verbs';
import { eyeOf, out, type World } from './world';

/**
 * Fire one shot. Rate, ammo, heat and charge are the caller's job. The blow is
 * a direct act, so it starts a new chain of causes; a boss arm's starts with the
 * arm, which gets its values and memory too. Shots start at the eye:
 * what the crosshair covers is what gets hit, and the view draws them from the
 * visible barrel.
 */
export function fireWeapon(w: World, body: Actor, id: string, weapon: WeaponDef, o: { aim?: Vec; charge?: number; lastInMag?: boolean; arm?: Owned; power?: number } = {}): void {
  const h = body.holder, action = body.kind === 'pilot' ? 'gun' : 'titan', aim = o.aim ?? aimOf(body), muzzle = eyeOf(body), lastInMag = o.lastInMag ?? false, damage = Math.round(weapon.damage * (o.power ?? 1) * 10) / 10;
  out(w, { t: 'fired', weapon: id, at: copy(muzzle), aim: copy(aim), lastInMag, by: body.id, source: null, element: null });
  tell(w, h, 'shot', { action, at: muzzle, aim, lastInMag });
  const use: Use = {
    do: new Verbs(w, h, { cause: o.arm ? direct(o.arm) : null, action, element: null, source: id, wreck: damage, lastInMag }), find: new Find(w, h),
    body, muzzle, aim, charge: o.charge ?? 1, damage, proc: weapon.proc,
  };
  weapon.fire(o.arm ? ({ ...use, v: o.arm.v, state: o.arm.state, level: o.arm.level } as ArmUse<any, any>) : use);
}

/** The boss arms this body can fire: bit 0 of `intent.arms` is the first. Nobody has them on foot. A second copy levels up the first, it never mounts twice. */
export const arms = (body: Actor): Owned[] =>
  body.kind === 'pilot' ? [] : active(body.holder).filter((up) => (up.def as PartDef).slot === 'arm');

/**
 * Fire a titan's or boss's ult. `finish` runs right after the first strike:
 * the player's titan is destroyed and launches them, a boss just recovers.
 * Later strikes hit the same spot, with or without the titan. Nothing happens,
 * `finish` included, if the body dies or changes hands before the first one,
 * and a boss that dies takes all its remaining strikes with it.
 */
export function castUlt(w: World, body: Actor, def: UltDef, finish: () => void): void {
  const h = body.holder, act = new Verbs(w, h, { cause: null, action: 'ult', element: null, source: body.def, wreck: Infinity });
  const p = plan(w, h, 'ult', { strikes: 1, gap: 0.7, radius: def.radius });
  let at = copy(body.pos), aim = aimOf(body), begun = false;
  const use = (index: number): UltUse => ({ do: act, find: new Find(w, h), body, at, aim, radius: p.radius, index });
  const wait = def.windup?.(use(0)) ?? 0;
  const strikes = Math.min(p.strikes, LIMITS.ultStrikes);
  // Dying, or changing hands (which clears ultAt), calls it off.
  const due = body.ultAt = w.tick + ticks(wait);
  for (let i = 0; i < strikes; i++) {
    act.after(wait + i * p.gap, () => {
      if (i === 0 && body.alive && body.ultAt === due) { begun = true; body.ultAt = null; at = copy(body.pos); aim = aimOf(body); }
      if (!begun) return;
      out(w, { t: 'ult', titan: body.id, def: body.def, at, strike: i });
      def.strike(use(i));
      tell(w, h, 'ultStrike', { action: 'ult', index: i, at, radius: p.radius });
      if (i === 0) finish();
    });
  }
}

/** Legs parts, for whichever body has them. */
export function stepLegs(w: World): void {
  for (const body of w.actors) {
    if (!body.alive || body.seat || body.tow) continue;
    for (const up of active(body.holder)) {
      const def = up.def as PartDef;
      if (!def.move) continue;
      const act = new Verbs(w, body.holder, { cause: direct(up), action: def.action, element: null, source: def.id });
      def.move(ctx(w, body.holder, up, act), body.intent);
    }
  }
}
