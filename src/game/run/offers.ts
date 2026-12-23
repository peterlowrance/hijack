// What the doors promise and which cards get dealt. Everything here is a pure
// function of the run and one random stream, so a seed always deals the same.
import { powerOf } from '../core/firing';
import { cardText, Content } from '../core/registry';
import { valueAt } from '../core/triggers';
import type { Owned, PartDef, Scale, UpgradeDef, UpgradeKind } from '../core/types';
import { BOSSES, ELEMENTS, type BossId, type Element, type Tag } from '../core/vocab';
import { gunName } from '../player/guns';
import type { Rng } from '../random';
import { rulesOf } from './modes';
import { biomeOf, bossOf, isBossRoom, pickArenas, roll, stageOf } from './rooms';
import type { Career, Door, Reward, RunState } from './state';
import { open } from './unlocks';

/** One thing the player can pick, ready to print. */
export interface Card {
  id: string;
  kind: UpgradeKind | 'gun';
  name: string; text: string;
  elements: readonly Element[];
  action: UpgradeDef['action'];
  /** The level it will be once taken, and what it says now if you already have it. */
  level: number; now: string | null;
  /** Names of things you own that this feeds or is fed by. */
  worksWith: string[];
  /** Guns: the one it takes the place of, when both hands are full. */
  replaces: string | null;
}

const defOf = (u: { id: string }): UpgradeDef => Content.upgrades.get(u.id);
export const levelOf = (run: RunState, id: string): number => run.upgrades.find((u) => u.id === id)?.level ?? 0;
const mine = (run: RunState): UpgradeDef[] => run.upgrades.map(defOf);

/** Elements the build has a boon of, with how many. */
export function elementsOf(run: RunState): Map<Element, number> {
  const held = new Map<Element, number>();
  for (const d of mine(run)) if (d.kind === 'boon') for (const e of d.elements) held.set(e, (held.get(e) ?? 0) + 1);
  return held;
}

const valuesAt = (d: UpgradeDef, level: number): Owned['v'] =>
  Object.fromEntries(Object.entries(d.values).map(([k, s]) => [k, valueAt(s as Scale, level)]));

/** Another copy would change nothing: every number has reached its cap, or it has none. */
export function maxed(run: RunState, d: UpgradeDef): boolean {
  const level = levelOf(run, d.id);
  if (!level) return false;
  const now = valuesAt(d, level), next = valuesAt(d, level + 1);
  return Object.keys(now).every((k) => now[k] === next[k]);
}

/** It can do something for this build right now: no dead cards, and duos only once both elements are held. */
export function fits(run: RunState, d: UpgradeDef): boolean {
  if (maxed(run, d)) return false;
  if (d.kind === 'duo') { const held = elementsOf(run); if (!d.elements.every((e) => held.has(e))) return false; }
  return feeds(d, new Set<Tag>(mine(run).flatMap((o) => o.gives ?? [])));
}
/** Everything it needs, and at least one of the things any of which will do. */
const feeds = (d: UpgradeDef, has: ReadonlySet<Tag>): boolean =>
  (d.needs ?? []).every((t) => has.has(t)) && (!d.needsAny || d.needsAny.some((t) => has.has(t)));
const wants = (d: UpgradeDef): readonly Tag[] => [...(d.needs ?? []), ...(d.needsAny ?? [])];

function linked(a: UpgradeDef, b: UpgradeDef): boolean {
  if (a === b) return false;
  if (a.gives?.some((t) => wants(b).includes(t)) || b.gives?.some((t) => wants(a).includes(t))) return true;
  // A duo belongs with both of the elements it joins.
  return (a.kind === 'duo' || b.kind === 'duo') && (a.kind === 'boon' || b.kind === 'boon') && a.elements.some((e) => b.elements.includes(e));
}

/**
 * How likely a card is. Cards that use what the build already does come up about
 * twice as often, and so do ones that would open a passive or a duo next time.
 */
