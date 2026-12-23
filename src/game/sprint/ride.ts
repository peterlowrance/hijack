// Where the whole place is while it travels: one pure function of the tick, so that
// the view, the sound and the camera always agree. The simulation itself never moves it.
import { TICK_RATE } from '../core/tuning';
import type { Ride } from './state';

export interface RideNow {
  /** Metres it has gone, towards +x: move everything that is not on it by minus this much. It never stops for long, so it has no end. */
  gone: number;
  /** How far it is to where it ends up, as metres from the start. It creeps closer and closer to the last stretch and is only on time for that. */
  offset: number;
  /** Metres a second. */
  speed: number;
  /** Leaning to the side and nose down, in radians. Small: the picture tilts, the floor does not. */
  roll: number; pitch: number;
  /** 0..1, for the camera and the rumble. */
  shake: number;
  stage: 'still' | 'slides' | 'drifts' | 'last' | 'hit';
}
export const newRide = (): RideNow => ({ gone: 0, offset: 0, speed: 0, roll: 0, pitch: 0, shake: 0, stage: 'still' });

/** Nose down on the slope, and how far it grinds on into whatever it hits. */
const SLOPE = 0.06, CRUNCH = 3.5;
/** The last metres are done this much faster than the rest of the last stretch. */
const RUSH = 1.5;
/** How far the swell tips it once it is afloat, in radians. */
const SWELL = { nods: 0.03, rolls: 0.055 } as const;
/** Seconds in which the water takes the speed of the slope out of it, down to a cruise. */
const BRAKE = 2;

/** Writes to `out`. `tick` may lie between two ticks. */
export function rideAt({ def, from, lastFrom, hitsAt }: Ride, tick: number, out: RideNow): RideNow {
  out.gone = out.offset = out.speed = out.roll = out.pitch = out.shake = 0;
  out.stage = 'still';
  if (from === null || tick < from) return out;
  drift(def, (Math.min(tick, lastFrom ?? tick) - from) / TICK_RATE, out);
  if (lastFrom === null || tick <= lastFrom) return out;

  // From wherever it was to the end on the right tick, faster and faster. What it was too fast for that is made up as it goes.
  const long = (hitsAt - lastFrom) / TICK_RATE, u = Math.min(1, (tick - lastFrom) / (hitsAt - lastFrom)), left = def.metres - out.offset;
  const v0 = creep(def, (lastFrom - from) / TICK_RATE), v1 = (left * RUSH) / long, extra = out.speed - v0, was = out.offset;
  out.offset += (u ** 3 - 2 * u ** 2 + u) * v0 * long + (3 * u ** 2 - 2 * u ** 3) * left + (u ** 3 - u ** 2) * v1 * long;
  out.speed = (3 * u ** 2 - 4 * u + 1) * v0 + ((6 * u - 6 * u ** 2) * left) / long + (3 * u ** 2 - 2 * u) * v1 + extra * (1 - u);
  out.gone += out.offset - was + extra * long * (u - (u * u) / 2);
  out.roll *= 1 - u; out.pitch *= 1 - u;
  out.shake = 0.05 + 0.2 * u;
  out.stage = 'last';
  if (tick < hitsAt) return out;

  const after = (tick - hitsAt) / TICK_RATE, hard = v1, slid = CRUNCH * (1 - Math.exp((-after * hard) / CRUNCH));
  out.offset += slid;
  out.gone += slid;
  out.speed = hard * Math.exp((-after * hard) / CRUNCH);
  out.roll = 0.03 * Math.exp(-after * 1.4) * Math.sin(after * 6);
  out.pitch = -0.035 * Math.exp(-after * 1.2) * Math.sin(Math.min(Math.PI, after * 4));
  out.shake = Math.exp(-after * 1.8);
  out.stage = 'hit';
  return out;
}

/** How fast it creeps up on the last stretch, `t` seconds after it broke loose. */
function creep({ slide: { seconds, metres }, ...def }: Ride['def'], t: number): number {
  const top = (2 * metres) / seconds, reach = def.metres - def.last.metres - metres;
  return t < seconds ? (top * t) / seconds : top * Math.exp((-(t - seconds) * top) / reach);
}

/** Down the slope and out on to the water, `t` seconds after it broke loose. */
function drift(def: Ride['def'], t: number, out: RideNow): void {
  const { slide: { seconds, metres }, cruise } = def, top = (2 * metres) / seconds;
  if (t < seconds) {
    const k = t / seconds;
    out.gone = out.offset = metres * k * k;
    out.speed = top * k;
    out.pitch = -SLOPE * Math.min(1, t * 1.5);
    out.roll = 0.03 * Math.sin(t * 5) * k * (1 - k);
    out.shake = 0.6 * Math.exp(-t * 3) + 0.2 + 0.3 * k;
    out.stage = 'slides';
    return;
  }
  const u = t - seconds, reach = def.metres - def.last.metres - metres, slows = Math.exp(-u / BRAKE);
  out.offset = metres + reach * (1 - Math.exp((-u * top) / reach));
  out.gone = metres + cruise * u + (top - cruise) * BRAKE * (1 - slows);
  out.speed = cruise + (top - cruise) * slows;
  // It dives in, comes up again, and from then on rides the swell.
  out.pitch = -SLOPE * Math.exp(-u * 2) + SWELL.nods * Math.sin(u * 0.9) * (1 - slows);
  out.roll = SWELL.rolls * Math.sin(u * 0.62) + 0.03 * Math.exp(-u / 3) * Math.sin(u * 1.7);
  out.shake = 0.08 + 0.75 * Math.exp(-u * 2);
  out.stage = 'drifts';
}
