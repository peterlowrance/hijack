// A boss in its arena, and a simple player to fight it: keeps moving, shoots
// what glows, hops shockwaves, and climbs the Colossus when it is down.
import { SolidGrid } from '../../src/game/collision/solids';
import { layoutArena } from '../../src/game/arena/layout';
import { wakeBoss } from '../../src/game/boss';
import type { WeakPoint } from '../../src/game/boss/rig';
import { centreOf, isUp } from '../../src/game/boss/weak';
import { newWeapon } from '../../src/game/core/firing';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { arena } from '../../src/game/core/define';
import { give, own } from '../../src/game/core/triggers';
import type { Actor } from '../../src/game/core/types';
import { copy, pitchOf, sub, turn, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { BIOMES, type BossId } from '../../src/game/core/vocab';
import { createWorld, eyeOf, spawn, type World } from '../../src/game/core/world';
import { startFight } from '../../src/game/director';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';

const BIOME = { icebreaker: 'shipyard', distiller: 'refinery', stormcaller: 'skycity', colossus: 'graveyard' } as const;
/** Three parts of its own, one per slot, or none for a boss without any. */
export const threeParts = (id: BossId): string[] =>
  (['arm', 'core', 'legs'] as const).flatMap((slot) => Content.parts.all.filter((p) => p.boss === id && p.slot === slot).slice(0, 1).map((p) => p.id));

/** Alone with a boss on an empty floor, awake and past its entrance. */
export function duel(id: BossId, o: { parts?: string[]; at?: Vec; pilotAt?: Vec; seed?: number; hp?: number } = {}): { w: World; boss: Actor; pilot: Actor } {
  const w = createWorld({ seed: o.seed ?? 3, pilotAt: o.pilotAt ?? vec(0, 0, 20) }), def = Content.bosses.get(id);
  w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(120, 1, 120), tag: 'ground' }]);
  const boss = spawn(w, {
    kind: 'boss', def: id, team: 'enemy', at: o.at ?? vec(0, 0, -10), hp: o.hp ?? def.hp, volumes: def.volumes, yaw: Math.PI,
    fitted: (o.parts ?? threeParts(id)).map((p) => own(Content.parts.get(p))),
  });
  wakeBoss(w, boss);
  return { w, boss, pilot: w.player.pilot };
}

/** Open ground with a few low walls, for a boss whose arena is missing. */
const YARD = arena({
  biome: 'graveyard', name: 'Yard', size: vec(130, 60, 120), waves: [],
  build(b) {
    b.floor(vec(), vec(130, 2, 120));
    for (const x of [-50, 50]) for (const z of [-40, 0, 40]) b.block(vec(x, 0, z), vec(4, 5, 10));
    b.spawn('pilot', vec(-55, 0, 20));
    for (const [x, z] of [[20, 0], [-40, -45], [40, -45], [-40, 45], [40, 45], [0, -50], [0, 50]]) b.spawn('titan', vec(x, 0, z));
    for (const [x, z] of [[-58, -50], [58, -50], [-58, 50], [58, 50], [0, 55], [0, -55]]) b.spawn('infantry', vec(x, 0, z));
    for (const z of [-20, 0, 20]) b.door(vec(64, 0, z), Math.PI / 2);
  },
});

/** The real thing: its own arena if there is one, with the director's soldiers and titans. */
export function fight(id: BossId, parts: string[], seed: number, guns: string[], build: [id: string, level: number][] = []): { w: World; boss: Actor } {
  const home = Content.arenas.all.find((a) => !a.waves.length && a.biome === BIOME[id]), room = 3 + 4 * Object.keys(BIOME).indexOf(id);
  const w = createWorld({ seed, arena: layoutArena(home ?? YARD) });
  for (const [up, level] of build) give(w.player.holder, Content.upgrades.get(up), level);
  w.player.guns = guns.map((g) => newWeapon(g, Content.weapons.get(g).mag));
  const f = startFight(w, { room, stage: Math.floor(room / 4), visited: BIOMES.slice(0, Math.floor(room / 4) + 1), elite: false, boss: { id, parts }, budget: 1, hull: 1 + Math.floor(room / 4) * 0.2, titans: Content.titans.all.map((t) => t.id) });
  return { w, boss: w.actors.find((a) => a.id === f.bossId) };
}

