// Demo game: collect cubes before the clock runs out. Small on purpose — it
// exists to prove the whole pipeline (renderer, loop, input, HUD, audio, and
// the test hooks) works offline, and to keep tests/invariants.spec.ts green.
//
// Replace the game, KEEP: the renderer setup, the fixed-timestep loop, and the
// window.__* test hooks at the bottom. Those are the contract.
import * as THREE from 'three';
import { GameState } from './game/state';
import { Constants } from './game/constants';
import { range, setSeed } from './game/random';

const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;

// --- Renderer / scene / camera -------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap is deprecated (r185)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10131a);
scene.fog = new THREE.Fog(0x10131a, 24, 70);

// Steep angle keeps the whole arena readable — a low oblique camera squeezes the
// far edge into the horizon and the player vanishes into it.
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 21, 13);
camera.lookAt(0, 0, 0);

// --- Lights ----------------------------------------------------------------
scene.add(new THREE.HemisphereLight(0x8899ff, 0x223311, 0.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.5);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.camera.left = sun.shadow.camera.bottom = -14;
sun.shadow.camera.right = sun.shadow.camera.top = 14;
scene.add(sun);

// --- World (procedural only — nothing is downloaded) ------------------------
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(Constants.ARENA_HALF * 2, Constants.ARENA_HALF * 2),
  new THREE.MeshStandardMaterial({ color: 0x2e4a3a, roughness: 0.95 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const player = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.4 }),
);
player.position.set(0, 0.5, 0);
player.castShadow = true;
scene.add(player);

const pickup = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.45, 0),
  new THREE.MeshStandardMaterial({ color: 0x63d2ff, emissive: 0x1b6b8f, roughness: 0.3 }),
);
pickup.castShadow = true;
scene.add(pickup);

const state = new GameState();

function placePickup(): void {
  const r = Constants.ARENA_HALF - 1.5;
  pickup.position.set(range(-r, r), 0.65, range(-r, r));
}
placePickup();

// --- Audio: synthesized, no files. Must init on a user gesture. ------------
let actx: AudioContext | null = null;
function beep(freq: number, dur = 0.09, type: OscillatorType = 'square', vol = 0.15): void {
  if (state.isMuted) return;
  if (!actx) actx = new AudioContext();
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g).connect(actx.destination);
  o.start();
  o.stop(actx.currentTime + dur);
}

// --- Input -----------------------------------------------------------------
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  // Discrete actions belong on the event, not in the poll loop, or they repeat.
  if (e.code === 'Space' && !state.started) startRun();
  if (e.code === 'KeyR' && state.gameOver) startRun();
  if (e.code === 'KeyM') {
    state.toggleMute();
    if (!state.isMuted) beep(660);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

function startRun(): void {
  state.start();
  player.position.set(0, 0.5, 0);
  placePickup();
  beep(520);
}

// --- HUD (plain HTML — crisper and simpler than in-world text) --------------
function drawHud(): void {
  const s = state;
  if (s.phase === 'menu') {
    hud.innerHTML = `<div class="c"><h1>CUBE COLLECTOR</h1>
      <p>Collect ${Constants.TARGET_SCORE} shards before the clock runs out.</p>
      <p><b>WASD</b> move &middot; <b>Space</b> start &middot; <b>M</b> mute</p></div>`;
  } else if (s.phase === 'playing') {
    hud.innerHTML = `<div class="t">Score ${s.score}/${Constants.TARGET_SCORE}
      &nbsp;&nbsp; Time ${s.timeLeft.toFixed(1)}s ${s.isMuted ? '&nbsp; 🔇' : ''}</div>`;
  } else {
    hud.innerHTML = `<div class="c"><h1>${s.result === 'win' ? 'YOU WIN' : 'GAME OVER'}</h1>
      <p>Score ${s.score} &middot; Best ${s.bestScore}</p>
      <p><b>PLAY AGAIN</b> — press <b>R</b></p></div>`;
  }
}

// --- Game loop: fixed timestep for logic, render every frame ---------------
const timer = new THREE.Timer(); // THREE.Clock is deprecated (r183)
const STEP = 1 / 60;
let accumulator = 0;

function update(dt: number): void {
  state.tick(dt);
  if (!state.started) return;

  const v = Constants.PLAYER_SPEED * dt;
  if (keys.has('KeyW') || keys.has('ArrowUp')) player.position.z -= v;
  if (keys.has('KeyS') || keys.has('ArrowDown')) player.position.z += v;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) player.position.x -= v;
  if (keys.has('KeyD') || keys.has('ArrowRight')) player.position.x += v;

  const lim = Constants.ARENA_HALF - 0.5;
  player.position.x = THREE.MathUtils.clamp(player.position.x, -lim, lim);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -lim, lim);

  if (player.position.distanceTo(pickup.position) < Constants.PICKUP_RADIUS) {
    state.collect();
    placePickup();
    beep(880);
    if (state.gameOver) beep(1180, 0.25, 'triangle');
  }
}

