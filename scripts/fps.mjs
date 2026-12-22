#!/usr/bin/env node
// The hard performance gate: frame rate in a REAL Chrome on a real GPU.
//
// Attaches to a Chrome that is already running the game with remote debugging
// (see the chrome-debug skill) and measures whatever is happening on screen.
// Get the game into its busiest moment first, then:
//
//   npm run fps                          # 15 s sample, port 9222
//   npm run fps -- --seconds 30 --port 9223
//
// Fails when the average is under 30 fps, or when any frame takes over 50 ms
// (a visible hitch). 60 fps is the target, reported but not required. Refuses to judge a software renderer or a hidden tab,
// because both give meaningless numbers.
process.env.PLAYWRIGHT_BROWSERS_PATH = '0';
const { chromium } = await import('playwright');

const MIN_FPS = 30;
const TARGET_FPS = 60;
const HITCH_MS = 50;
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const seconds = Number(opt('seconds', '15'));
const port = opt('port', '9222');
const cannotJudge = (why) => {
  console.error(`cannot measure: ${why}`);
  process.exit(2);
};

const browser = await chromium
  .connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5000 })
  .catch(() => cannotJudge(`no Chrome with remote debugging on port ${port}`));

let page = null;
for (const p of browser.contexts().flatMap((c) => c.pages())) {
  const isGame = await p
    .evaluate(() => document.querySelector('meta[name="x-app-id"]')?.content === 'threejs-agent-skeleton')
    .catch(() => false);
  if (isGame) page = p;
}
if (!page) cannotJudge('no open tab is running this game');
await page.bringToFront();

const r = await page.evaluate(
  (ms) =>
    new Promise((done) => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const frames = [];
      let hidden = document.hidden;
      let last = 0;
      const giveUp = setTimeout(() => done({ gpu, frames, hidden: true }), ms * 2 + 2000);
      const step = (t) => {
        if (last) frames.push(t - last);
        last = t;
        hidden ||= document.hidden;
        if (frames.reduce((a, b) => a + b, 0) < ms) return requestAnimationFrame(step);
        clearTimeout(giveUp);
        done({ gpu, frames, hidden, render: window.__gameState?.().render });
      };
      requestAnimationFrame(step);
    }),
  seconds * 1000,
);

if (/swiftshader|llvmpipe|software|basic render/i.test(r.gpu)) cannotJudge(`software renderer (${r.gpu})`);
if (r.hidden) cannotJudge('the tab was hidden or stopped drawing, keep the window visible');

const sorted = [...r.frames].sort((a, b) => a - b);
const total = r.frames.reduce((a, b) => a + b, 0);
const fps = (r.frames.length / total) * 1000;
const p99 = sorted[Math.floor(sorted.length * 0.99)];
const hitches = r.frames.filter((f) => f > HITCH_MS).length;

console.log(`gpu:      ${r.gpu}`);
console.log(`average:  ${fps.toFixed(1)} fps over ${(total / 1000).toFixed(1)} s (need ${MIN_FPS}, target ${TARGET_FPS})`);
console.log(`99% of frames under ${p99.toFixed(1)} ms, worst ${sorted.at(-1).toFixed(1)} ms`);
console.log(`hitches:  ${hitches} over ${HITCH_MS} ms (need 0)`);
if (r.render) console.log(`scene:    ${JSON.stringify(r.render)}`);

const ok = fps >= MIN_FPS && hitches === 0;
// Vsync at 60 Hz averages a hair under 60, so allow one frame per second.
const onTarget = fps >= TARGET_FPS - 1;
console.log(ok ? `\nfps gate passed${onTarget ? ', on target' : ', below the target'}` : '\nfps gate FAILED');
process.exit(ok ? 0 : 1);
