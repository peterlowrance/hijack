// The test hooks. `npm run shot`, `npm run check` and `npm run fps` rest on these names.
import { CAPS, LIMITS, TICK_RATE, TUNING } from '../game/core/tuning';
import { Btn } from '../game/input';
import { PILOT } from '../game/player/tuning';
import type { Session } from '../game/run/session';
import type { App } from './app';

/** The real numbers the game runs on, so a test never copies one. */
const Constants = { TICK_RATE, CAPS, LIMITS, TUNING, PILOT, BUTTONS: Btn } as const;

declare global {
  interface Window {
    __gameReady?: boolean;
    __gameState?: () => unknown;
    /** The live session: `world`, `run`, `phase`. */
    __GAME_STATE__?: Session;
    /** Every frame is one tick long, however slow the computer. Set before the page loads. */
    __TEST_MODE__?: boolean;
    Constants?: typeof Constants;
    /** Starts the current situation again from this seed. */
    seed?: (n: number) => void;
    /** Runs this many milliseconds of game at once and draws one frame. */
    advanceTime?: (ms: number) => Promise<void>;
    /** Points the view at a place in the world, for pictures of something in particular. */
    lookAt?: (x: number, y: number, z: number) => void;
    setPausedForScreenshot?: (paused: boolean) => void;
    /** Distinct colours in the live frame. 1 means a blank picture. */
    countCanvasColours?: () => Promise<number>;
  }
}

const two = (n: number): number => Math.round(n * 100) / 100;

export function installHooks(app: App): void {
  window.Constants = Constants;
  window.__GAME_STATE__ = app.game;
  window.seed = (n) => app.reseed(n);
  window.advanceTime = (ms) => app.pump(Math.round((ms / 1000) * TICK_RATE));
  window.lookAt = (x, y, z) => app.lookAt(x, y, z);
  window.setPausedForScreenshot = (paused) => { app.frozen = paused; };
  window.countCanvasColours = async () => {
    // Read straight after drawing: the browser clears the picture once it has been shown.
    app.redraw();
    const { renderer } = app.view, gl = renderer.getContext(), { width, height } = renderer.domElement;
    const px = new Uint8Array(width * height * 4), seen = new Set<number>();
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < px.length; i += 4 * 997) seen.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    return seen.size;
  };
  window.__gameState = () => {
    const { game, view } = app, w = game.world ?? null, count = (kind: string) => w?.actors.filter((a) => a.alive && a.kind === kind).length ?? 0;
    const { camera } = view.rig, body = w?.player.holder.body;
    return {
      coords: 'x:right y:up z:towards the camera at yaw 0, metres; angles in radians, yaw 0 looks along -z',
      mode: app.paused ? 'paused' : game.phase,
      // The rest describes `game.world`. While this is true the picture does not show it yet.
      loading: app.loading,
      scenario: app.ask.scenario, seed: game.run?.seed ?? null, room: game.run?.room ?? null, arena: game.run?.arena ?? null,
      sprint: w?.sprint ? { id: w.sprint.id, way: w.sprint.reached, of: w.sprint.ways.length - 1, progress: two(w.sprint.progress), falls: w.sprint.falls } : null,
      tick: w?.tick ?? 0, timeScale: w?.timeScale ?? 1,
      player: w && {
        x: two(body.pos.x), y: two(body.pos.y), z: two(body.pos.z), yaw: two(camera.rotation.y), pitch: two(camera.rotation.x),
        doing: w.player.mode.k, health: Math.round(w.player.pilot.hp), titan: w.player.pilot.seat ? body.def : null, hull: w.player.pilot.seat ? Math.round(body.hp) : null,
        chain: w.player.holder.chain, gun: w.player.guns[w.player.hand]?.id ?? null, ammo: w.player.guns[w.player.hand]?.ammo ?? null,
      },
      alive: { troopers: count('trooper'), climbers: count('swarm'), drones: count('drone'), titans: count('titan'), bosses: count('boss'), shots: w?.shots.length ?? 0, zones: w?.zones.length ?? 0, ...view.counts },
      upgrades: game.run?.upgrades ?? [],
      cards: game.cards.map((c) => c.name), doors: game.doors.map((_, i) => game.doorText(i).title),
      score: game.tally.kills,
      frames: app.frames,
      render: {
        // The dearest of the last 120 frames, so a check cannot happen to land on a quiet one.
        ...view.peak, now: { drawCalls: view.stats.drawCalls, triangles: view.stats.triangles },
        geometries: view.renderer.info.memory.geometries, textures: view.renderer.info.memory.textures, programs: view.renderer.info.programs.length,
        ...view.lights(),
      },
    };
  };
}
