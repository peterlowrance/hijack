import type { SimEvent } from '../game/core/events';
import { cardText, Content } from '../game/core/registry';
import { own } from '../game/core/triggers';
import type { PartDef } from '../game/core/types';
import { add, vec } from '../game/core/vec';
import type { World } from '../game/core/world';
import { BOOST_SLOTS, BOOSTS, MODES } from '../game/run/modes';
import { lockables, open } from '../game/run/unlocks';
import type { News } from '../game/run/session';
import type { Reward } from '../game/run/state';
import {
  cardScreen, createHud, createScreens, doorSign, HudReader, loadingScreen, partSign, pauseScreen, placeName, resultsScreen, settingsScreen, setupScreen,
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
  if (r.kind === 'part') return { title: 'Keep one piece', line: 'It is bolted on from the start of your next run.' };
  if (r.kind === 'gun') return { title: 'Pick a gun', line: 'For when you are on foot. Swap between two with the mouse wheel.' };
  if (r.kind === 'glue') return { title: 'Pick a passive upgrade', line: 'Always on. These help the upgrades you already have.' };
  return { title: 'Pick an upgrade', line: 'You keep it for the whole run, on foot and in every titan you steal.' };
}

/** Everything on the page that is not the 3D picture: menus, HUD, signs and the curtain. */
export class Shell {
  readonly taught: Teacher['done'];
  private readonly reader: HudReader;
  private readonly hud: ReturnType<typeof createHud>;
  private readonly screens: ReturnType<typeof createScreens>;
  private readonly curtainEl = document.createElement('div');
  private readonly loader = loadingScreen('Warming up the printing press', 'Steal a titan by grappling to it and ripping off its glowing hatch.');
  private readonly look: Look = { yaw: 0, pitch: 0, view: [], aspect: 1, alpha: 0, door: null, doorsOpen: false, gate: false };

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
      // The first run has nothing to choose yet.
      onPlay: () => (app.save.career.runs ? this.setup() : app.launch()),
      onUnlocks: () => this.screens.push(unlocksScreen({ items: lockables(app.save.career), onBack: () => this.screens.pop() })),
      onSettings: () => this.settings(),
    }));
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
      room: app.game.run.room, build: this.build(),
      onResume: () => app.resume(), onSettings: () => this.settings(), onQuit: () => app.quit(),
    }));
  }
  cards(): void {
    const { game } = this.app;
    this.hud.show(false);
    this.screens.show(cardScreen({
      ...offerWords(game.offer),
      cards: game.cards.map((c) => ({ ...c, slot: c.kind === 'part' ? (Content.upgrades.get(c.id) as PartDef).slot : undefined })),
      rerolls: game.offer.kind === 'part' ? null : game.run.rerolls, onPick: (i) => this.app.choose(i), onReroll: () => this.app.reroll(),
    }));
  }
  results(): void {
    const { app } = this, { results } = app.game;
    this.hud.show(false);
    this.screens.show(resultsScreen({
      results, build: this.build(), trophy: results.trophy ? Content.upgrades.get(results.trophy).name : null,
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

  hear(news: readonly News[]): void {
    const { game } = this.app;
    for (const n of news) {
      if (n.t === 'room') {
        const boss = n.boss && Content.bosses.has(n.boss) ? Content.bosses.get(n.boss).name : null;
        this.hud.signs([]);
        // A boss is announced by its entrance.
        if (!n.boss) this.hud.shout(placeName(n.biome), n.elite ? 'An elite titan is in here: harder to steal, better armed' : Content.arenas.get(game.run.arena).name, 3.2, true);
      } else if (n.t === 'doors') {
        const { doors } = game.world.arena;
        this.hud.signs(game.doors.slice(0, doors.length).map((d, i) => doorSign(d, game.doorText(i), i, add(doors[i].at, vec(0, SIGN)))));
        this.hud.shout('Clear', game.gate ? 'The gate is open' : 'The doors are open');
      } else if (n.t === 'wreck') this.hud.shout('It is down');
      else if (n.t === 'revived') this.hud.shout('Back on your feet', n.left ? `You can do that ${n.left} more ${n.left === 1 ? 'time' : 'times'}` : 'That was the last time');
    }
  }

  /** Once per drawn frame, with everything that happened since the last. */
  frame(w: World, events: readonly SimEvent[], alpha: number, feats: Feats): void {
    const { game, view } = this.app, { look } = this, { camera } = view.rig;
    if (events.length) this.reader.hear(w, events);
    const door = game.phase === 'doors' ? game.nearDoor : -1;
    look.yaw = camera.rotation.y; look.pitch = camera.rotation.x;
    look.view = view.matrix(); look.aspect = camera.aspect; look.alpha = alpha;
    look.door = door >= 0 ? game.doorText(door).title : null;
    look.doorsOpen = game.phase === 'doors'; look.gate = game.gate;
    // Both hands on one part: the choice is made, so the signs get out of the picture.
    if (game.phase === 'wreck') this.hud.signs(w.player.mode.k === 'ripPart' ? [] : wreckLabels(w).map((l) => partSign(l.id, l.at)));
    this.hud.update(this.reader.read(w, look), look);
    if (feats.calls.length || feats.gifts.length) this.hud.cheer(feats.calls, feats.gifts, look);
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
