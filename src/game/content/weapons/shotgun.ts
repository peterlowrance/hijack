// Close range and hungry. The trick is the hook: a soldier too far off to die
// is dragged to your feet, where the next shell kills him and heals you.
import { gun } from '../../core/define';
import type { Actor } from '../../core/types';
import { vec, type Vec } from '../../core/vec';

/** Where each pellet goes, in radians right and up of the crosshair. Fixed, so a good aim is always rewarded the same. */
const PATTERN: readonly (readonly [number, number])[] = [
  [0, 0], [0.03, 0.012], [-0.028, 0.017], [-0.002, -0.033],
  [0.055, -0.035], [0.035, 0.056], [-0.058, 0.031], [-0.036, -0.055],
];
/** Metres: full damage up to NEAR, fading to FAINT of it at FAR, nothing past RANGE. */
const NEAR = 7, FAR = 20, FAINT = 0.3, RANGE = 28;
/** The hook only bothers between these distances; closer soldiers are already where you want them. */
const HOOK_FROM = 6, HOOK_TO = 18;

interface Struck { target: Actor; weak: boolean; at: Vec; damage: number; pellets: number }

export default gun({
  name: 'Hooked Shotgun',
  text: 'Deadly up close. A soldier who survives a shot from further off is hooked and dragged to your feet.',
  trigger: 'auto', rate: 1.2, mag: 6, reload: 1.6, damage: 10, proc: 0.25,
  fire({ do: act, body, muzzle, aim, damage, proc }) {
    // The crosshair's own right and up, so the pattern keeps its shape when you fire straight down.
    const flat = Math.hypot(aim.x, aim.z), rx = flat > 1e-6 ? -aim.z / flat : 1, rz = flat > 1e-6 ? aim.x / flat : 0;
    const ux = -rz * aim.y, uy = rz * aim.x - rx * aim.z, uz = rx * aim.y;
    const struck: Struck[] = [];
    let aimed: Struck | null = null, away = 0;
    for (let i = 0; i < PATTERN.length; i++) {
      const [r, u] = PATTERN[i];
      const dir = vec(aim.x + rx * r + ux * u, aim.y + uy * u, aim.z + rz * r + uz * u);
      for (const hit of act.ray(muzzle, dir, { range: RANGE, radius: 0.1 })) {
        if (!hit.target) continue;
        // One blow for each enemy, not one for each pellet.
        let s = struck.find((o) => o.target === hit.target && o.weak === hit.weak);
        if (!s) struck.push((s = { target: hit.target, weak: hit.weak, at: hit.at, damage: 0, pellets: 0 }));
        s.damage += damage * (1 - (1 - FAINT) * Math.min(1, Math.max(0, (hit.dist - NEAR) / (FAR - NEAR))));
        s.pellets++;
        if (i === 0 && !aimed) { aimed = s; away = hit.dist; }
      }
    }
    for (const s of struck) act.hit(s.target, s.damage, { proc: Math.min(1, s.pellets * proc), at: s.at, weak: s.weak });

    if (!aimed || aimed.target.size !== 'infantry' || away < HOOK_FROM || away > HOOK_TO) return;
    const target = aimed.target;
    let total = 0;
    for (const s of struck) if (s.target === target) total += s.damage;
    if (total < target.hp) act.reel(target, body, { speed: 30, stopAt: 2.5, seconds: 0.7 });
  },
});
