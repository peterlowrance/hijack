// The Colossus: a fortress with a city stacked on its back, on four legs that reach out like
// a spider's. It is not posed by the titan animator: `colossus/model.ts` does that, following
// the simulation. Drawn in metres, see `colossus/layout.ts`.
import { bossLook } from '../define';
import { drawBody } from './colossus/body';
import { LIFT, U } from './colossus/layout';
import { drawLegs } from './colossus/legs';

const NONE = { kind: 'none', pauldron: 'none' } as const;

export default bossLook({
  recipe: {
    id: 'colossus', name: 'Colossus',
    torso: { kind: 'bulk', custom: drawBody }, legs: { kind: 'quad', custom: drawLegs },
    armR: NONE, armL: NONE, back: { kind: 'none' },
    stance: { hipHeight: LIFT * U, spread: 1, lean: 0 },
    // Nearly black against the orange sand, with bone-white where the light falls and lamps behind every window.
    paint: {
      body: [0x070a0e, 0x1d3f48, 0x5c9296, 0xf8eed4], dark: [0x05070a, 0x0c1b22, 0x15323b, 0x6fa3a2],
      frame: [0x040507, 0x0a1318, 0x18323b, 0x3c6a70], glow: 0xffd27a, value: 0,
    },
  },
});
