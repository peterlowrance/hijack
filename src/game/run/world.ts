// Turns the plain run into a live world for one room, and copies back what the player walks out with.
import { destroy, settle } from '../core/damage';
import { magOf, newWeapon } from '../core/firing';
import { Content } from '../core/registry';
import { give, own } from '../core/triggers';
import type { ArenaLayout, Owned, UpgradeDef } from '../core/types';
import { copy, dist, vec } from '../core/vec';
import type { TitanId } from '../core/vocab';
import { createWorld, hasRoom, type World } from '../core/world';
import { addTitan } from '../director/arrivals';
import { standing } from '../director/places';
import type { Rng } from '../random';
import { boostsOf, rulesOf } from './modes';
import { roll } from './rooms';
import type { RunState } from './state';
import { stat } from '../core/stats';

/** The mode's own rule about damage, worn like an upgrade so it follows the player into every titan. Not a card. */
const MODE: UpgradeDef = {
  id: 'mode', kind: 'glue', name: 'Mode', text: 'Changes how much damage you take.', action: null, elements: [],
  values: {},
};
export const modeRule = (taken: number, onFoot: number): Owned => ({ ...own(MODE), mods: { taken: { mul: taken }, 'pilot.taken': { mul: onFoot } } });

/** What everybody starts with. */
export const HEALTH = 100;

export function buildWorld(run: RunState, arena: ArenaLayout): World {
  const w = createWorld({ seed: roll(run, `world.${run.sprint ?? run.room}`).int(2 ** 31), arena, hp: run.maxHp });
  const { player } = w;
  player.pilot.hp = run.hp;
  player.revives = run.revives;
  player.hand = run.hand;
  for (const { worn } of boostsOf(run.boosts)) if (worn) player.holder.owned.push(own(worn));
  syncBuild(w, run);
  const { taken, onFoot } = rulesOf(run.mode);
  player.holder.owned.push(modeRule(taken, onFoot));
  // Last, because upgrades make room for more in a magazine.
  player.guns = run.guns.map(({ id, mark }) => newWeapon(id, magOf(player.holder, Content.weapons.get(id)), mark));
  return w;
}

/** How far up a run begins, how fast you are falling already, and the least room above the ground that is worth it. In metres. */
const DROP = { high: 30, speed: 6, least: 6, head: 2.4 };
/** A run begins in the air: straight down on to the spot where you would have stood. Under a roof, from just below it. */
export function dropIn(w: World): void {
  const { pilot } = w.player, roof = w.solids.ray(vec(pilot.pos.x, pilot.pos.y + 0.5, pilot.pos.z), vec(0, 1, 0), DROP.high + DROP.head), high = roof ? roof.dist + 0.5 - DROP.head : DROP.high;
  if (high < DROP.least) return;
  pilot.pos.y += high;
  pilot.prev = copy(pilot.pos);
  pilot.vel = vec(0, -DROP.speed, 0);
  pilot.grounded = false;
}

/** Bring the live build up to the run's. Safe to call twice. */
export function syncBuild(w: World, run: RunState): void {
  const { holder } = w.player;
  for (const { id, level } of run.upgrades) {
    const def = Content.upgrades.get(id), have = holder.owned.find((o) => o.def === def)?.level ?? 0;
    if (level > have) give(holder, def, level - have);
  }
  // More room for health comes full.
  const most = Math.round(stat(holder, 'health.most', HEALTH)), { pilot } = w.player;
  if (most > run.maxHp) pilot.hp += most - run.maxHp;
  run.maxHp = pilot.maxHp = most;
  pilot.hp = Math.min(pilot.hp, most);
}

/** What the fight did to the run. */
export function readBack(w: World, run: RunState): void {
  run.hp = Math.max(1, w.player.pilot.hp);
  run.revives = w.player.revives;
  run.guns = w.player.guns.map(({ id, mark }) => ({ id, mark }));
  run.hand = w.player.hand;
  run.bestChain = Math.max(run.bestChain, w.player.bestChain);
}

const ELBOW_ROOM = 2.4;
/**
 * After a boss: a titan that never gets up by itself, waiting by the biome gate, so you
 * wear the part you just tore off on the way out. The boss's wreck may lie on the nearest spot, so it needs one with room to walk away.
 */
export function dropPrize(w: World, titans: readonly TitanId[], rng: Rng): void {
  // The director clears the field for as long as there is a boss to answer to. Finish that here, so what comes next is left alone.
  for (const a of [...w.actors]) if (a.alive && a.team === 'enemy' && a.kind !== 'boss') destroy(w, a, w.player.holder);
  settle(w);
  const fight = w.fight;
  fight.bossId = null;
  const gate = w.arena.doors[0]?.at ?? w.player.pilot.pos, id = rng.pick(titans), at = w.arena.spawns.titan.filter((p) => standing(w.solids, p, ELBOW_ROOM, 6)).sort((a, b) => dist(a, gate) - dist(b, gate))[0];
  if (!id || !at || !hasRoom(w, 'titan')) return;
  addTitan(w, fight, id, at, false).kneelUntil = Infinity;
}
