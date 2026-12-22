import { glue, per } from '../../core/define';

export default glue({
  name: 'Piñata',
  text: 'When a titan you ejected from blows up, it throws {bombs} firebombs in a ring around the wreck. Each does {damage} damage and sets enemies on fire.',
  values: { bombs: per(3, 2, 7), damage: per(50, 15, 95) },
  gives: ['burning'],
  on: {
    crash(c, ev) {
      for (let i = 0; i < c.v.bombs; i++) {
        const turn = (i / c.v.bombs) * Math.PI * 2;
        const spot = { x: ev.at.x + Math.cos(turn) * ev.radius, y: ev.at.y, z: ev.at.z + Math.sin(turn) * ev.radius };
        // One after another, so the ring can be seen going off.
        c.do.after(0.3 + i * 0.08, () => c.do.apply(c.do.burst(spot, 4, c.v.damage, { push: 5 }), 'burning'));
      }
    },
  },
});