// Pixel sampling must happen INSIDE the loop, immediately after render:
// WebGL clears the drawing buffer between frames (preserveDrawingBuffer is
// false by default), so a readPixels from outside the loop returns blank.
let pixelRequest: ((n: number) => void) | null = null;
function samplePixelsAfterRender(): void {
  if (!pixelRequest) return;
  const gl = renderer.getContext();
  const { width, height } = renderer.domElement;
  const px = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const seen = new Set<string>();
  for (let i = 0; i < px.length; i += 4 * 997) seen.add(`${px[i]},${px[i + 1]},${px[i + 2]}`);
  pixelRequest(seen.size);
  pixelRequest = null;
}

renderer.setAnimationLoop(() => {
  timer.update();
  accumulator += Math.min(timer.getDelta(), 0.25);
  while (accumulator >= STEP) {
    update(STEP);
    accumulator -= STEP;
  }
  // __TEST_MODE__ freezes idle animation so screenshots are comparable.
  if (!window.__TEST_MODE__) pickup.rotation.y += 0.02;
  player.rotation.y = Math.atan2(pickup.position.x - player.position.x, pickup.position.z - player.position.z);
  drawHud();
  renderer.render(scene, camera);
  samplePixelsAfterRender();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Test hooks — THE CONTRACT. Keep these working in any game you build. ---
declare global {
  interface Window {
    __gameReady?: boolean;
    __gameState?: () => unknown;
    __GAME_STATE__?: GameState;
    __TEST_MODE__?: boolean;
    advanceTime?: (ms: number) => Promise<void>;
    seed?: (n: number) => void;
    setPausedForScreenshot?: (paused: boolean) => void;
    /** Distinct colours sampled from the live frame. 1 = blank canvas. */
    countCanvasColours?: () => Promise<number>;
    Constants?: typeof Constants;
  }
}

window.__GAME_STATE__ = state;
window.Constants = Constants;
/** Reseed gameplay randomness so a run can be replayed exactly. */
window.seed = (n) => setSeed(n);
/** Freeze idle animation so visual comparisons are stable. */
window.setPausedForScreenshot = (paused) => {
  window.__TEST_MODE__ = paused;
};
/** Blank-canvas detector — the most common "looks done but isn't" failure. */
window.countCanvasColours = () =>
  new Promise<number>((resolve) => {
    pixelRequest = resolve;
  });

// Succinct, AI-readable snapshot. Declares its coordinate system so a reader
// can interpret positions without guessing. Extend as you add mechanics; keep
// it to what is CURRENT and relevant — no histories.
window.__gameState = () => ({
  coords: 'origin:center x:right y:up z:toward-camera',
  mode: state.phase,
  result: state.result,
  score: state.score,
  bestScore: state.bestScore,
  timeLeft: Math.round(state.timeLeft * 10) / 10,
  isMuted: state.isMuted,
  player: {
    x: Math.round(player.position.x * 100) / 100,
    z: Math.round(player.position.z * 100) / 100,
  },
  pickup: {
    x: Math.round(pickup.position.x * 100) / 100,
    z: Math.round(pickup.position.z * 100) / 100,
  },
  // Render cost. Unlike FPS, these numbers ARE valid headless (see
  // .claude/skills/verification/SKILL.md). `npm run check` warns when they are high.
  render: {
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    ...countLights(),
  },
});

/**
 * Count dynamic lights. `renderer.info` does not track these, but they are the
 * easiest way to wreck a three.js frame: the light count is compiled into every
 * material's shader, so changing it forces a recompile — a main-thread hitch.
 * Attach a PointLight to each bullet and you recompile on every spawn.
 *
 * Ambient and hemisphere lights are excluded: they add no per-fragment loop and
 * no shadow pass, so they are effectively free.
 */
function countLights(): { lights: number; shadowLights: number } {
  let lights = 0;
  let shadowLights = 0;
  scene.traverse((o) => {
    const l = o as THREE.Light;
    if (!l.isLight) return;
    if ((l as THREE.AmbientLight).isAmbientLight) return;
    if ((l as THREE.HemisphereLight).isHemisphereLight) return;
    lights++;
    if (l.castShadow) shadowLights++;
  });
  return { lights, shadowLights };
}

/** Advance real time by ms, letting the loop run. Used by scripted playtests. */
window.advanceTime = (ms) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    const step = () => (performance.now() - t0 >= ms ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

window.__gameReady = true;
