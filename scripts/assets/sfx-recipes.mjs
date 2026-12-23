// Every sound in the bank. name -> [target loudness, () => samples, 'loop'?]
// Levels: the three biggest (hatch rip, ult, eject) sit on top, then explosions
// and warnings, then weapons, then feedback, then steps and ambience.
import {
  ad, ahr, bp, crush, drive, glide, hp, loop, lp, mix, noise, pluck, reverb, rng, sample, shape, silence, tone, unit,
} from './sfx-dsp.mjs';

const TAU = Math.PI * 2;

/** White noise burst through a low-pass that closes. */
const thump = (sec, seed, from, to, tau) => shape(lp(noise(sec, seed), glide(from, to, sec * 0.6)), ad(0.001, tau));
/** Pitch-dropping sine: the body under anything heavy. */
const sub = (sec, from, to, tau) => tone(sec, glide(from, to, sec * 0.5), { amp: ad(0.004, tau) });
/** Inharmonic partials: struck metal. */
const ring = (sec, freqs, tau) =>
  mix(...freqs.map((f, i) => [tone(sec, f, { amp: ad(0.001, tau / (1 + i * 0.35)) }), 1 / (1 + i * 0.4)]));
const click = (seed, f = 3000, q = 4) => shape(bp(noise(0.03, seed), f, q), ad(0.0005, 0.005));
/** Many short grains scattered over `sec`: debris, crackle, ice. */
function grains(sec, seed, count, fLo, fHi, tau, fall = sec) {
  const r = rng(seed), out = silence(sec);
  for (let i = 0; i < count; i++) {
    const t = r() ** 1.4 * sec * 0.85, f = fLo * (fHi / fLo) ** r();
    const g = bp(noise(0.05, seed + i + 1), f, 5);
    const amp = (0.3 + r() * 0.7) * Math.exp(-t / fall);
    const o = Math.round(t * 48000);
    for (let j = 0; j < g.length && o + j < out.length; j++) out[o + j] += g[j] * amp * Math.exp(-j / (48000 * tau));
  }
  return out;
}
/** A short rising or falling rush of air. */
const whoosh = (sec, seed, f, q, a) => shape(bp(noise(sec, seed), f, q), ahr(a, 0, sec - a));
const hiss = (sec, seed, f, tau) => shape(hp(noise(sec, seed), f), ad(0.004, tau));
const note = (sec, f, wave, tau, attack = 0.004) => tone(sec, f, { wave, amp: ad(attack, tau) });
/** Detuned saw stack through a moving low-pass: horns, chords, growls. */
const stack = (sec, freqs, cutoff, amp) =>
  lp(mix(...freqs.flatMap((f) => [[tone(sec, f, { wave: 'saw', amp }), 1], [tone(sec, f * 1.007, { wave: 'saw', amp, phase: 0.3 }), 0.8]])), cutoff);
const jitter = (seed, rate, lo, hi) => {
  const r = rng(seed), v = Array.from({ length: 512 }, () => lo + r() * (hi - lo));
  return (t) => v[Math.floor(t * rate) % v.length];
};

const gunTail = (x, o) => reverb(x, { size: 0.9, decay: 0.55, wet: 0.18, tail: 0.25, ...o });

/** One boot: a soft heel and some grit. */
const footstep = (seed, f) => () =>
  mix([thump(0.11, seed, f * 3, f, 0.022), 1], [click(seed + 1, f * 9, 2), 0.35, 0.004], [grains(0.09, seed + 2, 10, 2000, 5000, 0.004), 0.18, 0.015]);

const titanStep = (seed, metal, rate) => () =>
  reverb(
    mix(
      [sub(0.5, 90, 34, 0.11), 1],
      [sample(metal, { rate, dur: 0.35 }), 0.8],
      [thump(0.3, seed, 900, 120, 0.06), 0.7],
      // Laptop speakers lose the sub: the clank is what announces a titan there.
      [ring(0.25, [330 * rate * 2, 517 * rate * 2, 870 * rate * 2], 0.05), 0.5, 0.01],
      [whoosh(0.22, seed + 1, glide(2400, 900, 0.2), 3, 0.05), 0.12, 0.12],
      [grains(0.4, seed + 2, 16, 500, 2500, 0.008), 0.15, 0.05],
    ),
    { size: 1.2, decay: 0.55, wet: 0.12, tail: 0.2 },
  );

/** A code key: distorted pluck on a D minor pentatonic note, so a finished code plays a riff. */
const key = (f) => () =>
  reverb(
    mix(
      [drive(note(0.28, f, 'square', 0.09), 1.5), 0.5],
      [note(0.3, f * 2, 'sine', 0.12), 0.5],
      [note(0.3, f / 2, 'tri', 0.1), 0.6],
      [click(31, 5000), 0.25],
    ),
    { wet: 0.2, tail: 0.15, size: 0.7 },
  );

const explosion = (seed, crunch, rate, subFrom, tau, debris) =>
  mix(
    [sample(crunch, { rate, fadeOut: 0.15 }), 0.9],
    [drive(thump(tau * 5, seed, 5000, 150, tau), 2), 0.8],
    [sub(tau * 5, subFrom, 30, tau * 1.6), 1],
    [grains(debris, seed + 1, Math.round(debris * 60), 300, 3000, 0.012), 0.25, 0.12],
  );

