import { describe, expect, it } from 'vitest';
import { Controls } from '../../src/app/controls';
import { Btn } from '../../src/game/input';
import { DEFAULT_KEYS, defaultSettings } from '../../src/ui/settings';

const hands = (change: Partial<ReturnType<typeof defaultSettings>> = {}) => new Controls({ ...defaultSettings(), ...change });

describe('keys', () => {
  it('keeps a tap that was shorter than a tick', () => {
    const c = hands();
    c.press('Space'); c.lift('Space');
    const f = c.sample();
    expect(f.pressed & Btn.jump).toBeTruthy();
    expect(f.held & Btn.jump).toBe(0);
    expect(c.sample().pressed).toBe(0);
  });

  it('does not count a key that repeats while held as new presses', () => {
    const c = hands();
    c.press('KeyE'); c.sample();
    c.press('KeyE'); c.press('KeyE');
    const f = c.sample();
    expect(f.pressed).toBe(0);
    expect(f.held & Btn.use).toBeTruthy();
  });

  it('remembers the order of code letters typed within one tick', () => {
    const c = hands();
    for (const k of ['KeyS', 'KeyW', 'KeyD']) c.press(k);
    expect(c.sample().keys).toEqual(['S', 'W', 'D']);
    expect(c.sample().keys).toEqual([]);
  });

  it('types the same letters when the walking keys have been moved', () => {
    const c = hands({ keys: { ...DEFAULT_KEYS, forward: 'ArrowUp' } });
    c.press('ArrowUp');
    const f = c.sample();
    expect(f.keys).toEqual(['W']);
    expect(f.moveZ).toBe(1);
  });

  it('types a code with the arrow keys too, without walking, unless they do something else', () => {
    const c = hands();
    for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) c.press(k);
    expect(c.sample()).toMatchObject({ keys: ['W', 'A', 'S', 'D'], moveX: 0, moveZ: 0, held: 0, pressed: 0 });
    const own = hands({ keys: { ...DEFAULT_KEYS, dash: 'ArrowUp' } });
    own.press('ArrowUp');
    expect(own.sample()).toMatchObject({ keys: [], pressed: Btn.dash });
  });

  it('is no faster diagonally', () => {
    const c = hands();
    c.press('KeyW'); c.press('KeyD');
    const f = c.sample();
    expect(Math.hypot(f.moveX, f.moveZ)).toBeCloseTo(1);
  });

  it('turns every notch of the wheel into a swap, without holding anything down', () => {
    const c = hands();
    c.press('Wheel');
    expect(c.sample().pressed & Btn.swap).toBeTruthy();
    c.press('Wheel');
    const f = c.sample();
    expect(f.pressed & Btn.swap).toBeTruthy();
    expect(f.held).toBe(0);
  });

  it('has a key for each gun', () => {
    const c = hands();
    c.press('Digit2');
    expect(c.sample().pressed & Btn.gun2).toBeTruthy();
    c.press('Digit1');
    expect(c.sample().pressed & Btn.gun1).toBeTruthy();
  });

  it('lets go of everything when a menu opens, so nobody runs on by themselves', () => {
    const c = hands();
    c.press('KeyW'); c.press('Mouse0'); c.release();
    const f = c.sample();
    expect([f.moveZ, f.held, f.pressed, f.keys.length]).toEqual([0, 0, 0, 0]);
    // The key coming up later must not confuse the next press.
    c.lift('KeyW'); c.press('KeyW');
    expect(c.sample().moveZ).toBe(1);
  });
});

describe('looking', () => {
  it('turns right and up with the mouse, and the other way when inverted', () => {
    const c = hands();
    c.move(100, -100);
    expect(c.look.yaw).toBeLessThan(0);
    expect(c.look.pitch).toBeGreaterThan(0);
    const i = hands({ invertY: true });
    i.move(0, -100);
    expect(i.look.pitch).toBeLessThan(0);
  });

  it('cannot look past straight up', () => {
    const c = hands();
    c.move(0, -1e5);
    expect(c.look.pitch).toBeLessThan(Math.PI / 2);
  });

  it('swings the view the short way round, arrives, and leaves the mouse working', () => {
    const c = hands();
    c.face(3);
    c.turnTo(-3, 0, 0.4);
    c.update(0.1);
    expect(Math.abs(c.look.yaw)).toBeGreaterThan(3);
    const before = c.look.yaw;
    c.move(-10, 0);
    expect(c.look.yaw).not.toBe(before);
    for (let i = 0; i < 20; i++) c.update(1 / 60);
    // 10 counts of mouse on top of where it was going.
    expect(c.look.yaw).toBeCloseTo(-3 + 10 * 0.0022, 5);
  });
});
