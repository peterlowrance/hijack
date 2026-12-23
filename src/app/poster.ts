import { layoutArena } from '../game/arena/layout';
import { Content } from '../game/core/registry';
import type { Actor } from '../game/core/types';
import { add, len, scale, sub, vec, yawOf, type Vec } from '../game/core/vec';
import { createWorld, type World } from '../game/core/world';
import { standing } from '../game/director/places';
import type { Career, RunState } from '../game/run/state';
import { wake } from '../game/titan/body';
import { spawnTitan } from '../game/titan/spawn';

/** Metres from the titan to the lens, and the lens above the ground: low, so it towers. */
const AWAY = 7.4, LOW = 0.95;
/** How far right of the middle the titan stands and how far up the view looks, in radians. The menu needs the left. */
const ASIDE = 0.42, UP = 0.29;
/** Seconds the run between its legs takes, from pressing Start. */
const DASH = 0.55;
/** Metres short of its middle where the curtain takes over. */
const SHORT = 1.6;

type Arena = ReturnType<typeof layoutArena>;
/** What stands behind the title after this world: its own arena, built already. A sprint has nowhere for a titan to stand, so then it is the boss's arena at the end of it. */
export const backdropOf = (w: Pick<World, 'arena' | 'sprint'>, run: Pick<RunState, 'arena'>): Arena => (w.sprint ? layoutArena(Content.arenas.get(run.arena)) : w.arena);
export interface Sitter { id: string; name: string; stolen: number }

/** Who is on the title: one of the three titans you have stolen most, or the first one there is. */
export function sitterOf(career: Pick<Career, 'stolen'>, pick: number): Sitter {
  const best = Object.entries(career.stolen).filter(([id, n]) => n > 0 && Content.titans.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const [id, stolen] = best[Math.floor(pick * best.length)] ?? ['minigun', 0];
  return { id, name: Content.titans.get(id).name, stolen };
}

/** The living picture behind the title: a titan in an empty arena, nobody at home but its pilot, and you at its feet. */
export class Poster {
  readonly world: World;
  private readonly titan: Actor;
  private readonly eye: Vec;
  private readonly look: { yaw: number; pitch: number };
  private readonly front: number;
  private time = 0;
  private spare = 0;
  private left = -1;
  private then: (() => void) | null = null;
  /** Where the mouse is, -1..1 from the middle. The picture leans after it. */
  readonly mouse = { x: 0, y: 0 };
  private readonly lean = { x: 0, y: 0 };

  constructor(readonly arena: Arena, readonly sitter: Sitter) {
    const w = this.world = createWorld({ seed: 1, arena }), { at, from } = viewOf(w);
    this.eye = from;
    const { pilot } = w.player, line = sub(at, from);
    // Half turned to you, half to the open side of the picture.
    this.front = yawOf(scale(line, -1)) - 0.42;
    this.look = { yaw: yawOf(line) + ASIDE, pitch: UP };
    this.titan = spawnTitan(w, sitter.id, at, { yaw: this.front });
    wake(this.titan);
    pilot.eye = LOW;
    pilot.grounded = true;
    pilot.yaw = this.look.yaw;
    this.place(from);
  }

  /** Off between its feet and into the place, on foot as the run begins, and then on with `then`. */
  dash(then: () => void): void {
    this.left = this.time;
    this.then = then;
  }

  /** One frame. Returns where to look, and how far between two ticks this is. */
  frame(dt: number): { yaw: number; pitch: number; alpha: number } {
    const { world: w, titan: t, lean, mouse, look } = this;
    this.time += dt;
    this.spare += dt * 60;
    while (this.spare >= 1) { this.spare--; w.tick++; }
    // It looks about, and now and then straight at you.
    const s = this.time, scan = Math.sin(s * 0.37) * 0.5 + Math.sin(s * 0.91 + 1) * 0.16;
    t.yaw = t.titan.torsoYaw = t.intent.yaw = this.front + scan;
    t.intent.pitch = -0.08 + Math.sin(s * 0.53) * 0.08;
    const k = 1 - Math.exp(-dt * 3);
    lean.x += (mouse.x - lean.x) * k; lean.y += (mouse.y - lean.y) * k;
    const u = this.left < 0 ? 0 : Math.min(1, (s - this.left) / DASH), go = u * u * u;
    const right = vec(Math.cos(look.yaw), 0, -Math.sin(look.yaw)), sway = Math.sin(s * 0.21) * 0.35 + lean.x * 0.3;
    const still = add(add(this.eye, right, sway), vec(0, Math.sin(s * 0.33) * 0.08 - lean.y * 0.12));
    const line = sub(still, t.pos), left = Math.max(SHORT / len(line), 1 - go);
    this.place(add(t.pos, line, left));
    if (u >= 1 && this.then) { const { then } = this; this.then = null; then(); }
    const turn = Math.min(1, u * 1.8);
    const yaw = look.yaw - lean.x * 0.05 - sway * 0.02, pitch = look.pitch - lean.y * 0.03;
    return { yaw: yaw + wrap(yawOf(scale(line, -1)) - yaw) * turn, pitch: pitch * (1 - turn), alpha: this.spare };
  }

  private place(at: Vec): void {
    const { pilot } = this.world.player;
    pilot.pos = { ...at }; pilot.prev = { ...at };
  }
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The best place to be photographed: firm ground under both, nothing in between, and the longest view behind and beside. */
function viewOf(w: World): { at: Vec; from: Vec } {
  let best: { at: Vec; from: Vec } | null = null, score = -Infinity;
  for (const spot of w.arena.spawns.titan) {
    const at = standing(w.solids, spot, 2, 7);
    if (!at) continue;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, out = vec(Math.sin(a), 0, Math.cos(a)), from = standing(w.solids, add(at, out, AWAY), 0.6, 2.4, 2.5);
      if (!from) continue;
      const eye = add(from, vec(0, LOW));
      if (!w.solids.clear(eye, add(at, vec(0, 3.5))) || !w.solids.clear(eye, add(at, vec(0, 1)))) continue;
      const free = (turn: number, up: number): number => {
        const yaw = Math.atan2(out.x, out.z) + turn, dir = { x: -Math.sin(yaw) * Math.cos(up), y: Math.sin(up), z: -Math.cos(yaw) * Math.cos(up) };
        return w.solids.ray(eye, dir, 60)?.dist ?? 60;
      };
      // Something to see on the left, only not right in front of the lens.
      const s = Math.min(free(0.5, 0.06), 45) + Math.min(free(0.85, 0.06), 30) * 0.6 + Math.min(free(-0.3, 0.06), 40) * 0.5 + Math.min(free(0.5, 0.4), 40) * 0.4;
      if (s > score) { score = s; best = { at, from }; }
    }
  }
  const at = w.arena.spawns.titan[0];
  return best ?? { at, from: add(at, vec(0, 0, AWAY)) };
}