export const SOUNDS = {
  // --- pilot weapons -------------------------------------------------------
  shotgun: [-12, () =>
    gunTail(mix(
      [drive(thump(0.35, 1, 7000, 500, 0.06), 2.5), 1],
      [sub(0.3, 130, 45, 0.08), 0.8],
      [sample('explosionCrunch_000', { rate: 1.7, dur: 0.22, fadeOut: 0.08 }), 0.4],
      [click(2, 1800), 0.3, 0.3], [click(3, 2700), 0.35, 0.39],
    ))],
  burst: [-15, () =>
    // One round of three, 83 ms apart: a hard crack that is over before the next one, so that you can count them.
    mix([drive(hp(thump(0.075, 4, 9000, 1600, 0.014), 500), 3), 1], [drive(hiss(0.05, 9, 2600, 0.008), 2), 0.55],
      [note(0.06, glide(300, 95, 0.04), 'square', 0.014), 0.45], [sub(0.08, 170, 60, 0.024), 0.75], [click(7, 3400), 0.3, 0.05])],
  handcannon: [-11, () =>
    gunTail(mix(
      [drive(hp(thump(0.3, 5, 12000, 2500, 0.05), 900), 3), 1],
      [sub(0.4, 210, 52, 0.09), 0.85],
      [ring(0.8, [1320, 2090, 3170], 0.3), 0.5, 0.004],
      [click(6, 4200), 0.5],
    ), { size: 1.6, decay: 0.72, wet: 0.3, tail: 0.5 })],
  machinegun: [-17, () =>
    // Thirteen a second: a short bark with some weight under it, over before the next.
    mix([drive(hp(thump(0.06, 21, 8000, 1300, 0.012), 420), 3), 1], [note(0.05, glide(230, 80, 0.03), 'square', 0.012), 0.4], [sub(0.065, 150, 60, 0.02), 0.8], [click(9, 2900), 0.25, 0.03])],
  grenade: [-14, () =>
    mix([note(0.3, glide(260, 82, 0.12), 'sine', 0.07), 1], [shape(bp(noise(0.25, 9), 480, 9), ad(0.002, 0.05)), 0.7],
      [click(10, 1500), 0.3], [click(11, 900), 0.25, 0.2])],
  grenade_explode: [-10, () =>
    reverb(mix(
      [click(174, 2900, 6), 0.8], [ring(0.3, [1240, 1910], 0.07), 0.4],
      [explosion(12, 'explosionCrunch_001', 1.0, 130, 0.12, 0.3), 1, 0.035],
      [sub(0.7, 55, 28, 0.25), 0.8, 0.035],
    ), { size: 1.3, decay: 0.65, wet: 0.2, tail: 0.5 })],
  bow_draw: [-22, () => {
    const creak = tone(0.9, (t) => 55 + 90 * t + 8 * Math.sin(TAU * 13 * t), { wave: 'saw', amp: ahr(0.3, 0.5, 0.1) });
    return mix([bp(creak, glide(500, 1700, 0.9), 4), 1], [sample('forceField_001', { rate: 0.7, dur: 0.9, fadeIn: 0.5 }), 0.3]);
  }],
  bow: [-15, () =>
    mix([pluck(0.45, 146, 13), 1], [whoosh(0.3, 14, glide(3800, 700, 0.25), 2, 0.02), 0.6], [click(15, 2200), 0.4], [sub(0.12, 130, 60, 0.04), 0.35])],
  bow_explode: [-10, () =>
    reverb(mix([explosion(16, 'explosionCrunch_002', 1.3, 150, 0.1, 0.4), 1], [ring(0.7, [2350, 3520, 5270], 0.2), 0.25],
      [sample('laserLarge_002', { rate: 0.55 }), 0.35]), { wet: 0.25, tail: 0.4 })],
  rpg: [-12, () =>
    // The charge kicks it out of the tube, then the motor carries it away.
    gunTail(mix(
      [drive(thump(0.3, 181, 3200, 220, 0.07), 2.5), 1],
      [sub(0.45, 120, 36, 0.12), 1],
      [whoosh(0.75, 182, glide(2400, 420, 0.65), 1.3, 0.05), 0.9, 0.04],
      [sample('thrusterFire_001', { rate: 1.1, dur: 0.6, fadeOut: 0.4 }), 0.5, 0.04],
      [click(183, 1300), 0.4],
    ), { size: 1.2, tail: 0.35 })],
  rpg_explode: [-9, () =>
    reverb(mix(
      [explosion(184, 'explosionCrunch_002', 0.85, 115, 0.16, 0.6), 1],
      [sample('explosionCrunch_000', { rate: 0.9, fadeOut: 0.3 }), 0.6, 0.03],
      [sub(0.9, 60, 26, 0.3), 0.9],
    ), { size: 1.5, decay: 0.7, wet: 0.2, tail: 0.6 })],
  reload: [-20, () =>
    mix([click(17, 1400), 0.9], [sub(0.06, 300, 150, 0.015), 0.4], [whoosh(0.2, 18, glide(900, 2600, 0.2), 3, 0.1), 0.3, 0.12],
      [click(19, 2600), 1, 0.36], [click(20, 800), 0.6, 0.4])],
  swap: [-21, () => mix([whoosh(0.14, 21, glide(600, 3000, 0.14), 2.5, 0.08), 0.7], [click(22, 2000), 1, 0.13])],
  dry: [-18, () => mix([click(23, 3600, 8), 1], [click(24, 2100, 8), 0.6, 0.05])],

  // --- titan weapons -------------------------------------------------------
  t_minigun: [-13, () => {
    const shot = mix([drive(thump(0.05, 25, 6000, 700, 0.012), 2.2), 1], [sub(0.05, 150, 60, 0.016), 0.8], [click(26, 2400), 0.3]);
    const rate = 24, x = silence(1.0);
    for (let i = 0; i < 24; i++) {
      const o = Math.round((i / rate) * 48000), g = 0.85 + 0.15 * ((i * 7) % 5) / 4;
      for (let j = 0; j < shot.length && o + j < x.length; j++) x[o + j] += shot[j] * g;
    }
    const barrel = tone(1.0, 192, { wave: 'saw', amp: 0.5 });
    return mix([x, 1], [lp(barrel, 900), 0.18]);
  }, 'periodic'],
  t_minigun_spinup: [-19, () => {
    const whine = tone(0.55, glide(45, 196, 0.5), { wave: 'saw', amp: ahr(0.05, 0.42, 0.08) });
    return mix([lp(whine, glide(300, 2200, 0.55)), 1], [click(27, 1100), 0.4], [whoosh(0.55, 28, glide(500, 3000, 0.55), 3, 0.45), 0.2]);
  }],
  t_minigun_spindown: [-22, () => {
    const whine = tone(0.8, glide(196, 40, 0.8), { wave: 'saw', amp: ahr(0.01, 0.2, 0.55) });
    return mix([lp(whine, glide(2000, 250, 0.8)), 1], [whoosh(0.7, 29, glide(3000, 400, 0.7), 2, 0.03), 0.35]);
  }],
  t_rail_charge: [-17, () => {
    const amp = (t) => Math.min(1, t * 1.4) * (0.65 + 0.35 * Math.sin(TAU * (6 * t + 9 * t * t)));
    return mix([tone(1.1, glide(180, 1500, 1.1), { amp }), 1], [tone(1.1, glide(271, 2260, 1.1), { amp }), 0.4],
      [hp(noise(1.1, 30, (t) => t * t), 5000), 0.2]);
  }],
  t_railgun: [-9, () =>
    reverb(mix(
      [drive(thump(0.4, 31, 12000, 400, 0.07), 3), 0.8],
      [sample('laserLarge_000', { rate: 0.45 }), 0.8],
      [sub(0.8, 220, 32, 0.2), 1],
      [note(0.9, glide(2600, 300, 0.5), 'saw', 0.22), 0.25],
      [grains(0.9, 32, 70, 3000, 9000, 0.003, 0.3), 0.3, 0.05],
    ), { size: 1.8, decay: 0.78, wet: 0.3, tail: 0.6 })],
  t_flame: [-16, () => {
    const roar = shape(lp(noise(1.7, 33), jitter(34, 23, 700, 2100)), jitter(35, 17, 0.65, 1));
    return loop(mix([roar, 1], [bp(noise(1.7, 36), 180, 1.5), 0.6], [sample('thrusterFire_000', { from: 0.5, dur: 1.7 }), 0.5]), 1.5, 0.15);
  }, 'loop'],
  t_flame_start: [-15, () => mix([click(37, 2000), 0.5], [whoosh(0.5, 38, glide(200, 1800, 0.35), 1, 0.18), 1, 0.02], [sub(0.3, 80, 50, 0.1), 0.6, 0.05])],
  t_missile: [-13, () =>
    mix([whoosh(0.8, 39, glide(350, 3800, 0.6), 2.2, 0.12), 1], [sample('thrusterFire_002', { rate: 1.5, dur: 0.6, fadeOut: 0.3 }), 0.6],
      [sub(0.25, 140, 55, 0.07), 0.8], [note(0.7, glide(500, 1400, 0.7), 'tri', 0.25, 0.05), 0.15])],
  t_blade: [-13, () =>
    mix([whoosh(0.3, 40, glide(5000, 450, 0.24), 2.5, 0.06), 1], [ring(0.7, [1870, 2810, 4350, 6100], 0.2), 0.5, 0.08],
      [sub(0.2, 110, 60, 0.06), 0.35, 0.06])],
  t_shotgun: [-9, () =>
    reverb(mix(
      [drive(thump(0.5, 41, 4000, 200, 0.11), 3.5), 1],
      [sub(0.55, 95, 30, 0.16), 1],
      [sample('impactMetal_002', { rate: 0.45 }), 0.4, 0.02],
      [sample('explosionCrunch_003', { rate: 1.1, dur: 0.4, fadeOut: 0.2 }), 0.5],
      [click(42, 900), 0.4, 0.45], [sub(0.08, 220, 90, 0.02), 0.5, 0.56],
    ), { size: 1.4, decay: 0.6, wet: 0.18, tail: 0.3 })],
  t_shield_charge: [-13, () =>
    mix([sample('forceField_000', { rate: 0.6, dur: 0.7, fadeIn: 0.1 }), 0.8], [note(0.7, glide(70, 190, 0.6), 'saw', 0.4, 0.3), 0.6],
      [sub(0.3, 120, 40, 0.1), 0.8, 0.55], [sample('impactMetal_004', { rate: 0.7 }), 0.4, 0.55])],
  t_tesla: [-13, () => {
    const zap = tone(0.55, jitter(43, 90, 70, 900), { wave: 'square', amp: ad(0.002, 0.16) });
    return mix([drive(hp(zap, 300), 2), 0.7], [shape(hp(noise(0.55, 44), 3500), jitter(45, 130, 0, 1)), 0.5],
      [grains(0.55, 46, 50, 1500, 8000, 0.002, 0.2), 0.6], [sub(0.3, 160, 50, 0.08), 0.6]);
  }],
  t_bomb: [-13, () =>
    mix([click(47, 600, 2), 0.8], [sub(0.18, 200, 70, 0.05), 0.9], [sample('impactMetal_001', { rate: 0.55 }), 0.5],
      [note(0.8, glide(1500, 480, 0.8), 'sine', 0.5, 0.15), 0.35, 0.1])],
  titan_melee: [-14, () => mix([whoosh(0.28, 48, glide(300, 1200, 0.2), 1.5, 0.16), 0.7], [sub(0.3, 100, 38, 0.09), 1, 0.17], [sample('impactMetal_003', { rate: 0.6 }), 0.7, 0.17])],

  // --- enemies -------------------------------------------------------------
  e_rifle: [-20, () => lp(reverb(mix([shape(bp(noise(0.12, 49), 950, 1.6), ad(0.001, 0.022)), 1], [sample('laserRetro_002', { rate: 0.75 }), 0.5]), { wet: 0.3, tail: 0.2 }), 4200)],
  e_rocket: [-14, () =>
    mix([whoosh(0.65, 50, glide(2600, 600, 0.6), 1.4, 0.03), 1], [note(0.6, glide(330, 140, 0.6), 'saw', 0.25), 0.3], [sample('thrusterFire_001', { rate: 1.9, dur: 0.4, fadeOut: 0.2 }), 0.5])],
  e_shot_generic: [-19, () => mix([sample('laserRetro_004', { rate: 0.55 }), 1], [sub(0.1, 180, 80, 0.03), 0.4])],
  e_die: [-17, () => {
    // A short filtered voice falling in pitch, then the body.
    const voice = tone(0.22, glide(190, 85, 0.2), { wave: 'saw', amp: ahr(0.015, 0.08, 0.12) });
    return mix([bp(voice, glide(850, 500, 0.2), 4), 1], [bp(voice, 1350, 6), 0.45], [thump(0.14, 51, 1500, 200, 0.03), 0.6, 0.13], [grains(0.2, 52, 8, 600, 2500, 0.006), 0.3, 0.05]);
  }],
  e_die_drone: [-16, () => mix([sample('impactMetal_000', { rate: 1.3 }), 0.8], [note(0.55, glide(1100, 130, 0.5), 'square', 0.18), 0.35, 0.02], [grains(0.45, 53, 30, 2000, 7000, 0.004, 0.15), 0.6])],
  shield_block: [-17, () => mix([ring(0.25, [415, 655, 1120], 0.06), 1], [click(54, 700, 2), 0.7])],

  // --- warnings (gameplay critical) ----------------------------------------
  warn_sniper: [-13, () => {
    const amp = (t) => Math.min(1, 0.3 + t) * (t > 1.14 ? Math.max(0, (1.2 - t) / 0.06) : 1);
    const x = silence(1.2);
    for (let t = 0, gap = 0.2; t < 1.12; t += gap, gap = Math.max(0.035, gap * 0.82)) {
      const c = click(55, 4200, 6), o = Math.round(t * 48000);
      for (let j = 0; j < c.length; j++) x[o + j] += c[j];
    }
    return mix([tone(1.2, glide(700, 2800, 1.2), { amp }), 1], [tone(1.2, glide(1405, 5620, 1.2), { amp }), 0.2], [x, 0.45]);
  }],
  warn_rocket: [-12, () => {
    const beep = (d) => mix([tone(d, 1480, { wave: 'square', amp: ahr(0.003, d - 0.012, 0.009) }), 1]);
    return lp(mix([beep(0.07), 1, 0], [beep(0.07), 1, 0.22], [beep(0.07), 1, 0.4], [beep(0.06), 1, 0.53], [beep(0.3), 1, 0.64]), 4500);
  }],
  warn_drone: [-13, () => {
    const f = (t) => glide(1900, 320, 0.85)(t) * (1 + 0.05 * Math.sin(TAU * 27 * t));
    return mix([lp(tone(0.85, f, { wave: 'saw', amp: ahr(0.2, 0.55, 0.1) }), 3800), 1], [whoosh(0.85, 56, glide(3000, 800, 0.85), 4, 0.6), 0.3]);
  }],
  warn_titan: [-11, () => {
    const amp = (t) => ahr(0.12, 0.5, 0.25)(t) * (t > 0.3 && t < 0.38 ? 0.15 : 1);
    return reverb(drive(stack(0.87, [98, 138.6], glide(400, 1600, 0.3), amp), 2.2), { size: 1.5, wet: 0.2, tail: 0.3 });
  }],
  warn_boss: [-11, () => {
    const growl = tone(1.5, (t) => 62 + 26 * Math.sin(Math.PI * Math.min(1, t / 1.5)) + 5 * Math.sin(TAU * 31 * t), { wave: 'saw', amp: ahr(0.2, 0.8, 0.5) });
    return reverb(mix([drive(bp(growl, glide(250, 900, 0.7), 1.4), 3), 1], [bp(growl, 1900, 5), 0.3], [sub(1.5, 70, 40, 0.6), 0.6]), { size: 2, decay: 0.8, wet: 0.35, tail: 0.6 });
  }],
  warn_swarm: [-15, () => {
    const x = silence(0.75), r = rng(57);
    for (let i = 0; i < 26; i++) {
      const f = 2400 + r() * 2800, c = tone(0.018, glide(f, f * 1.5, 0.018), { wave: 'tri', amp: ad(0.001, 0.006) });
      const o = Math.round((i * 0.027 + r() * 0.012) * 48000);
      for (let j = 0; j < c.length && o + j < x.length; j++) x[o + j] += c[j];
    }
    return mix([x, 1], [shape(bp(noise(0.75, 58), 6500, 3), jitter(59, 34, 0, 1)), 0.25]);
  }],

  // --- movement ------------------------------------------------------------
  step_foot_1: [-27, footstep(60, 320)],
  step_foot_2: [-27, footstep(63, 270)],
  step_foot_3: [-27, footstep(66, 370)],
  step_titan_1: [-15, titanStep(70, 'impactMetal_002', 0.5)],
  step_titan_2: [-15, titanStep(74, 'impactMetal_004', 0.42)],
  jump: [-23, () => mix([whoosh(0.18, 78, glide(500, 1500, 0.18), 1.5, 0.05), 1], [thump(0.07, 79, 900, 300, 0.02), 0.6])],
  double_jump: [-20, () => mix([whoosh(0.26, 80, glide(1200, 4200, 0.2), 2, 0.03), 0.9], [note(0.2, glide(260, 620, 0.15), 'tri', 0.07), 0.55], [sample('thrusterFire_004', { rate: 2.4, dur: 0.18, fadeOut: 0.1 }), 0.4])],
  land: [-22, () => mix([thump(0.2, 81, 1100, 130, 0.045), 1], [sub(0.18, 110, 55, 0.05), 0.7], [grains(0.18, 82, 14, 1500, 4000, 0.004), 0.25, 0.02])],
  land_titan: [-9, () => reverb(mix([sub(0.9, 85, 27, 0.25), 1], [drive(thump(0.6, 83, 2500, 90, 0.14), 2), 0.8], [sample('impactMetal_001', { rate: 0.35 }), 0.5], [grains(0.8, 84, 50, 300, 2500, 0.012, 0.3), 0.3, 0.05], [shape(hp(noise(0.9, 175), 2500), ahr(0.08, 0.15, 0.6)), 0.3, 0.2], [note(0.8, glide(150, 62, 0.6), 'saw', 0.35, 0.08), 0.3, 0.15]), { size: 1.7, decay: 0.72, wet: 0.25, tail: 0.5 })],
  slide: [-22, () => {
    const scrape = shape(bp(noise(1.3, 85), jitter(86, 19, 1300, 2500), 1.3), jitter(87, 41, 0.55, 1));
    return loop(mix([scrape, 1], [lp(noise(1.3, 88), 260), 0.7]), 1.1, 0.12);
  }, 'loop'],
  wallrun: [-23, () => {
    const x = silence(1.0);
    for (let i = 0; i < 8; i++) {
      const s = mix([thump(0.08, 90 + i, 1600, 500, 0.016), 1], [click(98 + i, 3400, 2), 0.5]), o = i * 6000;
      for (let j = 0; j < s.length && o + j < x.length; j++) x[o + j] += s[j] * (i % 2 ? 0.75 : 1);
    }
    // Air rush that completes whole cycles, so the seam is silent.
    const air = loop(bp(noise(1.2, 106), 700, 0.8), 1.0, 0.15);
    return mix([x, 1], [air, 0.16]);
  }, 'periodic'],
  dash: [-18, () => mix([whoosh(0.28, 107, (t) => 600 + 4200 * Math.sin(Math.PI * Math.min(1, t / 0.28)), 1.8, 0.07), 1], [sub(0.14, 100, 55, 0.04), 0.3])],
  titan_dash: [-13, () => mix([sample('thrusterFire_003', { rate: 0.85, dur: 0.6, fadeOut: 0.3 }), 0.9], [whoosh(0.55, 108, glide(1800, 300, 0.5), 1, 0.05), 0.7], [sub(0.35, 110, 40, 0.1), 0.8], [note(0.35, glide(420, 180, 0.35), 'saw', 0.15, 0.03), 0.15])],
  stomp: [-9, () => reverb(mix([sub(0.8, 120, 25, 0.2), 1], [drive(thump(0.5, 109, 6000, 100, 0.08), 2.5), 0.8], [sample('lowFrequency_explosion_000', { rate: 0.9 }), 0.6], [grains(0.7, 110, 80, 200, 1800, 0.014, 0.25), 0.45, 0.09]), { size: 1.4, decay: 0.65, wet: 0.2, tail: 0.4 })],
  servo: [-25, () => {
    const whine = tone(0.4, (t) => 210 + 150 * Math.sin(Math.PI * t / 0.4), { wave: 'saw', amp: ahr(0.05, 0.27, 0.08) });
    return mix([bp(whine, 1100, 2), 1], [tone(0.4, 1270, { amp: ahr(0.05, 0.27, 0.08) }), 0.12]);
  }],

  // --- the steal loop ------------------------------------------------------
  grapple_fire: [-16, () => mix([pluck(0.3, 310, 111, 0.985), 0.6], [whoosh(0.3, 112, glide(700, 5200, 0.22), 3, 0.15), 1], [sub(0.1, 210, 80, 0.03), 0.6], [click(113, 1300), 0.6])],
  grapple_attach: [-14, () => mix([sample('impactMetal_000', { rate: 0.95 }), 0.9], [ring(0.5, [760, 1980, 3010], 0.13), 0.55], [click(114, 4800), 0.6], [sub(0.14, 160, 70, 0.04), 0.7])],
  grapple_reel: [-22, () => {
    const x = silence(0.6);
    for (let i = 0; i < 24; i++) {
      const c = click(115 + (i % 3), 2300 + (i % 2) * 500, 7), o = i * 1200;
      for (let j = 0; j < c.length && o + j < x.length; j++) x[o + j] += c[j];
    }
    return mix([x, 1], [tone(0.6, 620, { wave: 'saw', amp: 0.4 }), 0.14]);
  }, 'periodic'],
  hatch_rip: [-7, () => {
    // Metal giving way: a straining screech, then the snap and the crunch.
    const screech = tone(0.75, (t) => 320 + 900 * t * t + 240 * Math.sin(TAU * 61 * t), { wave: 'saw', amp: ahr(0.08, 0.5, 0.17) });
    const groan = tone(0.75, (t) => 74 + 30 * t, { wave: 'square', amp: jitter(116, 28, 0.2, 1) });
    return reverb(mix(
      [drive(bp(screech, glide(900, 3200, 0.7), 2), 3), 0.55],
      [lp(groan, 600), 0.5],
      [sample('impactMetal_003', { rate: 0.5 }), 0.8],
      [sample('impactMetal_001', { rate: 0.7 }), 0.6, 0.22],
      [grains(0.8, 117, 90, 900, 6000, 0.006), 0.45],
      [sample('explosionCrunch_002', { rate: 0.8, dur: 0.6, fadeOut: 0.3 }), 0.9, 0.7],
      [sub(0.7, 140, 30, 0.18), 1, 0.7],
      [ring(0.6, [520, 1370, 2240], 0.2), 0.3, 0.72],
    ), { size: 1.3, decay: 0.68, wet: 0.2, tail: 0.5 });
  }],
  hatch_throw: [-14, () => {
    const yell = tone(0.6, (t) => 420 - 330 * t + 14 * Math.sin(TAU * 9 * t), { wave: 'saw', amp: ahr(0.04, 0.25, 0.3) });
    return mix([thump(0.18, 118, 1800, 250, 0.04), 0.9], [bp(yell, 1000, 3), 0.55, 0.08], [bp(yell, 2500, 6), 0.25, 0.08], [whoosh(0.5, 119, glide(1500, 400, 0.5), 1.2, 0.1), 0.5, 0.05]);
  }],
  seated: [-12, () => mix(
    [sub(0.3, 130, 40, 0.09), 1], [sample('impactMetal_004', { rate: 0.55 }), 0.7],
    [whoosh(0.4, 120, glide(4000, 1200, 0.4), 2, 0.05), 0.3, 0.1],
    [note(1.0, glide(55, 147, 0.7), 'saw', 0.5, 0.35), 0.3, 0.2],
    [note(0.12, 880, 'square', 0.05), 0.25, 0.75], [note(0.3, 1175, 'square', 0.1), 0.3, 0.88],
  )],
  chain: [-13, () => reverb(mix([note(0.4, 293.7, 'square', 0.1), 0.35], [note(0.45, 587.3, 'saw', 0.13), 0.4], [note(0.3, 440, 'saw', 0.1), 0.4], [note(0.45, 1174.7, 'sine', 0.18), 0.6, 0.07], [sub(0.15, 190, 73, 0.05), 0.6]), { wet: 0.28, tail: 0.3 })],
  chain_lost: [-18, () => mix([note(0.14, 440, 'square', 0.07), 0.5], [note(0.14, 349.2, 'square', 0.07), 0.5, 0.13], [note(0.5, glide(233, 155, 0.4), 'square', 0.18), 0.5, 0.26])],
  part_rip: [-8, () => reverb(mix(
    [sample('impactMetal_002', { rate: 0.3 }), 1], [drive(bp(tone(0.6, (t) => 180 + 500 * t + 130 * Math.sin(TAU * 43 * t), { wave: 'saw', amp: ahr(0.05, 0.4, 0.15) }), 1100, 1.5), 3), 0.45],
    [sub(0.7, 90, 28, 0.2), 1, 0.55], [sample('explosionCrunch_004', { rate: 0.9, dur: 0.5, fadeOut: 0.3 }), 0.7, 0.55],
    [stack(0.9, [146.8, 220, 293.7], 2500, ahr(0.03, 0.4, 0.45)), 0.5, 0.65],
  ), { size: 1.5, wet: 0.22, tail: 0.5 })],

  // --- codes, ult, eject ---------------------------------------------------
  key_up: [-15, key(880)],
  key_left: [-15, key(698.46)],
  key_right: [-15, key(783.99)],
  key_down: [-15, key(587.33)],
  wrong_key: [-13, () => {
    const b = lp(mix([tone(0.11, 110, { wave: 'square', amp: ahr(0.003, 0.09, 0.015) }), 1], [tone(0.11, 116.5, { wave: 'square', amp: ahr(0.003, 0.09, 0.015) }), 1]), 2600);
    return mix([b, 1], [b, 1, 0.15]);
  }],
  code_done: [-11, () => reverb(mix([drive(stack(0.8, [146.8, 220, 293.7], glide(700, 4000, 0.3), ahr(0.01, 0.35, 0.44)), 2), 0.8], [note(0.6, 1174.7, 'sine', 0.3, 0.05), 0.3], [sub(0.3, 150, 73, 0.12), 0.7]), { wet: 0.25, tail: 0.4 })],
  // The event is the strike itself, so the blast is the first sample: no run-up.
  ult: [-7, () => {
    const chord = drive(stack(2.0, [73.4, 110, 146.8, 220], glide(5000, 500, 1.6), ahr(0.005, 0.6, 1.3)), 3);
    return reverb(mix(
      [explosion(122, 'explosionCrunch_004', 0.75, 110, 0.35, 1.4), 0.8],
      [chord, 1],
      [sample('laserLarge_003', { rate: 0.3 }), 0.4],
    ), { size: 2, decay: 0.8, wet: 0.25, tail: 0.8 });
  }],
  eject: [-7, () => {
    const bolts = mix([drive(thump(0.15, 123, 12000, 1500, 0.025), 3), 1], [click(124, 2600), 0.7, 0.05], [click(125, 1900), 0.7, 0.09]);
    const rocket = shape(lp(noise(1.6, 126), glide(9000, 700, 1.5)), ahr(0.03, 0.35, 1.2));
    return reverb(mix(
      [bolts, 0.9],
      [sample('thrusterFire_001', { dur: 1.5, fadeOut: 0.7 }), 0.8, 0.1],
      [rocket, 0.7, 0.1],
      [sub(0.9, 160, 34, 0.25), 1, 0.08],
      [whoosh(1.7, 127, glide(300, 2600, 0.9), 1.3, 0.7), 0.6, 0.15],
      [note(1.2, glide(180, 720, 1.0), 'tri', 0.6, 0.3), 0.2, 0.12],
    ), { size: 1.2, decay: 0.6, wet: 0.15, tail: 0.4 });
  }],
  big_explosion: [-8, () => reverb(mix(
    [explosion(128, 'explosionCrunch_003', 0.55, 90, 0.45, 2.2), 1],
    [sample('lowFrequency_explosion_001', { rate: 0.65 }), 0.8],
    [sample('explosionCrunch_000', { rate: 0.7 }), 0.6, 0.28],
    [shape(lp(noise(2.6, 129), 240), ahr(0.1, 0.4, 2.0)), 0.6],
  ), { size: 2.2, decay: 0.82, wet: 0.3, tail: 1.0 })],
  explosion: [-11, () =>
    reverb(mix(
      [sample('explosionCrunch_002', { rate: 1.05, fadeOut: 0.2 }), 1],
      [drive(bp(noise(0.5, 130), glide(1800, 500, 0.3), 0.8), 2.5), 0.7],
      [sample('explosionCrunch_000', { rate: 1.3 }), 0.8, 0.11],
      [sub(0.35, 75, 40, 0.09), 0.5],
      [grains(0.9, 173, 40, 1500, 5000, 0.008, 0.3), 0.35, 0.15],
    ), { size: 1.0, decay: 0.6, wet: 0.15, tail: 0.35 })],
  burst_small: [-17, () => mix([note(0.22, glide(240, 1500, 0.16), 'tri', 0.08), 0.9], [sample('explosionCrunch_000', { rate: 1.9, fadeOut: 0.08 }), 0.5], [whoosh(0.3, 131, glide(700, 4500, 0.25), 1.5, 0.2), 0.5])],

  // --- damage and state ----------------------------------------------------
  alarm_low: [-23, () => mix([note(0.18, 660, 'sine', 0.07, 0.01), 1], [note(0.18, 1320, 'sine', 0.04), 0.2], [silence(1.2), 0]).slice(0, 57600), 'periodic'],
  alarm_mid: [-20, () => {
    const b = (f) => lp(tone(0.2, f, { wave: 'square', amp: ahr(0.01, 0.15, 0.04) }), 2400);
    return mix([b(780), 1, 0], [b(585), 1, 0.22], [silence(0.8), 0]).slice(0, 38400);
  }, 'periodic'],
  alarm_critical: [-17, () => {
    // Four whole sweeps in one second.
    const f = (t) => 900 + 650 * ((t * 4) % 1);
    return lp(tone(1.0, f, { wave: 'square', amp: (t) => 0.4 + 0.6 * Math.min(1, ((t * 4) % 1) * 12, (1 - ((t * 4) % 1)) * 12) }), 3200);
  }, 'periodic'],
  doomed: [-11, () => {
    const horn = (d, a, b) => tone(d, glide(a, b, d * 0.6), { wave: 'saw', amp: ahr(0.02, d - 0.1, 0.08) });
    return drive(lp(mix([horn(0.3, 220, 415), 1], [horn(0.6, 415, 280), 1, 0.3], [horn(0.3, 220, 415), 1, 0.95], [horn(0.6, 415, 280), 1, 1.25]), 1900), 1.8);
  }],
  kneel: [-13, () => {
    const groan = tone(1.1, glide(160, 38, 1.0), { wave: 'saw', amp: ahr(0.05, 0.6, 0.45) });
    return mix([bp(groan, glide(800, 200, 1.0), 2), 1], [sub(0.3, 80, 32, 0.1), 0.9, 0.8], [sample('impactMetal_004', { rate: 0.4 }), 0.5, 0.8], [shape(hp(noise(0.8, 132), 3000), ahr(0.1, 0.2, 0.5)), 0.2, 0.2]);
  }],
  hull_hit: [-15, () => mix([ring(0.4, [178, 284, 462, 731], 0.09), 1], [thump(0.12, 133, 2000, 200, 0.02), 0.8])],
  glass_crack: [-15, () => mix([click(134, 6000, 2), 1], [grains(0.5, 135, 45, 4000, 11000, 0.0025, 0.13), 0.9], [ring(0.3, [5230, 7410], 0.05), 0.2, 0.01])],
  hurt: [-16, () => mix([thump(0.16, 136, 800, 150, 0.035), 1], [sub(0.2, 130, 60, 0.06), 0.8], [note(0.45, 3400, 'sine', 0.15, 0.02), 0.12])],
  death: [-12, () => reverb(mix([sub(1.4, 110, 30, 0.5), 1], [note(1.4, glide(440, 55, 1.3), 'saw', 0.6), 0.25], [thump(0.8, 137, 1500, 80, 0.2), 0.8]), { size: 2, decay: 0.8, wet: 0.35, tail: 0.6 })],
  heal: [-21, () => mix([note(0.2, 587.3, 'sine', 0.08, 0.02), 0.8], [note(0.2, 880, 'sine', 0.08, 0.02), 0.8, 0.07], [note(0.35, 1174.7, 'sine', 0.13, 0.02), 0.8, 0.14])],

  // --- hit feedback --------------------------------------------------------
  hit: [-22, () => mix([click(138, 2600, 3), 1], [note(0.04, 1900, 'tri', 0.008, 0.001), 0.6])],
  hit_weak: [-18, () => mix([ring(0.16, [2640, 3960], 0.045), 1], [click(139, 5000), 0.5])],
  hit_armour: [-21, () => mix([ring(0.14, [890, 1430, 2310], 0.025), 1], [click(140, 1500, 2), 0.6])],
  kill: [-18, () => mix([thump(0.1, 141, 3500, 300, 0.018), 1], [sub(0.14, 250, 70, 0.035), 0.9], [note(0.12, 1318.5, 'sine', 0.035), 0.35, 0.03])],
  // A word slammed onto the page: a stamp, and a bright tail that can be pitched up as the count climbs.
  callout: [-14, () => reverb(mix([drive(thump(0.16, 170, 4200, 180, 0.03), 2), 1], [sub(0.26, 210, 48, 0.07), 1], [ring(0.3, [587.3, 880, 1318.5], 0.09), 0.4, 0.02], [note(0.22, 1174.7, 'saw', 0.06), 0.14, 0.02]), { size: 0.8, wet: 0.2, tail: 0.25 })],
  // Bodies under a titan's foot: armour folding.
  crunch: [-13, () => mix([sample('explosionCrunch_000', { rate: 0.75, dur: 0.5, fadeOut: 0.25 }), 0.9], [drive(ring(0.4, [97, 158, 266, 411], 0.12), 2), 0.8], [ring(0.3, [131, 219, 347], 0.08), 0.6, 0.11], [grains(0.5, 171, 16, 200, 1100, 0.02, 0.25), 0.7, 0.03], [sub(0.2, 150, 42, 0.06), 0.8])],

  // --- elements ------------------------------------------------------------
  el_shock: [-17, () => mix([drive(shape(tone(0.3, jitter(142, 120, 90, 240), { wave: 'saw', amp: ad(0.001, 0.09) }), jitter(143, 75, 0, 1)), 2), 0.8], [grains(0.3, 144, 30, 3000, 9000, 0.0015, 0.12), 0.8])],
  el_fire: [-17, () => mix([whoosh(0.45, 145, glide(1600, 260, 0.4), 0.8, 0.05), 1], [grains(0.45, 146, 22, 1200, 4500, 0.004, 0.25), 0.55], [sub(0.25, 90, 55, 0.09), 0.4])],
  el_frost: [-17, () => reverb(mix([ring(0.45, [3136, 4699, 6272], 0.1), 0.7], [note(0.3, 2093, 'sine', 0.09), 0.4, 0.05], [grains(0.3, 147, 24, 5000, 12000, 0.002, 0.1), 0.7]), { size: 0.6, wet: 0.3, tail: 0.3 })],
  el_magnet: [-17, () => {
    const f = (t) => glide(70, 330, 0.35)(t) * (1 + 0.18 * Math.sin(TAU * 17 * t));
    return mix([tone(0.45, f, { wave: 'tri', amp: (t) => (t < 0.36 ? (t / 0.36) ** 1.6 : Math.max(0, 1 - (t - 0.36) / 0.09)) }), 1], [whoosh(0.45, 148, glide(300, 1500, 0.4), 5, 0.36), 0.35], [sub(0.1, 120, 50, 0.03), 0.6, 0.36]);
  }],
  el_overdrive: [-17, () => mix([note(0.35, glide(180, 1400, 0.3), 'saw', 0.3, 0.06), 0.5], [shape(bp(noise(0.35, 149), glide(900, 6000, 0.3), 3), (t) => 0.5 + 0.5 * Math.sign(Math.sin(TAU * (18 * t + 60 * t * t)))), 0.6])],
  el_melt: [-18, () => mix([sample('slime_000', { rate: 0.9, dur: 0.4, fadeOut: 0.15 }), 1], [hiss(0.4, 150, 4000, 0.12), 0.35])],
  shatter: [-12, () => mix([thump(0.14, 151, 8000, 900, 0.025), 0.8], [grains(0.65, 152, 110, 2200, 10000, 0.004, 0.18), 1], [ring(0.4, [2217, 3729], 0.08), 0.3], [sub(0.14, 200, 80, 0.04), 0.5])],

  // --- the room ------------------------------------------------------------
  door_open: [-17, () => mix([sample('doorOpen_001', {}), 0.9], [shape(lp(noise(1.0, 153), 350), ahr(0.1, 0.6, 0.25)), 0.6], [note(0.9, glide(60, 95, 0.9), 'saw', 0.6, 0.2), 0.2], [sub(0.2, 90, 40, 0.07), 0.7, 0.85])],
  door_close: [-16, () => mix([sample('doorClose_002', { from: 0.07 }), 0.9], [sub(0.3, 110, 36, 0.09), 1, 0.23], [sample('impactMetal_003', { rate: 0.55 }), 0.45, 0.23])],
  spawn: [-19, () => mix([sample('forceField_003', { rate: 1.25 }), 0.8], [note(0.35, glide(1600, 200, 0.3), 'sine', 0.12, 0.02), 0.4], [thump(0.12, 154, 900, 200, 0.03), 0.6, 0.27])],
  prop_break: [-15, () => mix([sample('explosionCrunch_001', { rate: 1.6, dur: 0.3, fadeOut: 0.12 }), 0.7], [grains(0.55, 155, 55, 300, 2200, 0.01, 0.18), 0.7], [ring(0.12, [238, 397], 0.03), 0.9], [ring(0.12, [311, 523], 0.025), 0.8, 0.09], [ring(0.12, [196, 341], 0.025), 0.6, 0.17], [sub(0.12, 130, 60, 0.035), 0.5])],
  arena_start: [-15, () => reverb(mix([drive(stack(0.25, [73.4, 110], 1400, ahr(0.01, 0.12, 0.1)), 2), 0.8], [drive(stack(0.55, [69.3, 103.8], 1400, ahr(0.01, 0.3, 0.24)), 2), 0.8, 0.28], [sub(0.3, 90, 40, 0.1), 0.8, 0.28]), { wet: 0.25, tail: 0.4 })],
  arena_clear: [-15, () => reverb(mix(...[293.7, 370, 440, 587.3].map((f, i) => [mix([note(0.7, f, 'saw', 0.25), 0.4], [note(0.7, f * 2, 'sine', 0.3), 0.6]), 0.7, i * 0.1])), { wet: 0.3, tail: 0.5 })],
  reward: [-17, () => reverb(mix(...[880, 1108.7, 1318.5, 1760, 2217].map((f, i) => [mix([note(0.35, f, 'sine', 0.12), 1], [note(0.35, f * 2.76, 'sine', 0.04), 0.25]), 0.7, i * 0.055])), { wet: 0.35, tail: 0.5 })],
  boon: [-15, () => reverb(mix([stack(1.0, [146.8, 220, 329.6], glide(300, 3500, 0.5), ahr(0.3, 0.2, 0.5)), 0.7], [sample('computerNoise_001', { dur: 0.35, fadeOut: 0.15 }), 0.3], [note(0.5, 659.3, 'sine', 0.2), 0.45, 0.45], [note(0.5, 987.8, 'sine', 0.2), 0.45, 0.55]), { wet: 0.3, tail: 0.4 })],
  radio_in: [-22, () => mix([shape(bp(noise(0.2, 156), 2000, 1), jitter(157, 60, 0.1, 1)), 0.6], [note(0.06, 1560, 'square', 0.03), 0.25, 0.18], [click(158, 900), 0.6])],
  radio_out: [-23, () => mix([note(0.05, 1040, 'square', 0.025), 0.3], [shape(bp(noise(0.12, 159), 1500, 1), ad(0.002, 0.035)), 0.7, 0.05])],
  menu_move: [-25, () => mix([note(0.05, 1046.5, 'tri', 0.012, 0.001), 1], [click(160, 3000), 0.3])],
  menu_select: [-20, () => mix([note(0.08, 784, 'square', 0.03), 0.3], [note(0.16, 1568, 'tri', 0.05), 0.7, 0.05], [click(161, 2200), 0.3])],
  menu_back: [-21, () => mix([note(0.08, 784, 'tri', 0.03), 0.7], [note(0.14, 523.3, 'tri', 0.05), 0.7, 0.06])],
  pause: [-19, () => mix([note(0.3, glide(520, 130, 0.25), 'tri', 0.12), 1], [whoosh(0.3, 162, glide(2000, 300, 0.3), 2, 0.02), 0.3])],

  // --- continuous ----------------------------------------------------------
  wind: [-22, () => loop(mix([bp(noise(3.3, 163), jitter(164, 3, 500, 1100), 0.7), 1], [shape(bp(noise(3.3, 165), 2400, 2), jitter(166, 5, 0.2, 1)), 0.3]), 3.0, 0.3), 'loop'],
  titan_hum: [-31, () => mix([mix([tone(2, 48, { amp: 1 }), 1], [tone(2, 144, { amp: 1 }), 0.45], [tone(2, 240, { amp: 1 }), 0.2]), 0.5], [tone(2, 96.5, { amp: 0.5 }), 0.4], [loop(lp(noise(2.3, 167), 180), 2, 0.2), 0.7], [loop(bp(noise(2.3, 168), 1700, 8), 2, 0.2), 0.06]), 'periodic'],
  thruster: [-20, () => loop(mix([sample('thrusterFire_002', { from: 0.4, dur: 1.4 }), 1], [bp(noise(1.4, 169), 350, 0.8), 0.6]), 1.2, 0.15), 'loop'],
  drone_buzz: [-24, () => mix([tone(1, 232, { wave: 'square', amp: (t) => 0.6 + 0.4 * Math.sin(TAU * 31 * t) }), 0.35], [tone(1, 1394, { wave: 'tri' }), 0.2], [tone(1, 1401, { wave: 'tri' }), 0.2]), 'periodic'],
  fire_ground: [-24, () => loop(mix([lp(noise(2.3, 170), jitter(171, 9, 300, 900)), 0.8], [grains(2.3, 172, 110, 1200, 6000, 0.003, 100), 0.7]), 2.0, 0.25), 'loop'],
};
