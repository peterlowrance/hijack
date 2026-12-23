import * as THREE from 'three';
import { deadTree, rootPlate } from '../../kits/refinery/torn';
import { shared } from '../../ink/material';
import { changeLook, flat, indexOf } from '../look';

const PLANTS = new Set(['vines', 'roots', 'ferns']);
/** Where the fire starts, how fast it spreads in metres a second, and seconds each plant burns before it is gone. */
const FROM = { x: 32, z: 34 }, SPREADS = 26, BURNS = 1;
/** What is left has the colours of ash and old brass instead of leaves, and the smoke takes the mist away: you see to the far wall. */
const BURNT: readonly (readonly [{ value: THREE.Vector3 } | { value: THREE.Vector3[] }, readonly number[]])[] = [
  [shared.ramps.scenery, [0x0b100c, 0x32402a, 0x7d8436, 0xd8c65a]], [shared.ramps.ground, [0x0d160f, 0x33452c, 0xaeb055, 0xf6e9cb]],
  [shared.zenith, [0x8f8440]], [shared.middle, [0xc9b862]], [shared.horizon, [0xfbe9c4]], [shared.fogColor, [0xd0c587]],
];
const FOG = { near: 1.5, far: 1.5 }, TURNS = { from: 0.8, seconds: 3.5 };
const SMOKE = 0x15151c, UP = { x: 0, y: 1, z: 0 }, p = { x: 0, y: 0, z: 0 };

const inks = (c: number): THREE.Vector3 => { const o = new THREE.Color(c).convertLinearToSRGB(); return new THREE.Vector3(o.r, o.g, o.b); };

export default changeLook({
  hidden: ['roots'],
  draw: { roots: rootPlate, tree: flat(deadTree, 1), lookout: flat(deadTree, 1), bridge: flat(deadTree, 1) },
  beats(show) {
    const { arena, change, fx, quake } = show, tree = change.pieces[indexOf(show, 'tree')], long = tree.def.size.y;
    // The rules know nothing about plants: they are only there to be seen, and to go.
    const plants = arena.plan.props.filter((q) => PLANTS.has(q.look)).map((q) => ({ ...q, when: 0.2 + Math.hypot(q.at.x - FROM.x, q.at.z - FROM.z) / SPREADS, stage: 0 }));
    const colours = BURNT.flatMap(([{ value }, to]) => (Array.isArray(value) ? value : [value]).map((now, i) => ({ now, was: now.clone(), then: inks(to[i]) })));
    const fog = shared.fog.value, near = fog.x, far = fog.y;
    let flamesAt = 0, flames = 0, smokesAt = 0, groaned = 0, turned = false, landed = false;
    return {
      sync(f, warned, moved) {
        if (warned < 0) return;
        // The fire runs up the tree while the siren goes, stays on it as it falls, and dies down once it lies there.
        const t = tree.movesAt === null ? 0 : Math.min(1, Math.max(0, (f.w.tick - tree.movesAt) / (tree.restsAt - tree.movesAt))), high = Math.min(1, warned / 2.4) * long;
        if (moved < 9 && f.time > flamesAt) {
          flamesAt = f.time + (moved < 4 ? 0.022 : 0.09);
          const k = t * t, { from, to, size } = tree.def, pitch = from.pitch + (to.pitch - from.pitch) * k, yaw = from.yaw + (to.yaw - from.yaw) * k;
          for (let i = 0; i < (moved < 4 ? 3 : 1); i++) {
            // Somewhere on its bark: along both edges, now and then on the back, never on the way up.
            const n = flames++, y = ((n * 0.618) % 1) * high, back = n % 4 === 0, side = back ? (((n * 0.37) % 1) - 0.5) * size.x : (n % 2 ? 0.5 : -0.5) * (size.x + 0.4), out = back ? size.z * 0.6 : (((n * 0.23) % 1) - 0.5) * size.z;
            const s = Math.sin(pitch) * y + Math.cos(pitch) * out;
            p.x = from.at.x + (to.at.x - from.at.x) * k + Math.sin(yaw) * s + Math.cos(yaw) * side;
            p.y = from.at.y + (to.at.y - from.at.y) * k + Math.cos(pitch) * y - Math.sin(pitch) * out;
            p.z = from.at.z + (to.at.z - from.at.z) * k + Math.cos(yaw) * s - Math.sin(yaw) * side;
            fx.status('fire', p, moved < 4 ? 1.5 + ((n * 0.77) % 1) * 1.6 : 0.7);
            if (n % 11 === 0) fx.smoke(p, 1.6, 1, 2, SMOKE);
            if (n % 13 === 0) fx.sparks(p, UP, 2, 0xff8a2a, 7);
          }
        }
        // It cracks at the foot before it goes.
        if (groaned < 3 && warned > 0.8 + groaned * 0.85) { groaned++; p.x = tree.def.from.at.x; p.y = 0.1; p.z = tree.def.from.at.z; quake(p, 0.2 + groaned * 0.12, 80); fx.debris(p, UP, 8, 0.25, 8, 0, SMOKE); fx.groundCrack(p, 3 + groaned * 1.6, 40); }
        if (t >= 1 && !landed) { landed = true; const { at } = tree.def.to; p.x = at.x; p.y = 12; p.z = 16; fx.sparks(p, UP, 40, 0xff8a2a, 18); fx.flash(p, 0xff7a1a, 260, 40, 1.2); quake(p, 1, 110); fx.drift(110, { x: 0.35, y: -0.32, z: 0.15 }); }
        for (const q of plants) {
          if (q.stage === 0 && moved >= q.when) { q.stage = 1; fx.burningGround(q.at, 2.2, BURNS + 1.2, 2); }
          if (q.stage !== 1 || moved < q.when + BURNS) continue;
          q.stage = 2;
          arena.showProps(q.look, false, (at) => at === q.at);
          fx.smoke(q.at, 1.6, 5, 2.4, SMOKE);
        }
        // What has burnt keeps smoking, one place after another.
        if (moved > 4 && f.time > smokesAt) { smokesAt = f.time + 0.3; const q = plants[Math.floor(f.time * 3.3) % plants.length]; fx.smoke(q.at, 0.8, 1, 2.6, SMOKE); }
        if (turned || moved < TURNS.from) return;
        const k = Math.min(1, (moved - TURNS.from) / TURNS.seconds), e = k * k * (3 - 2 * k);
        for (const c of colours) c.now.lerpVectors(c.was, c.then, e);
        fog.x = near * (1 + (FOG.near - 1) * e); fog.y = far * (1 + (FOG.far - 1) * e);
        turned = k >= 1;
      },
    };
  },
});
