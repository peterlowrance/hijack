import type { InkRampColors } from '../ink';
import type { V3 } from './rig';

/** Everything that makes one titan's cockpit differ from the next. Decimetres, seen from the seat. */
export interface CockpitStyle {
  /** Inks: solid shadow, shade, paint, lit paint. */
  colors: InkRampColors;
  /** Windscreen: half widths, bottom and top edge, corner radius. */
  window: { top: number; bottom: number; y0: number; y1: number; round: number };
  /** Struts across the glass. */
  bars: 'none' | 'post' | 'brow' | 'cross' | 'ribs';
  sideWindows: boolean;
  /** Colour of the code pad, dials and small lights. */
  display: number;
  /** Where the light inside comes from. */
  key: V3;
  /** Which arms to show outside, and where the elbow sits. Missing means nothing on that side. */
  right?: ArmPlacement;
  left?: ArmPlacement;
}
export interface ArmPlacement {
  at: V3;
  /** Turned towards the middle of the view, radians. */
  inward: number;
  up?: number;
  scale?: number;
}

const GUN: ArmPlacement = { at: [22.5, -7.5, -28], inward: 0.6, up: 0.02, scale: 0.92 };

export const COCKPITS = {
  minigun: {
    colors: [0x0b0a1c, 0x2b2a55, 0xc2432f, 0xff9a5c], window: { top: 5.5, bottom: 3.9, y0: -2.7, y1: 4.1, round: 1.1 },
    bars: 'none', sideWindows: true, display: 0xffb347, key: [-0.3, 0.75, 0.6], right: GUN,
  },
  railgun: {
    colors: [0x0a0a20, 0x35307e, 0x8a80dc, 0xe6e0ff], window: { top: 6.1, bottom: 4.6, y0: -2.5, y1: 2.9, round: 0.7 },
    bars: 'brow', sideWindows: true, display: 0xfff07a, key: [0.35, 0.8, 0.5], right: { at: [27, -9, -18], inward: 0.42, up: 0.04, scale: 0.8 },
  },
  furnace: {
    colors: [0x140705, 0x5c2015, 0xc7702a, 0xffc861], window: { top: 4.5, bottom: 4.5, y0: -2.5, y1: 3.7, round: 2.6 },
    bars: 'ribs', sideWindows: false, display: 0xff7a1a, key: [0, -0.35, 0.8], right: GUN, left: GUN,
  },
  artillery: {
    colors: [0x0d1207, 0x3b4a20, 0x8c9a4e, 0xf0ecd2], window: { top: 5.8, bottom: 5.4, y0: -2.5, y1: 3.2, round: 0.5 },
    bars: 'post', sideWindows: true, display: 0xc8f05a, key: [0.4, 0.9, 0.3], right: { at: [25, 13, -34], inward: 0.2, up: 0.06 }, left: { at: [25, 13, -34], inward: 0.2, up: 0.06 },
  },
  duelist: {
    colors: [0x12050d, 0x4a1230, 0xc02a44, 0xffb0a0], window: { top: 6.5, bottom: 3.2, y0: -2.8, y1: 3.9, round: 0.8 },
    bars: 'none', sideWindows: true, display: 0xffe9d0, key: [-0.6, 0.7, 0.4], right: { at: [25, -15, -25], inward: 0.34, up: 0.42, scale: 0.8 },
  },
  bulwark: {
    colors: [0x060f1c, 0x1f4870, 0x6f9fc8, 0xe4f3ff], window: { top: 5.2, bottom: 4.7, y0: -2.3, y1: 2.6, round: 0.6 },
    bars: 'cross', sideWindows: false, display: 0x9fe4ff, key: [0.2, 0.9, 0.5], right: { at: [25.5, -10.5, -28], inward: 0.38, up: 0.05, scale: 0.82 }, left: { at: [23, -7, -20], inward: 0.12, up: 0.05, scale: 0.9 },
  },
  tesla: {
    colors: [0x0a0824, 0x2e2a92, 0x625ff0, 0xc9ccff], window: { top: 5.6, bottom: 5.6, y0: -2.6, y1: 4.0, round: 3.0 },
    bars: 'none', sideWindows: true, display: 0xffee55, key: [0, 0.6, 0.8], right: { at: [15, -5.5, -28], inward: 0.2, up: 0.4 }, left: { at: [15, -5.5, -28], inward: 0.2, up: 0.4 },
  },
  bomber: {
    colors: [0x04141c, 0x14505e, 0x2ea890, 0xd2fff0], window: { top: 4.6, bottom: 5.8, y0: -2.7, y1: 4.0, round: 1.4 },
    bars: 'ribs', sideWindows: true, display: 0xffb347, key: [-0.4, 0.8, 0.45], right: GUN, left: GUN,
  },
} as const satisfies Record<string, CockpitStyle>;

export type CockpitId = keyof typeof COCKPITS;
