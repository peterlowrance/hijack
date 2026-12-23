// Getting enemies into the arena. Everybody comes down in a drop pod that shows
// where it lands before it does. Only drones fly in by themselves.
import { newWeapon } from '../core/firing';
import { Content } from '../core/registry';
import { ticks, TUNING } from '../core/tuning';
import type { Actor, UpgradeDef } from '../core/types';
import { copy, sub, vec, yawOf, type Vec } from '../core/vec';
import { Verbs } from '../core/verbs';
import type { EnemyId, TitanId } from '../core/vocab';
import { hasRoom, out, spawn, type World } from '../core/world';
import { enter } from '../enemies/think';
import { spawnTitan } from '../titan/spawn';
import type { Arrival, Fight, Pod } from './fight';
import { OPENING } from './opening';

export const PODS = {
  titan: { seconds: 2.4, radius: 4, damage: 40, push: 9 },
  squad: { seconds: 2, radius: 2.2, damage: 12, push: 5 },
} as const;
/** A titan lands on one knee and gets up. That is not a stun: see `canSteal`. */
const LANDING_KNEEL = 0.9;
/** Drones start this far above where they are going, in metres. */
const FLY_IN = 28;

const facingPlayer = (w: World, at: Vec): number => yawOf(sub(w.player.holder.body.pos, at));

export function addTrooper(w: World, { def: id, at }: Arrival): Actor | null {
  const def = Content.enemies.get(id);
  if (!hasRoom(w, def.kind)) return null;
  const a = spawn(w, { kind: def.kind, def: id, team: 'enemy', at, hp: def.hp, volumes: def.volumes, yaw: facingPlayer(w, at), start: def.start });
  a.troop.since = w.tick;
  if (def.weapon) a.troop.weapon = newWeapon(id, def.weapon.mag);
  return a;
}

/** The specials an elite of this kind may carry. */
export const specialsOf = (id: TitanId): UpgradeDef[] => Content.upgrades.all.filter((u) => u.kind === 'elite' && u.id.startsWith(`${id}.`));

export function addTitan(w: World, f: Fight, id: TitanId, at: Vec, elite: boolean): Actor | null {
  if (!hasRoom(w, 'titan')) return null;
  return spawnTitan(w, id, at, { yaw: facingPlayer(w, at), hull: f.spec.hull, elite: elite ? w.rng.spawn.pick(specialsOf(id)) : undefined });
}

/** Send something down from the sky. */
export function callPod(w: World, f: Fight, at: Vec, load: Pick<Pod, 'titan' | 'squad'>): void {
  const kind = load.titan ? PODS.titan : PODS.squad;
  const id = w.nextId++;
  f.pods.push({ id, at: copy(at), calledAt: w.tick, landsAt: w.tick + ticks(kind.seconds), ...load });
  out(w, { t: 'pod', id, at: copy(at), seconds: kind.seconds, radius: kind.radius, titan: !!load.titan, elite: !!load.titan?.elite });
}

/** Pods due now open. Whatever stands underneath is hurt, and cover is crushed. */
export function landPods(w: World, f: Fight): void {
  for (let i = f.pods.length - 1; i >= 0; i--) {
    const pod = f.pods[i];
    if (w.tick < pod.landsAt) continue;
    f.pods.splice(i, 1);
    let by: Actor | null = null;
    if (pod.titan) {
      by = addTitan(w, f, pod.titan.def, pod.at, pod.titan.elite);
      if (by) {
        by.kneelUntil = w.tick + ticks(LANDING_KNEEL);
        if (f.opening) by.stagger = by.maxHp * TUNING.staggerShare * OPENING.shaken;
        by.act = { id: 'drop', at: w.tick, ticks: ticks(LANDING_KNEEL) };
      }
    } else for (const who of pod.squad) {
      const a = addTrooper(w, who);
      // Inside until the doors have blown open.
      if (a) { enter(w, a, 'landed'); by = a; }
    }
    if (!by) continue;
    const kind = pod.titan ? PODS.titan : PODS.squad;
    new Verbs(w, by.holder, { cause: null, action: null, element: null, source: 'pod' }).burst(pod.at, kind.radius, kind.damage, { push: kind.push });
  }
}

/** Drones need no pod: they dive in from high above. */
export function flyIn(w: World, who: readonly Arrival[]): void {
  for (const { def, at } of who) addTrooper(w, { def, at: vec(at.x, at.y + FLY_IN, at.z) });
}

export const waiting = (f: Fight, id: EnemyId): number => {
  let n = 0;
  for (const p of f.pods) for (const a of p.squad) if (a.def === id) n++;
  return n;
};
