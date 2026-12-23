// Decides the one thing worth telling the player right now: what is about to
// hurt them, then the key that is useful this moment, then something new about
// what they are looking at. No DOM: the HUD draws whatever `pick` returns.
// Things you have done, or been told often enough, stop being shown.
import { TUNING } from '../../game/core/tuning';
import type { Way } from '../../game/core/types';
import type { OpeningStep } from '../../game/director/opening';
import type { KeyAction } from '../settings';

/** `by`: whose attack is announced, so that the warning ends with them. */
interface Threat { keys: KeyAction[]; by?: 'titan' | 'soldier'; text(who: string): string }
/** What is hurting the player, or is just about to. Most urgent first. */
const THREATS = {
  circle: { keys: ['dash'], text: () => 'Get out of that circle! Something is about to hit it' },
  acid: { keys: [], text: () => 'Acid burns you. Get off it' },
  slam: { keys: ['dash'], by: 'titan', text: (who) => `${who} is about to slam the ground. Dash away` },
  rocket: { keys: ['dash'], by: 'soldier', text: () => 'Rocket coming at you. Dash aside' },
  engineer: { keys: ['fire'], text: () => 'An engineer is repairing that titan. Kill them first' },
  harpooned: { keys: ['fire'], text: () => 'Harpooned! You are slow. Shoot the man at the end of the cable' },
  harpooner: { keys: ['dash'], by: 'soldier', text: () => 'A harpoon is about to fly at you. Dash aside' },
  sniper: { keys: [], by: 'soldier', text: () => 'A sniper is aiming at you. Take cover' },
  drone: { keys: ['dash'], by: 'soldier', text: () => 'A drone is diving at you. Dash aside' },
  aim: { keys: ['dash'], by: 'titan', text: (who) => `${who} is about to attack. Dash sideways` },
  jetpack: { keys: ['fire'], text: () => 'Jetpack soldier! Shoot him in the air, or when he lands to rest' },
  clung: { keys: ['jump'], text: () => 'Climbers are eating your titan. Stomp to shake them off' },
  rockets: { keys: ['fire'], text: () => 'Rockets are wrecking your titan. Shoot the rocket soldiers first' },
  heavy: { keys: [], by: 'titan', text: (who) => `${who} is hitting you. Take cover` },
  shield: { keys: ['fire'], text: () => 'Shield trooper! Shoot the shield aside, or get behind it' },
  bite: { keys: ['fire'], text: () => 'Climbers are biting you. Back away and shoot them' },
  swarm: { keys: ['fire'], text: () => 'Climbers! Back away and shoot them before they bite' },
  guns: { keys: ['dash'], text: () => 'Soldiers are hitting you. Dash, and keep moving' },
} satisfies Record<string, Threat>;
export type ThreatId = keyof typeof THREATS;

