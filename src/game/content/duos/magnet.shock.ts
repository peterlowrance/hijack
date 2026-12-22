import { duo, per } from '../../core/define';

export default duo('magnet', 'shock', {
  name: 'Live Wire',
  text: 'Pulled enemies are wired together: hurting one hurts up to {links} others for {share%} of the damage.',
  values: { links: per(3, 2, 8), share: per(0.5, 0.1, 0.9) },
  needs: ['pulled'],
  on: {
    // `damaged`, not `hit`: burning one of them should hurt the others too.
    damaged(c, ev) {
      // One blast that struck ten of them must not land ten times on each, so share it out.
      const passed = (ev.base * c.v.share) / ev.spread;
      if (passed < 1 || !c.find.has(ev.target, 'pulled')) return;
      for (const other of c.find.with('pulled', ev.at, 30, c.v.links + 1).filter((t) => t !== ev.target).slice(0, c.v.links)) {
        c.do.hit(other, passed, { proc: 0 });
      }
    },
  },
});
