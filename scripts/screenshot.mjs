#!/usr/bin/env node
// Headless screenshot + game-state dump for checking the game by eye.
//
// Usage: npm run shot -- [options]
//   --wait <ms>      extra settle time before capture (default 1000)
//   --keys A,B,C     press these keys first, e.g. KeyW,KeyW,Space
//   --click x,y      click a viewport coordinate
//   --hold <code>    hold a key down for the whole --wait window (e.g. KeyW)
//   --seed <n>       deterministic run: seeds the game (window.seed) and Math.random
//   --scenario a,b   open the game in these situations, one after another: title, arena,
//                    titan, cockpit, boss, clear, stress. Several write shots/name-<scenario>.png.
//                    A scenario may carry more of the address, and its own ticks:
//                    "boss&boss=icebreaker&ticks=300"
//   --ticks <n>      run exactly n ticks of the game (60 = 1 s) before the picture
//   --fps            measure average FPS over 2s and print it
//   --out <path>     screenshot path (default shots/latest.png)
//   --preview        serve the production build instead of the dev server
//   --check          assert zero console errors, warn on high render counts.
//                    Without --scenario it tours the whole game
//
// Render counts are guides and never fail the check. The hard performance limit
// is frame rate in a real Chrome: scripts/fps.mjs.
//
// It always starts its OWN server on a free ephemeral port and verifies the
// page is this project (via the x-app-id meta tag) before trusting it. It will
// never attach to an unrelated dev server that happens to be running.
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createServer } from 'node:net';

// Browsers live inside node_modules (installed with PLAYWRIGHT_BROWSERS_PATH=0)
// so the whole project transfers as one folder. Must match at runtime.
process.env.PLAYWRIGHT_BROWSERS_PATH = '0';
const { chromium } = await import('playwright');

const APP_ID = 'hijack';
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const has = (name) => args.includes(`--${name}`);

// What --check looks at when no scenario is named: all four bosses, one in each biome, a bot
// playing from one room into the next, and the screens after a fight, a boss and a run.
const TOUR = [
  'title',
  'cockpit&titan=furnace&ticks=120',
  ...['icebreaker', 'distiller', 'stormcaller', 'colossus'].map((b) => `boss&boss=${b}&ticks=400`),
  'arena&bot=expert&seed=7&ticks=9000',
  // The run up to a boss, from its start to the gate, and an arena that changes.
  'sprint&bot=expert&ticks=1900', 'arena&arena=shipyard.drydock&change=now&ticks=900',
  'clear&room=0&ticks=400', 'clear&room=3&ticks=260', 'clear&room=15&ticks=400',
  'stress&ticks=300',
];

const out = resolve(opt('out', has('check') ? 'shots/check.png' : 'shots/latest.png'));
const waitMs = parseInt(opt('wait', '1000'), 10);
const keys = opt('keys', '');
const hold = opt('hold', '');
const click = opt('click', '');
const seed = opt('seed', '');
const ticks = parseInt(opt('ticks', '0'), 10);
const scenarios = opt('scenario', has('check') ? TOUR.join(',') : '').split(',');
mkdirSync(dirname(out), { recursive: true });

// Ask the OS for a free port so we can never collide with another dev server.
const freePort = await new Promise((res, rej) => {
  const s = createServer();
  s.on('error', rej);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => res(port));
  });
});
const url = `http://localhost:${freePort}/`;

// No reloading: a page being looked at must not restart because someone saved a file.
const vite = await import('vite');
const where = { port: freePort, strictPort: true };
const server = has('preview')
  ? await vite.preview({ preview: where, logLevel: 'error' })
  : await vite.createServer({ server: { ...where, hmr: false, watch: null }, logLevel: 'error' }).then((s) => s.listen());

let html = null;
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 500));
  html = await fetch(url, { signal: AbortSignal.timeout(2000) })
    .then((r) => r.text())
    .catch(() => null);
  if (html) break;
}
if (html === null) {
  console.error(`FAIL: dev server never came up on ${url}`);
  await server.close();
  process.exit(1);
}
if (!html.includes(APP_ID)) {
  console.error(`FAIL: ${url} is not this project (missing x-app-id="${APP_ID}").`);
  console.error('Refusing to screenshot an unrelated app.');
  await server.close();
  process.exit(1);
}

// Mulberry32 — deterministic Math.random so repeated runs are comparable.
const seedScript = (n) => `(() => {
  let s = ${n} >>> 0;
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__TEST_MODE__ = true;
})()`;

const browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`console.${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

// Accept KeyW / Digit5 / Space / ArrowUp style codes; map to playwright names.
const toKey = (c) =>
  c.startsWith('Key') ? c.slice(3).toLowerCase() : c.startsWith('Digit') ? c.slice(5) : c;

try {
  let bad = 0;
  if (seed) await page.addInitScript(seedScript(parseInt(seed, 10)));
  for (const scenario of scenarios) {
    problems.length = 0;
    if (scenarios.length > 1) console.log(`\n=== ${scenario} ===`);
    const [first, ...more] = scenario.split('&'), asked = new URLSearchParams(more.join('&'));
    const steps = parseInt(asked.get('ticks') ?? '', 10) || ticks;
    asked.delete('ticks');
    // Two of the same scenario get different names: boss-distiller, clear-3.
    const label = [first, ...[...asked.values()].map((v) => v.replace(/[^\w.-]/g, '-'))].join('-');
    const file = scenarios.length > 1 ? out.replace(/(\.png)?$/, `-${label}.png`) : out;
    await page.goto(scenario ? `${url}?scenario=${scenario}` : url, { waitUntil: 'load', timeout: 60000 });
    await page
      // Drawing in software on a busy machine, the first scene alone takes minutes to load.
      .waitForFunction(() => window.__gameReady === true, null, { timeout: 300000 })
      .catch(() => problems.push('warning: window.__gameReady never became true (set it after first render)'));
    if (seed) await page.evaluate((n) => window.seed?.(n), parseInt(seed, 10));

    for (const code of keys.split(',').filter(Boolean)) {
      await page.keyboard.down(toKey(code));
      await page.waitForTimeout(120);
      await page.keyboard.up(toKey(code));
      await page.waitForTimeout(80);
    }
    if (click) {
      const [x, y] = click.split(',').map(Number);
      await page.mouse.click(x, y);
    }

    if (steps) await page.evaluate((ms) => window.advanceTime(ms), (steps * 1000) / 60);
    if (hold) await page.keyboard.down(toKey(hold));
    await page.waitForTimeout(waitMs);
    if (hold) await page.keyboard.up(toKey(hold));

    if (has('fps')) {
      const fps = await page.evaluate(
        () =>
          new Promise((res) => {
            let frames = 0;
            const t0 = performance.now();
            const step = () => {
              frames++;
              if (performance.now() - t0 < 2000) requestAnimationFrame(step);
              else res(Math.round((frames / (performance.now() - t0)) * 1000));
            };
            requestAnimationFrame(step);
          }),
      );
      // Headless renders via SwiftShader (software). Treat this as "does the loop
      // run at all", NOT as a performance measurement. Use the drawCalls /
      // triangles in gameState for real perf signal.
      console.log(`fps: ${fps} (software rasteriser — smoke test only, not a perf number)`);
    }

    await page.screenshot({ path: file });
    const state = await page.evaluate(() => (window.__gameState ? window.__gameState() : null));
    console.log(`screenshot: ${file}`);
    console.log(`gameState: ${JSON.stringify(state, null, 2)}`);
    if (problems.length) {
      console.log('--- page problems ---');
      for (const p of problems) console.log(p);
    }

    if (has('check')) {
      // Console errors fail. High render counts only warn: they say where to look
      // when `npm run fps` fails.
      const GUIDES = [
        ['drawCalls', 500],
        ['triangles', 1_500_000],
        ['lights', 16],
        ['shadowLights', 4],
      ];
      const r = state?.render ?? {};

      console.log('--- check ---');
      for (const [key, guide] of GUIDES) {
        const v = r[key];
        if (typeof v !== 'number') {
          // A silently absent counter is worse than no check: the output reads as
          // covered while nothing is being measured. Missing means failing.
          console.log(`  FAIL ${key}: not reported by __gameState().render — add it`);
          bad++;
          continue;
        }
        if (v > guide) console.log(`  warn ${key}: ${v}, above the ${guide} guide. Run npm run fps`);
        else console.log(`  ok   ${key}: ${v} (guide ${guide})`);
      }

      // Warnings are noise; errors are not. Only errors fail.
      const errors = problems.filter((p) => !p.startsWith('console.warning'));
      if (errors.length) {
        console.log(`  FAIL console: ${errors.length} error(s)`);
        bad++;
      } else console.log('  ok   console: no errors');
    }
  }
  if (bad) {
    console.log('\ncheck FAILED');
    process.exitCode = 1;
  } else if (has('check')) console.log('\ncheck clean');
} finally {
  await browser.close();
  await server.close();
}
// Vite keeps a few handles open; nothing is left to wait for.
process.exit();