function appeal(run: RunState, career: Career): (d: UpgradeDef) => number {
  const owned = mine(run), held = elementsOf(run), has = new Set<Tag>(owned.flatMap((o) => o.gives ?? []));
  const waiting = open(Content.upgrades.all, career).filter((d) => wants(d).length && !fits(run, d) && !maxed(run, d));
  return (d) => {
    let w = d.weight ?? 1;
    if (levelOf(run, d.id)) w *= 0.7;
    if (owned.some((o) => linked(o, d))) w *= 2;
    const opens = waiting.filter((x) => feeds(x, new Set([...has, ...(d.gives ?? [])])) && x.elements.every((e) => held.has(e) || d.elements.includes(e)));
    if (opens.length && !levelOf(run, d.id)) w *= 1.5;
    return w;
  };
}

function toCard(run: RunState, d: UpgradeDef): Card {
  const level = levelOf(run, d.id);
  return {
    id: d.id, kind: d.kind, name: d.name, elements: d.elements, action: d.action, level: level + 1, replaces: null,
    text: cardText(d, valuesAt(d, level + 1)), now: level ? cardText(d, valuesAt(d, level)) : null,
    worksWith: mine(run).filter((o) => linked(o, d)).map((o) => o.name),
  };
}
/** Guns come out better the further into the run you find them: one mark for every place. */
export const markOf = (run: RunState): number => stageOf(run.room) + 1;
const gunCard = (run: RunState, id: string): Card => {
  const { text } = Content.weapons.get(id), mark = markOf(run), old = run.guns.find((g) => g.id === id) ?? (run.guns.length > 1 ? run.guns[run.hand] : null);
  return {
    id, kind: 'gun', name: gunName({ id, mark }), text: mark > 1 ? `${text} Hits ${Math.round((powerOf(mark) - 1) * 100)}% harder than a first one.` : text,
    elements: [], action: null, level: mark, now: null, worksWith: [], replaces: old ? gunName(old) : null,
  };
};
/** Guns that would be news to you: ones you do not carry, and better ones of those you do. */
const newGuns = (run: RunState, career: Career, mark = markOf(run)): string[] =>
  open(Content.weapons.all, career).map((g) => g.id).filter((id) => !run.guns.some((g) => g.id === id && g.mark >= mark));

export const CARDS = 3;
const pool = (run: RunState, career: Career, kind: UpgradeKind): UpgradeDef[] =>
  open(Content.upgrades.all, career).filter((d) => d.kind === kind && fits(run, d));

/**
 * The cards for a reward. A boon door deals its own element, and gives up one
 * place to a duo you have earned, or now and then to a passive that fits.
 */
export function deal(run: RunState, career: Career, reward: Reward, rng: Rng, shown: readonly string[] = []): Card[] {
  const like = appeal(run, career);
  // After a reroll, what was just turned down comes back only if there is nothing else.
  const weight = (d: UpgradeDef): number => like(d) * (shown.includes(d.id) ? 0.01 : 1);
  if (reward.kind === 'boon') {
    const cards = rng.sample(pool(run, career, 'boon').filter((d) => d.elements[0] === reward.element), CARDS, weight);
    const duos = pool(run, career, 'duo').filter((d) => d.elements.includes(reward.element) && !levelOf(run, d.id));
    const glue = pool(run, career, 'glue').filter((d) => !levelOf(run, d.id) && wants(d).length);
    const lucky = rng.next();
    const extra = duos.length && lucky < 0.75 ? rng.sample(duos, 1, weight)[0] : glue.length && lucky > 0.65 ? rng.sample(glue, 1, weight)[0] : null;
    if (extra) cards.splice(Math.min(CARDS - 1, cards.length), 1, extra);
    return cards.map((d) => toCard(run, d));
  }
  if (reward.kind === 'glue') return rng.sample([...pool(run, career, 'glue'), ...pool(run, career, 'duo')], CARDS, weight).map((d) => toCard(run, d));
  if (reward.kind === 'gun') {
    return rng.sample(newGuns(run, career), CARDS, (id) => (shown.includes(id) ? 0.01 : 1)).map((id) => gunCard(run, id));
  }
  if (reward.kind === 'gamble') return [toCard(run, Content.upgrades.get(reward.id))];
  if (reward.kind === 'part') return reward.parts.map((id) => toCard(run, Content.upgrades.get(id)));
  return [];
}