/** What the HUD reader noticed about this moment. */
export interface Moment {
  place: 'foot' | 'air' | 'latched' | 'wreck' | 'titan' | 'busy';
  /** Seconds since the player got into, or out of, a titan. */
  settled: number;
  fighting: boolean;
  /** Where the first fight of a first run has got to. */
  opening: OpeningStep | null;
  /** On the run up to a boss: nobody has to be killed, so most advice would only be in the way. */
  sprint: boolean;
  /** How the next way point is reached, while the player stands about or has just fallen. `fell`: it is that. */
  way: Way | null; fell: boolean;
  /** `over`: and after so many falls that they were set down on the far side. `soon`: a move that is about to be needed. */
  over: boolean; soon: Way | null;
  /** 0..1, or null when nothing is being ripped or climbed out of. */
  holding: number | null;
  /** A titan that was still up just threw you off. */
  shrugged: boolean;
  /** Dangers right now, with the name of whoever is behind each. */
  threats: Partial<Record<ThreatId, string>>;
  /** Looking at an enemy titan that is still up, or at a stunned one. `titanAhead`: the grapple would catch a stunned titan right now. */
  titan: boolean; stunned: boolean; titanAhead: boolean;
  /** There is an enemy titan somewhere, or a stunned one. `rival`: in a titan, looking at another that is up. */
  titanAbout: boolean; stunnedAbout: boolean; rival: boolean;
  /** Somebody staggering is in front of you, close enough to grapple to. */
  dazed: boolean;
  /** A stunned titan is so near that one press climbs it: the crosshair says so. */
  steal: boolean;
  /** The stunned titan ahead or in reach is an elite, with a password. `late`: you were just too slow to type one. */
  elite: boolean; late: boolean;
  /** Your shots just bounced off a shield. */
  blocked: boolean;
  soldiers: boolean; soldiersAhead: boolean; soldiersUnderfoot: boolean;
  wall: boolean;
  /** What a changed arena does right here: water slows you, a vent is close by, or everybody weighs less. */
  underfoot: 'water' | 'vent' | 'light' | null;
  /** The new part of an arena that has changed, in two or three words, until the player has been there. */
  newPart: string | null;
  healthLow: boolean; ammoLow: boolean; twoGuns: boolean;
  /** Titans stolen without landing. `landed`: that just ended. */
  chain: number; landed: boolean;
  /** In a titan. `crew`: a face is on its screen, and stays long enough to be looked at. */
  hullLow: boolean; doomed: boolean; typing: boolean; powerReady: boolean; /** What its power does, in two or three words. */ power: string; arms: string | null; crew: boolean;
  /** A boss is alive, with parts to shoot at. */
  boss: boolean;
  /** The boss is dead and its parts are waiting. */
  parts: boolean; partInReach: string | null;
  doorsOpen: boolean;
  /** The way out is a biome gate, wide enough for a titan. */
  gate: boolean;
}

export type LessonId =
  | 'move' | 'shoot' | 'jump' | 'wallrun' | 'slide' | 'glory' | 'reload' | 'swap' | 'blocked'
  | 'hook' | 'find' | 'soften' | 'weakspot' | 'shrugged' | 'late' | 'lock' | 'prime' | 'stunned' | 'rip'
  | 'drive' | 'crew' | 'stomp' | 'power' | 'arms' | 'code' | 'type' | 'climbout'
  | 'stayup' | 'landed'
  | 'water' | 'vent' | 'light' | 'newPart'
  | 'bossparts' | 'wreck' | 'part' | 'doors' | 'gate'
  | `way.${Way}`
  | ThreatId;

export interface Lesson {
  id: LessonId;
  /** Keys to draw. Empty for plain advice. */
  keys: KeyAction[];
  hold: boolean;
  /** Said before the keys, when they need a reason first. */
  lead: string;
  text: string;
  /** Printed in magenta, because it is about ripping something off. */
  rip: boolean;
  /** Printed as a warning. */
  danger: boolean;
  /** 0..1 for a key being held, otherwise null. */
  progress: number | null;
}

/** How often each thing was done, and how often each piece of advice was read. */
type Done = Partial<Record<LessonId | `told.${LessonId}`, number>>;
interface Rule {
  id: LessonId; keys: KeyAction[]; hold?: boolean; rip?: boolean; danger?: boolean;
  text: string | ((m: Moment) => string);
  lead?: string | ((m: Moment) => string);
  /** Stops after the player has done it this many times. */
  until?: number;
  /** Stops after it has been on screen this many times: for what cannot be practised. Without either it shows whenever it applies. */
  shows?: number;
  /** Wrong the moment it no longer applies, so it does not get its time to be read. */
  strict?: boolean;
  /** What it warned of cannot happen any more. */
  gone?(m: Moment): boolean;
  /** Only makes sense there, and goes the moment you are somewhere else. */
  where?: 'foot' | 'titan' | 'latched';
  when(m: Moment, done: Done): boolean;
}

