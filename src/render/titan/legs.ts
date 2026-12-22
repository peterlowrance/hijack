import type { Builder } from './blueprint';
import { mirrorPos } from './blueprint';
import { mirrorPoly, type Slice } from './pen';
import type { Side, V2, V3 } from './types';

/** Pelvis block between the hip joints. */
function pelvis(b: Builder, half: number, bulk: number): void {
  const { pen } = b;
  pen.on('hips', false, () => {
    pen.hull('frame', [{ y: -0.42, w: 0.6 * bulk, d: 0.6 * bulk }, { y: -0.05, w: 1.0 * bulk, d: 0.8 * bulk }, { y: 0.2, w: 0.9 * bulk, d: 0.8 * bulk }], 0.05);
    pen.acrossX([0, -0.1, 0], () => pen.cyl('frame', 0.24 * bulk, -half - 0.1, half + 0.1, 12));
    // Loin plate in front, vent behind.
    const lo: Slice = { y: -0.5, w: 0.46 * bulk, d: 0.5, z: 0.3 * bulk };
    const hi: Slice = { y: 0.16, w: 0.86 * bulk, d: 0.6, z: 0.36 * bulk };
    pen.hull('armour', [{ y: -0.82, w: 0.3 * bulk, d: 0.36, z: 0.22 * bulk }, lo, hi], 0.05);
    pen.face(lo, hi, 'front', (w, h) => {
      pen.prism('armourDark', mirrorPoly([[w * 0.36, h * 0.3], [w * 0.36, -h * 0.05], [w * 0.2, -h * 0.4]]), -0.03, 0.06, 0.025);
      pen.seam([[-w * 0.18, 0.02], [w * 0.18, 0.02]], 0.03, 0.07);
    });
    pen.hull('armourDark', [{ y: -0.4, w: 0.5 * bulk, d: 0.3, z: -0.36 * bulk }, { y: 0.16, w: 0.8 * bulk, d: 0.4, z: -0.36 * bulk }], 0.05);
    pen.both(() => pen.hose('frame', [[0.26 * bulk, 0.1, 0.6 * bulk], [0.56 * bulk, -0.3, 0.62 * bulk], [half * 0.86, -0.5, 0.3 * bulk]], 0.05, 8, 6));
  });
}

/** Three splayed toes and a heel. Origin is the ankle, sole at -ankle. */
function foot(b: Builder, node: string, mirror: boolean, ankle: number, k: number): void {
  const { pen } = b;
  pen.on(node, mirror, () => {
    pen.joint([0, 0, 0], 0.24 * k, 0.5 * k);
    pen.hull('frame', [{ y: -ankle + 0.1, w: 0.6 * k, d: 0.8 * k }, { y: 0.02, w: 0.36 * k, d: 0.4 * k }], 0.04);
    // Instep plate over the ankle.
    pen.sidePrism('armour', [[0.1 * k, 0.12], [0.36 * k, 0.1], [0.62 * k, -ankle + 0.3], [0.56 * k, -ankle + 0.12], [0.05 * k, -ankle + 0.12]], -0.3 * k, 0.3 * k, 0.05);
    const toe = (len: number, w: number) => {
      const s = -ankle;
      const outline: V2[] = [[0, s + 0.34], [len * 0.55, s + 0.3], [len * 0.9, s + 0.18], [len, s + 0.04], [len, s], [0, s]];
      pen.sidePrism('armour', outline, -w / 2, w / 2, 0.045);
      pen.at([0, s + 0.325, len * 0.27], [-Math.PI / 2 + 0.07, 0, 0], () => pen.decal('frame', [[-w * 0.3, -0.04], [w * 0.3, -0.04], [w * 0.3, 0.04], [-w * 0.3, 0.04]], 0.0));
      pen.sidePrism('armourDark', [[len * 0.72, s + 0.2], [len * 1.05, s + 0.06], [len * 1.05, s], [len * 0.72, s]], -w * 0.4, w * 0.4, 0.03);
    };
    pen.at([0, 0, 0.32 * k], [0, 0, 0], () => toe(0.86 * k, 0.46 * k));
    pen.at([0.24 * k, 0, 0.2 * k], [0, 0.62, 0], () => toe(0.7 * k, 0.36 * k));
    pen.at([-0.24 * k, 0, 0.2 * k], [0, -0.62, 0], () => toe(0.7 * k, 0.36 * k));
    pen.at([0, 0, -0.16 * k], [0, Math.PI, 0], () => toe(0.56 * k, 0.5 * k));
  });
}