export const step = (w: World, seconds: number, input: InputFrame = NO_INPUT): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) stepWorld(w, input);
};

export function player(w: World, boss: Actor): InputFrame {
  const { pilot } = w.player, eye = eyeOf(pilot), rig = boss.boss, up = rig.fortress?.stage === 'down';
  const seen = (p: WeakPoint): Vec | null => {
    for (const v of p.at) { const at = centreOf(boss, v); if (w.solids.clear(eye, at)) return at; }
    return null;
  };
  let aim: Vec | null = null, near = Infinity;
  for (const p of rig.weak) {
    if (!isUp(p)) continue;
    const at = seen(p), d = at ? Math.hypot(at.x - eye.x, at.z - eye.z) : Infinity;
    if (d < near && d < 45) { near = d; aim = at; }
  }
  // Up the nearer ramp: out from under it if need be, to its foot, then along it, and stay on deck beside the next battery.
  const f = rig.fortress, me = up ? turn(sub(pilot.pos, boss.pos), -f.yaw) : null, side = me && me.x < 0 ? -1 : 1;
  const out = me ? Math.abs(me.x) : 0, under = me && out < 21 && me.y < 7 * Math.min(1, 1 - (out - 6) / 14) - 1.5;
  const lane = me && Math.abs(me.z - side * 5) <= 2;
  const next = rig.weak.find((p) => p.kind === 'battery' && isUp(p))?.at[0].a ?? vec();
  const spot = !me ? null : me.y > 6.5 && out < 5.4 ? vec(Math.sign(next.x) * 1, 0, next.z + (next.z < 0 ? -2.8 : 2.6))
    : under ? vec(side * 23, 0, side * (lane ? 9 : 10)) : lane ? vec(side * 3, 0, side * 5) : vec(side * 22, 0, side * 5);
  const way = me ? turn(sub(spot, me), f.yaw) : null, onDeck = !!me && me.y > 6.5 && out < 5.4;
  const goal = up ? { ...copy(boss.pos), y: 7 } : boss.pos;
  aim ??= vec(goal.x, boss.pos.y + boss.height * 0.6, goal.z);
  const to = sub(aim, eye), far = Math.hypot(goal.x - eye.x, goal.z - eye.z), t = w.tick;
  const gun = w.player.guns[w.player.hand], reload = gun && gun.ammo <= 0 ? Btn.reload : 0;
  let pressed = reload, held = Btn.fire;
  if (t % 45 === 0) pressed |= Btn.jump;
  if (t % 110 === 0) pressed |= Btn.dash;
  // Miss a third of the time, as people do.
  const wobble = Math.sin(t * 0.21) * 0.025;
  const yaw = yawOf(to) + wobble;
  if (way) {
    const l = Math.max(1, Math.hypot(way.x, way.z)), c = Math.cos(yaw), s = Math.sin(yaw), x = way.x / l, z = way.z / l;
    return { moveX: x * c - z * s, moveZ: -(x * s + z * c), yaw, pitch: pitchOf(to), held: held | (!onDeck && t % 50 < 8 ? Btn.jump : 0), pressed: reload | (!onDeck && t % 50 === 0 ? Btn.jump : 0), keys: [] };
  }
  return {
    moveX: Math.sin(t / 130) > 0 ? 1 : -1, moveZ: far > 22 ? 1 : far < 13 ? -1 : 0,
    yaw: yawOf(to) + wobble, pitch: pitchOf(to) + wobble * 0.5, held: held | (pressed & Btn.jump), pressed, keys: [],
  };
}
