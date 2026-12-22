// Bar arithmetic for the music player. Pure, so it can be checked without audio.

export const beatSeconds = (bpm: number) => 60 / bpm;
export const barSeconds = (bpm: number, beatsPerBar: number) => (60 * beatsPerBar) / bpm;

/** The first grid line at or after `earliest`, on a grid of `unit` seconds from `origin`. */
export function nextLine(earliest: number, origin: number, unit: number): number {
  return origin + Math.max(0, Math.ceil((earliest - origin) / unit - 1e-6)) * unit;
}

/** How far into a loop of `length` seconds the song is at `time`. */
export function loopPosition(time: number, origin: number, length: number): number {
  const p = (((time - origin) % length) + length) % length;
  return length - p < 1e-6 ? 0 : p;
}