/** Add an upgrade to the run, or level up the one you have. Returns its new level. */
export function take(run: RunState, id: string): number {
  const had = run.upgrades.find((u) => u.id === id);
  if (had) return ++had.level;
  run.upgrades.push({ id, level: 1 });
  return 1;
}
/** Whether a reward would actually give this run something. */
const pays = (run: RunState, career: Career, r: Reward): boolean => {
  if (r.kind === 'boon') return pool(run, career, 'boon').some((d) => d.elements[0] === r.element);
  if (r.kind === 'glue') return pool(run, career, 'glue').length > 1;
  if (r.kind === 'gun') return newGuns(run, career, stageOf(run.room + 1) + 1).length > 0;
  return true;
};

/** The doors out of this room. Two or three different promises, always at least one of them a boon; one door where a boss waits or a biome ends. */
export function dealDoors(run: RunState, career: Career): Door[] {
  const room = run.room + 1, rng = roll(run, `doors.${room}`);
  if (isBossRoom(room)) {
    const boss = bossOf(run, room);
    return [{ reward: { kind: 'part', boss, parts: run.bossParts[boss] }, elite: false, arena: pickArenas(run, room, 1, rng)[0] }];
  }
  const held = elementsOf(run), hurt = 1 - run.hp / run.maxHp;
  // Leans towards elements you have started, so builds come together, but never closes the others off.
  const boons = rng.sample(ELEMENTS, ELEMENTS.length, (e) => 1 + Math.min(2, held.get(e) ?? 0) * 0.7)
    .map((element): Reward => ({ kind: 'boon', element })).filter((r) => pays(run, career, r));
  if (isBossRoom(run.room)) return [{ reward: boons[0] ?? { kind: 'heal' }, elite: false, arena: pickArenas(run, room, 1, rng)[0] }];

  const gambles = open(Content.upgrades.all, career).filter((d) => d.kind === 'gamble' && !levelOf(run, d.id) && fits(run, d));
  const needsGun = run.guns.length < 2 && pays(run, career, { kind: 'gun' });
  const others: { r: Reward; w: number }[] = [
    ...boons.slice(1, 3).map((r, i) => ({ r, w: i ? 3 : 5 })),
    { r: { kind: 'glue' }, w: 2.5 },
    // Likelier while both of yours are from an earlier place.
    { r: { kind: 'gun' }, w: run.guns.every((g) => g.mark <= stageOf(room)) ? 2.4 : 1 },
    { r: { kind: 'heal' }, w: hurt < 0.15 ? 0 : 1 + hurt * 7 },
    ...(gambles.length && room > 1 ? [{ r: { kind: 'gamble', id: rng.sample(gambles, 1, (d) => d.weight ?? 1)[0].id } as Reward, w: 1.6 }] : []),
  ];
  const rewards: Reward[] = boons.slice(0, 1);
  // The second weapon is always on offer until you have one, so nobody goes far without it.
  if (needsGun) rewards.push({ kind: 'gun' });
  // Limping: healing is always one of the choices.
  const limping = hurt > 0.55;
  if (limping) rewards.push({ kind: 'heal' });
  const want = rng.next() < 0.65 ? 3 : Math.max(2, rewards.length);
  const rest = others.filter((o) => !rewards.some((r) => r.kind === o.r.kind && r.kind !== 'boon') && pays(run, career, o.r));
  rewards.push(...rng.sample(rest, want - rewards.length, (o) => o.w).map((o) => o.r));
  if (!rewards.length) rewards.push({ kind: 'heal' });

  // A gamble is a dare by itself; the elite waits behind one of the others.
  const calm = rewards.flatMap((r, i) => (r.kind === 'gamble' ? [] : [i]));
  const elite = room >= 2 && rng.next() < 0.45 ? rng.pick(calm) : -1;
  const arenas = pickArenas(run, room, rewards.length, rng);
  return rng.sample(rewards.map((reward, i): Door => ({ reward, elite: i === elite, arena: arenas[i] })), rewards.length);
}