const WASD: KeyAction[] = ['forward', 'left', 'back', 'right'];
const GONE = { titan: (m: Moment) => m.stunnedAbout || !(m.titanAbout || m.boss), soldier: (m: Moment) => !m.soldiers };
const threat = (id: ThreatId): Rule => {
  const { keys, by, text }: Threat = THREATS[id];
  return { id, keys, danger: true, shows: 4, text: (m) => text(m.threats[id] ?? ''), when: (m) => m.threats[id] !== undefined, gone: by && GONE[by] };
};
const LESSER: readonly ThreatId[] = ['engineer', 'shield', 'guns'];
/** They never stagger, so there is no health to be had from them: said before anything about health. */
const CLIMBERS: readonly ThreatId[] = ['bite', 'swarm'];
const GRAVE = (Object.keys(THREATS) as ThreatId[]).filter((id) => !LESSER.includes(id) && !CLIMBERS.includes(id));

/** What to do on the run up to a boss, for whoever does not see it at once. */
const WAYS: Record<Way, Pick<Rule, 'keys' | 'text' | 'hold'>> = {
  run: { keys: [], text: 'Follow the arrow' },
  jump: { keys: ['jump'], text: 'Jump across. Press again in the air to jump further' },
  slide: { keys: ['slide'], hold: true, text: 'Slide down' },
  under: { keys: ['slide'], hold: true, text: 'Slide under it' },
  wallrun: { keys: ['jump'], text: 'Jump at the wall and keep going along it' },
  grapple: { keys: ['alt'], text: 'Grapple to the green ring. It pulls you across' },
};
const onTheWay = (how: Way): Rule => ({ id: `way.${how}`, ...WAYS[how], where: 'foot', strict: true, lead: (m) => (m.over ? 'You fell, so we put you across.' : m.fell ? 'You fell!' : ''),
  when: (m, done) => m.way === how || (m.soon === how && !m.way && (done[`way.${how}`] ?? 0) < KNOWS) });
/** After this many times somebody no longer has to be told before a wall or a line. */
const KNOWS = 3;
/** On the run only these: what to get out of the way of, and the way itself. */
const ON_THE_RUN: ReadonlySet<LessonId> = new Set<LessonId>(['circle', 'acid', 'slam', 'rocket', 'drone', 'harpooner', 'aim', 'way.run', 'way.jump', 'way.slide', 'way.under', 'way.wallrun', 'way.grapple']);

/** What the next titan in a row is worth. */
const worth = (m: Moment): string => `x${m.chain + 1}, +${Math.round((m.chain + 1) * TUNING.chainBonus * 100)}% damage`;
/** The two halves of the signature move. Each comes round only a few times in a fight and is over in seconds, so
 *  until it has been done once it goes before any danger. After that a danger is worth more than a reminder. */
const EJECT = { id: 'code', keys: ['code'], hold: true, where: 'titan', lead: 'Titan nearly dead!', text: 'and type the arrows to eject', when: (m) => m.hullLow && m.fighting && !m.typing } satisfies Rule;
/** Said while the titan is still fine, because nobody gives up a healthy one without a reason. */
const JUMP_OVER = { id: 'prime', keys: ['code'], hold: true, rip: true, strict: true, where: 'titan', lead: (m) => `Blow this one up and jump to ${m.rival ? 'that one' : 'the next one'}: ${worth(m)}!`, text: 'and type the arrows', shows: 10,
  when: (m, done) => !done.code && m.titanAbout && m.fighting && m.settled > 4 } satisfies Rule;
const STEAL_NEXT = {
  id: 'stayup', keys: ['alt'], rip: true, strict: true, where: 'foot', lead: (m) => (m.titanAhead ? 'In reach!' : ''),
  text: (m) => `${m.titanAhead ? 'Grapple to it' : m.stunnedAbout ? 'Look down and hack the stunned titan' : 'Stun the next titan and hack it'} before you land: ${worth(m)}`,
  when: (m) => m.place === 'air' && m.chain > 0 && m.titanAbout,
} satisfies Rule;

