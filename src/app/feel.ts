import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';

/**
 * How long a moment freezes the picture, in real seconds. Only for what the
 * player does or suffers, and only the heavy things: a minigun must not stutter.
 */
export function freezeFor(ev: SimEvent, w: WorldView): number {
  const { pilot, holder } = w.player, me = holder.body.id;
  switch (ev.t) {
    case 'stomp': return ev.who === me ? 0.05 : 0;
    case 'hatch': return ev.stage === 'open' ? 0.08 : 0;
    case 'partRipped': return 0.12;
    case 'ult': return ev.strike === 0 && (ev.titan === me || w.player.mode.k === 'ult') ? 0.12 : 0;
    case 'eject': return 0.06;
    case 'died': return ev.kind === 'boss' ? 0.16 : ev.kind === 'titan' && ev.by === me ? 0.08 : 0;
    case 'hit': return (ev.target === me && !ev.dot && ev.amount >= (pilot.seat ? 90 : 25)) || (ev.weak && ev.by === me && ev.amount >= 80) ? 0.045 : 0;
    default: return 0;
  }
}
