import type { SimEvent } from '../game/core/events';
import { Content } from '../game/core/registry';
import { layoutArena } from '../game/arena/layout';
import { gripOn } from '../game/boss/loose';
import { Bot } from '../game/bot';
import { add, pitchOf, sub, vec, yawOf } from '../game/core/vec';
import type { Actor, ArenaLayout } from '../game/core/types';
import { Btn } from '../game/input';
import { createWorld, eyeOf, type World, type WorldView } from '../game/core/world';
import { Session, type Start } from '../game/run/session';
import { PILOT } from '../game/player/tuning';
import { readSave, type Save } from '../game/run/save';
import { readSettings, type Settings } from '../ui';
import { aimsAt } from '../ui/hud/leap';
import { CREW, ELEMENT } from '../ui/look';
import { View } from '../render/view';
import { readMemory, Voice, type Speaker } from '../voice';
import { Clock } from './clock';
import { Controls } from './controls';
import { FeatReader, freezeFor } from './feel';
import { Listener } from './mouse';
import { backdropOf, Poster, sitterOf } from './poster';
import { isShow, stage, startOf, type Ask } from './scenarios';
import { Shell } from './shell';
import { Sound } from './sound';

const SAVE_KEY = 'hijack';
/** Aiming in a titan, compared with on foot. */
const HEAVY_HANDS = 0.7;
const STEP = 1 / 60;

/** The running game: one session, one view of it, and everything between them and the player. */
export class App {
  readonly view: View;
  readonly sound = new Sound();
  readonly voice: Voice;
  readonly game: Session;
  readonly save: Save;
  settings: Settings;
  paused = false;
  /** Held still for a screenshot. */
  frozen = false;
  /** Drawn frames since the start. */
  frames = 0;

  private readonly controls: Controls;
  private readonly listener: Listener;
  private readonly clock = new Clock();
  private readonly shell: Shell;
  private events: SimEvent[] = [];
  private readonly feats = new FeatReader();
  /** The world the view was last built for. */
  private shown: World | null = null;
  private everyTick: ((w: World) => void) | null = null;
  private bot: Bot | null = null;
  /** The last tick's events, for the bot's eyes. */
  private seen: readonly SimEvent[] = [];
  private alpha = 1;
  private last = 0;
  private seconds = 0;
  private seedNext: number | null = null;
  private entering = false;
  /** What is behind the title, while that is up. */
  private poster: Poster | null = null;
  private onScreen: Speaker | null = null;
  /** Seconds the crew's line on the radio still runs. */
  private onAir = 0;

  constructor(page: HTMLElement, overlay: HTMLElement, readonly ask: Ask) {
    const text = isShow(ask) ? null : localStorage.getItem(SAVE_KEY);
    this.save = readSave(text);
    this.settings = readSettings(this.save.settings);
    this.save.settings.taught ??= {};
    const memory = this.save.settings.story = readMemory(this.save.settings.story);
    // Scenarios are for looking at things. They never touch the player's save.
    this.game = new Session(this.save, (t) => { if (!isShow(ask)) localStorage.setItem(SAVE_KEY, t); });
    this.controls = new Controls(this.settings);
    this.view = new View(page);
    this.listener = new Listener(this.view.renderer.domElement, this.controls);
    this.listener.onLost = () => this.pause();
    this.shell = new Shell(overlay, this);
    this.voice = new Voice(this.sound.engine, { say: (line) => { this.keyRadio(line.seconds); this.shell.say(line); }, hush: () => { this.keyRadio(0); this.shell.hush(); }, career: this.save.career, memory, keep: () => this.game.keep(), seed: ask.seed ?? freshSeed() });
    this.view.onFootfall = (who, at) => this.sound.footfall(who, at);
    this.applySettings();
    addEventListener('resize', () => { this.view.resize(); this.refresh(); });
    addEventListener('keydown', (e) => {
      this.sound.wake();
      // Menus handle their own Escape and mark it as used.
      if (e.code !== 'Escape' || e.repeat || e.defaultPrevented || !this.listener.playing) return;
      e.preventDefault();
      this.pause();
    });
    addEventListener('pointerdown', () => this.sound.wake());
    addEventListener('pointermove', (e) => {
      if (this.poster) { this.poster.mouse.x = (e.clientX / innerWidth) * 2 - 1; this.poster.mouse.y = (e.clientY / innerHeight) * 2 - 1; }
    });
    // A hidden tab stops drawing, and with it everything that ends a sound. Do not come back to a fight already lost.
    document.addEventListener('visibilitychange', () => { this.sound.sleep(document.hidden); if (document.hidden) this.pause(); });
  }

