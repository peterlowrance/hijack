// Decides who says what, and mostly that nobody says anything. It listens to the
// fight and to the run, keeps what could be said for a moment, and hands out one
// line at a time. In quiet places it lets them talk for longer: the next chapter
// of the story, or something one of them wants to tell you. No sound and no
// pictures in here, so it runs in Node.
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import type { BiomeId, BossId } from '../game/core/vocab';
import { harpoonedBy } from '../game/enemies/cable';
import type { Rng } from '../game/random';
import type { News, Results } from '../game/run/session';
import { PER_BIOME, ROOMS } from '../game/run/rooms';
import { newCareer, type Career } from '../game/run/state';
import { LINES, type Line } from './lines';
import { beaten, lastOf, lookBack, newMemory, note, remember, timesOf, type Memory } from './memory';
import { LEVEL, QUIET, REPEAT, ruleOf, TALKING, type Rule } from './moments';
import { linesOf } from './spoken';
import { TALKS, type Talk } from './talks';

/** A line this many seconds late is dropped: a joke about a titan that is gone is worse than silence. */
export const LATE = 1.5;
/** Seconds between two people who answer each other, and of silence before a talk begins. */
const REPLY = 0.25, BREATH = 1.2;
/** Private stories in one run. */
const STORIES = 2;
const LOW = 0.3, HEALTHY = 0.55, TITAN_LOW = 0.35, SWARM = 3;
/** Ticks into a room before anyone comments on it, so the player has seen it. */
const LOOKED = 30, BOSS_SEEN = 60;

interface Offer { rule: Rule; lines: readonly Line[]; at: number; order: number }

const isDuo = (l: Line): boolean => l.moment.startsWith('duo-');

/** Who they are talking to. `career` and `memory` belong to the save and are read as they are now. */
export interface Player {
  career?: Pick<Career, 'runs' | 'wins' | 'deepest' | 'bossKills'>;
  memory?: Memory;
  /** The memory has changed in a way that should outlive this page. */
  keep?: () => void;
  /** Other words than the real ones, for tests. */
  lines?: readonly Line[]; talks?: readonly Talk[];
}

export class VoiceDirector {
  private readonly byMoment = new Map<string, Line[]>();
  private offers: Offer[] = [];
  /** What follows the line being said: the answer in an argument, the rest of a talk. */
  private queue: readonly Line[] = [];
  /** The line being said has to stop, though nothing takes its place. Holds until `next` is called again. */
  cut = false;

  private readonly career: Player['career'];
  readonly memory: Memory;
  private readonly keep: () => void;
  private readonly talks: readonly Talk[];
  /** Where they may talk for longer, since when, and whether they have begun one here. */
  private place: Talk['when'] | null = null;
  private since = 0;
  private talked = false;
  /** They are in the middle of a talk; and nobody may be, here. */
  private telling = false; private hushed = false;
  /** The talk of this run that has not been heard to the end, and which of its lines is next. */
  private tale: { talk: Talk; at: number } | null = null;
  /** Chapters begun in this run, one for each kind of place, and private stories. */
  private readonly begun = new Set<Talk['when']>();
  private stories = 0;

  /** When each line and each group was last said. */
  private readonly said = new Map<string, number>();
  private readonly rested = new Map<string, number>();
  private last: { line: Line; rule: Rule } | null = null;
  /** The last moment anybody was talking. */
  private heardAt = -Infinity;

  // What the player has been through.
  /** Before this run: how many, and the furthest room. */
  private runs: number; private deepest: number;
  private stolen = false;
  private everUlted = false;
  private arrival: string[] = [];
  private biome: BiomeId | null = null;
  private boss: BossId | null = null;
  // This room.
  private world: WorldView | null = null;
  /** The one the last run ended in. It may still be on the screen when the next begins. */
  private over: WorldView | null = null;
  private jets = false;
  private readonly met = new Set<number>();
  private bossSeen = false;
  private bossHalf = false;
  // The titan the player is in, or was in until this moment.
  private titan: number | null = null;
  private inTitan = false;
  private doomed = false;
  private coded = false;
  private titanLow = false;
  private hurt = false;
  private harpooned = false;
  private alive = true;
  /** Share of health at the end of the last frame. */
  private health = 1;

