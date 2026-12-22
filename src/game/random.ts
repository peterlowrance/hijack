// Route ALL gameplay randomness through this, never bare Math.random(). A
// seeded generator is what makes a run reproducible — without it, a failing
// playtest can't be replayed and every visual test is flaky.
//
// mulberry32: small, fast, good enough for games.
export function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The generator the game actually uses. Reseed via window.seed(n) in tests. */
export let random = createSeededRandom(1);

export function setSeed(seed: number): void {
  random = createSeededRandom(seed);
}

/** Uniform float in [min, max). */
export function range(min: number, max: number): number {
  return min + random() * (max - min);
}
