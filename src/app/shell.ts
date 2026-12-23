import type { SimEvent } from '../game/core/events';
import { cardText, Content } from '../game/core/registry';
import { own } from '../game/core/triggers';
import type { Actor, PartDef } from '../game/core/types';
import { add, vec } from '../game/core/vec';
import type { World } from '../game/core/world';
import { PILOT } from '../game/player/tuning';
import { BOOST_SLOTS, BOOSTS, MODES } from '../game/run/modes';
import { lockables, open } from '../game/run/unlocks';
import type { News } from '../game/run/session';
import type { Reward } from '../game/run/state';
import {
  cardScreen, createHud, createScreens, doorSign, HudReader, introScreen, loadingScreen, partSign, pauseScreen, placeName, resultsScreen, settingsScreen, setupScreen,
  Teacher, titleScreen, unlocksScreen, wreckLabels, type CrewLine, type Held, type Look, type Settings,
} from '../ui';
import type { App } from './app';
import type { Feats } from './feel';

/** Seconds the curtain takes to close or open. The style sheet in index.html has the same number. */
const CURTAIN = 160;
/** Height of a sign over a door, metres. */
const SIGN = 5.2;

/** What the cards on the table are for. */
function offerWords(r: Reward): { title: string; line: string } {
  if (r.kind === 'gun') return { title: 'Pick a gun', line: 'For when you are on foot. Press 1 or 2 to switch between two.' };
  if (r.kind === 'glue') return { title: 'Pick a passive upgrade', line: 'Always on. These help the upgrades you already have.' };
  return { title: 'Pick an upgrade', line: 'You keep it for the whole run, on foot and in every titan you hack.' };
}

/** Everything on the page that is not the 3D picture: menus, HUD, signs and the curtain. */
export class Shell {
  readonly taught: Teacher['done'];
  private readonly reader: HudReader;
  private readonly hud: ReturnType<typeof createHud>;
  private readonly screens: ReturnType<typeof createScreens>;
  private readonly curtainEl = document.createElement('div');
  private readonly loader = loadingScreen('Warming up the printing press', 'Hack a titan by grappling to it and ripping off its glowing hatch.');
  /** The world of the last frame: a new one that is a sprint says its name. */
  private announced: World | null = null;
  /** The world whose boss lies still, and has been announced as down. */
  private felled: World | null = null;
  private readonly look: Look = { yaw: 0, pitch: 0, view: [], aspect: 1, alpha: 0, doorsOpen: false, gate: false };

  constructor(root: HTMLElement, private readonly app: App) {
    this.taught = (app.save.settings.taught as Teacher['done']) ?? {};
    this.reader = new HudReader(new Teacher(this.taught));
    this.hud = createHud(root, app.settings);
    this.screens = createScreens(root, (name) => app.sound.engine.play(name));
    this.curtainEl.id = 'curtain';
    root.append(this.curtainEl);
    this.hud.show(false);
    this.screens.show(this.loader);
  }

  // ---------- menus ----------

  loading(done: number): void {
    this.loader.progress(done);
  }
  failed(why: string): void {
    this.screens.show(loadingScreen('The game could not start', `${why}. Reload the page to try again.`));
  }

