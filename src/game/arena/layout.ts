import type { ArenaBuilder, ArenaDef, ArenaLayout, SprintDef } from '../core/types';
import { add, scale, vec, yawOf, sub, len, lerp, type Vec } from '../core/vec';
import type { SolidDef } from '../collision/solids';
import type { Rng } from '../random';
import type { SprintPlan } from '../sprint/state';

/** Run an arena's build once. The simulation takes the solids; the renderer draws the same ones. */
export function layoutArena(def: ArenaDef): ArenaLayout {
  const { plan, tools } = drawingBoard(def);
  def.build(tools);
  // Solid edges, where the backdrop shows ships, tanks or cliffs. In Sky City the edge is a drop.
  if (def.biome !== 'skycity') plan.solids.push(...edges(def.size));
  return plan;
}

/** The same for the stretch before a boss, which has no edges: whoever leaves the way falls. */
export function layoutSprint(def: SprintDef, rng: Rng): SprintPlan {
  const { plan, tools } = drawingBoard(def), out: SprintPlan = { arena: plan, ways: [], guards: [], health: [], pieces: [], cameos: [], strikes: [], ride: null, chase: null };
  def.build({
    ...tools,
    way: (at, how, firm = true, hook) => out.ways.push({ at, how, firm, hook }) - 1,
    guard: (id, at) => out.guards.push({ id, at }),
    health: (at, amount) => out.health.push({ at, amount }),
    piece: (p) => out.pieces.push(p),
    cameo: (c) => out.cameos.push(c),
    strikes: (s) => out.strikes.push(s),
    ride: (r) => { out.ride = r; },
    chase: (c) => { out.chase = c; },
  }, rng);
  return out;
}

function drawingBoard(def: Pick<ArenaDef, 'id' | 'biome' | 'size'>): { plan: ArenaLayout; tools: ArenaBuilder } {
  const plan: ArenaLayout = {
    id: def.id, biome: def.biome, size: def.size, solids: [], looks: [], props: [], doors: [],
    spawns: { pilot: [], infantry: [], titan: [], air: [] },
  };
  const box = (look: string, s: SolidDef): void => {
    plan.solids.push(s);
    plan.looks.push(look);
  };
  const lift = (at: { x: number; y: number; z: number }, height: number) => add(at, vec(0, height / 2, 0));
  const tools: ArenaBuilder = {
    // A floor's top is at `at`, so nothing has to be offset by its thickness.
    floor: (at, size) => box('floor', { c: add(at, vec(0, -size.y / 2, 0)), h: scale(size, 0.5), tag: 'ground' }),
    block: (at, size, look = 'block', yaw = 0) => box(look, { c: lift(at, size.y), h: scale(size, 0.5), yaw, tag: 'wall' }),
    wallrun: (from, to, height, look = 'wallrun') =>
      box(look, { c: lift(lerp(from, to, 0.5), height), h: vec(0.4, height / 2, len(sub(to, from)) / 2), yaw: yawOf(sub(to, from)), tag: 'wall' }),
    ramp: (at, size, yaw, pitch) => box('ramp', { c: at, h: scale(size, 0.5), yaw, pitch, tag: 'ground' }),
    breakable: (at, size, hp, look, yaw = 0) => box(look, { c: lift(at, size.y), h: scale(size, 0.5), yaw, hp, tag: 'cover' }),
    prop: (look, at, yaw = 0) => plan.props.push({ look, at, yaw }),
    spawn: (kind, at) => plan.spawns[kind].push(at),
    door: (at, yaw) => plan.doors.push({ at, yaw }),
  };
  return { plan, tools };
}

const HIGH = 5, THICK = 2;
const edges = ({ x, z }: Vec): SolidDef[] => [1, -1].flatMap((s) => [
  { c: vec(s * (x / 2 + THICK), HIGH, 0), h: vec(THICK, HIGH, z / 2 + THICK * 2), tag: 'wall' as const },
  { c: vec(0, HIGH, s * (z / 2 + THICK)), h: vec(x / 2 + THICK * 2, HIGH, THICK), tag: 'wall' as const },
]);

/** Problems that would spoil a fight in this arena, in plain words. Empty when it is fine. */
export function arenaProblems(a: ArenaLayout): string[] {
  const { pilot, titan, infantry } = a.spawns, bad: string[] = [];
  if (!pilot.length) bad.push('no pilot spawn');
  if (!infantry.length) bad.push('no infantry spawn');
  if (titan.length < 2) bad.push('needs two titan spawns, so there is always another one to steal');
  // Measured with a bot: ejecting reaches a titan 50 m away every time, and one 80 m away only sometimes.
  if (titan.some((t) => !titan.some((o) => o !== t && len(sub(o, t)) <= 50))) bad.push('a titan spawn is more than 50 m from every other one');
  if (a.doors.length < 3) bad.push('needs three doors');
  return bad;
}
