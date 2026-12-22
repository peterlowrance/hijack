import { duo, per } from '../../core/define';
import type { Actor } from '../../core/types';

export default duo('frost', 'shock', {
  name: 'Frozen Assets',
  text: 'Enemies you freeze become lightning towers. Up to {towers} at once zap {jumps} enemies near them for {damage} damage, twice a second until they thaw.',
  values: { towers: per(2, 1, 6), jumps: per(2, 1, 5), damage: per(12, 4, 28) },
  needs: ['frozen'], gives: ['shocked', 'arc'],
  state: () => ({ towers: [] as Actor[] }),
  on: {
    status(c, ev) {
      if (ev.status !== 'frozen') return;
      const { state } = c, tower = ev.target, up = (t: Actor): boolean => t.alive && c.find.has(t, 'frozen');
      // One that thawed and froze again before its next zap is still in the list, and still running.
      state.towers = state.towers.filter(up);
      if (state.towers.length >= c.v.towers || state.towers.includes(tower)) return;
      state.towers.push(tower);
      const zap = (): void => {
        if (!up(tower)) { state.towers = state.towers.filter((t) => t !== tower); return; }
        c.do.arc(tower, { jumps: c.v.jumps, range: 10, amount: c.v.damage });
        c.do.after(0.5, zap);
      };
      c.do.after(0.25, zap);
    },
  },
});