/** Most urgent first. */
const RULES: readonly Rule[] = [
  // Hands full, or standing right at it: nothing else is worth reading.
  { id: 'rip', keys: ['use'], rip: true, where: 'latched', text: 'Rip the hatch off and the titan is yours', until: 8, when: (m) => m.stunned && !m.elite },
  { id: 'shrugged', keys: ['fire'], where: 'foot', text: 'It threw you off! Shoot it until its STUN bar is full, then grapple on', shows: 4, when: (m) => m.shrugged && !m.late && !m.stunned },
  { id: 'late', keys: [], where: 'foot', lead: 'Too slow!', text: (m) => (m.stunnedAbout ? 'Grapple back on. Its password stays the same' : 'Stun it again. Its password stays the same'), shows: 5, when: (m) => m.late },
  { id: 'part', keys: ['use'], hold: true, rip: true, text: (m) => `Tear off ${m.partInReach}`, when: (m) => !!m.partInReach },
  { id: 'type', keys: ['code'], hold: true, strict: true, where: 'titan', text: 'and type from left to right', until: 3, when: (m) => m.typing },
  { id: 'code', keys: ['code'], hold: true, where: 'titan', danger: true, text: 'and type the arrows to eject before it blows up', until: 6, when: (m) => m.doomed && !m.typing },
  { ...EJECT, danger: true, until: 1 },
  JUMP_OVER,
  { ...STEAL_NEXT, until: 1 },
  ...GRAVE.map(threat),
  ...(Object.keys(WAYS) as Way[]).map(onTheWay),
  // Before anything about health: nobody shoots at you on a hatch, and inside you are safer still.
  // Nobody can know what is different about these, so it is said every time until it has been done a few times.
  { id: 'lock', keys: ['use'], where: 'foot', strict: true, text: 'Climb on, then type its password', until: 5, when: (m) => m.elite && m.steal },
  { id: 'lock', keys: ['alt'], where: 'foot', text: (m) => (m.titanAhead ? 'Grapple on, then type its password' : 'Get closer and grapple on, then type its password'), until: 5, when: (m) => m.elite && m.stunned && !m.steal },
  { id: 'stunned', keys: ['alt'], rip: true, where: 'foot', text: (m) => (m.titanAhead ? 'It is stunned! Grapple to it now' : 'It is stunned! Get closer and grapple to it'), until: 4, when: (m) => m.stunned && !m.steal },
  { id: 'glory', keys: ['melee'], where: 'foot', lead: 'It is flashing!', text: 'Get close and finish it to heal', until: 4, when: (m) => m.dazed },
  ...CLIMBERS.map((id): Rule => ({ ...threat(id), where: 'foot' })),
  { id: 'glory', keys: [], danger: true, where: 'foot', text: (m) => (m.soldiers ? 'Health low! Shoot a soldier until it flashes, then finish it up close to heal' : 'Health low! Take cover until more soldiers come. Finishing them heals you'), until: 6, when: (m) => m.healthLow && m.fighting && CLIMBERS.every((id) => m.threats[id] === undefined) },
  ...LESSER.map(threat),
  { id: 'water', keys: ['jump'], where: 'foot', strict: true, lead: 'Water slows you!', text: 'Jump up on something', shows: 4, when: (m) => m.underfoot === 'water' },
  { id: 'newPart', keys: [], where: 'foot', strict: true, lead: (m) => `${m.newPart}!`, text: 'Follow the green arrow', shows: 6, when: (m) => m.newPart !== null },
  { id: 'vent', keys: [], where: 'foot', text: 'Steam! Stand in it when it blows and it throws you up', shows: 2, when: (m) => m.underfoot === 'vent' },
  { id: 'light', keys: ['jump'], where: 'foot', text: 'Everybody is lighter now. Jump: you go much higher', shows: 2, when: (m) => m.underfoot === 'light' },

  // The fight is won.
  { id: 'wreck', keys: ['alt'], rip: true, where: 'foot', text: 'Grapple to a glowing part and tear it off. You can keep one', when: (m) => m.parts },
  { id: 'wreck', keys: ['use'], hold: true, rip: true, where: 'titan', text: 'Climb out, then tear a part off the boss. You can keep one', when: (m) => m.parts },
  { id: 'gate', keys: [], text: 'Go through the gate. A titan fits through this one', shows: 2, when: (m) => m.doorsOpen && m.gate },
  { id: 'climbout', keys: ['use'], hold: true, where: 'titan', text: 'Climb out. These doors are too small for a titan', until: 4, when: (m) => m.doorsOpen && !m.gate },
  { id: 'doors', keys: [], text: 'Walk through a door. Its sign says what is behind it', shows: 3, when: (m) => m.doorsOpen && !m.gate },

  // Titans, from outside.
  { id: 'crew', keys: [], strict: true, where: 'titan', text: 'The face on the screen to your left is your crew, on the radio', shows: 1, when: (m) => m.crew },
  { ...STEAL_NEXT, until: 4 },
  { id: 'landed', keys: [], where: 'foot', text: 'You landed, so your bonus damage from hacking is gone', shows: 2, when: (m) => m.landed && m.fighting },
  { id: 'hook', keys: ['alt'], where: 'foot', text: 'Aim at a wall, a ledge or a soldier: the grapple pulls you there', until: 1, when: (m) => m.opening === 'grapple' },
  { id: 'find', keys: [], rip: true, where: 'foot', text: 'There is a titan to hack. Follow the pink arrow', shows: 4, when: (m, done) => !done.rip && m.titanAbout && !m.titan && !m.stunned },
  { id: 'blocked', keys: [], text: 'Keep shooting the shield to knock it aside, or get behind it', shows: 2, when: (m) => m.blocked },
  { id: 'bossparts', keys: ['fire'], text: 'Shoot its pink parts. Break one and it stops working for a while', shows: 2, when: (m) => m.boss },
  { id: 'soften', keys: ['fire'], where: 'foot', text: 'Shoot it to fill its STUN bar. When that is full, it kneels', until: 2, when: (m) => m.titan },
  { id: 'weakspot', keys: ['fire'], where: 'foot', text: 'Shoot it in the back for double damage', until: 2, shows: 3, when: (m, done) => m.titan && done.soften > 0 },

  // Titans, from inside.
  { id: 'drive', keys: ['fire'], where: 'titan', text: 'This titan is yours now. Shoot everything', shows: 2, when: (m) => m.settled < DRIVE },
  { ...EJECT, until: 4 },
  { id: 'stomp', keys: ['jump'], where: 'titan', text: 'Stomp the soldiers around your feet', until: 3, shows: 4, when: (m) => m.soldiersUnderfoot },
  { id: 'arms', keys: ['melee'], where: 'titan', text: (m) => `Fire your boss arm: ${m.arms}`, until: 4, when: (m) => !!m.arms && m.fighting },
  { id: 'power', keys: ['alt'], where: 'titan', text: (m) => `This titan's power: ${m.power.toLowerCase()}`, until: 3, shows: 4, when: (m) => m.powerReady && m.fighting && m.settled > 5 },

  // Your own two feet.
  { id: 'move', keys: WASD, where: 'foot', text: 'Run around', until: 1, when: (m) => m.settled < 30 },
  { id: 'shoot', keys: ['fire'], where: 'foot', text: 'Shoot the soldiers', until: 2, when: (m) => m.soldiersAhead },
  { id: 'reload', keys: ['reload'], where: 'foot', text: 'Reload', until: 3, when: (m) => m.ammoLow && !m.soldiersAhead },
  { id: 'swap', keys: ['gun1', 'gun2'], where: 'foot', text: 'Switch to your other weapon', until: 2, when: (m) => m.twoGuns && m.ammoLow },
  { id: 'jump', keys: ['jump'], where: 'foot', text: 'Jump. Press again in the air to jump higher', until: 2, shows: 4, when: (m) => m.settled > 1 },
  { id: 'wallrun', keys: ['forward'], hold: true, where: 'foot', text: 'Keep going along the wall to run on it', until: 3, when: (m) => m.place === 'air' && m.wall },
  { id: 'slide', keys: ['slide'], hold: true, where: 'foot', text: 'Slide', until: 1, when: (m) => m.place === 'foot' && m.settled > 14 },
];

