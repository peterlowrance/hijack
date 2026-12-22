import type { InkRampColors } from '../ink';
import { roundedPoly, type V3 } from './rig';

/** Everything that makes one titan's cockpit differ from the next. Decimetres, seen from the seat. */
export interface CockpitStyle {
  /** Inks: solid shadow, shade, paint, lit paint. */
  colors: InkRampColors;
  /** Windscreen: half widths, bottom and top edge, corner radius. Every one shows about 45% of a 16:9 screen. */
  window: { top: number; bottom: number; y0: number; y1: number; round: number };
  /** Struts across the edges of the glass, or clamps around it. None come near the middle. */
  bars: 'none' | 'post' | 'brow' | 'cross' | 'ribs' | 'clamps';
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

const GUN: ArmPlacement = { at: [24.5, -8.6, -28], inward: 0.56, up: 0.02, scale: 0.92 };

export const COCKPITS = {
  minigun: {
    colors: [0x0b0a1c, 0x2b2a55, 0xc2432f, 0xff9a5c], window: { top: 7.7, bottom: 6.2, y0: -2.95, y1: 4.0, round: 1.3 },
    bars: 'none', sideWindows: true, display: 0xffb347, key: [-0.3, 0.75, 0.6], right: GUN,
  },
  railgun: {
    colors: [0x0a0a20, 0x35307e, 0x8a80dc, 0xe6e0ff], window: { top: 8.3, bottom: 8.0, y0: -2.9, y1: 3.5, round: 0.8 },
    bars: 'brow', sideWindows: true, display: 0xfff07a, key: [0.35, 0.8, 0.5], right: { at: [27, -9, -18], inward: 0.42, up: 0.04, scale: 0.8 },
  },
  furnace: {
    colors: [0x140705, 0x5c2015, 0xc7702a, 0xffc861], window: { top: 8.0, bottom: 8.0, y0: -2.95, y1: 4.1, round: 9 },
    bars: 'clamps', sideWindows: false, display: 0xff7a1a, key: [0, -0.35, 0.8], right: GUN, left: GUN,
  },
  artillery: {
    colors: [0x0d1207, 0x3b4a20, 0x8c9a4e, 0xf0ecd2], window: { top: 7.0, bottom: 6.85, y0: -2.95, y1: 4.0, round: 0.5 },
    bars: 'post', sideWindows: true, display: 0xc8f05a, key: [0.4, 0.9, 0.3], right: { at: [28.5, 15.5, -34], inward: 0.2, up: 0.06 }, left: { at: [28.5, 15.5, -34], inward: 0.2, up: 0.06 },
  },
  duelist: {
    colors: [0x12050d, 0x4a1230, 0xc02a44, 0xffb0a0], window: { top: 8.5, bottom: 5.3, y0: -2.95, y1: 4.1, round: 0.9 },
    bars: 'none', sideWindows: true, display: 0xffe9d0, key: [-0.6, 0.7, 0.4], right: { at: [25, -15, -25], inward: 0.34, up: 0.42, scale: 0.8 },
  },
  bulwark: {
    colors: [0x060f1c, 0x1f4870, 0x6f9fc8, 0xe4f3ff], window: { top: 7.75, bottom: 7.4, y0: -2.95, y1: 4.1, round: 0.6 },
    bars: 'cross', sideWindows: false, display: 0x9fe4ff, key: [0.2, 0.9, 0.5], right: { at: [25.5, -10.5, -28], inward: 0.38, up: 0.05, scale: 0.82 }, left: { at: [23, -7, -20], inward: 0.12, up: 0.05, scale: 0.9 },
  },
  tesla: {
    colors: [0x0a0824, 0x2e2a92, 0x625ff0, 0xc9ccff], window: { top: 7.35, bottom: 7.35, y0: -2.95, y1: 4.0, round: 3.2 },
    bars: 'none', sideWindows: true, display: 0xffee55, key: [0, 0.6, 0.8], right: { at: [15, -5.5, -28], inward: 0.2, up: 0.4 }, left: { at: [15, -5.5, -28], inward: 0.2, up: 0.4 },
  },
  bomber: {
    colors: [0x04141c, 0x14505e, 0x2ea890, 0xd2fff0], window: { top: 6.4, bottom: 8.0, y0: -2.95, y1: 4.0, round: 1.4 },
    bars: 'ribs', sideWindows: true, display: 0xffb347, key: [-0.4, 0.8, 0.45], right: { ...GUN, at: [27, -10, -28] }, left: { ...GUN, at: [27, -10, -28] },
  },
} as const satisfies Record<string, CockpitStyle>;

export type CockpitId = keyof typeof COCKPITS;

/** Points in each corner of a windscreen: a round one needs more. */
export const arc = (w: CockpitStyle['window']): number => (w.round > 3 ? 7 : 4);
/** The outline of the glass, counter-clockwise from the bottom right. */
export function windowShape(w: CockpitStyle['window']): [number, number][] {
  return roundedPoly([[w.bottom, w.y0], [w.top, w.y1], [-w.top, w.y1], [-w.bottom, w.y0]], w.round, arc(w));
}