  constructor(private readonly rng: Rng, o: Player = {}) {
    this.career = o.career ?? newCareer();
    this.memory = o.memory ?? newMemory();
    this.keep = o.keep ?? (() => {});
    this.talks = o.talks ?? TALKS;
    this.runs = this.career.runs;
    this.deepest = this.career.deepest;
    for (const line of o.lines ?? LINES) {
      const list = this.byMoment.get(line.moment);
      if (list) list.push(line);
      else this.byMoment.set(line.moment, [line]);
    }
  }

  // ---------- listening ----------

  /** Once per drawn frame, with everything that happened since the last one. `now` is in seconds and stops while paused. */
  hear(events: readonly SimEvent[], w: WorldView, now: number): void {
    if (w !== this.world) this.newRoom(w);
    for (const ev of events) this.event(ev, w, now);
    this.look(w, now);
  }

  private newRoom(w: WorldView): void {
    this.world = w;
    this.met.clear();
    this.bossSeen = this.bossHalf = this.hurt = this.jets = this.harpooned = false;
    this.sit(w.player.pilot.seat?.id ?? null);
  }
  private sit(titan: number | null): void {
    this.titan = titan;
    this.doomed = this.coded = this.titanLow = false;
    if (titan !== null) this.met.add(titan);
  }

  private event(ev: SimEvent, w: WorldView, now: number): void {
    switch (ev.t) {
      case 'stolen':
        this.sit(ev.titan);
        if (w.actors.some((a) => a.id === ev.titan && a.fitted.some(({ def }) => def.kind === 'elite'))) this.offer(now, 'password-open');
        else if (!this.stolen) this.offer(now, 'first-steal');
        else if (ev.chain === 2) this.offer(now, 'steal-second', `steal-${ev.def}`, 'steal');
        else if (ev.chain > 2) this.offer(now, 'steal-chain', `steal-${ev.def}`, 'steal');
        else this.offer(now, `steal-${ev.def}`, 'steal');
        this.stolen = true;
        break;
      case 'doomed':
        if (ev.titan !== this.titan) break;
        this.doomed = true;
        if (!this.coded) this.offer(now, 'titan-doomed');
        break;
      case 'code':
        if (ev.result !== 'done') break;
        this.coded = true;
        this.forget('titan-doomed');
        break;
      case 'ult':
        if (ev.titan !== this.titan || ev.strike) break;
        this.offer(now, this.everUlted ? 'ult' : 'ult-first');
        this.everUlted = true;
        break;
      case 'password': if (ev.stage === 'late') this.offer(now, 'password-late'); break;
      case 'eject': this.offer(now, 'eject'); break;
      case 'mode':
        // Out of a dying titan without having asked for it.
        if (ev.from === 'titan' && ev.to === 'foot' && this.doomed && !this.coded) this.offer(now, 'thrown-out');
        break;
      case 'warn': {
        const def = w.actors.find((a) => a.id === ev.who)?.def;
        if (def === 'sniper') this.offer(now, 'sniper-aim');
        if (def === 'rocket') this.offer(now, 'rocket-troopers');
        break;
      }
      case 'heal':
        if (ev.source === 'glory' && ev.by === w.player.pilot.id && this.health < LOW && w.player.pilot.alive) {
          this.offer(now, 'close-kill-save');
          this.forget('foot-low');
        }
        break;
      case 'partRipped': this.offer(now, `rip-${ev.slot}`); break;
      case 'jet':
        if (ev.stage !== 'up' || this.jets) break;
        this.jets = true;
        this.offer(now, 'jetpack');
        break;
      case 'cameo': if (ev.stage === 'enters') this.offer(now, `sprint-boss-${w.sprint.boss}`); break;
      case 'change': if (ev.stage === 'warn') this.offer(now, `change-${w.arena.id}`); break;
      case 'fell': this.offer(now, 'sprint-fell'); break;
      case 'sprintDone': this.offer(now, `sprint-end-${this.biome}`); break;
    }
  }

