import type { World } from './world';

const bits = new DataView(new ArrayBuffer(8));

/** One number for the whole world. Same seed and same inputs must give the same hash on every tick. */
export function hashWorld(w: World): number {
  let h = 0x811c9dc5;
  const n = (v: number): void => {
    bits.setFloat64(0, v);
    h = Math.imul(h ^ bits.getInt32(0), 0x01000193);
    h = Math.imul(h ^ bits.getInt32(4), 0x01000193);
  };
  n(w.tick); n(w.nextId); n(w.rng.combat.state); n(w.rng.ai.state); n(w.rng.spawn.state); n(w.solids.version);
  for (const a of w.actors) {
    n(a.id); n(a.pos.x); n(a.pos.y); n(a.pos.z); n(a.vel.x); n(a.vel.y); n(a.vel.z);
    n(a.yaw); n(a.hp); n(a.stagger); n(a.dazedUntil); n(a.doomAt ?? -1); n(a.ultAt ?? -1); n(a.alive ? 1 : 0);
    for (const s of a.status.values()) { n(s.until); n(s.stacks); }
  }
  for (const s of w.shots) { n(s.id); n(s.pos.x); n(s.pos.y); n(s.pos.z); }
  for (const z of w.zones) { n(z.id); n(z.at.x); n(z.at.z); n(z.radius); }
  const f = w.fight;
  if (f) { n(f.wave); n(f.purse); n(f.spent); n(f.owed); n(f.nextSquadAt); n(f.nextTitanAt); n(f.pods.length); n(f.stage === 'clear' ? 1 : 0); }
  const c = f?.change;
  if (c) { n(c.warnedAt ?? -1); n(c.doneAt ?? -1); n(c.owes ? 1 : 0); n(w.gravity); for (const p of c.pieces) n(p.solid ?? -1); for (const v of c.vents) n(v.blowsAt); }
  const s = w.sprint;
  if (s) { n(s.reached); n(s.falls); n(s.doneAt ?? -1); n(s.chase?.at ?? 0); for (const p of s.pieces) n(p.movesAt ?? -1); }
  n(w.timers.length); n(w.player.holder.chain); n(w.player.holder.lostChain); n(w.player.holder.buffs.length);
  return h >>> 0;
}
