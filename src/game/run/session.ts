/**
 * The whole game from title to results, without a screen. The app does this:
 *
 *   const game = new Session(readSave(localStorage.hijack), (text) => { localStorage.hijack = text; });
 *   game.begin({ seed });                              // from the title
 *   for (const ev of game.step(input)) ...             // instead of stepWorld: one tick, and its events
 *   if (game.phase === 'cards') game.choose(i)         // or game.reroll()
 *   if (game.phase === 'results') show(game.results)   // then game.toTitle(), or begin() again
 *
 * `step` does nothing while a menu is up, so the frame loop may keep calling it.
 * `game.world` is a new object in every room: when it changes, rebuild the scene and
 * turn the view to `game.world.player.pilot.yaw`.
 */
import { layoutArena, layoutSprint } from '../arena/layout';
import type { SimEvent } from '../core/events';
import { Content } from '../core/registry';
import { stepWorld } from '../core/step';
import { TICK_RATE, ticks } from '../core/tuning';
import type { BiomeId, BossId, TitanId } from '../core/vocab';
import { drain, type World } from '../core/world';
import { startFight } from '../director';
import { prepareEnemies } from '../enemies';
import type { InputFrame } from '../input';
import { giveGun } from '../player';
import { startSprint } from '../sprint';
import { BOOST_SLOTS, boostsOf, MODES, rulesOf } from './modes';
import { deal, dealDoors, doorsOf, doorText, healing, rollParts, take, type Card } from './offers';
import { biomeOf, bossOf, isBossRoom, pickArenas, pickOrder, pickSprint, roll, ROOMS, roomSpec } from './rooms';
import { writeSave, type Save } from './save';
import type { Career, Door, Reward, RoomSpec, RunState } from './state';
import { newTally, Scorer, type Tally } from './tally';
import { newlyOpen, open, type Lockable } from './unlocks';
import { buildWorld, dropIn, dropPrize, HEALTH, modeRule, readBack, syncBuild } from './world';

export type Phase =
  | 'title'
  /** On the way to a boss: get to the gate. */
  | 'sprint'
  | 'fight'
  /** The fight is won and still playing out for a moment. */
  | 'won'
  /** Three cards on screen, the world stands still. */
  | 'cards'
  /** Walk through a door. */
  | 'doors'
  /** The boss is dead: once it lies still, climb the wreck and rip a part off. */
  | 'wreck'
  /** Dead on the floor. Ends in getting back up, or in results. */
  | 'down'
  | 'results';

/** What the menus, voice and music hear about the run itself. Read with `takeNews()`. */
export type News =
  | { t: 'room'; room: number; biome: BiomeId; boss: BossId | null; elite: boolean }
  /** The stretch before a boss begins. The room itself is announced when you get there. */
  | { t: 'sprint'; name: string; goal: string; biome: BiomeId; boss: BossId }
  | { t: 'cards'; reward: Reward }
  | { t: 'took'; id: string; kind: Card['kind']; level: number }
  | { t: 'healed'; amount: number }
  | { t: 'doors' } | { t: 'wreck'; boss: BossId }
  | { t: 'revived'; left: number }
  | { t: 'over'; won: boolean };

export interface Results {
  won: boolean; quit: boolean;
  seed: number; mode: number; modeName: string;
  /** Rooms cleared out of 16, and where it ended. */
  cleared: number; room: number; /** The last room you set foot in: on the run up to a boss, the one before it. */ reached: number; biome: BiomeId; order: readonly BiomeId[];
  seconds: number; bestChain: number;
  /** Name of whatever landed the last blow. Null after a win. */
  killedBy: string | null;
  tally: Tally;
  guns: RunState['guns']; upgrades: RunState['upgrades'];
  /** Opened by this run, and the harder mode it opened. */
  unlocked: Lockable[]; openedMode: string | null;
  /** The Colossus part that will be bolted on next run. */
  trophy: string | null;
}

export interface Start {
  seed: number;
  /** Leave these out to use what the save says. */
  mode?: number; gun?: string | null; boosts?: readonly string[];
  /** Begin with the gentle opening of a very first run. Leave out to go by the save. */
  opening?: boolean;
  /** Fall into the first room instead of standing in it. */
  dropIn?: boolean;
  /** Leave out the stretches before bosses. */
  noSprints?: boolean;
  /** The arena of every ordinary fight changes before its last wave. Leave out to go by the seed. */
  changes?: boolean;
  /** Start somewhere else or with something else: scenarios and tests. */
  from?: Partial<RunState>;
}