  // ---------- starting up ----------

  async load(): Promise<void> {
    const first = layoutArena(this.ask.arena ? Content.arenas.get(this.ask.arena) : Content.arenas.all.find((a) => a.biome === 'shipyard'));
    this.shell.loading(0);
    const sound = Promise.all([this.sound.load(), this.voice.load()]).catch((e) => console.warn(`no sound: ${e.message}`));
    await this.view.load(first, (done) => this.shell.loading(done * 0.95));
    await sound;
    this.shell.loading(1);
    if (this.playsAtOnce) { await this.show(createWorld({ seed: 1, arena: first })); this.begin(this.ask.seed ?? 1); }
    else await this.hang(first);
  }

  /** The title, with a titan standing in this place behind it. */
  private async hang(arena: ArenaLayout): Promise<void> {
    this.poster = new Poster(arena, sitterOf(this.save.career, isShow(this.ask) ? 0 : (freshSeed() % 997) / 997));
    this.view.bare = true;
    await this.show(this.poster.world);
    this.sound.title();
    this.shell.title(this.poster.sitter);
  }
  /** From the title into a run: the titan throws you up and away, and behind the curtain you come down again. */
  launch(start?: Omit<Start, 'seed'>): void {
    if (!this.poster) { this.begin(undefined, start); return; }
    this.shell.bare();
    this.sound.engine.play('servo');
    this.poster.toss(() => this.sound.engine.play('eject'), () => this.begin(undefined, start));
  }

  private get playsAtOnce(): boolean {
    return this.ask.bot !== null || (this.ask.scenario !== null && this.ask.scenario !== 'title');
  }

  /** Resolves once the first real picture is on the screen. */
  async drawn(): Promise<void> {
    while (!this.frames || (this.playsAtOnce && this.shown !== this.game.world)) await new Promise((done) => requestAnimationFrame(done));
  }
  /** Something is missing or broken: say so instead of showing a black page. */
  failed(why: string): void {
    this.shell.failed(why);
  }

  /** Draws frames for ever. */
  run(): void {
    this.view.renderer.setAnimationLoop((now) => this.frame(now));
  }

  // ---------- what menus can ask for ----------

  /** Start a run. Without a seed every run is a new one. */
  begin(seed = this.seedNext ?? freshSeed(), start: Omit<Start, 'seed'> = {}): void {
    this.seedNext = null;
    // From the title the picture stays as it is until the curtain is shut.
    if (this.poster) this.shell.bare(); else this.shell.play();
    const asked = startOf(this.ask, seed);
    this.game.begin({ dropIn: !isShow(this.ask) || this.ask.scenario === 'first', ...asked, ...start, seed });
    this.bot = this.ask.bot && new Bot(this.ask.bot, seed);
    if (this.ask.scenario === 'leap') this.shell.taught.launch = 1;
    this.everyTick = this.ask.scenario || this.ask.change ? stage(this.ask, this.game) : null;
    this.paused = false;
    this.takeOver();
  }
  /** Mouse and keys go to the game. Call from a click, or the browser refuses the mouse. */
  private takeOver(): void {
    this.controls.release();
    this.listener.playing = true;
    if (!isShow(this.ask)) this.listener.lock();
  }
  private letGo(): void {
    this.listener.playing = false;
    this.listener.unlock();
  }

