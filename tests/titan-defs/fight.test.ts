// What each titan does to the world when you drive it, and when it drives itself.
import { describe, expect, it } from 'vitest';
import { middle } from '../../src/game/collision/capsule';
import { Content } from '../../src/game/core/registry';
import { leaveTitan } from '../../src/game/core/holder';
import { hashWorld } from '../../src/game/core/hash';
import { dist, vec, type Vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import { drive, dummy, lost, soldier, wall, type Seat } from './rig';

const shieldTrooper = (s: Seat, at: Vec) => {
  const def = Content.enemies.get('shield');
  const a = spawn(s.w, { kind: 'trooper', def: 'shield', team: 'enemy', at, hp: 60, yaw: Math.PI, volumes: def.volumes });
  a.status.set('frozen', { until: Infinity, stacks: 1, by: a.holder, cause: null, action: null, source: null, nextAt: Infinity });
  return a;
};
/** Charge fully and let go. */
const snipe = (s: Seat): Seat => s.down('fire').run(1.4).up('fire').run(0.1);

describe('every weapon', () => {
  it.each(Content.titans.all.map((d) => [d.id, d] as const))('%s wrecks a standing titan in 3 to 10 seconds from where it likes to be', (id, def) => {
    const s = drive(id), foe = dummy(s.w, vec(0, 0, -(def.ai.prefer[0] + def.ai.prefer[1]) / 2), { hp: 1e6 });
    let ticks = 0;
    while (lost(foe) < 900 && ticks < 900) {
      if (s.body.titan.weapon.charge >= 1) s.up('fire'); else s.down('fire');
      s.look(middle(foe)).run(1 / 60);
      ticks++;
    }
    expect(ticks / 60).toBeGreaterThan(3);
    expect(ticks / 60).toBeLessThan(10);
  });
});

describe('Railgun', () => {
  it('one full shot goes through a shield, its owner and the soldiers behind', () => {
    const s = drive('railgun'), front = shieldTrooper(s, vec(0, 0, -30)), behind = [soldier(s.w, vec(0, 0, -34)), soldier(s.w, vec(0, 0, -38))];
    snipe(s.look(vec(0, 1, -34)));
    expect([front, ...behind].map((a) => a.alive)).toEqual([false, false, false]);
  });
  it('is the only gun that hurts a bulwark from the front', () => {
    const face = (id: string, fire: (s: Seat) => Seat) => {
      const s = drive(id), foe = dummy(s.w, vec(0, 0, -25), { id: 'bulwark', hp: 5000 });
      fire(s.look(vec(0, 3.5, -25)));
      return lost(foe);
    };
    expect(face('minigun', (s) => s.down('fire').run(1))).toBe(0);
    expect(face('railgun', snipe)).toBeGreaterThan(200);
  });
  it('is turned by a deflecting body like everything else', () => {
    const s = drive('railgun'), foe = dummy(s.w, vec(0, 0, -25), { id: 'duelist' });
    foe.deflect = { until: 1e9, element: null, land() {} };
    snipe(s.look(middle(foe)));
    expect(lost(foe)).toBe(0);
  });
  it('a tap is only a poke', () => {
    const shot = (held: number) => {
      const s = drive('railgun'), foe = dummy(s.w, vec(0, 0, -25));
      s.look(vec(0, 2, -25)).down('fire').run(held).up('fire').run(0.2);
      return lost(foe);
    };
    expect(shot(0.1)).toBeGreaterThan(0);
    expect(shot(1.4)).toBeGreaterThan(shot(0.1) * 5);
  });
  it('bracing holds it still, then blows through a barrier and kicks it back', () => {
    const s = drive('railgun', [wall(0, -10, vec(4, 3, 0.5), 200)]), foe = dummy(s.w, vec(0, 0, -25));
    s.look(middle(foe)).tap('alt'); s.z = 1;
    s.run(0.6);
    expect(Math.abs(s.body.pos.z)).toBeLessThan(0.4);
    expect(lost(foe)).toBe(0);
    s.z = 0; s.run(0.8);
    expect(lost(foe)).toBeGreaterThan(400);
    expect(s.body.pos.z).toBeGreaterThan(1.5);
  });
});

describe('Furnace', () => {
  it('burns a crowd up close and does nothing further out', () => {
    const s = drive('furnace'), near = [-3, 0, 3].map((x) => soldier(s.w, vec(x, 0, -13), 500)), far = soldier(s.w, vec(0, 0, -24), 500);
    s.look(vec(0, 1, -13)).down('fire').run(1);
    for (const a of near) { expect(lost(a)).toBeGreaterThan(100); expect(a.status.has('burning')).toBe(true); }
    expect(lost(far)).toBe(0);
  });
  it('raises a wall of fire across the view that is still burning later', () => {
    const s = drive('furnace');
    s.look(vec(0, 0, -12)).tap('alt').run(3);
    const across = [-9, 0, 9].map((x) => soldier(s.w, vec(x, 0, -12), 500)), beyond = soldier(s.w, vec(0, 0, -20), 500);
    s.run(1);
    for (const a of across) expect(lost(a)).toBeGreaterThan(0);
    expect(lost(beyond)).toBe(0);
  });
});

describe('Artillery', () => {
  it('drops rockets on somebody behind a wall', () => {
    const s = drive('artillery', [wall(0, -20, vec(8, 1.5, 0.5))]), foe = soldier(s.w, vec(0, 0, -23), 500);
    s.look(vec(0, 3.5, -23)).down('fire').run(4);
    expect(lost(foe)).toBeGreaterThan(80);
  });
  it('locks its salvo on to several enemies at once and follows them', () => {
    const s = drive('artillery'), foes = [-15, -5, 5, 15].map((x) => dummy(s.w, vec(x, 0, -40), { hp: 5000 }));
    s.look(vec(0, 3, -40)).tap('alt').run(3);
    for (const f of foes) expect(lost(f)).toBeGreaterThan(60);
  });
});

describe('Duelist', () => {
  it('lunges through soldiers, each cut once, and stops in front of a titan', () => {
    const s = drive('duelist'), line = [-6, -11].map((z) => soldier(s.w, vec(1, 0, z), 5000)), foe = dummy(s.w, vec(0, 0, -17), { hp: 5000 });
    s.look(vec(0, 5, -17)).tap('alt').run(1);
    for (const a of [...line, foe]) expect(lost(a)).toBeCloseTo(165, 0);
    expect(s.body.pos.z).toBeLessThan(-9);
    expect(s.body.pos.z).toBeGreaterThan(-15);
  });
  it('sends a rocket back at whoever fired it', () => {
    const s = drive('duelist'), foe = dummy(s.w, vec(0, 0, -45), { hp: 5000 });
    s.w.shots.push({
      id: s.w.nextId++, look: 'rocket', element: null, pos: vec(0, 4, -30), prev: vec(0, 4, -30), vel: vec(0, 0, 50), until: 1e9, owner: foe.holder,
      radius: 0.2, gravity: 0, homing: 0, pierce: 0, bounces: 0, weight: 0, struck: new Set(), land: (t) => { if (t) t.hp -= 100; },
    });
    s.look(vec(0, 4, -45)).tap('alt').run(1.5);
    expect(lost(s.body)).toBe(0);
    expect(lost(foe)).toBeGreaterThan(50);
  });
  it('never lunges off a ledge', () => {
    const s = drive('duelist');
    s.body.pos = vec(0, 0, -142);
    s.look(vec(0, 5, -200)).tap('alt').run(2);
    expect(s.body.pos.y).toBeGreaterThan(-0.1);
  });
});

describe('Bulwark', () => {
  it('stops what comes from the front, not from behind', () => {
    const hit = (from: Vec) => {
      const s = drive('minigun'), foe = dummy(s.w, vec(0, 0, -20), { id: 'bulwark', yaw: from.z > -20 ? Math.PI : 0 });
      s.look(vec(0, 3, -20)).down('fire').run(1);
      return lost(foe);
    };
    expect(hit(vec())).toBe(0);
    expect(hit(vec(0, 0, -40))).toBeGreaterThan(100);
  });
  it('charges through cover and hurls a titan backwards', () => {
    const s = drive('bulwark', [wall(0, -9, vec(4, 1.5, 0.5), 200)]), foe = dummy(s.w, vec(0, 0, -20), { hp: 5000 });
    s.look(vec(0, 5, -20)).tap('alt').run(2);
    expect(s.saw('propBroken')).toHaveLength(1);
    expect(lost(foe)).toBeGreaterThan(200);
    expect(foe.pos.z).toBeLessThan(-22);
  });
});

describe('Tesla', () => {
  it('finds a target well off the crosshair and jumps to its friends', () => {
    const s = drive('tesla'), group = [vec(5, 0, -16), vec(9, 0, -18), vec(12, 0, -21)].map((v) => soldier(s.w, v, 500));
    s.look(vec(0, 3, -16)).down('fire').run(1);
    for (const a of group) expect(lost(a)).toBeGreaterThan(20);
  });
  it('drops a pylon that keeps zapping after it has walked away', () => {
    const s = drive('tesla');
    s.look(vec(0, 0, -14)).tap('alt').run(1);
    s.look(vec(0, 5, 40)); s.z = 1; s.run(4);
    const late = soldier(s.w, vec(3, 0, -16), 500);
    s.run(1.5);
    expect(lost(late)).toBeGreaterThan(60);
  });
});

describe('Bomber', () => {
  it('jumps over their heads to where it was looking, bombing them on the way', () => {
    const s = drive('bomber'), under = soldier(s.w, vec(0, 0, -13), 2000);
    let top = 0;
    s.look(vec(0, 0, -30)).tap('alt').run(2, () => { top = Math.max(top, s.body.pos.y); });
    expect(top).toBeGreaterThan(10);
    expect(dist(s.body.pos, vec(0, 0, -30))).toBeLessThan(4);
    expect(lost(under)).toBeGreaterThan(80);
  });
  it('comes down on its feet when a wall is in the way', () => {
    const s = drive('bomber', [wall(0, -15, vec(20, 15, 1))]);
    s.look(vec(0, 8, -30)).tap('alt').run(2);
    expect(s.body.pos.z).toBeGreaterThan(-14);
    expect(s.body.pos.y).toBeCloseTo(0, 1);
  });
});

describe('ults', () => {
  const RING = 12;
  /** Fire it into two rings of soldiers and say who was hurt, by angle from straight ahead and by distance. */
  const go = (id: string, ups: string[] = [], seconds = 8) => {
    const s = drive(id, [], ups);
    const field = [12, 32].flatMap((far) => Array.from({ length: RING }, (_, i) => {
      const angle = (i / RING) * Math.PI * 2;
      return { far, front: i === 0, back: i === RING / 2, body: soldier(s.w, vec(Math.sin(angle) * far, 0, -Math.cos(angle) * far), 400) };
    }));
    const foe = dummy(s.w, vec(0, 0, -20), { hp: 1e5 });
    s.look(vec(0, 3, -20)).ult().run(seconds);
    const hurt = field.filter((f) => lost(f.body) > 0);
    return { s, foe, hurt, near: hurt.filter((f) => f.far === 12).length, wide: hurt.filter((f) => f.far === 32).length, back: hurt.some((f) => f.back) };
  };

  it.each(Content.titans.all.map((d) => d.id))('%s: destroys the titan, launches the pilot and ruins a titan in front', (id) => {
    const { s, foe } = go(id);
    expect(s.body.alive).toBe(false);
    expect(s.saw('eject')).toHaveLength(1);
    expect(lost(foe)).toBeGreaterThan(200);
    expect(s.w.actors.every((a) => Number.isFinite(a.pos.x + a.pos.y + a.pos.z))).toBe(true);
  });
  it.each(Content.titans.all.map((d) => d.id))('%s: a second strike works without the titan', (id) => {
    expect(lost(go(id, ['icebreaker.encore'], 10).foe)).toBeGreaterThan(lost(go(id, [], 10).foe) * 1.25);
  });
  it('have different shapes', () => {
    const beam = go('railgun');
    expect(beam.back).toBe(false);
    expect(beam.hurt.length).toBeLessThan(RING);                 // a line
    const dome = go('bulwark');
    expect(dome.near).toBe(RING); expect(dome.wide).toBeLessThan(RING);    // a circle, and thrown clear
    const chain = go('tesla');
    expect(chain.hurt).toHaveLength(RING * 2);                   // everybody
    const slash = go('duelist');
    expect(slash.back).toBe(false);
  });
  it('the tornado walks away from the wreck and chases a titan', () => {
    const s = drive('furnace'), foe = dummy(s.w, vec(25, 0, -25), { hp: 1e5 });
    s.look(vec(0, 5, -20)).ult().run(1);
    expect(lost(foe)).toBe(0);
    s.run(6);
    expect(lost(foe)).toBeGreaterThan(300);
  });
  it('the rain keeps falling for seconds', () => {
    const s = drive('artillery');
    s.look(vec(0, 5, -20)).ult().run(4);
    const late = dummy(s.w, vec(0, 0, -14), { hp: 1e5 });
    s.run(3);
    expect(lost(late)).toBeGreaterThan(200);
  });
  it('the meteor lands where you look at the top', () => {
    const s = drive('bomber');
    s.look(vec(0, 5, -20)).ult().run(0.6);
    const foe = dummy(s.w, vec(30, 0, 0), { hp: 1e5 });
    s.look(middle(foe)).run(1.2);
    expect(dist(s.body.pos, foe.pos)).toBeLessThan(6);
    expect(lost(foe)).toBeGreaterThan(500);
  });
});

it('a charge that ends against a wall breaks the wall, not everyone standing near it', () => {
  const s = drive('duelist', [wall(0, -20, vec(12, 4, 0.5))]), foe = dummy(s.w, vec(3.4, 0, -18.5), { hp: 1e5 });
  s.look(vec(0, 5, -40)).ult().run(3);
  expect(lost(foe)).toBeGreaterThan(0);
  expect(lost(foe)).toBeLessThan(5000);
});

describe('powers cut short', () => {
  it.each(Content.titans.all.map((d) => d.id))('%s: leaving half way frees the titan and stops the power', (id) => {
    const s = drive(id);
    s.look(vec(0, 2, -25)).tap('alt').run(0.15);
    leaveTitan(s.w, s.body);
    const { shots } = s.w, inAir = shots.length;
    expect(s.body.tow).toBe(null);
    s.run(1.5);
    expect(s.body.tow).toBe(null);
    expect(s.w.shots.length).toBeLessThanOrEqual(inAir);
  });
});

it('the same run gives the same world', () => {
  const play = () => Content.titans.all.map((d) => {
    const s = drive(d.id), foe = dummy(s.w, vec(2, 0, -18), { hp: 5000 });
    for (let i = 0; i < 6; i++) soldier(s.w, vec(i * 3 - 8, 0, -12), 60);
    s.look(middle(foe)).down('fire').tap('alt').run(2).ult().run(3);
    return hashWorld(s.w);
  });
  expect(play()).toEqual(play());
});