/** You go through a door by walking into it: this far to each side of its middle, and from this far in front. A titan breaks through a gate from further off. A boss may have died right on it: then from on top of its wreck. */
const DOOR = { side: 2, front: 1.1, up: 3, upWreck: 9 }, GATE_REACH = 5;
/** A boss's health, by how many places came before: whichever one you meet first has the least. Set so that it outlasts the build that meets it: a little over a minute for a bot, longer for a person. The Colossus has its hull on top. */
const BOSS_HEALTH = [15700, 21400, 25900, 14500] as const;
/** The Stormcaller is in the air and hard to reach for much of its fight, so it has less to get through and lasts as long as the others. */
const BOSS_SHARE: Partial<Record<BossId, number>> = { stormcaller: 0.75 };
/** The Distiller hits hardest. As the first boss of a run it hurts you this much less, or a beginner would seldom get past it. */
const FIRST_HURTS: Partial<Record<BossId, number>> = { distiller: 0.88 };
/** At the gate, the last step is slow enough to take in: seconds, once the place that brought you has got there as well, until the boss's door shuts behind you. */
const AT_THE_GATE = 1;
/** The first fight of a run waits this long for the player to move or shoot, and then this long before anyone attacks. */
const LOOK_ROUND = 20, HEAD_START = 1.5;
const WON_SECONDS = 1.5, LAST_BREATH = 2.2, DOWN_SECONDS = 2.5, BASE_REROLLS = 1;

export class Session {
  phase: Phase = 'title';
  run: RunState | null = null;
  world: World | null = null;
  cards: Card[] = [];
  /** doors[i] stands at world.arena.doors[i]. */
  doors: Door[] = [];
  results: Results | null = null;
  tally: Tally = newTally();

  /** Fixed for the length of a run, so what is on offer depends only on how it started. */
  private career: Career;
  private scorer: Scorer;
  private since = 0;
  /** The player has not touched anything since they landed in the first room. */
  private waiting = false;
  private opening = false;
  private falls = false;
  private sprints = true;
  private changes = false;
  /** Has been outside every door since they opened. */
  private free = false;
  /** What was going on when the player went down. */
  private before: Phase = 'fight';
  private owed: Reward[] = [];
  private dealt = 0;
  private news: News[] = [];

  constructor(readonly save: Save, private readonly store: (text: string) => void = () => {}) {
    this.career = structuredClone(save.career);
  }

  // ---------- title ----------

  /** Start a run. Remembers the choices for next time. */
  begin(o: Start): void {
    if (this.phase !== 'title' && this.phase !== 'results') this.quit();
    const { save } = this, career = this.career = structuredClone(save.career);
    const mode = Math.max(0, Math.min(o.mode ?? save.mode, save.opened));
    const boosts = boostsOf(o.boosts ?? save.boosts).filter((b) => b.when(career)).slice(0, BOOST_SLOTS);
    const guns: string[] = open(Content.weapons.all, career).map((g) => g.id), want = o.gun ?? save.gun, first = guns.includes(want) ? want : guns[0];
    Object.assign(save, { mode, boosts: boosts.map((b) => b.id), gun: first });

    const base = { seed: o.seed, mode }, rng = roll(base, 'start'), order = o.from?.order ?? pickOrder(base, career);
    const run: RunState = {
      ...base, order, sprint: null, room: 0, cleared: 0, arena: '', elite: false, hp: HEALTH, maxHp: HEALTH, guns: [{ id: first, mark: 1 }], hand: 0, upgrades: [], seenArenas: [], bestChain: 0,
      reward: { kind: 'heal' }, bossParts: rollParts(base, career), boosts: save.boosts.slice(),
      rerolls: BASE_REROLLS + boosts.reduce((n, b) => n + (b.rerolls ?? 0), 0), revives: boosts.reduce((n, b) => n + (b.revives ?? 0), 0),
    };
    if (boosts.some((b) => b.secondGun)) { const more = rng.pick(guns.filter((g) => g !== first)); if (more) run.guns.push({ id: more, mark: 1 }); }
    if (boosts.some((b) => b.passive)) { const [gift] = deal(run, career, { kind: 'glue' }, roll(run, 'gift')); if (gift) take(run, gift.id); }
    if (save.trophy) { take(run, save.trophy); save.trophy = null; }
    Object.assign(run, structuredClone(o.from ?? {}));
    // The first door is chosen for you: always an upgrade, so every build starts in the first fight.
    if (!o.from?.reward) run.reward = isBossRoom(run.room) ? { kind: 'part', boss: bossOf(run, run.room), parts: run.bossParts[bossOf(run, run.room)] } : firstReward(run, career);
    if (!run.arena) run.arena = pickArenas(run, run.room, 1, roll(run, 'first'))[0];

    this.run = run;
    this.opening = o.opening ?? !career.runs;
    this.falls = !!o.dropIn;
    this.sprints = !o.noSprints;
    this.changes = !!o.changes;
    this.results = null;
    this.tally = newTally();
    this.news = [];
    this.keep();
    this.enter();
  }