  pause(): void {
    if (this.paused || !this.game.running || isShow(this.ask)) return;
    this.paused = true;
    this.letGo();
    this.shell.pause();
  }
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.shell.play();
    this.takeOver();
  }
  quit(): void {
    this.paused = false;
    this.game.quit();
  }
  toTitle(): void {
    // Where the run ended is where the next titan is waiting.
    const arena = backdropOf(this.shown, this.game.run);
    this.game.toTitle();
    this.paused = false;
    this.letGo();
    this.voice.stop();
    void this.shell.curtain(() => this.hang(arena));
  }
  choose(i: number): void {
    this.game.choose(i);
    this.readNews();
    if (this.game.phase === 'cards') this.shell.cards();
    // The last pick of a won run leads to the results, and those are on the screen already.
    else if (this.game.running) { this.shell.play(); this.takeOver(); }
  }
  reroll(): void {
    if (this.game.reroll()) this.shell.cards();
  }

  change(settings: Settings): void {
    this.settings = settings;
    // What the player has been taught lives beside the settings, so nobody is taught twice. So does what the crew remembers.
    this.save.settings = { ...settings, taught: this.shell.taught, story: this.voice.director.memory };
    this.game.keep();
    this.applySettings();
    this.shell.apply(settings);
  }
  private applySettings(): void {
    const s = this.settings;
    this.controls.apply(s);
    this.view.apply({ fov: s.fov, shake: s.shake, reducedFlashes: s.flashes === 'reduced', sharpness: s.renderScale });
    this.refresh();
    this.sound.volumes(s.volume);
  }

  // ---------- every frame ----------

  private frame(now: number): void {
    // Tests ask for the same picture every time, so they get the same steps however slow the computer is.
    const real = window.__TEST_MODE__ ? STEP : Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    // The last picture stays on the screen by itself.
    if (this.frozen) return;
    this.advance(real);
    this.draw(real);
  }

  /** Nothing moves but your head, until you grapple to the titan this is about or say that you would rather fall. */
  private explain(dt: number): void {
    const { leap, controls, game: { world: w } } = this, { pressed, yaw, pitch } = controls.sample();
    leap.for += dt;
    const go = (pressed & Btn.alt) !== 0 && aimsAt(w, leap.to, yaw, pitch), skip = (pressed & Btn.jump) !== 0;
    if (leap.for < READS || !(go || skip)) return;
    this.leap = null;
    this.shell.leap(null);
    if (go) controls.again('alt');
    this.clock.reset();
  }
  /** The titan the picture has stopped for, and for how many seconds now. */
  private leap: { to: Actor; for: number } | null = null;

  /** Runs whatever ticks are due. */
  private advance(dt: number): void {
    this.seconds += dt;
    const { game } = this, w = game.world;
    if (this.paused || this.entering || !w) return;
    if (w !== this.shown) { this.enter(w); return; }
    if (!game.running) { this.botInMenu(); return; }
    if (this.leap) { this.controls.scale = 1; this.explain(dt); return; }
    this.controls.scale = w.player.pilot.seat ? HEAVY_HANDS : 1;
    this.controls.update(dt * w.timeScale);
    // Walking through a door makes a new world in the middle of a tick: stop there.
    this.alpha = this.clock.advance(dt, () => (game.world === w && game.running && !this.leap ? w.timeScale : 0), () => this.tick(w));
  }

  /** A bot reads its cards, and starts over when a run ends. */
  private botInMenu(): void {
    const { bot, game } = this;
    if (!bot) return;
    if (game.phase === 'results') { this.begin(game.results.seed + 1); return; }
    bot.play(game, [], 0, 0);
    if (game.running) { this.readNews(); this.shell.play(); this.takeOver(); }
  }

  private tick(w: World): void {
    if (this.bot) {
      const { look } = this.controls;
      for (const e of this.bot.play(this.game, this.seen, look.yaw, look.pitch)) {
        if (e.k === 'look') this.controls.nudge(e.dx, e.dy);
        else if (e.k === 'down') this.controls.press(e.code);
        else this.controls.lift(e.code);
      }
    }
    const events = this.seen = this.game.step(this.controls.sample());
    for (const ev of events) {
      this.events.push(ev);
      if (ev.t === 'shrugged') this.faceBack(ev.titan);
      if (ev.t === 'tear' && (ev.stage === 'torn' || ev.stage === 'late')) this.faceBack(ev.boss, ev.stage === 'torn' ? 6 : 1);
      if (ev.t === 'fell') this.faceOn(w);
      if (ev.t === 'mode') this.turnFor(ev.to, w, ev.from === 'ripPart' && !events.some((e) => e.t === 'tear' && (e.stage === 'torn' || e.stage === 'late')));
    }
    this.eyeLoose(w);
    const stop = freezeFor(events, w);
    if (stop) this.clock.freeze(stop);
    this.everyTick?.(w);
    const to = this.bot || this.game.phase !== 'fight' || this.game.world !== w ? null : this.shell.leapDue(w);
    if (to) { this.leap = { to, for: 0 }; this.shell.leap(to); this.sound.engine.play('el_overdrive'); }
    if (this.game.world === w) this.view.scenery.doorsOpen = this.game.phase === 'doors';
  }

  /** Back from a fall, with the eyes on the way on instead of down where it went wrong. */
  private faceOn(w: World): void {
    const { ways, reached } = w.sprint, next = ways[reached + 1];
    if (next) this.controls.face(yawOf(sub(next.at, w.player.pilot.pos)));
  }

  /** Being hauled round to face a hatch, or into a seat, turns your head as well. */
  private turnFor(to: WorldView['player']['mode']['k'], w: World, letGo: boolean): void {
    const { mode, pilot } = w.player, { held } = this.view.rig;
    // Off a loose part by yourself: go on looking where you looked, not where the mouse went meanwhile.
    if (letGo && held && !this.bot) this.controls.face(held.yaw, held.pitch);
    if (to === 'latched' && mode.k === 'latched') this.controls.turnTo(yawOf(sub(mode.titan.pos, pilot.pos)), 0.05, 0.16);
    if (to === 'ripPart' && mode.k === 'ripPart' && mode.point) {
      const { feet } = gripOn(w, { ...mode, point: mode.point }, mode.turn), way = sub(mode.at, add(feet, vec(0, PILOT.eyeTall)));
      this.controls.turnTo(yawOf(way), pitchOf(way) - 0.2, 0.25);
    }
    // The camera keeps its eye on the theft and looks this way once it is behind the window. Turning any later would twist the titan round.
    if (to === 'boarding' && mode.k === 'boarding') this.controls.face(mode.titan.titan.torsoYaw);
  }

  /** The picture again, exactly as it was. */
  redraw(): void {
    this.view.draw(this.seconds);
  }

  /** A new size wipes the canvas, and behind the title nothing else would draw it again. */
  private refresh(): void {
    if (!this.shown || this.poster) return;
    this.view.sync(this.shown, this.alpha, 0, this.controls.look);
    this.redraw();
  }

  private draw(dt: number): void {
    const w = this.shown, { poster } = this;
    if (poster) {
      if (w !== poster.world) return;
      const { alpha, ...look } = poster.frame(dt);
      this.voice.idle(dt);
      this.view.sync(w, alpha, dt, look);
      this.view.draw(this.seconds);
      this.frames++;
      return;
    }
    if (w && (this.game.world || !this.frames)) {
      const feats = this.feats.read(this.events, w);
      if (this.events.length) {
        this.view.hear(this.events, w);
        this.sound.hear(this.events, w);
        for (const c of feats.calls) this.sound.cheer(c.size, c.count ?? 1);
      }
      const still = this.paused || !this.game.running || this.leap !== null;
      this.view.sync(w, this.alpha, still ? 0 : dt, this.controls.look);
      const { position, rotation } = this.view.rig.camera, c = Math.cos(rotation.x);
      this.sound.frame(w, position, { x: -Math.sin(rotation.y) * c, y: Math.sin(rotation.x), z: -Math.cos(rotation.y) * c }, this.game.phase, still);
      // News first: a sign it puts up or takes down belongs to this very frame.
      this.readNews();
      this.shell.frame(w, this.events, this.alpha, feats);
      this.radio(dt, w);
      this.events = [];
      this.view.draw(this.seconds);
      this.frames++;
    }
  }

  /** The crew: who speaks, and the face on the cockpit screen. */
  private radio(dt: number, w: World): void {
    if (this.onAir > 0 && !this.paused && (this.onAir -= dt) <= 0) this.keyRadio(0);
    this.voice.frame(dt, this.paused, this.events, this.game.world === w ? w : null);
    const on = this.voice.picture, who = on?.speaker ?? null;
    if (who === this.onScreen) return;
    this.onScreen = who;
    this.shell.face(who ? this.onAir : 0);
    this.view.front.first.cockpit.broadcast(on?.texture ?? null, who ? ELEMENT[CREW[who].element].colour : undefined);
  }

  /** The click of the crew's line opening for this many seconds, or closing. Two people in turn stay on the air. */
  private keyRadio(seconds: number): void {
    if (seconds > 0 && this.onAir <= 0) this.sound.engine.play('radio_in');
    else if (seconds <= 0) this.sound.engine.play('radio_out');
    this.onAir = seconds;
  }

  private readNews(): void {
    const news = this.game.takeNews();
    if (!news.length) return;
    for (const n of news) {
      if (n.t === 'room') this.sound.place(n.biome, n.boss);
      if (n.t === 'sprint') this.sound.place(n.biome, null);
      if (n.t === 'cards') { this.letGo(); this.shell.cards(); }
      if (n.t === 'over') { this.letGo(); this.sound.ending(n.won); this.shell.results(); }
    }
    this.shell.hear(news);
    this.voice.news(news, this.game.results);
  }

  /** Builds the next room behind a curtain. */
  private enter(w: World): void {
    this.entering = true;
    this.events = [];
    this.shell.curtain(async () => {
      await this.show(w);
      if (!this.paused) this.shell.play();
    }).catch((e) => { this.failed(`This place could not be built: ${e.message}`); throw e; });
  }
  private async show(w: World): Promise<void> {
    this.entering = true;
    this.shown = null;
    this.leap = null; this.shell.leap(null);
    if (w !== this.poster?.world) { this.poster = null; this.view.bare = false; }
    await this.view.enter(w, w.arena);
    const { pilot } = w.player, seat = pilot.seat;
    const yaw = seat ? seat.yaw : pilot.yaw, falling = !seat && w !== this.poster?.world && !pilot.grounded && pilot.vel.y < 0;
    this.controls.face(yaw, falling ? LOOK_DOWN : 0);
    await this.view.settle(w, this.controls.look);
    this.shown = w;
    this.entering = false;
    this.sound.enter(w);
    this.controls.release();
    // Down at where you will land, and up again on the way there. The mouse works all the while.
    if (falling) this.controls.turnTo(yaw, 0, LEVEL_OUT);
    this.clock.reset();
    this.alpha = 1;
  }

  // ---------- for tests ----------

  /** Exactly this many ticks at once, then one drawn frame. */
  async pump(ticks: number): Promise<void> {
    const { game } = this;
    for (let i = 0; i < ticks; i++) {
      const w = game.world;
      if (!w) break;
      if (!game.running) { this.readNews(); this.botInMenu(); continue; }
      while (this.entering) await new Promise((done) => setTimeout(done, 5));
      // What happened in the last room means nothing in this one.
      if (w !== this.shown) { this.events = []; await this.show(w); }
      if (this.leap) { this.explain(STEP); continue; }
      this.controls.update(STEP);
      this.tick(w);
    }
    this.alpha = 1;
    this.draw(Math.min(0.25, ticks * STEP));
  }

  /** The last metres to a loose part go past its side: keep an eye on it. */
  private eyeLoose(w: World): void {
    const { mode, pilot } = w.player;
    if (this.bot || mode.k !== 'hooked' || !mode.loose) return;
    const to = sub(mode.loose.at, eyeOf(pilot)), far = Math.hypot(to.x, to.z);
    if (far < 7) this.controls.turnTo(yawOf(to), pitchOf(to) - 0.2, 0.07);
  }

  /** It twists as it throws you: end up looking at it, not at the sky. Aimed from where you will be in half a second, that much higher up. */
  private faceBack(titan: number, higher = 0): void {
    const w = this.game.world, t = w.actors.find((a) => a.id === titan), { pilot } = w.player;
    if (!t || this.ask.bot) return;
    const to = sub(add(t.pos, { x: 0, y: t.height * 0.6, z: 0 }), add(eyeOf(pilot), { x: pilot.vel.x, y: higher * 2, z: pilot.vel.z }, 0.5));
    this.controls.face(yawOf(to), pitchOf(to));
  }
  /** Turns the player's head towards a place in the world. */
  lookAt(x: number, y: number, z: number): void {
    const { body } = this.shown.player.holder, to = sub({ x, y, z }, eyeOf(body));
    this.controls.face(yawOf(to), pitchOf(to));
  }

  /** The same situation again from another seed. On the title screen: the seed of the next run. */
  reseed(seed: number): void {
    if (this.game.phase === 'title') this.seedNext = seed;
    else this.begin(seed);
  }

  /** The picture is not the game's own yet: loading, or still the last room behind the curtain. */
  get loading(): boolean {
    const { world } = this.game;
    return !this.shown || (!!world && world !== this.shown);
  }
  get world(): World | null {
    return this.shown;
  }
}

/** Seconds the explanation of the jump stays at least: nobody means that press. */
const READS = 0.6;
/** Falling into a run: how far down you look, in radians, and seconds until you look ahead again. */
const LOOK_DOWN = -0.75, LEVEL_OUT = 1.45;
/** Not the game's own randomness: only which run comes next. */
const freshSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
