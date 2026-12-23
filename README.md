# HIJACK

**[Play it in your browser](https://peterlowrance.github.io/hijack/)** (desktop, keyboard and mouse)

Hack giant war machines. Wreck everything. Eject into the next one.

![The title screen: a giant red war machine with a minigun for an arm](docs/screenshots/title.webp)

HIJACK is a first-person roguelite drawn like a screen-printed comic. On foot you are fast and
fragile. Stun a titan, grapple onto it, rip the hatch off and throw out the pilot, and it is yours
until it blows up. Before it does, type its eject code: that fires its biggest attack, destroys the
titan, and launches you at the next one.

A full run takes 25 to 30 minutes: four places, four bosses, eight kinds of titan to hack, and
upgrades that stack.

| In a titan | Fighting a boss |
|---|---|
| ![Inside a titan with two flamethrowers](docs/screenshots/cockpit.webp) | ![The Distiller, a walking chemical plant](docs/screenshots/distiller.webp) |

## Controls

| Key | On foot | In a titan |
|---|---|---|
| WASD, mouse | Move, look | Move, look |
| Left click | Shoot | Shoot |
| Right click | Grapple | The titan's power |
| Space | Jump, double jump | Stomp |
| Shift | Dash | Dash |
| C | Slide | |
| F | Melee, and finishers on flashing enemies, which heal you | Boss arms, once you have some |
| E | Rip the hatch | Hold to climb out |
| Q | | Hold, then type the arrows with WASD to eject |
| R | Reload | |
| 1, 2, wheel | Switch weapon | |

All of them can be changed in the settings, along with screen shake, flashes and sharpness.

## Run it yourself

Needs Node 20.19 or newer.

```bash
npm ci
npm run dev        # then open the address it prints
npm run build      # a static site in dist/, for any web host
npm test
```

Every push to `main` is published to GitHub Pages by `.github/workflows/pages.yml`.

## How it is made

[three.js](https://threejs.org) and TypeScript, with no game engine. The rules in `src/game` run
without a browser, so bots can play hundreds of runs to check the balance. The entry point is
`src/main.ts`, everything you see is drawn in `src/render`, and each titan, boss, weapon and
upgrade is one file in `src/game/content`.

## Licence

The code is [MIT](LICENSE). Music, voices, pictures and packs have their own terms, see below.

## Credits

- Code written with Claude Code.
- Music generated with [ACE Music](https://acemusic.ai). Voices and pictures are AI-generated too.
- Soldier animations from [Quaternius](https://quaternius.com) and some sound effects from [Kenney](https://kenney.nl), both CC0.
- Drawn with three.js, MIT licence (`public/THREEJS-LICENSE.txt`).
- Text set in a cut-down Ubuntu Sans (`public/fonts/LICENCE.txt`).