  /** Things that are true for a while rather than happening. */
  private look(w: WorldView, now: number): void {
    const { pilot } = w.player, { seat } = pilot;
    this.inTitan = seat !== null;
    if (seat && seat.id !== this.titan) this.sit(seat.id);
    this.alive = pilot.alive;

    const harpooned = seat !== null && harpoonedBy(w, seat.id) !== null;
    if (harpooned && !this.harpooned) this.offer(now, 'harpooned');
    this.harpooned = harpooned;
    if (seat && !this.titanLow && seat.doomAt === null && seat.hp < seat.maxHp * TITAN_LOW) {
      this.titanLow = true;
      this.offer(now, 'titan-low');
    }
    this.health = pilot.hp / pilot.maxHp;
    if (this.health > HEALTHY) this.hurt = false;
    // On the run up to a boss there may be nobody left to kill for it.
    else if (!seat && !w.sprint && pilot.alive && !this.hurt && this.health < LOW) {
      this.hurt = true;
      this.offer(now, 'foot-low');
    }

    let climbing = 0;
    for (const a of w.actors) {
      if (!a.alive) continue;
      if (a.troop) { if (seat && a.troop.clingTo === seat.id) climbing++; continue; }
      // On the run up to a boss it only shows itself: what the crew says about it is for the fight.
      if (a.boss) { if (!w.sprint && !a.boss.arrival) this.watchBoss(a.def, a.hp / a.maxHp, w.tick, now); }
      else if (a.kind === 'titan' && a.fitted.length && a.team === 'enemy' && !this.met.has(a.id)) {
        this.met.add(a.id);
        // The first one ever has to be explained.
        this.offer(now, 'elite-first', 'elite-titan');
      }
    }
    if (climbing >= SWARM) this.offer(now, 'climbers');

    if (this.arrival.length && w.tick >= LOOKED && w.tick < LOOKED + 120) {
      this.offer(now, ...this.arrival);
      this.arrival = [];
    }
  }
  private watchBoss(id: string, health: number, tick: number, now: number): void {
    if (!this.bossSeen && tick >= BOSS_SEEN) {
      this.bossSeen = true;
      const before = this.memory.lost.includes(id as BossId) ? [`again-${id}-lost`] : this.career.bossKills[id as BossId] ? [`again-${id}-won`] : [];
      this.offer(now, ...before, `${id}-appears`);
    }
    if (!this.bossHalf && health < 0.5) { this.bossHalf = true; this.offer(now, `${id}-half`); }
  }

  /** What happened to the run itself. Pass its results along once it is over. */
  news(news: readonly News[], now: number, results: Results | null = null): void {
    for (const n of news) {
      switch (n.t) {
        case 'room': {
          const { last } = this.memory;
          this.biome = n.biome; this.boss = n.boss;
          this.goTo(n.room ? null : 'start', now, n.boss !== null);
          this.arrival = n.room % PER_BIOME ? [] : [...(last?.end === 'dead' && last.biome === n.biome ? [`again-${n.biome}`] : []), `enter-${n.biome}`];
          if (!n.room) this.newRun(now);
          this.keep();
          break;
        }
        case 'sprint':
          this.biome = n.biome; this.boss = null;
          this.goTo(null, now, true);
          this.arrival = [`sprint-start-${n.biome}`];
          break;
        case 'doors': this.goTo('doors', now); break;
        // The last boss leaves no wreck to climb, only its parts on the table.
        case 'cards': if (n.reward.kind === 'part') this.offer(now, `${n.reward.boss}-beaten`); break;
        case 'took':
          // The line explains something new. A second copy only makes it stronger.
          if (n.kind === 'gamble') this.offer(now, 'gamble');
          else if (n.level > 1) break;
          else if (n.kind === 'boon') { const [action, element] = n.id.split('.'); this.offer(now, `mod-${element}-${action}`); }
          else if (n.kind === 'duo') this.offer(now, `duo-${n.id.replace('.', '-')}`);
          break;
        case 'wreck':
          beaten(this.memory, n.boss);
          this.offer(now, `${n.boss}-beaten`);
          break;
        case 'revived': this.offer(now, 'revive'); break;
        case 'over': {
          // Giving up from the menu gets no speech.
          const stayed = n.won || !this.alive;
          this.breakOff(false);
          this.goTo(stayed ? 'results' : null, now, !stayed);
          if (stayed) this.offer(now, n.won ? 'win' : 'death');
          this.over = this.world;
          if (results) remember(this.memory, results, this.boss, this.runs ? this.deepest : null);
          // Whoever goes straight on to the next run hears it there.
          if (stayed && this.nextChapter?.when === 'results' && this.has(this.nextChapter.needs)) this.memory.owed = this.nextChapter.id;
          this.keep();
          break;
        }
      }
    }
  }
  private newRun(now: number): void {
    this.runs = this.career.runs;
    this.deepest = this.career.deepest;
    this.stolen = false;
    this.tale = null;
    this.begun.clear();
    this.stories = 0;
    if (this.runs) this.offer(now, ...lookBack(this.memory.last, this.career.wins));
  }