/** Column legs: slab thigh, wheel knee, shin flaring into a bell. */
function pillar(b: Builder, side: Side, k: number, slim: boolean): void {
  const { pen, recipe } = b;
  const mirror = side === 'R';
  const reverse = !!recipe.legs.reverse;
  const { hipHeight, spread, crouch = 0, stride = 0 } = recipe.stance;
  const ankle = 0.52;
  const span = hipHeight + crouch - 0.1 - ankle;
  const thighLen = span * 0.56;
  const shinLen = span * 0.56;
  const w = slim ? 0.68 * k : k;
  const hipHalf = slim ? 0.56 : 0.86 * k;

  const thigh = b.node(`thigh${side}`, 'hips', mirrorPos([hipHalf, -0.1, 0], side));
  const shin = b.node(`shin${side}`, thigh, [0, -thighLen, 0]);
  const footNode = b.node(`foot${side}`, shin, [0, -shinLen, 0]);
  b.legs.push({
    id: side, thigh, shin, foot: footNode, hip: mirrorPos([hipHalf, -0.1, 0], side), rest: mirrorPos([spread, 0, 0.05 + (mirror ? -stride : stride)], side),
    yaw: (mirror ? -1 : 1) * 0.16, thighLen, shinLen, ankle, pole: reverse ? [0, 0.1, -1] : mirrorPos([0.22, 0, 1], side), front: reverse ? -1 : 1, group: mirror ? 1 : 0,
  });

  const T = thighLen;
  pen.on(thigh, mirror, () => {
    pen.joint([0, 0, 0], 0.38 * w, 0.66 * w);
    pen.hull('frame', [{ y: -T + 0.05, w: 0.46 * w, d: 0.5 * w }, { y: 0, w: 0.56 * w, d: 0.62 * w }], 0.05);
    pen.joint([0, -T, 0], 0.35 * w, 0.92 * w);
    pen.acrossX([0.46 * w, -T, 0], () => pen.mark(0.15 * w, -0.03));
    pen.hose('frame', [[0.1, -0.2, -0.34 * w], [0.14, -T * 0.6, -0.5 * w], [0.1, -T, -0.34 * w]], 0.06, 8, 6);
  });
  const thighPlate = b.plate(`thighPlate${side}`, thigh);
  pen.on(thighPlate, mirror, () => {
    const lo: Slice = { y: -T * 0.68, w: 0.8 * w, d: 0.78 * w, z: 0.1 * w, c: 0.14 * w };
    const mid: Slice = { y: -T * 0.2, w: 0.98 * w, d: 1.04 * w, z: 0.08 * w, x: 0.04, c: 0.2 * w };
    const hi: Slice = { y: 0.3 * w, w: 0.78 * w, d: 0.84 * w, z: 0.04 * w, x: 0.08, c: 0.18 * w };
    pen.hull('armour', [lo, mid, hi], 0.07);
    pen.face(lo, mid, 'front', (fw, fh) => {
      pen.prism('armourDark', mirrorPoly([[fw * 0.42, fh * 0.1], [fw * 0.34, -fh * 0.42]]), -0.03, 0.05, 0.025);
      pen.seam([[-fw * 0.46, fh * 0.3], [fw * 0.1, fh * 0.3], [fw * 0.22, fh * 0.48], [fw * 0.46, fh * 0.48]], 0.03);
    });
    pen.face(lo, mid, 'left', (fw, fh) => {
      pen.seam([[-fw * 0.4, -fh * 0.1], [0, -fh * 0.1], [fw * 0.16, fh * 0.2], [fw * 0.42, fh * 0.2]], 0.03);
      pen.ticks(-fw * 0.3, -fh * 0.42, 4, 0.16, 0.08);
      pen.bolt(fw * 0.3, -fh * 0.25);
    });
    pen.face(mid, hi, 'front', (fw) => {
      pen.bolt(-fw * 0.34, 0.02);
      pen.bolt(fw * 0.34, 0.02);
    });
  });

  const S = shinLen;
  pen.on(shin, mirror, () => {
    pen.hull('frame', [{ y: -S + 0.04, w: 0.42 * w, d: 0.44 * w }, { y: -0.02, w: 0.5 * w, d: 0.5 * w }], 0.05);
    // Knee cap, jutting past the joint.
    pen.at([0, 0.02, (reverse ? -1 : 1) * 0.3 * w], [reverse ? 0.12 : -0.12, reverse ? Math.PI : 0, 0], () => {
      pen.prism('armour', mirrorPoly([[0.2 * w, 0.36 * w], [0.34 * w, 0.16 * w], [0.34 * w, -0.2 * w], [0.2 * w, -0.4 * w]]), -0.06, 0.22 * w, 0.08, { scale: [0.8, 0.78] });
      pen.at([0, 0, 0.22 * w], [0, 0, 0], () => pen.seam([[-0.16 * w, -0.05], [0.16 * w, -0.05]], 0.03));
    });
  });
  const shinPlate = b.plate(`shinPlate${side}`, shin);
  pen.on(shinPlate, mirror, () => {
    const flare = slim ? 0.8 : 1;
    const hi: Slice = { y: -S * 0.2, w: 0.66 * w, d: 0.7 * w, z: 0.0, c: 0.12 * w };
    const mid: Slice = { y: -S * 0.5, w: 0.94 * w * flare, d: 1.0 * w * flare, z: -0.02, c: 0.2 * w };
    const lo: Slice = { y: -S * 0.94, w: 1.08 * w * flare, d: 1.12 * w * flare, z: 0.0, c: 0.24 * w };
    pen.hull('armour', [lo, mid, hi], 0.07);
    pen.face(lo, mid, 'front', (fw, fh) => {
      pen.prism('armour', mirrorPoly([[fw * 0.3, fh * 0.6], [fw * 0.38, fh * 0.1], [fw * 0.3, -fh * 0.42]]), -0.03, 0.08, 0.035);
      pen.seam([[-fw * 0.16, fh * 0.3], [-fw * 0.16, -fh * 0.1], [0, -fh * 0.24], [fw * 0.16, -fh * 0.24]], 0.028, 0.09);
      pen.both(() => pen.bolt(fw * 0.46, -fh * 0.3));
    });
    pen.face(lo, mid, 'left', (fw, fh) => {
      pen.at([0, fh * 0.02, 0], [0, 0, 0], () => pen.vent(fw * 0.62, fh * 0.5, 3));
      pen.ticks(-fw * 0.42, -fh * 0.46, 3, 0.12, 0.07);
    });
    pen.face(lo, mid, 'back', (fw, fh) => pen.seam([[-fw * 0.3, 0.05], [fw * 0.3, 0.05], [fw * 0.3, -fh * 0.3]], 0.03));
  });
  foot(b, footNode, mirror, ankle, slim ? 0.8 * k : k * 0.98);
  const aft = reverse ? 1 : -1;
  b.piston(`calf${side}`, thigh, [0, -T * 0.42, aft * 0.42 * w], shin, [0, -S * 0.42, aft * 0.52 * w], 0.085 * w, T * 0.8);
  b.piston(`ankle${side}`, shin, mirrorPos([0.2 * w, -S * 0.7, -0.3 * w], side), footNode, mirrorPos([0.2 * w, -0.28, -0.46 * w], side), 0.06 * w, 0.7);
  b.weak(`knee${side}`, thigh, [0, -T, 0], 0.45 * w, 'shoot');
  const wide = 0.52 * w * (slim ? 0.8 : 1), up = -S * 0.42, turn = mirror ? -Math.PI / 2 : Math.PI / 2, scale = slim ? 0.8 : 0.92;
  b.seat(`shin${side}0`, { node: shin, pos: mirrorPos([wide, up, 0], side), rot: [0, turn, 0], scale });
  b.seat(`shin${side}1`, { node: shin, pos: [0, up, wide], scale });
  b.seat(`shin${side}2`, { node: shin, pos: [0, up, -wide], rot: [0, Math.PI, 0], scale });
  b.seat(`foot${side}`, { node: footNode, pos: [0, -ankle, 0], scale });
}