  toTitle(): void {
    if (this.phase !== 'results' && this.phase !== 'title') this.quit();
    this.phase = 'title';
    this.world = null; this.run = null; this.results = null;
  }
  /** Give up. Counts as a lost run, and what it earned is kept. */
  quit(): void {
    if (this.run && this.phase !== 'title' && this.phase !== 'results') this.finish(false, true);
  }
  /** Write the save now, for example after a settings change. */
  keep(): void { this.store(writeSave(this.save)); }

  takeNews(): News[] { return this.news.splice(0); }

  /** True while `step` moves the world. */
  get running(): boolean {
    return this.phase !== 'title' && this.phase !== 'cards' && this.phase !== 'results';
  }
  get boss(): BossId | null { return this.run && isBossRoom(this.run.room) ? bossOf(this.run, this.run.room) : null; }
  /** The biome ends here: one gate, wide enough for a titan. */
  get gate(): boolean { return this.phase === 'doors' && isBossRoom(this.run.room); }

  // ---------- playing ----------

  /** One tick, and everything that happened in it. */
  step(input: InputFrame): readonly SimEvent[] {
    if (!this.running) return [];
    const w = this.world;
    if (w.player.pilot.grounded) this.falls = false;
    if (this.waiting && !this.falls && (input.moveX || input.moveZ || input.held || input.pressed)) {
      this.waiting = false;
      w.player.pilot.safeUntil = Math.min(w.player.pilot.safeUntil, w.tick + ticks(HEAD_START));
    }
    stepWorld(w, input);
    const events = drain(w);
    this.scorer.read(w, events);

    if (this.phase !== 'down' && !w.player.pilot.alive) { this.before = this.phase; this.go('down'); }
    const waited = w.tick - this.since;
    if (this.phase === 'sprint') { const { doneAt, ride } = w.sprint; if (doneAt !== null && w.tick - Math.max(doneAt, ride?.hitsAt ?? 0) >= ticks(AT_THE_GATE)) this.arrive(); }
    else if (this.phase === 'fight') { if (w.fight.stage === 'clear') this.win(); }
    else if (this.phase === 'won') { if (waited >= ticks(this.run.cleared === ROOMS ? LAST_BREATH : WON_SECONDS)) this.pay(); }
    else if (this.phase === 'wreck') this.watchRip(events);
    else if (this.phase === 'doors') this.watchDoors();
    else if (this.phase === 'down') this.lieStill(waited);
    return events;
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.since = this.world?.tick ?? 0;
  }

  /** The stretch before the boss. Nothing is won here and nothing is owed: it only has to be got through. */
  private enterSprint(): void {
    const { run } = this, def = Content.sprints.get(run.sprint), plan = layoutSprint(def, roll(run, `plan.${run.room}`)), boss = bossOf(run, run.room);
    this.world = buildWorld(run, plan.arena);
    startSprint(this.world, def, plan, { id: boss, parts: run.bossParts[boss] });
    prepareEnemies(this.world);
    this.waiting = false;
    this.scorer = new Scorer(this.tally);
    this.scorer.meet(this.world);
    this.cards = []; this.doors = [];
    this.news.push({ t: 'sprint', name: def.name, goal: def.goal, biome: def.biome, boss });
    this.go('sprint');
  }
  /** Through the gate at the end of it. */
  private arrive(): void {
    readBack(this.world, this.run);
    this.run.sprint = null;
    this.enter();
  }

  private enter(): void {
    if (this.run.sprint) { this.enterSprint(); return; }
    const { run } = this, spec: RoomSpec = { ...roomSpec(run, this.career, this.changes), opening: this.opening && run.room === 0 };
    run.seenArenas.push(run.arena);
    const arena = layoutArena(Content.arenas.get(run.arena));
    // Only the ways out that can be taken are there at all.
    this.world = buildWorld(run, { ...arena, doors: arena.doors.slice(0, doorsOf(run.room)) });
    startFight(this.world, spec);
    prepareEnemies(this.world);
    if (spec.boss && !spec.stage) this.world.player.holder.owned.push(modeRule(FIRST_HURTS[spec.boss.id] ?? 1, 1));
    for (const a of this.world.actors) if (a.boss) a.hp = a.maxHp = BOSS_HEALTH[spec.stage] * (BOSS_SHARE[spec.boss.id] ?? 1);
    this.waiting = run.room === 0;
    if (this.waiting) this.world.player.pilot.safeUntil = ticks(LOOK_ROUND);
    if (this.waiting && this.falls) dropIn(this.world);
    this.scorer = new Scorer(this.tally);
    // Everyone who is here before the first tick, the player included.
    this.scorer.meet(this.world);
    this.cards = []; this.doors = [];
    this.news.push({ t: 'room', room: run.room, biome: biomeOf(run, run.room), boss: spec.boss?.id ?? null, elite: spec.elite });
    this.go('fight');
  }