  /** Of these moments, most particular first, the one whose words have been heard least. */
  private offer(now: number, ...moments: string[]): void {
    let best: Pick<Offer, 'rule' | 'lines'> | null = null, least = Infinity;
    for (const moment of moments) {
      const lines = this.byMoment.get(moment), rule = ruleOf(moment);
      if (!lines || !this.ready(rule, lines, now)) continue;
      const times = Math.min(...this.fresh(lines, rule, now).map((l) => timesOf(this.memory, l.id)));
      if (times < least) { least = times; best = { rule, lines }; }
    }
    if (!best) return;
    this.offers = this.offers.filter((o) => o.lines !== best.lines);
    this.offers.push({ ...best, at: now, order: this.rng.next() });
  }
  private forget(moment: string): void {
    const lines = this.byMoment.get(moment);
    this.offers = this.offers.filter((o) => o.lines !== lines);
  }
  private ready(rule: Rule, lines: readonly Line[], now: number): boolean {
    return now - (this.rested.get(rule.group) ?? -Infinity) >= rule.rest && this.fresh(lines, rule, now).length > 0;
  }
  /** The ones not said a moment ago. Of a duo only those that begin an argument: every second line answers the one before it. */
  private fresh(lines: readonly Line[], rule: Rule, now: number): Line[] {
    return lines.filter((l, i) => (i % 2 === 0 || !isDuo(l)) && now - (this.said.get(l.id) ?? -Infinity) >= REPEAT[rule.level]);
  }

  // ---------- talking for longer ----------

  /** Where a talk may begin from here on. One that is under way goes on, through doors and fights, unless this place needs the air for itself: `hush`. */
  private goTo(place: Talk['when'] | null, now: number, hush = false): void {
    this.hushed = hush;
    this.place = place;
    this.since = now;
    this.talked = false;
  }

  /** Whether anybody may go on with a talk. A fight is no reason to stop, only the end of a very first lesson is: from the grapple on there is something to learn. */
  private get free(): boolean {
    const step = this.world?.fight?.opening?.step;
    return !this.hushed && (this.place !== 'start' || this.world !== this.over) && (!step || step === 'move' || step === 'shoot');
  }

  private beginTalk(now: number, quiet: number): Line | null {
    if (!this.free || quiet < BREATH || now - this.since < BREATH || (!this.tale && (this.talked || this.place === null))) return null;
    if (!this.tale) {
      const talk = this.nextTalk();
      if (!talk) return null;
      this.tale = { talk, at: 0 };
      if (talk.kind === 'chapter') this.begun.add(this.turnOf(talk)); else this.stories++;
    }
    this.talked = this.telling = true;
    this.queue = linesOf(this.tale.talk).slice(this.tale.at);
    return this.goOn(now);
  }
  /** The next line of whatever is in the queue. */
  private goOn(now: number): Line {
    const [line, ...rest] = this.queue, { tale } = this;
    this.queue = rest;
    if (!this.telling) return this.say(line, ruleOf(line.moment), now);
    tale.at = tale.talk.lines.length - 1 - rest.length;
    if (!rest.length) {
      this.memory.told.push(tale.talk.id);
      if (this.memory.owed === tale.talk.id) this.memory.owed = null;
      this.tale = null;
      this.keep();
    }
    return this.say(line, TALKING, now);
  }
  /** Stops a talk. Later in this run it goes on with the line that was not finished; the next run starts it again. */
  private breakOff(speaking: boolean): void {
    if (this.telling && this.tale && !speaking) this.tale.at++;
    this.telling = false;
    this.queue = [];
  }

