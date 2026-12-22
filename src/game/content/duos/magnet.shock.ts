import { duo, per } from '../../core/define';

export default duo('magnet', 'shock', {
  name: 'Live Wire',
  text: 'Pulled enemies are wired together: hurting one hurts the rest for {share%}.',
  values: { share: per(0.5, 0.15, 0.95) },
  needs: ['pulled'],
  on: {
    // `damaged`, not `hit`: burning one of them should hurt the others too.
    damaged(c, ev) {
      if (!c.find.has(ev.target, 'pulled')) return;
      for (const other of c.find.with('pulled', ev.at, 30, 8)) {
        // One blast that struck ten of them must not land ten times on each, so share it out.
        if (other !== ev.target) c.do.hit(other, (ev.base * c.v.share) / ev.spread, { proc: 0 });
      }
    },
  },
});