  private win(): void {
    const { run, world: w } = this;
    run.cleared = run.room + 1;
    const { breather, healing: share } = rulesOf(run.mode);
    this.heal(Math.round(breather * share));
    this.owed = [run.reward, ...(run.elite && run.reward.kind !== 'part' ? [{ kind: 'glue' } as Reward] : [])];
    this.dealt = 0;
    if (!this.boss) { this.go('won'); return; }
    const { bossKills } = this.save.career;
    bossKills[this.boss] = (bossKills[this.boss] ?? 0) + 1;
    const parts = w.actors.find((a) => a.boss)?.boss.parts.map((p) => p.id) ?? [];
    this.news.push({ t: 'wreck', boss: this.boss });
    this.go('wreck');
    if (!parts.length) this.afterRip(null);
  }

  /** The player module does the climbing and ripping; this hears which part came off. */
  private watchRip(events: readonly SimEvent[]): void {
    for (const ev of events) if (ev.t === 'partRipped') { this.afterRip(ev.part); return; }
    // A wreck with nothing on it, so there is nothing to wait for.
    if (this.world.actors.find((a) => a.boss)?.boss.wreck?.length === 0) this.afterRip(null);
  }
  private afterRip(part: string | null): void {
    const { run, world: w } = this;
    // The last one's part is for the next run. A breath with it in your hands, and this one is over.
    if (run.room === ROOMS - 1) { this.save.trophy = part; this.owed = []; this.go('won'); return; }
    if (part) { this.news.push({ t: 'took', id: part, kind: 'part', level: take(run, part) }); syncBuild(w, run); }
    this.heal(Math.round(run.maxHp * 0.4 * rulesOf(run.mode).healing));
    dropPrize(w, roomSpec(run, this.career).titans, roll(run, `prize.${run.room}`));
    this.openDoors();
  }

  // ---------- rewards ----------

  /** Hand out what this room owes, one pick at a time, then open the doors. */
  private pay(): void {
    const { run } = this, reward = this.owed.shift();
    if (!reward) {
      if (run.room === ROOMS - 1) this.finish(true, false); else this.openDoors();
      return;
    }
    if (reward.kind === 'heal') { this.heal(healing(run)); this.pay(); return; }
    // A gamble was taken at the door. It has paid already.
    if (reward.kind === 'gamble') { this.pay(); return; }
    this.offer = reward;
    this.cards = this.fresh([]);
    if (!this.cards.length) { this.heal(healing(run)); this.pay(); return; }
    this.news.push({ t: 'cards', reward });
    this.go('cards');
  }
  /** What the cards on screen are for. */
  offer: Reward | null = null;
  private fresh(shown: readonly string[]): Card[] {
    return deal(this.run, this.career, this.offer, roll(this.run, `cards.${this.run.room}.${this.dealt++}`), shown);
  }

  choose(i: number): void {
    const card = this.cards[i], { run, world: w } = this;
    if (this.phase !== 'cards' || !card) return;
    if (card.kind === 'gun') {
      giveGun(w, card.id, card.level);
      readBack(w, run);
      this.news.push({ t: 'took', id: card.id, kind: 'gun', level: card.level });
    } else {
      this.news.push({ t: 'took', id: card.id, kind: card.kind, level: take(run, card.id) });
      const { boonsTaken } = this.save.career;
      if (card.kind === 'boon') for (const e of card.elements) boonsTaken[e] = (boonsTaken[e] ?? 0) + 1;
      syncBuild(w, run);
    }
    this.cards = [];
    this.pay();
  }
  /** Deal three others. False when there are none left to spend. */
  reroll(): boolean {
    if (this.phase !== 'cards' || this.run.rerolls <= 0) return false;
    this.run.rerolls--;
    this.cards = this.fresh(this.cards.map((c) => c.id));
    return true;
  }

  private heal(amount: number): void {
    const { pilot } = this.world.player, got = Math.min(amount, pilot.maxHp - pilot.hp);
    if (got <= 0) return;
    pilot.hp += got;
    this.news.push({ t: 'healed', amount: got });
  }

