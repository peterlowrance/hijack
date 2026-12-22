import { duo, per } from '../../core/define';
import { dist, type Vec } from '../../core/vec';

/** Long enough to watch them slide together. */
const FUSE = 0.7;

export default duo('fire', 'magnet', {
  name: 'Critical Mass',
  text: 'Pulling burning enemies together fuses their flames into one fireball. Every flame, up to {flames}, makes it wider and adds {damage} damage.',
  values: { flames: per(10, 6, 34), damage: per(9, 2, 17) },
  needs: ['burning', 'pulled'],
  state: () => ({ fusing: [] as Vec[] }),
  on: {
    pull(c, ev) {
      const { fusing } = c.state;
      // Something that keeps pulling at one spot feeds the fireball already forming there.
      if (fusing.some((at) => dist(at, ev.at) < 5)) return;
      fusing.push(ev.at);
      c.do.after(FUSE, () => {
        fusing.splice(fusing.indexOf(ev.at), 1);
        let flames = 0;
        for (const t of ev.targets) if (t.alive) flames += t.status.get('burning')?.stacks ?? 0;
        flames = Math.min(flames, c.v.flames);
        if (flames) c.do.burst(ev.at, 3 + flames * 0.25, flames * c.v.damage, { push: 8 });
      });
    },
  },
});
