import { describe, expect, it } from 'vitest';
import { Teacher, type Moment } from '../../src/ui/hud/teach';

const calm: Moment = {
  place: 'foot', underfoot: null, newPart: null, settled: 100, fighting: true, opening: null, sprint: false, way: null, soon: null, fell: false, over: false, holding: null, shrugged: false, stunnedAbout: false, dazed: false, steal: false, elite: false, late: false, loose: null, tossed: false, threats: {}, titan: false, stunned: false, titanAhead: false, titanAbout: false, blocked: false,
  soldiers: false, soldiersAhead: false, soldiersUnderfoot: false, wall: false, healthLow: false, ammoLow: false, twoGuns: false, chain: 0,
  hullLow: false, doomed: false, typing: false, powerReady: false, power: '', arms: null, crew: false, boss: false, pink: false,
  parts: false, partInReach: null, doorsOpen: false, gate: false,
};
/** Someone who already knows how to walk, jump and slide. */
const walker = () => new Teacher({ move: 9, jump: 9, slide: 9, shoot: 9 });

describe('prompts', () => {
  it('say how to bring a titan to its knees, then to grapple to it, and stop once that is known', () => {
    const t = walker(), up = { ...calm, titan: true, titanAhead: true };
    expect(t.pick(up, 0)).toMatchObject({ id: 'soften', keys: ['fire'] });
    expect(t.pick({ ...calm, stunned: true, titanAhead: true }, 0.1)).toMatchObject({ id: 'stunned', keys: ['alt'], rip: true });
    for (const id of ['soften', 'soften', 'stunned', 'stunned', 'stunned', 'stunned', 'weakspot', 'weakspot'] as const) t.learned(id);
    expect(t.pick({ ...calm, stunned: true, titanAhead: true }, 0.2)).toBeNull();
    expect(t.pick(up, 0.3)).toBeNull();
  });
  it('put what is about to hurt you before anything else you could learn', () => {
    const t = new Teacher(), m: Moment = { ...calm, titan: true, soldiersAhead: true, opening: 'grapple', healthLow: true, soldiers: true };
    expect(t.pick({ ...m, threats: { aim: 'The Minigun Brute', guns: '' } }, 0)).toMatchObject({ id: 'aim', keys: ['dash'], danger: true, text: 'The Minigun Brute is about to attack. Dash sideways' });
    expect(t.pick({ ...m, threats: { circle: '', aim: 'The Minigun Brute' } }, 0.1).id).toBe('circle');
    // Rifles are a reason to heal, not to look at the rifles.
    expect(t.pick({ ...m, threats: { guns: '' } }, 5).id).toBe('glory');
  });
  it('give advice a few times, not for ever, and remember that', () => {
    const t = walker(), m: Moment = { ...calm, threats: { sniper: '' } };
    let shown = 0, up = false;
    // Aimed at for two seconds out of every ten.
    for (let i = 0; i < 1200; i++) {
      const on = !!t.pick(i % 100 < 20 ? m : calm, i / 10);
      if (on && !up) shown++;
      up = on;
    }
    expect(shown).toBe(4);
    expect(new Teacher(JSON.parse(JSON.stringify(t.done))).pick(m, 0)).toBeNull();
  });
  it('let a dying titan interrupt anything else at once', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', soldiersUnderfoot: true };
    expect(t.pick(m, 0).id).toBe('stomp');
    expect(t.pick({ ...m, doomed: true, threats: { aim: 'The Bulwark' } }, 0.05)).toMatchObject({ id: 'code', hold: true });
  });
  it('teach the eject before the titan is dead, whatever is attacking, until it has been done once', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', threats: { aim: 'The Bulwark', circle: '' } };
    expect(t.pick(m, 0).id).toBe('circle');
    // It does not wait for the warning to have had its time.
    expect(t.pick({ ...m, hullLow: true }, 0.1)).toMatchObject({ id: 'code', keys: ['code'], hold: true, danger: true, lead: 'Titan nearly dead!', text: 'and type the arrows to eject' });
    // And stays for as long as it is true.
    expect(t.pick({ ...m, hullLow: true }, 30).id).toBe('code');
    t.learned('code');
    expect(t.pick({ ...m, hullLow: true }, 31).id).toBe('circle');
    // Still said when nothing is attacking.
    expect(t.pick({ ...m, hullLow: true, threats: {} }, 34)).toMatchObject({ id: 'code', danger: false });
  });
  it('remind of the next titan on a flight, whatever is attacking', () => {
    const t = new Teacher({ ...walker().done, leap: 1 }), m: Moment = { ...calm, place: 'air', chain: 2, titanAbout: true, threats: { rocket: '', aim: 'The Bulwark' } };
    expect(t.pick(m, 0)).toMatchObject({ id: 'stayup', keys: ['alt'], rip: true, lead: '', text: 'Stun the next titan and hack it before you land: x3, +30% damage' });
    expect(t.pick({ ...m, stunnedAbout: true }, 0.05).text).toBe('Look down and hack the stunned titan before you land: x3, +30% damage');
    expect(t.pick({ ...m, titanAhead: true, stunnedAbout: true }, 0.1)).toMatchObject({ lead: 'In reach!', text: 'Grapple to it before you land: x3, +30% damage' });
    // Too late the moment you stand on the ground.
    expect(t.pick({ ...m, place: 'foot', chain: 0 }, 0.2).id).toBe('rocket');
    // Nothing to steal: nothing to say about it.
    expect(t.pick({ ...m, titanAbout: false }, 2).id).toBe('rocket');
    t.learned('stayup');
    expect(t.pick(m, 4).id).toBe('rocket');
    expect(t.pick({ ...m, threats: {} }, 8).id).toBe('stayup');
  });
  it('warn of climbers before they bite, instead of teaching how to walk', () => {
    const t = new Teacher();
    expect(t.pick({ ...calm, settled: 5 }, 0).id).toBe('move');
    expect(t.pick({ ...calm, settled: 5, threats: { swarm: '' } }, 0.1)).toMatchObject({ id: 'swarm', keys: ['fire'], danger: true });
  });
  it('point at the crew only while there is a face to see', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', settled: 9 };
    expect(t.pick({ ...m, crew: true }, 0).id).toBe('crew');
    expect(t.pick(m, 0.2)).toBeNull();
  });
  it('keep quiet about the crew and the new titan while a part of the boss hangs loose', () => {
    const m: Moment = { ...calm, place: 'titan', settled: 1, crew: true, boss: true };
    expect(walker().pick({ ...m, loose: 'far' }, 0)).toBeNull();
    expect(walker().pick({ ...m, loose: 'near' }, 0)).toMatchObject({ id: 'getout', keys: ['use'], text: 'Climb out (your titan explodes) and rip it off' });
    expect(walker().pick(m, 0).id).toBe('crew');
  });
  it('do not flicker when a moment comes and goes', () => {
    const t = walker(), m = { ...calm, titan: true };
    t.pick(m, 0);
    expect(t.pick(calm, 0.3)?.id).toBe('soften');
    expect(t.pick(calm, 1.5)).toBeNull();
  });
  it('stop talking about the titan the moment you are thrown out of it', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', typing: true };
    expect(t.pick(m, 0).id).toBe('type');
    expect(t.pick({ ...m, place: 'air', typing: false }, 0.1)).toBeNull();
  });
  it('explain the crew and staying in the air the first time each comes up', () => {
    const t = new Teacher({ ...walker().done, leap: 1 }), titan: Moment = { ...calm, place: 'titan', settled: 6 };
    expect(t.pick({ ...titan, crew: true }, 0).id).toBe('crew');
    expect(t.pick({ ...calm, place: 'air', chain: 1, titanAbout: true }, 12).id).toBe('stayup');
  });
  it('say nothing about jumping to the next titan until the picture that stops has explained it', () => {
    const t = new Teacher({ ...walker().done, rip: 1 }), m: Moment = { ...calm, place: 'air', chain: 1, titanAbout: true };
    expect(t.pick(m, 0)).toBeNull();
    expect(t.pick({ ...calm, place: 'titan', chain: 1, titanAbout: true, settled: 6 }, 1)).toBeNull();
    t.learned('leap');
    expect(t.pick(m, 2).id).toBe('stayup');
  });
  it('take back a warning the moment the titan it is about is stunned or dead, but not when the attack is only over', () => {
    const m: Moment = { ...calm, titanAbout: true }, warned = (): Teacher => { const t = walker(); expect(t.pick({ ...m, threats: { aim: 'The Minigun Brute' } }, 0).id).toBe('aim'); return t; };
    expect(warned().pick(m, 0.3).id).toBe('aim');
    expect(warned().pick({ ...m, stunnedAbout: true }, 0.3).id).not.toBe('aim');
    expect(warned().pick({ ...m, titanAbout: false }, 0.3)).toBeNull();
    // Another one is still attacking.
    expect(warned().pick({ ...m, stunnedAbout: true, threats: { aim: 'The Bulwark' } }, 0.3).text).toContain('The Bulwark');
    const t = walker();
    t.pick({ ...calm, soldiers: true, threats: { sniper: '' } }, 0);
    expect(t.pick(calm, 0.3)).toBeNull();
  });
  it('say once that a titan is yours', () => {
    const t = walker();
    let said = 0, up = false;
    for (let s = 0.5; s < 30; s += 0.1) {
      // Something else to say in the middle of it.
      const now = t.pick({ ...calm, place: 'titan', settled: s, threats: s > 2 && s < 3 ? { circle: '' } : {} }, s)?.id === 'drive';
      if (now && !up) said++;
      up = now;
    }
    expect(said).toBe(1);
  });
  it('mean what they say about jetpacks, shields and doors', () => {
    const say = (m: Partial<Moment>): string => walker().pick({ ...calm, ...m }, 0).text;
    expect(say({ threats: { jetpack: '' } })).toBe('Jetpack soldier! Shoot him down');
    expect(say({ threats: { shield: '' } })).toBe('Shoot the shield aside, or get behind it');
    expect(say({ doorsOpen: true, fighting: false })).toBe('Go through a door');
  });
  it('do not look for health among climbers, who have none to give', () => {
    const t = walker(), m: Moment = { ...calm, soldiers: true, healthLow: true };
    for (const [i, id] of (['swarm', 'bite'] as const).entries()) expect(t.pick({ ...m, threats: { [id]: '' } }, i * 10).id).toBe(id);
    expect(new Teacher({ ...t.done, 'told.swarm': 4 }).pick({ ...m, threats: { swarm: '' } }, 0)).toBeNull();
    expect(t.pick(m, 30).id).toBe('glory');
  });
  it('send somebody in a titan out of it for a dead boss\'s parts', () => {
    expect(walker().pick({ ...calm, place: 'titan', fighting: false, parts: true, doorsOpen: true }, 0)).toMatchObject({ id: 'wreck', keys: ['use'], hold: true });
  });
  it('say how to rip a loose part off a boss from wherever you are, a few times', () => {
    const t = walker(), m: Moment = { ...calm, boss: true, loose: 'far', threats: { aim: 'The Icebreaker' } };
    expect(t.pick(m, 0)).toMatchObject({ id: 'loose', keys: ['alt'], rip: true, lead: 'Loose part!', text: 'Get closer, then grapple to it' });
    expect(t.pick({ ...m, loose: 'near' }, 0.1).text).toBe('Aim at it, grapple to it and rip it off');
    expect(t.pick({ ...m, loose: 'hook' }, 0.2).text).toBe('Grapple to it and rip it off');
    // Beside it the crosshair says so, and with a stunned titan in reach that comes first.
    expect(t.pick({ ...m, loose: 'grab' }, 0.3).id).toBe('aim');
    expect(walker().pick({ ...m, loose: 'near', threats: {}, stunned: true, titanAhead: true }, 0).id).toBe('stunned');
    // What is about to land on you still wins, and once it has been done so does the rest.
    expect(walker().pick({ ...m, threats: { circle: '' } }, 0).id).toBe('circle');
    t.learned('loose');
    expect(t.pick(m, 5).id).toBe('aim');
    expect(t.pick({ ...m, threats: {} }, 10).id).toBe('loose');
    t.learned('loose'); t.learned('loose');
    expect(t.pick({ ...m, threats: {} }, 15)).toBeNull();
  });
  it('send somebody in a titan out of it for a loose part, by the way out that fits', () => {
    const m: Moment = { ...calm, place: 'titan', boss: true, loose: 'near' };
    expect(walker().pick(m, 0)).toMatchObject({ id: 'getout', keys: ['use'], hold: true, lead: 'Loose part!' });
    expect(walker().pick({ ...m, hullLow: true }, 0)).toMatchObject({ id: 'getout', keys: ['code'], hold: true, lead: 'Titan nearly dead!' });
    // It is about to blow up: only that matters.
    expect(walker().pick({ ...m, doomed: true }, 0)).toMatchObject({ id: 'code', danger: true });
    expect(walker().pick({ ...m, loose: 'far' }, 0)).toBeNull();
  });
  it('say what is left to do after being too slow, and only point at pink parts while there are some to shoot', () => {
    const m: Moment = { ...calm, boss: true, tossed: true };
    expect(walker().pick(m, 0)).toMatchObject({ id: 'tossed', lead: 'Too slow!', text: 'Shoot that part loose again, then retry' });
    expect(walker().pick({ ...m, loose: 'near' }, 0).text).toBe('Grapple back on before it recovers');
    expect(walker().pick({ ...m, tossed: false, pink: true }, 0).id).toBe('bossparts');
    expect(walker().pick({ ...m, tossed: false }, 0)).toBeNull();
  });
  it('drop the last room\'s prompt in the next one, whose clock starts at zero again', () => {
    const t = walker();
    expect(t.pick({ ...calm, doorsOpen: true }, 90).id).toBe('doors');
    t.enter();
    expect(t.pick(calm, 0)).toBeNull();
  });
  it('name the part in front of you, however experienced you are', () => {
    const t = walker();
    expect(t.pick({ ...calm, place: 'wreck', parts: true, partInReach: 'Harpoon', holding: 0.4 }, 0)).toMatchObject({ id: 'part', text: 'Tear off Harpoon', progress: 0.4, rip: true });
  });
  it('tell someone in a titan to climb out for a door, but not for a gate it fits through', () => {
    const m: Moment = { ...calm, place: 'titan', doorsOpen: true };
    expect(walker().pick(m, 0).id).toBe('climbout');
    expect(walker().pick({ ...m, gate: true }, 0).id).toBe('gate');
  });
  it('on the run up to a boss, say only what to jump aside from and how to go on', () => {
    const t = new Teacher(), m: Moment = { ...calm, sprint: true, soldiers: true, soldiersAhead: true, healthLow: true, ammoLow: true, titan: true };
    expect(t.pick(m, 0)).toBeNull();
    expect(t.pick({ ...m, threats: { guns: '', sniper: '', shield: '' } }, 1)).toBeNull();
    expect(t.pick({ ...m, threats: { rocket: '' } }, 2).id).toBe('rocket');
    expect(t.pick({ ...m, way: 'grapple' }, 5)).toMatchObject({ id: 'way.grapple', keys: ['alt'], lead: '', rip: false });
    expect(t.pick({ ...m, way: 'grapple', fell: true }, 6).lead).toBe('You fell!');
    // It is over the moment the player goes on.
    expect(t.pick(m, 6.1)).toBeNull();
  });
});
