// Decides who says what, and mostly that nobody says anything. It listens to the
// fight and to the run, keeps what could be said for a moment, and hands out one
// line at a time. No sound and no pictures in here, so it runs in Node.
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import type { Rng } from '../game/random';
import type { News } from '../game/run/session';
import { PER_BIOME } from '../game/run/rooms';
import { LINES, type Line } from './lines';
import { LEVEL, QUIET, REPEAT, ruleOf, type Rule } from './moments';

/** A line this many seconds late is dropped: a joke about a titan that is gone is worse than silence. */
export const LATE = 1.5;
/** Seconds between the two halves of an argument. */
const REPLY = 0.25;
const LOW = 0.3, HEALTHY = 0.55, TITAN_LOW = 0.35, SWARM = 3;
/** Ticks into a room before anyone comments on it, so the player has seen it. */
const LOOKED = 30, BOSS_SEEN = 60;

interface Offer { rule: Rule; lines: readonly Line[]; at: number; order: number }

export class VoiceDirector {
  private readonly byMoment = new Map<string, Line[]>();
  private offers: Offer[] = [];
  /** The second half of an argument, waiting for the first to finish. */
  reply: Line | null = null;

  /** When each line and each group was last said. */
  private readonly said = new Map<string, number>();
  private readonly rested = new Map<string, number>();
  private last: { line: Line; rule: Rule } | null = null;
  /** The last moment anybody was talking. */
  private heardAt = -Infinity;

  // What the player has been through.
  private runs: number;
  private stolen = false;
  private everUlted = false;
  private arrival: string | null = null;
  // This room.
  private world: WorldView | null = null;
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
  private alive = true;
  /** Share of health at the end of the last frame. */
  private health = 1;

