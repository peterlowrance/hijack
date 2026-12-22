import { part, per } from '../../core/define';

export default part({
  boss: 'icebreaker', slot: 'arm',
  name: 'Harpoon Arm',
  text: 'Every titan you steal gets a harpoon that drags titans to you, up to {hooks} at a time.',
  values: { hooks: per(1, 1, 3), damage: per(90, 30) },
  weapon: {
    trigger: 'auto', rate: 0.4, damage: 90, proc: 1,
    fire({ do: act, body, muzzle, aim, v, proc }) {
      act.shoot(muzzle, aim, {
        speed: 70, radius: 0.8, seconds: 1.2, pierce: v.hooks - 1,
        land(target, at, weak) {
          if (!target) return;
          act.hit(target, v.damage, { proc, at, weak });
          // The lighter body moves: you drag titans to you, the boss drags you to it,
          // and harpooning a boss pulls you in. Nothing here asks who fired.
          act.reel(target, body, { speed: 24, stopAt: 7, seconds: 1.5 });
        },
      });
    },
  },
  ai: { range: [14, 45], warn: 0.7, cooldown: 6 },
});