/** Which parts every boss will carry this run. Never all from one slot, so tearing one off is a real choice. */
export function rollParts(run: Pick<RunState, 'seed' | 'mode'>, career: Career): Record<BossId, string[]> {
  const rng = roll(run, 'parts'), all = open(Content.parts.all, career), extra = rulesOf(run.mode).extraParts;
  const forBoss = (boss: BossId): string[] => {
    const own = all.filter((p) => p.boss === boss), n = (Content.bosses.has(boss) ? Content.bosses.get(boss).parts : 3) + extra;
    const got: PartDef[] = rng.sample(own, n, (p) => p.weight ?? 1);
    if (got.length > 1 && got.every((p) => p.slot === got[0].slot)) {
      const other = rng.pick(own.filter((p) => p.slot !== got[0].slot));
      if (other) got[got.length - 1] = other;
    }
    return got.map((p) => p.id);
  };
  return Object.fromEntries(BOSSES.map((b) => [b, forBoss(b)])) as Record<BossId, string[]>;
}

/** Door text for someone who has never played: what is behind it and what it pays. */
export function doorText(run: RunState, door: Door): { title: string; text: string } {
  const r = door.reward, elite = door.elite ? ' An elite titan guards it: its hatch has a password. Beating it also pays a passive upgrade.' : '';
  const names: Record<Element, string> = { shock: 'Shock', fire: 'Fire', frost: 'Frost', magnet: 'Magnet', overdrive: 'Overdrive' };
  const jobs: Record<Element, string> = {
    shock: 'damage that jumps from enemy to enemy', fire: 'flames that keep burning', frost: 'freezing enemies solid',
    magnet: 'dragging enemies together', overdrive: 'making you faster',
  };
  if (r.kind === 'boon') return { title: `${names[r.element]} upgrade`, text: `Win the fight, then pick one of three upgrades about ${jobs[r.element]}.${elite}` };
  if (r.kind === 'glue') return { title: 'Passive upgrade', text: `Win the fight, then pick one of three upgrades that help the ones you have work together.${elite}` };
  if (r.kind === 'gun') {
    const mark = stageOf(run.room + 1) + 1;
    return { title: mark > 1 ? `New weapon, Mk ${mark}` : 'New weapon', text: `Win the fight, then pick one of three guns${run.guns.length > 1 ? ' to replace the one in your hand' : ' to carry as your second'}.${mark > 1 ? ` They hit ${Math.round((powerOf(mark) - 1) * 100)}% harder than your first.` : ''}${elite}` };
  }
  if (r.kind === 'heal') return { title: 'Healing', text: `Win the fight, then get back ${healing(run)} health.${elite}` };
  if (r.kind === 'gamble') {
    const card = toCard(run, Content.upgrades.get(r.id));
    return { title: `Gamble: ${card.name}`, text: `${card.text} It starts the moment you walk through, and lasts the whole run.` };
  }
  const boss = Content.bosses.has(r.boss) ? Content.bosses.get(r.boss).name : biomeOf(run, run.room + 1);
  if (r.boss === 'colossus') return { title: `Last boss: ${boss}`, text: 'Destroy it to win the run. The part you tear off it comes with you into the next one.' };
  return { title: `Boss: ${boss}`, text: `Kill it, then tear off one of its parts to keep: ${r.parts.map((id) => Content.upgrades.get(id).name).join(', ')}.` };
}

/** Heading for a set of cards. */
export function offerText(run: RunState, r: Reward): string {
  if (r.kind === 'part') return 'Take one piece of it. It will be bolted on at the start of your next run.';
  if (r.kind === 'gun') return run.guns.length > 1 ? 'Pick a gun to replace the one in your hand.' : 'Pick a second gun. Press 1 or 2 to switch.';
  return r.kind === 'glue' ? 'Pick a passive upgrade.' : 'Pick an upgrade.';
}

/** What a healing door gives back. */
export const healing = (run: RunState): number => Math.round(run.maxHp * 0.5 * rulesOf(run.mode).healing);