  /** `runs` is how many runs this player has already finished: only then is a new one worth a remark. */
  constructor(private readonly rng: Rng, o: { runs?: number; lines?: readonly Line[] } = {}) {
    this.runs = o.runs ?? 0;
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
    this.bossSeen = this.bossHalf = this.hurt = false;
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
        if (!this.stolen) this.offer(now, 'first-steal');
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
        // Only a close kill heals without an upgrade behind it.
        if (ev.source === null && ev.by === w.player.pilot.id && this.health < LOW && w.player.pilot.alive) {
          this.offer(now, 'close-kill-save');
          this.forget('foot-low');
        }
        break;
      case 'partRipped': this.offer(now, `rip-${ev.slot}`); break;
    }
  }

  /** Things that are true for a while rather than happening. */
  private look(w: WorldView, now: number): void {
    const { pilot } = w.player, { seat } = pilot;
    this.inTitan = seat !== null;
    if (seat && seat.id !== this.titan) this.sit(seat.id);
    this.alive = pilot.alive;

    if (seat && !this.titanLow && seat.doomAt === null && seat.hp < seat.maxHp * TITAN_LOW) {
      this.titanLow = true;
      this.offer(now, 'titan-low');
    }
    this.health = pilot.hp / pilot.maxHp;
    if (this.health > HEALTHY) this.hurt = false;
    else if (!seat && pilot.alive && !this.hurt && this.health < LOW) {
      this.hurt = true;
      this.offer(now, 'foot-low');
    }

    let climbing = 0;
    for (const a of w.actors) {
      if (!a.alive) continue;
      if (a.troop) { if (seat && a.troop.clingTo === seat.id) climbing++; continue; }
      if (a.boss && !a.boss.arrival) this.watchBoss(a.def, a.hp / a.maxHp, w.tick, now);
      else if (a.kind === 'titan' && a.fitted.length && a.team === 'enemy' && !this.met.has(a.id)) {
        this.met.add(a.id);
        this.offer(now, 'elite-titan');
      }
    }
    if (climbing >= SWARM) this.offer(now, 'climbers');

    if (this.arrival && w.tick >= LOOKED && w.tick < LOOKED + 120) {
      this.offer(now, this.arrival);
      this.arrival = null;
    }
  }
  private watchBoss(id: string, health: number, tick: number, now: number): void {
    if (!this.bossSeen && tick >= BOSS_SEEN) { this.bossSeen = true; this.offer(now, `${id}-appears`); }
    if (!this.bossHalf && health < 0.5) { this.bossHalf = true; this.offer(now, `${id}-half`); }
  }

  /** What happened to the run itself. */
  news(news: readonly News[], now: number): void {
    for (const n of news) {
      switch (n.t) {
        case 'room':
          this.arrival = n.room % PER_BIOME === 0 ? `enter-${n.biome}` : null;
          if (n.room > 0) break;
          this.stolen = false;
          if (this.runs++) this.offer(now, 'new-run');
          break;
        case 'took':
          // The line explains something new. A second copy only makes it stronger.
          if (n.kind === 'gamble') this.offer(now, 'gamble');
          else if (n.level > 1) break;
          else if (n.kind === 'boon') { const [action, element] = n.id.split('.'); this.offer(now, `mod-${element}-${action}`); }
          else if (n.kind === 'duo') this.offer(now, `duo-${n.id.replace('.', '-')}`);
          break;
        case 'wreck': this.offer(now, `${n.boss}-beaten`); break;
        case 'revived': this.offer(now, 'revive'); break;
        // Giving up from the menu gets no speech.
        case 'over': if (n.won || !this.alive) this.offer(now, n.won ? 'win' : 'death'); break;
      }
    }
  }

  /** The first of these moments that has something fresh to say. */
  private offer(now: number, ...moments: string[]): void {
    for (const moment of moments) {
      const lines = this.byMoment.get(moment), rule = ruleOf(moment);
      if (!lines || !this.ready(rule, lines, now)) continue;
      this.offers = this.offers.filter((o) => o.lines !== lines);
      this.offers.push({ rule, lines, at: now, order: this.rng.next() });
      return;
    }
  }
  private forget(moment: string): void {
    const lines = this.byMoment.get(moment);
    this.offers = this.offers.filter((o) => o.lines !== lines);
  }
  private ready(rule: Rule, lines: readonly Line[], now: number): boolean {
    return now - (this.rested.get(rule.group) ?? -Infinity) >= rule.rest && lines.some((l) => this.fresh(l, rule, now));
  }
  private fresh(line: Line, rule: Rule, now: number): boolean {
    return now - (this.said.get(line.id) ?? -Infinity) >= REPEAT[rule.level];
  }

  // ---------- speaking ----------

  /**
   * The line to say now, or null, which is the usual answer. `speaking` is whether
   * one is still being said: if a line comes back anyway, it replaces that one.
   */
  next(now: number, speaking: boolean): Line | null {
    if (speaking) this.heardAt = now;
    const quiet = now - this.heardAt, busy = speaking ? this.last?.rule.level ?? LEVEL.chat : null;
    this.offers = this.offers.filter((o) =>
      now - o.at <= LATE && this.ready(o.rule, o.lines, now) && (!o.rule.where || (o.rule.where === 'titan') === this.inTitan));
    this.offers.sort((a, b) => b.rule.level - a.rule.level || b.at - a.at || a.order - b.order);

    const best = this.offers[0], pressing = best && best.rule.level >= LEVEL.warning;
    if (this.reply && !pressing) {
      if (speaking || quiet < REPLY) return null;
      const { reply } = this;
      this.reply = null;
      if (quiet <= LATE) return this.say(reply, ruleOf(reply.moment), now);
    }
    if (!best) return null;
    if (busy !== null ? !pressing || best.rule.level <= busy : quiet < QUIET[best.rule.level]) return null;

    const duo = best.lines[0].moment.startsWith('duo-');
    const line = duo ? best.lines[0] : this.choose(best, now);
    this.offers.splice(0, 1);
    this.reply = duo ? best.lines[1] ?? null : null;
    return this.say(line, best.rule, now);
  }

  /** What was said longest ago, or never, and someone else than last time if there is a choice. */
  private choose({ lines, rule }: Offer, now: number): Line {
    const fresh = lines.filter((l) => this.fresh(l, rule, now)), when = (l: Line) => this.said.get(l.id) ?? -Infinity;
    const oldest = Math.min(...fresh.map(when)), pool = fresh.filter((l) => when(l) === oldest);
    const others = pool.filter((l) => l.speaker !== this.last?.line.speaker);
    return this.rng.pick(others.length ? others : pool);
  }
  private say(line: Line, rule: Rule, now: number): Line {
    this.said.set(line.id, now);
    this.rested.set(rule.group, now);
    this.last = { line, rule };
    this.heardAt = now;
    return line;
  }

  /** Back to the title: nothing left over. */
  clear(): void {
    this.offers = [];
    this.reply = null;
    this.arrival = null;
  }
}