  title(titan: { name: string; stolen: number }): void {
    const { app } = this;
    this.hud.show(false);
    this.screens.show(titleScreen({
      career: app.save.career, titan,
      // The first run has nothing to choose yet, but it needs a reason.
      onPlay: () => (app.save.career.runs ? this.setup() : app.voice.hooked ? app.launch() : this.intro()),
      onUnlocks: () => this.screens.push(unlocksScreen({ items: lockables(app.save.career), onBack: () => this.screens.pop() })),
      onSettings: () => this.settings(),
    }));
  }
  private intro(): void {
    const { voice } = this.app;
    this.screens.show(introScreen({ lines: voice.hook, say: (n) => voice.tell(n), onDone: () => { voice.hookDone(); this.app.begin(); } }));
  }
  private setup(): void {
    const { app } = this, { save } = app, guns = open(Content.weapons.all, save.career);
    this.screens.push(setupScreen({
      guns: guns.map((g) => ({ id: g.id, name: g.name, text: g.text })), gun: guns.some((g) => g.id === save.gun) ? save.gun : guns[0].id,
      boosts: BOOSTS.map((b) => ({ id: b.id, name: b.name, text: b.text, how: b.how, open: b.when(save.career) })), picked: save.boosts, slots: BOOST_SLOTS,
      modes: MODES.map((m) => ({ name: m.name, text: m.text })), opened: save.opened, mode: save.mode,
      trophy: save.trophy && Content.parts.has(save.trophy) ? Content.parts.get(save.trophy).name : null,
      onStart: (choice) => app.launch(choice),
      onBack: () => this.screens.pop(),
    }));
  }
  private settings(): void {
    this.screens.push(settingsScreen({ settings: this.app.settings, onChange: (s) => this.app.change(s), onBack: () => this.screens.pop() }));
  }
  apply(s: Settings): void {
    this.hud.settings(s);
  }

  /** Nothing over the picture at all. */
  bare(): void {
    this.screens.show(null);
    this.hud.show(false);
  }
  /** Back to the game: no menu, HUD on. */
  play(): void {
    this.screens.show(null);
    this.hud.show(true);
  }
  pause(): void {
    const { app } = this;
    this.hud.show(false);
    this.screens.show(pauseScreen({
      here: { room: app.game.run.room, sprint: app.game.run.sprint !== null }, order: app.game.run.order, build: this.build(),
      onResume: () => app.resume(), onSettings: () => this.settings(), onQuit: () => app.quit(),
    }));
  }
  cards(): void {
    const { game } = this.app;
    this.hud.show(false);
    this.screens.show(cardScreen({
      ...offerWords(game.offer),
      cards: game.cards,
      rerolls: game.run.rerolls, onPick: (i) => this.app.choose(i), onReroll: () => this.app.reroll(),
    }));
  }
  results(): void {
    const { app } = this, { results } = app.game;
    // The crew has something to say here too.
    this.hud.show(false, true);
    this.screens.show(resultsScreen({
      results, build: this.build(), sprint: app.game.run.sprint !== null, trophy: results.trophy ? Content.upgrades.get(results.trophy).name : null,
      onAgain: () => app.begin(), onTitle: () => app.toTitle(),
    }));
  }
  private build(): Held[] {
    return this.app.game.run.upgrades.map(({ id, level }) => {
      const d = Content.upgrades.get(id);
      return { id, level, kind: d.kind, name: d.name, elements: d.elements, action: d.action, text: cardText(d, own(d, level).v), slot: (d as PartDef).slot };
    });
  }

  // ---------- during play ----------

  say(line: CrewLine): void { this.hud.say(line); }
  /** A face comes on the cockpit's screen for this many seconds, or goes with 0. */
  face(seconds: number): void { this.reader.crew(seconds); }
  hush(): void { this.hud.hush(); }
  /** The titan to stop the picture for, so that the jump to it can be explained, or null. See ui/hud/leap.ts. */
  leapDue(w: World): Actor | null { return this.reader.leapDue(w); }
  /** Explains it for as long as `to` is a titan. */
  leap(to: Actor | null): void {
    this.reader.leapTo = to;
    if (to) this.reader.teacher.learned('leap');
  }

  hear(news: readonly News[]): void {
    const { game } = this.app;
    for (const n of news) {
      if (n.t === 'room') {
        const boss = n.boss && Content.bosses.has(n.boss) ? Content.bosses.get(n.boss).name : null;
        this.hud.signs([]);
        // A boss is announced by its entrance.
        if (!n.boss) this.hud.shout(placeName(n.biome), n.elite ? 'An elite titan is in here, all in gold: its hatch has a password' : Content.arenas.get(game.run.arena).name, 3.2, true);
      } else if (n.t === 'sprint') this.hud.signs([]);
      else if (n.t === 'doors') {
        const { doors } = game.world.arena;
        this.hud.signs(game.doors.slice(0, doors.length).map((d, i) => doorSign(d, game.doorText(i), i, add(doors[i].at, vec(0, SIGN)))));
        this.hud.shout('Clear');
      } else if (n.t === 'revived') this.hud.shout('Back on your feet', n.left ? `You can do that ${n.left} more ${n.left === 1 ? 'time' : 'times'}` : 'That was the last time');
    }
  }