/** Seconds in a new titan during which it can still be news that it is yours. Shorter than REST, so it is said once. */
const DRIVE = 5;
/** Seconds a prompt stays at least, so it can be read; and advice at most, before it makes room and rests. */
const LEAST = 1.2, LEAST_ADVICE = 2.2, MOST_ADVICE = 5, REST = 6;

const say = (text: Rule['text'], m: Moment): string => (typeof text === 'string' ? text : text(m));
const fits = (r: Rule, m: Moment): boolean =>
  !r.where || (r.where === 'foot' ? m.place === 'foot' || m.place === 'air' : r.where === m.place);

export class Teacher {
  private readonly shown: Lesson = { id: 'move', keys: [], hold: false, lead: '', text: '', rip: false, danger: false, progress: null };
  private current: Rule | null = null;
  private since = 0;
  private readonly rested = new Map<Rule, number>();

  /** Keep `done` in the save, so nobody is taught twice. */
  constructor(readonly done: Done = {}) {}

  learned(id: LessonId): void {
    this.done[id] = (this.done[id] ?? 0) + 1;
  }
  /** A new room, where the clock starts again at zero. */
  enter(): void { this.current = null; this.rested.clear(); }

  /** Takes the current one off the screen. Advice that was up long enough to read counts as given. */
  private drop(age: number, now: number): void {
    const r = this.current;
    if (!r?.shows || age < LEAST) return;
    this.done[`told.${r.id}`] = (this.done[`told.${r.id}`] ?? 0) + 1;
    this.rested.set(r, now + REST);
  }
  private over(r: Rule): boolean {
    return (r.until !== undefined && (this.done[r.id] ?? 0) >= r.until) || (r.shows !== undefined && (this.done[`told.${r.id}`] ?? 0) >= r.shows);
  }

