import { describe, expect, it } from 'vitest';
import { Teacher, type Moment } from '../../src/ui/hud/teach';

const calm: Moment = {
  place: 'foot', settled: 100, fighting: true, holding: null, bucked: false, titanAhead: false, stunned: false, soldiersAhead: false, soldiersUnderfoot: false,
  attacked: false, wall: false, healthLow: false, ammoLow: false, twoGuns: false, hullLow: false, doomed: false, typing: false, powerReady: false, arms: null,
  parts: false, partInReach: null, doorInReach: null, doorsOpen: false,
};
/** Someone who already knows how to walk, jump and slide. */
const walker = () => new Teacher({ move: 9, jump: 9, slide: 9, shoot: 9 });

describe('prompts', () => {
  it('shows the grapple key when a titan is in reach, and stops once it has been used a few times', () => {
    const t = walker(), m = { ...calm, titanAhead: true };
    expect(t.pick(m, 0)).toMatchObject({ id: 'grapple', keys: ['alt'] });
    for (let i = 0; i < 4; i++) t.learned('grapple');
    expect(t.pick(m, 0.1)).toBeNull();
  });
  it('lets a dying titan interrupt anything else at once', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', soldiersUnderfoot: true };
    expect(t.pick(m, 0).id).toBe('stomp');
    expect(t.pick({ ...m, doomed: true }, 0.05)).toMatchObject({ id: 'code', hold: true });
  });
  it('does not flicker when a moment comes and goes', () => {
    const t = walker(), m = { ...calm, titanAhead: true };
    t.pick(m, 0);
    expect(t.pick(calm, 0.3)?.id).toBe('grapple');
    expect(t.pick(calm, 1.5)).toBeNull();
  });
  it('stops talking about the titan the moment you are thrown out of it', () => {
    const t = walker(), m: Moment = { ...calm, place: 'titan', typing: true };
    expect(t.pick(m, 0).id).toBe('type');
    expect(t.pick({ ...m, place: 'air', typing: false }, 0.1)).toBeNull();
  });
  it('drops the last room\'s prompt in the next one, whose clock starts at zero again', () => {
    const t = walker();
    expect(t.pick({ ...calm, doorsOpen: true, doorInReach: 'Healing' }, 90).id).toBe('door');
    t.enter();
    expect(t.pick(calm, 0)).toBeNull();
  });
  it('names the part and the door in front of you, however experienced you are', () => {
    const t = walker();
    expect(t.pick({ ...calm, place: 'wreck', parts: true, partInReach: 'Harpoon', holding: 0.4 }, 0)).toMatchObject({ id: 'part', text: 'Tear off Harpoon', progress: 0.4, rip: true });
    expect(t.pick({ ...calm, doorsOpen: true, doorInReach: 'Healing' }, 5).text).toBe('Go through: Healing');
  });
  it('does not offer a door to someone in a titan, but says to climb out', () => {
    expect(walker().pick({ ...calm, place: 'titan', doorsOpen: true, doorInReach: 'Healing' }, 0).id).toBe('climbout');
  });
  it('remembers what was learned from the save', () => {
    const t = walker();
    t.learned('dash');
    expect(new Teacher(JSON.parse(JSON.stringify(t.done))).done.dash).toBe(1);
  });
});