  /** Once per drawn frame, with everything that happened since the last. */
  frame(w: World, events: readonly SimEvent[], alpha: number, feats: Feats): void {
    const { game, view } = this.app, { look } = this, { camera } = view.rig;
    // Not from the news: that comes while the curtain is still shut, and these few words have to be read.
    if (w.sprint && w !== this.announced) this.hud.shout(w.sprint.name, w.sprint.goal, 3.6);
    this.announced = w;
    if (events.length) this.reader.hear(w, events);
    const { change } = w.fight ?? {};
    for (const ev of events) this.elite(ev, w);
    if (game.phase === 'wreck' && w !== this.felled) this.down(w);
    for (const ev of events) if (ev.t === 'change' && ev.stage === 'warn') this.hud.shout(change.def.shout, change.def.advice, ev.seconds + 0.5);
      else if (ev.t === 'chase' && ev.stage === 'starts' && w.sprint.chase.def.shout) this.hud.shout(w.sprint.chase.def.shout, w.sprint.chase.def.advice, 2.6);
      else if (ev.t === 'cameo' && ev.stage === 'enters' && w.sprint.cameos[ev.scene].def.advice) this.hud.shout(Content.bosses.get(w.sprint.boss).name, w.sprint.cameos[ev.scene].def.advice, 1.9);
    look.yaw = camera.rotation.y; look.pitch = camera.rotation.x;
    look.view = view.matrix(); look.aspect = camera.aspect; look.alpha = alpha;
    look.doorsOpen = game.phase === 'doors'; look.gate = game.gate;
    // Both hands on one part: the choice is made, so the signs get out of the picture.
    if (game.phase === 'wreck') this.hud.signs(w.player.mode.k === 'ripPart' ? [] : wreckLabels(w).map((l) => partSign(l.id, l.at)));
    this.hud.update(this.reader.read(w, look), look);
    if (feats.calls.length || feats.gifts.length) this.hud.cheer(feats.calls, feats.gifts, look);
  }

  /** The boss lies still and its parts glow: which one it was, and what to do now. */
  private down(w: World): void {
    const boss = w.actors.find((a) => a.boss);
    if (!boss?.boss.wreck?.length) return;
    this.felled = w;
    const { name } = Content.bosses.get(boss.def);
    this.hud.shout(`${name.startsWith('The ') ? name : `The ${name}`} is down`, boss.boss.fortress ? 'Tear off one piece. It starts your next run' : 'Tear off one piece. You keep it', 3);
  }

  /** An elite titan has landed: its name and its trick. Its lock is open: what that is worth. */
  private elite(ev: SimEvent, w: World): void {
    if (ev.t === 'spawned') {
      const a = w.actors.find((x) => x.id === ev.who), trick = a?.kind === 'titan' ? a.fitted[0]?.def.trick : null;
      if (trick) this.hud.shout(`Elite ${Content.titans.get(a.def).name}`, trick, 3.4, false, true);
    } else if (ev.t === 'password' && ev.stage === 'open') this.hud.shout('Unlocked', `Power ready, and ${Math.round(PILOT.lockDamage * 100)}% more damage until you leave it`, 2.8, false, true);
  }

  /** Closes, does the slow work unseen, and opens again. */
  async curtain(work: () => Promise<void>): Promise<void> {
    this.curtainEl.classList.add('shut');
    await wait(CURTAIN + 20);
    await work();
    // One frame for the new picture to be there before it is shown.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    this.curtainEl.classList.remove('shut');
  }
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