  // ---------- doors ----------

  private openDoors(): void {
    readBack(this.world, this.run);
    this.doors = dealDoors(this.run, this.career);
    this.news.push({ t: 'doors' });
    this.free = false;
    this.go('doors');
  }
  doorText(i: number): { title: string; text: string } { return doorText(this.run, this.doors[i]); }

  /** The door the player is walking through right now, or -1. A titan only fits through a gate. */
  private get inDoor(): number {
    const { arena, player, actors } = this.world, body = player.holder.body, onFoot = body.kind === 'pilot';
    if (!onFoot && !this.gate) return -1;
    const up = actors.some((a) => a.boss?.wreck) ? DOOR.upWreck : DOOR.up;
    return arena.doors.findIndex(({ at, yaw }, i) => {
      if (i >= this.doors.length || Math.abs(at.y - body.pos.y) > up) return false;
      const x = body.pos.x - at.x, z = body.pos.z - at.z, s = Math.sin(yaw), c = Math.cos(yaw);
      return onFoot ? Math.abs(x * c - z * s) < DOOR.side && Math.abs(x * s + z * c) < DOOR.front : Math.hypot(x, z) < GATE_REACH;
    });
  }
  /** Whoever stands in a door as it opens has not chosen it: they have to step out of it first. */
  private watchDoors(): void {
    const i = this.inDoor;
    if (i < 0) this.free = true;
    else if (this.free) this.leave(this.doors[i]);
  }
  private leave(door: Door): void {
    const { run } = this;
    readBack(this.world, run);
    run.room++;
    Object.assign(run, { arena: door.arena, reward: door.reward, elite: door.elite, sprint: this.sprints ? pickSprint(run, run.room) : null });
    if (door.reward.kind === 'gamble') this.news.push({ t: 'took', id: door.reward.id, kind: 'gamble', level: take(run, door.reward.id) });
    this.enter();
  }

  // ---------- the end ----------

  /** The player module gets you back up if there is a revive left. If it has not, this is where the run ends. */
  private lieStill(waited: number): void {
    const { run, world: w } = this, { pilot, revives } = w.player;
    if (pilot.alive) {
      run.revives = revives;
      this.news.push({ t: 'revived', left: revives });
      this.go(this.before);
    } else if (waited >= ticks(DOWN_SECONDS) && !revives) this.finish(false, false);
  }

  private finish(won: boolean, quit: boolean): void {
    const { run, save, tally, world: w } = this, { career } = save, before = structuredClone(this.career);
    // With the last boss dead the run is won, whatever happens on its wreck.
    if (run.cleared === ROOMS) { won = true; quit = false; }
    if (w) run.bestChain = Math.max(run.bestChain, w.player.bestChain);
    career.runs++;
    if (won) career.wins++;
    career.kills += tally.kills;
    career.bestChain = Math.max(career.bestChain, run.bestChain);
    // On the run up to a boss you have not reached it yet.
    const got = run.sprint ? run.room - 1 : run.room;
    career.deepest = Math.max(career.deepest, got);
    for (const [id, n] of Object.entries(tally.stolen) as [TitanId, number][]) career.stolen[id] = (career.stolen[id] ?? 0) + n;
    const opens = won && run.mode === save.opened && save.opened < MODES.length - 1;
    if (opens) save.mode = ++save.opened;
    this.results = {
      won, quit, seed: run.seed, mode: run.mode, modeName: MODES[run.mode].name,
      cleared: run.cleared, room: run.room, reached: got, biome: biomeOf(run, run.room), order: run.order, seconds: tally.ticks / TICK_RATE, bestChain: run.bestChain,
      killedBy: won || quit ? null : nameOf(tally.lastHurtBy), tally, guns: run.guns, upgrades: run.upgrades,
      unlocked: newlyOpen(before, career), openedMode: opens ? MODES[save.opened].name : null, trophy: won ? save.trophy : null,
    };
    this.news.push({ t: 'over', won });
    this.go('results');
    this.keep();
  }
}

function firstReward(run: RunState, career: Career): Reward {
  const [door] = dealDoors({ ...run, room: run.room - 1, guns: [{ id: '', mark: 1 }, { id: '', mark: 1 }], hp: run.maxHp }, career).filter((d) => d.reward.kind === 'boon');
  return door?.reward ?? { kind: 'heal' };
}

function nameOf(id: string | null): string | null {
  if (id === 'arena') return 'Acid';
  for (const shelf of [Content.enemies, Content.titans, Content.bosses]) if (shelf.has(id)) return shelf.get(id).name;
  return null;
}
