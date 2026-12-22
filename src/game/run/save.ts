// The save: one JSON string. The app decides where it lives.
import { Content } from '../core/registry';
import { BOOST_SLOTS, BOOSTS, MODES } from './modes';
import { newCareer, type Career } from './state';

export interface Save {
  version: number;
  career: Career;
  /** Hardest mode that is open, and the one picked last. */
  opened: number; mode: number;
  /** Boosts to bring, and the gun to start with. */
  boosts: string[]; gun: string | null;
  /** A part torn off the Colossus, bolted on for the next run only. */
  trophy: string | null;
  /** Crew lines already played, so they do not repeat. */
  heard: string[];
  /** Whatever the settings screen wants kept. The rules never read it. */
  settings: Record<string, unknown>;
}

/** Change this whenever Save or Career changes shape. A save with any other number is thrown away. */
export const SAVE_VERSION = 1;
export const newSave = (): Save => ({
  version: SAVE_VERSION, career: newCareer(), opened: 0, mode: 0, boosts: [], gun: null, trophy: null, heard: [], settings: {},
});

export const writeSave = (save: Save): string => JSON.stringify(save);

/** Never throws: a missing, damaged or different save is a fresh start. */
export function readSave(text: string | null | undefined): Save {
  let s: Save;
  try { s = JSON.parse(text); } catch { return newSave(); }
  if (s?.version !== SAVE_VERSION || !sameShape(newSave(), s)) return newSave();
  // Choices that no longer exist are dropped, or the first run would fail to start.
  s.opened = Math.min(s.opened, MODES.length - 1);
  s.mode = Math.max(0, Math.min(s.mode, s.opened));
  s.boosts = s.boosts.filter((id) => BOOSTS.some((b) => b.id === id && b.when(s.career))).slice(0, BOOST_SLOTS);
  if (!Content.weapons.has(s.gun)) s.gun = null;
  if (!Content.parts.has(s.trophy)) s.trophy = null;
  return s;
}

/** Has every field of the model, with the same kind of value in it. */
function sameShape(model: object, got: object): boolean {
  return Object.entries(model).every(([k, want]) => {
    const have = (got as Record<string, unknown>)[k];
    if (want === null) return have === null || typeof have === 'string';
    if (typeof want === 'number') return Number.isFinite(have);
    if (Array.isArray(want)) return Array.isArray(have);
    return !!have && typeof have === 'object' && !Array.isArray(have) && sameShape(want, have);
  });
}
