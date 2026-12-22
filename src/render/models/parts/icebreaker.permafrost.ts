import { couplingZ, shard } from '../common';
import { partLook } from '../define';

/** Six-pointed like a snowflake: ice growing out of a reactor nobody can switch off. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, ice = b.node(`${base}Ice`, base, [0, 0, 0.34]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.36, 0.2], [0.52, 0.28], [0.52, 0.42], [0.42, 0.48]], 12);
        pen.lathe('signal', [[0.44, 0.44], [0.44, 0.52], [0.3, 0.66], [0, 0.72]], 12);
      });
    });
    pen.on(ice, false, () => {
      for (let i = 0; i < 6; i++) pen.at([0, 0, 0], [0, 0, (i * Math.PI) / 3], () => {
        pen.at([0, 0.34, 0.06], [0.22, 0, 0], () => shard(pen, 0.17, i % 2 ? 0.62 : 0.8));
        for (const s of [1, -1]) pen.at([s * 0.05, 0.6, 0.12], [0.2, 0, s * -0.85], () => shard(pen, 0.075, 0.36, 'armour', 4));
      });
      // The ones in front, splitting the core open
      for (const [x, y, rx, ry, l] of [[0.1, 0.08, 1.35, 0.25, 0.8], [-0.16, 0.05, 1.5, -0.5, 0.56], [0.02, -0.17, 1.95, 0.1, 0.62]]) pen.at([x, y, 0.1], [rx, 0, -ry], () => shard(pen, 0.13, l));
    });
  },
  move(node, { time, sinceFire }) {
    const burst = sinceFire < 1.2 ? Math.sin(Math.min(1, sinceFire / 1.2) * Math.PI) * 0.4 : 0;
    node('Ice').scale.setScalar(1 + burst + Math.sin(time * 1.4) * 0.015);
  },
});
