import { Content } from '../core/registry';
import { own } from '../core/triggers';
import { glue, per } from '../core/define';
import type { Actor, UpgradeDef } from '../core/types';
import type { Vec } from '../core/vec';
import { spawn, type World } from '../core/world';
import { newMind } from './rig';

/** An elite's hull against an ordinary titan's. */
const ELITE_HULL = 1.4;

/** An enemy titan ready to fight. Check `hasRoom(w, 'titan')` first. `hull` multiplies its hull; `elite` is the special bolted to it. */
export function spawnTitan(w: World, id: string, at: Vec, o: { yaw?: number; hull?: number; elite?: UpgradeDef } = {}): Actor {
  const def = Content.titans.get(id);
  const t = spawn(w, {
    kind: 'titan', def: id, team: 'enemy', at, yaw: o.yaw, volumes: def.volumes,
    hp: Math.round(def.hp * (o.hull ?? 1) * (o.elite ? ELITE_HULL : 1)), fitted: o.elite ? [own(o.elite)] : [],
  });
  crew(t);
  return t;
}

/**
 * Titan weapons are built to tear titans apart, so in enemy hands they are held
 * back against the one you stole, or it would last seconds. Worn like an upgrade
 * by the enemy pilot, so it is gone the moment you take the seat. What a weapon
 * does to someone on foot is written in its own file.
 */
const HELD_BACK: UpgradeDef = Object.assign(glue({
  name: 'Enemy pilot', text: 'Does {titan%} of what the weapon can do to a titan.',
  values: { titan: per(0.5) },
  change: { hit(c, hit) { if (hit.action === 'titan' && hit.target.size === 'titan') hit.mul *= c.v.titan; } },
}), { id: 'enemy-pilot' });

/** Put a pilot in it. In an arena every enemy titan gets one by itself; a bare `spawn` in an empty test world is a dummy. */
export function crew(t: Actor): void {
  if (t.titan.mind) return;
  t.titan.mind = newMind();
  t.holder.owned.push(own(HELD_BACK));
}

/** It carries a special, which stays with it when it is stolen. */
export const isElite = (t: Actor): boolean => t.fitted.length > 0;

/** The letters that fire this titan's ult: four, or six on an elite. */
export function codeOf(t: Actor): string {
  const def = Content.titans.get(t.def);
  return isElite(t) ? def.eliteCode : def.code;
}