  /** The next chapter if it may be told here, or else a story from whoever has told the fewest. */
  private nextTalk(): Talk | null {
    const { memory: { told } } = this, next = this.nextChapter;
    if (next && this.fits(next) && !this.begun.has(this.turnOf(next))) return next;
    if (this.stories >= STORIES) return null;
    const stories = this.talks.filter((t) => t.kind === 'private'), whose = [...new Set(stories.map((t) => t.of))];
    const due = whose.map((who) => {
      const own = stories.filter((t) => t.of === who), at = own.findIndex((t) => !told.includes(t.id));
      return { talk: own[at], at };
    }).filter(({ talk }) => talk && this.fits(talk));
    const least = Math.min(...due.map((d) => d.at)), pool = due.filter((d) => d.at === least);
    return pool.length ? this.rng.pick(pool).talk : null;
  }
  /** Strictly in order: one that has to wait holds back all the later ones. */
  private get nextChapter(): Talk | null {
    return this.talks.find((t) => t.kind === 'chapter' && !this.memory.told.includes(t.id)) ?? null;
  }
  /** Most players run off at once, so what was meant for the start is made up for at the doors, and what they did not stay for after the last run, in this one. */
  private fits(t: Talk): boolean {
    return this.has(t.needs) && (t.when === this.place || t.id === this.memory.owed || (t.when === 'start' && this.place === 'doors'));
  }
  private turnOf(t: Talk): Talk['when'] { return t.when === this.place ? t.when : 'start'; }
  private has(needs: Talk['needs']): boolean {
    const { career } = this;
    if (needs === 'won') return career.wins > 0;
    if (needs === 'bossBeaten') return Object.values(career.bossKills).some((n) => n > 0);
    return needs !== 'graveyard' || career.deepest >= ROOMS - PER_BIOME || this.biome === 'graveyard';
  }

  // ---------- speaking ----------

  /**
   * The line to say now, or null, which is the usual answer. `speaking` is whether
   * one is still being said: if a line comes back anyway, it replaces that one.
   * With null, look at `cut`: a boss ends a talk in the middle of a word.
   */
  next(now: number, speaking: boolean): Line | null {
    this.cut = false;
    if (speaking) this.heardAt = now;
    if (this.telling && !this.free) {
      this.breakOff(speaking);
      this.cut = speaking;
      if (speaking) return null;
    }
    if (this.telling && !speaking && !this.queue.length) this.telling = false;
    const quiet = now - this.heardAt, busy = speaking ? this.last?.rule.level ?? LEVEL.chat : null;
    this.offers = this.offers.filter((o) =>
      now - o.at <= LATE && this.ready(o.rule, o.lines, now) && (!o.rule.where || (o.rule.where === 'titan') === this.inTitan));
    this.offers.sort((a, b) => b.rule.level - a.rule.level || b.at - a.at || a.order - b.order);

    const best = this.offers[0], pressing = best && best.rule.level >= LEVEL.warning;
    if (this.queue.length && !pressing) return speaking || quiet < REPLY ? null : this.goOn(now);
    if (!best) return speaking ? null : this.beginTalk(now, quiet);
    if (busy !== null ? !pressing || best.rule.level <= busy : quiet < QUIET[best.rule.level]) return null;

    this.breakOff(speaking);
    this.offers.splice(0, 1);
    const line = this.choose(best, now), { lines } = best;
    if (isDuo(line)) this.queue = lines.slice(lines.indexOf(line) + 1, lines.indexOf(line) + 2);
    return this.say(line, best.rule, now);
  }
  /** Likely to be said next, so it can be loaded. */
  get coming(): Line | null { return this.queue[0] ?? null; }

  /** What was said least often in all those runs, then longest ago, then by someone else than last time. */
  private choose({ lines, rule }: Offer, now: number): Line {
    const least = (list: Line[], of: (m: Memory, id: string) => number): Line[] => {
      const low = Math.min(...list.map((l) => of(this.memory, l.id)));
      return list.filter((l) => of(this.memory, l.id) === low);
    };
    const pool = least(least(this.fresh(lines, rule, now), timesOf), lastOf), others = pool.filter((l) => l.speaker !== this.last?.line.speaker);
    return this.rng.pick(others.length ? others : pool);
  }
  private say(line: Line, rule: Rule, now: number): Line {
    if (rule !== TALKING) note(this.memory, line.id);
    this.said.set(line.id, now);
    this.rested.set(rule.group, now);
    this.last = { line, rule };
    this.heardAt = now;
    return line;
  }

  /** Back to the title: nothing left over. */
  clear(): void {
    this.offers = [];
    this.breakOff(false);
    this.tale = this.place = null;
    this.arrival = [];
  }
}