  /** What to show now. `now` is in seconds and only goes up within a room. The same object comes back every time. */
  pick(m: Moment, now: number): Lesson | null {
    const { current } = this, age = now - this.since;
    const best = RULES.find((r) => fits(r, m) && (!m.sprint || ON_THE_RUN.has(r.id)) && !this.over(r) && (this.rested.get(r) ?? 0) <= now && !(r === current && r.shows && age > MOST_ADVICE) && r.when(m, this.done)) ?? null;
    if (best !== current) {
      const urgent = best && current && RULES.indexOf(best) < RULES.indexOf(current);
      // Finishing the thing being taught clears it at once; otherwise it gets its moment.
      const finished = current && (this.over(current) || !fits(current, m) || ((current.strict || current.gone?.(m)) && !current.when(m, this.done)));
      if (!current || urgent || finished || age >= (current.shows && !current.danger ? LEAST_ADVICE : LEAST)) {
        this.drop(age, now);
        this.current = best;
        this.since = now;
      }
    }
    const r = this.current;
    if (!r) return null;
    const out = this.shown;
    out.id = r.id; out.keys = r.keys; out.hold = !!r.hold; out.rip = !!r.rip; out.danger = !!r.danger;
    // Advice that names something keeps its last wording once that thing is gone.
    if (r === best || out.text === '') { out.text = say(r.text, m); out.lead = say(r.lead ?? '', m); }
    out.progress = r.hold ? m.holding : null;
    return out;
  }
}
