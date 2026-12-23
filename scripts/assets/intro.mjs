// Draws the panels of the intro (src/ui/screens/intro.ts). Run from the repo root, with the media
// server's address in MEDIA_SERVER (or node --env-file=private/media.env):
//
//   node scripts/assets/intro.mjs                 every panel, two takes each, into shots/intro
//   node scripts/assets/intro.mjs --only walk --seeds 5,6
//
// Pick one take of each and cut it down: ffmpeg -i shots/intro/walk-777.jpg -vf scale=1280:-1 -quality 82 src/ui/art/intro-walk.webp
import { existsSync, mkdirSync } from 'node:fs';
import { download, finish, lookUp, SERVERS, submit } from './voice-lib.mjs';

const STYLE = 'Bold screen-printed comic-book concept art for a sci-fi video game, stylized flat colour planes, hard-edged simplified shapes, heavy black ink shadows, coarse halftone dots across the sky and light falloff, slightly misregistered print edges, rough ink hatching, metalcore gig poster energy. ';
const PANELS = {
  turn: 'Night in a modern city street seen from the ground. Three giant armoured war robots, each as tall as a six-storey building, stand over the street with glowing red visors, one fist smashed into the road. Tiny people run toward the viewer past abandoned cars. Limited palette: deep navy, coral red, warm cream.',
  note: 'A dark city square at night. Every giant billboard and screen on every building shows the same single symbol, a big round power button icon glowing coral red. A small crowd stands with their backs to the viewer, looking up, lit red. Limited palette: black, coral red, warm cream.',
  walk: 'A colossal walking fortress machine on six huge legs, taller than mountains, strides across an orange desert toward a small bright city on the horizon. Dust clouds around its feet, a turquoise sky, long shadows. Seen from far away and very wide. Limited palette: burnt orange, ochre, turquoise, black.',
  climb: 'A lone hacker in a hooded flight jacket and helmet swings through the air on a glowing cable shot from a wrist launcher, flying up toward the chest hatch of a giant armoured war robot. Dramatic low angle, city rooftops far below, the hatch glows hot magenta. Limited palette: deep navy, mint green, hot magenta, cream.',
  thrown: 'A giant armoured war robot in a snowy frozen shipyard hurls a lone hacker in a hooded flight jacket and helmet away from its chest. The hacker tumbles through the air toward the viewer, arms and legs flung wide, a snapped cable whipping behind. The robot leans forward with its arm still swinging, its chest hatch shut. Ships and cranes behind, ice on the ground. Dramatic low angle, speed lines. Limited palette: icy teal, deep navy, hot magenta, cream.',
};

const args = process.argv.slice(2), option = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1]; };
const only = option('only')?.split(',') ?? Object.keys(PANELS), seeds = (option('seeds') ?? '777,12').split(',').map(Number);
mkdirSync('shots/intro', { recursive: true });
for (const id of only) for (const seed of seeds) {
  const file = `shots/intro/${id}-${seed}.jpg`;
  if (existsSync(file)) continue;
  const prompt = STYLE + PANELS[id];
  // Stopped in the middle? The job on the server is still the one to wait for.
  await download(await finish(SERVERS[0], await lookUp(SERVERS[0], prompt, seed) ?? await submit(SERVERS[0], '/generate_image', { prompt, size: '1536x864', model: 'krea2', seed })), file);
  console.log(file);
}
