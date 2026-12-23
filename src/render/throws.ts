import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { Finisher } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { aloft } from './jets';
import { playerBody } from './part';

/** What pulls a body down once it is only a picture, metres per second squared. See `InfantryView`. */
const FALLS = 18;
/** From the seat nothing nearer than this many metres shows over the dash. */
const BLIND = 9;

/** Where each finisher sends them: on, to the left and up in metres per second, and turns a second. Null flattens them where they are. */
const GLORY: Record<Finisher, readonly [number, number, number, number] | null> = {
  punch: [16, 0, 4.5, 1.2], uppercut: [3.5, 0, 14, 2.2], throw: [5, 17, 5.5, 1.7], tear: [4, 7, 3, 2.5], stomp: null,
  // Drops where he stands; a jolt that leaves him nowhere to go but up; and past you to the left.
  snap: [1.5, -2.5, 1.5, 0.35], wall: [21, 0, 2, 0.5], slam: null, combo: [13, 5, 3.5, 1.9], backhand: [5, 16, 4, 2.6], jack: [2.5, 0, 9, 2.9],
};

export interface Launch { from: THREE.Vector3; vel: THREE.Vector3; spin: number }
type Died = Extract<SimEvent, { t: 'died' }>;

const ahead = new THREE.Vector3(), side = new THREE.Vector3(), way = new THREE.Vector3(), eye = { x: 0, y: 0, z: 0 };
/** Between 0 and 1, scattered, and the same every time for the same body. */
const share = (n: number, k: number): number => (n * k) % 1;

/** Looking out of the seat, how many metres in front are free, `most` at best. Fills `ahead` and `side`. */
export function lookOut(w: WorldView, most: number): number {
  const { pos, eye: high, yaw } = playerBody(w);
  ahead.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  side.set(-ahead.z, 0, ahead.x);
  eye.x = pos.x; eye.y = pos.y + high; eye.z = pos.z;
  return w.solids.ray(eye, ahead, most)?.dist ?? most;
}

/**
 * How somebody the player killed takes off. A titan's feet are out of its pilot's sight, so
 * whoever dies under them is thrown up in front of the window, to the left and right of the aim.
 * False: nothing special, let it drop.
 */
export function launch(ev: Died, w: WorldView, out: Launch): boolean {
  const me = playerBody(w), seated = w.player.pilot.seat !== null, n = ev.target, { from, vel } = out;
  from.set(ev.at.x, ev.at.y, ev.at.z);
  if (seated && ev.action === 'stomp') {
    const stomp = ev.source === 'stomp', free = Math.max(6, lookOut(w, 18) - 2);
    const far = Math.min(BLIND + share(n, 0.618) * 5, free), wide = (n % 2 ? 1 : -1) * far * (0.16 + share(n, 0.382) * 0.5);
    const high = me.eye * (stomp ? 1 : 0.85) + share(n, 0.755) * (stomp ? 3.4 : 1.4), up = Math.sqrt(2 * FALLS * high), rises = up / FALLS;
    // Off the ground already out in front, where the dash still hides it.
    from.set(me.pos.x, me.pos.y + 0.2, me.pos.z).addScaledVector(ahead, far * 0.62).addScaledVector(side, wide * 0.6);
    vel.set(0, up, 0).addScaledVector(ahead, (far * 0.38) / rises).addScaledVector(side, (wide * 0.4) / rises);
    out.spin = 0.9 + share(n, 0.33) * 0.9;
    return true;
  }
  way.set(ev.at.x - me.pos.x, 0, ev.at.z - me.pos.z);
  const away = way.length() || 1;
  way.divideScalar(away);
  if (aloft(ev, w)) {
    // The pack runs away with him: up, and off to one side.
    vel.copy(way).multiplyScalar(4).setY(13);
    vel.x += -way.z * (n % 2 ? 8 : -8); vel.z += way.x * (n % 2 ? 8 : -8);
    out.spin = 2.3;
    return true;
  }
  if (ev.action === 'eject' || ev.action === 'ult' || ev.how === 'blast') {
    // The blast itself says which way. Ejecting, you hang above it and they come up at you.
    const push = Math.hypot(ev.vel.x, ev.vel.z);
    if (push > 0.5) way.set(ev.vel.x / push, 0, ev.vel.z / push);
    const big = ev.action === 'eject' || ev.action === 'ult';
    vel.copy(way).multiplyScalar(big ? 9 + share(n, 0.618) * 5 : 7).setY(big ? 14 + share(n, 0.382) * 7 : 8);
    out.spin = 1.4;
    return true;
  }
  if (ev.action === 'titan') {
    vel.copy(way).multiplyScalar(11).setY(5 + share(n, 0.618) * 4);
    // A blade carries them off with it.
    if (ev.source?.startsWith('duelist')) vel.x += -way.z * (n % 2 ? 9 : -9), vel.z += way.x * (n % 2 ? 9 : -9);
    out.spin = 1.6;
    return true;
  }
  if (ev.source === 'glory') {
    const how = GLORY[w.player.glory?.move ?? 'punch'];
    if (!how) return false;
    const [on, aside, up, spin] = how, c = way.x, s = way.z;
    vel.set(c * on + s * aside, up, s * on - c * aside);
    out.spin = spin;
    return true;
  }
  if (ev.action !== 'gun') return false;
  // On foot: the nearer, the harder it throws them. A bullet across the yard only knocks them over.
  const near = Math.max(0, 1 - away / 14), heavy = ev.source === 'shotgun' || ev.source === 'handcannon' ? 1.35 : 1;
  vel.copy(way).multiplyScalar((4 + near * 8) * heavy).setY((1.8 + near * 3.6) * heavy);
  out.spin = near > 0.3 ? 1 : 0;
  return true;
}
