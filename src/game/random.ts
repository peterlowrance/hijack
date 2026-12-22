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

/**
 * One named stream of random numbers. The simulation uses these, never the
 * global above, so two runs in one process cannot disturb each other. Streams
 * from the same seed but different names are unrelated: a missed shot (combat)
 * can never change which doors are offered (run).
 */
export class Rng {
  private s: number;
  constructor(seed: number, name: string) {
    let h = seed >>> 0;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0;
    this.s = h;
  }
  /** Visible so a world hash can include it. */
  get state(): number {
    return this.s;
  }
  /** Uniform in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  /** Whole number in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(from: readonly T[]): T | undefined {
    return from[this.int(from.length)];
  }
  /** Up to n different entries, likelier ones first by weight. */
  sample<T>(from: readonly T[], n: number, weight: (t: T) => number = () => 1): T[] {
    const left = from.filter((t) => weight(t) > 0);
    const out: T[] = [];
    while (out.length < n && left.length) {
      let r = this.next() * left.reduce((sum, t) => sum + weight(t), 0);
      let i = 0;
      while (i < left.length - 1 && (r -= weight(left[i])) >= 0) i++;
      out.push(...left.splice(i, 1));
    }
    return out;
  }
}
