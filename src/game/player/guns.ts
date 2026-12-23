// The two guns a pilot carries.
import { magOf, newWeapon, stepWeapon } from '../core/firing';
import { Content } from '../core/registry';
import { TICK_RATE } from '../core/tuning';
import { out, type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { take } from './press';
import { PILOT as P } from './tuning';

/** Both guns step every tick, so the one on your back finishes a reload you started, even while you drive. */
export function stepGuns(w: World, f: InputFrame, handsFree: boolean): void {
  const { player: p } = w, { guns, pilot } = p;
  if (!guns.length) return;
  if (handsFree && guns.length > 1) {
    if (take(w, Btn.swap, P.buffer)) draw(w, (p.hand + 1) % guns.length);
    SLOTS.forEach((key, i) => { if (take(w, key, P.buffer) && i !== p.hand && guns[i]) draw(w, i); });
  }
  for (let i = 0; i < guns.length; i++) {
    const g = guns[i], def = Content.weapons.get(g.id), ready = handsFree && i === p.hand && w.tick >= p.swapUntil, before = g.reloadUntil;
    if (!ready) g.charge = 0;                          // a drawn bow is let down, not fired from the hip
    if (ready && def.mag && g.ammo <= 0 && !before && f.pressed & Btn.fire) out(w, { t: 'dry', who: pilot.id });
    stepWeapon(w, pilot, g, def, ready && ((f.held | f.pressed) & Btn.fire) !== 0, ready && take(w, Btn.reload, P.buffer) ? RELOAD : KEEP);
    if (i === p.hand && g.reloadUntil && !before) out(w, { t: 'reload', who: pilot.id, weapon: g.id, seconds: (g.reloadUntil - w.tick) / TICK_RATE });
  }
}
/** A key for each gun. The one already in hand stays there. */
const SLOTS = [Btn.gun1, Btn.gun2] as const;
const RELOAD = { reload: true }, KEEP = { reload: false };

function draw(w: World, hand: number): void {
  const { player: p } = w;
  p.hand = hand;
  p.swapUntil = w.tick + P.swapTicks;
  out(w, { t: 'swap', weapon: p.guns[hand].id });
}

/** Its name as it is printed. A first gun is just called what it is. */
export const gunName = ({ id, mark }: { id: string; mark: number }): string => Content.weapons.get(id).name + (mark > 1 ? ` Mk ${mark}` : '');

/** Pick up a gun: into a free slot, or in place of the one in hand. A better one of a gun you already carry takes its place. */
export function giveGun(w: World, id: string, mark = 1): void {
  const { guns, hand } = w.player, gun = newWeapon(id, magOf(w.player.holder, Content.weapons.get(id)), mark), had = guns.findIndex((g) => g.id === id);
  const slot = had >= 0 ? had : guns.length < P.guns ? guns.length : hand;
  guns[slot] = gun;
  draw(w, slot);
}