/** Four arched legs. Limb armour faces outward along local +z. */
function quad(b: Builder, k: number): void {
  const { pen, recipe } = b;
  const { hipHeight, spread } = recipe.stance;
  const ankle = 0.42;
  const T = 1.45;
  const S = 2.25;
  const corners: [string, number, number, 0 | 1][] = [['FL', 1, 1, 0], ['FR', -1, 1, 1], ['BL', 1, -1, 1], ['BR', -1, -1, 0]];
  pen.on('hips', false, () => {
    pen.hull('frame', [{ y: -0.55, w: 1.2, d: 1.2, c: 0.4 }, { y: -0.1, w: 2.0, d: 1.9, c: 0.6 }, { y: 0.2, w: 1.7, d: 1.7, c: 0.5 }], 0.06);
    pen.hull('armourDark', [{ y: -0.85, w: 0.7, d: 0.7, c: 0.2 }, { y: -0.45, w: 1.3, d: 1.3, c: 0.4 }], 0.06);
  });
  for (const [id, sx, sz, group] of corners) {
    const yaw = Math.atan2(sx, sz * 0.8);
    const out: V3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const hip: V3 = [0.86 * sx, -0.12, 0.8 * sz];
    const thigh = b.node(`thigh${id}`, 'hips', hip);
    const shin = b.node(`shin${id}`, thigh, [0, -T, 0]);
    const footNode = b.node(`foot${id}`, shin, [0, -S, 0]);
    b.legs.push({
      id, thigh, shin, foot: footNode, hip, rest: [spread * sx, 0, spread * 0.82 * sz], yaw, thighLen: T, shinLen: S, ankle,
      pole: [out[0] * 0.5, 1, out[2] * 0.5], front: 1, group,
    });
    pen.on(thigh, false, () => {
      pen.joint([0, 0, 0], 0.36 * k, 0.7 * k);
      pen.hull('frame', [{ y: -T, w: 0.38 * k, d: 0.4 * k }, { y: 0, w: 0.5 * k, d: 0.5 * k }], 0.04);
      pen.joint([0, -T, 0], 0.36 * k, 0.74 * k);
      pen.both(() => pen.acrossX([0.37 * k, -T, 0], () => pen.mark(0.15 * k, -0.03)));
      pen.hose('frame', [[0.1, -0.2, -0.3], [0.1, -T * 0.6, -0.5], [0.05, -T * 1.05, -0.32]], 0.055, 8, 6);
    });
    const thighPlate = b.plate(`thighPlate${id}`, thigh);
    pen.on(thighPlate, false, () => {
      const lo: Slice = { y: -T * 0.78, w: 0.62 * k, d: 0.56 * k, z: 0.1 };
      const hi: Slice = { y: -0.12, w: 0.86 * k, d: 0.8 * k, z: 0.1 };
      pen.hull('armour', [lo, hi], 0.08);
      pen.face(lo, hi, 'front', (w, h) => {
        pen.seam([[-w * 0.4, h * 0.2], [0, h * 0.2], [w * 0.2, 0], [w * 0.4, 0]], 0.03);
        pen.ticks(-w * 0.3, -h * 0.36, 4, 0.16, 0.08);
      });
    });
    const shinPlate = b.plate(`shinPlate${id}`, shin);
    pen.on(shin, false, () => {
      pen.hull('frame', [{ y: -S, w: 0.24 * k, d: 0.26 * k }, { y: 0, w: 0.4 * k, d: 0.42 * k }], 0.04);
      for (const y of [0.72, 0.78, 0.84]) pen.lathe('armourDark', [[0.17 * k, -S * y - 0.04], [0.21 * k, -S * y], [0.17 * k, -S * y + 0.04]], 10);
    });
    pen.on(shinPlate, false, () => {
      const hi: Slice = { y: 0.14, w: 0.7 * k, d: 0.7 * k, z: 0.12 };
      const mid: Slice = { y: -S * 0.3, w: 0.72 * k, d: 0.62 * k, z: 0.1 };
      const lo: Slice = { y: -S * 0.66, w: 0.4 * k, d: 0.36 * k, z: 0.06 };
      pen.hull('armour', [lo, mid, hi], 0.07);
      pen.face(lo, mid, 'front', (w, h) => pen.seam([[-w * 0.3, h * 0.3], [w * 0.3, h * 0.3], [w * 0.16, -h * 0.3]], 0.03));
      pen.face(mid, hi, 'front', (w, h) => pen.prism('armourDark', mirrorPoly([[w * 0.4, h * 0.3], [w * 0.3, -h * 0.34]]), -0.03, 0.06, 0.03));
    });
    foot(b, footNode, false, ankle, 0.7 * k);
    b.piston(`calf${id}`, thigh, [0, -T * 0.4, -0.34], shin, [0, -S * 0.34, -0.3], 0.07, T * 0.85);
    b.weak(`knee${id}`, thigh, [0, -T, 0], 0.4, 'shoot');
    // Limb armour faces outwards along +z, so that is where a part goes. Two of the four legs carry it.
    if (sz > 0) {
      const side = sx > 0 ? 'L' : 'R';
      b.seat(`shin${side}0`, { node: shin, pos: [0, -S * 0.22, 0.4], scale: 0.8 });
      b.seat(`shin${side}1`, { node: shin, pos: [0.36, -S * 0.22, 0.1], rot: [0, Math.PI / 2, 0], scale: 0.7 });
      b.seat(`shin${side}2`, { node: shin, pos: [-0.36, -S * 0.22, 0.1], rot: [0, -Math.PI / 2, 0], scale: 0.7 });
      b.seat(`foot${side}`, { node: footNode, pos: [0, -ankle, 0], scale: 0.75 });
    }
  }
}

export function buildLegs(b: Builder): void {
  const { kind, bulk = 1 } = b.recipe.legs;
  if (kind === 'quad') {
    quad(b, bulk);
    return;
  }
  const slim = kind === 'strider';
  pelvis(b, slim ? 0.42 : 0.7 * bulk, slim ? 0.72 : bulk);
  pillar(b, 'L', bulk, slim);
  pillar(b, 'R', bulk, slim);
}
