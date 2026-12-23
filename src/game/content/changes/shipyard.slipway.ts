// The half-built ship breaks loose and runs down to the water nose first. Its deck is a new way up, from the waterline to eight
// metres, and off its high end a wall carries you on to the quay. Where it stood there is a second ramp, wide enough for titans.
import { change } from '../../core/define';
import { add, vec } from '../../core/vec';

const SHIP = { long: 56, high: 14 }, /** How far it tips. */ TILT = 0.19;

export default change({
  name: 'Loose Ship', shout: 'The ship is breaking loose!', advice: 'Get off it! Then run up behind it', warn: 3,
  build(b, rng) {
    // It runs straight down, or swings round until the high end of its deck points at the ramp in the middle.
    const swing = rng.next() < 0.5 ? 0 : 0.16, yaw = Math.PI / 2 - swing, end = vec(-17, 8, swing ? -21.5 : -25);
    const up = vec(-Math.sin(yaw) * Math.sin(TILT), Math.cos(TILT), -Math.cos(yaw) * Math.sin(TILT)), along = vec(Math.sin(yaw) * Math.cos(TILT), Math.sin(TILT), Math.cos(yaw) * Math.cos(TILT)), half = SHIP.long / 2;
    b.look(vec(-24, 9, -25));
    b.loosen('hull', vec(-16, 0, -25), {
      id: 'ship', wait: 0, seconds: 3.4, curve: 'slide', solid: 'both',
      // Its foot, worked out from where the high end of the deck comes to rest.
      to: { at: vec(end.x - up.x * SHIP.high - along.x * half, end.y - up.y * SHIP.high - along.y * half, end.z - up.z * SHIP.high - along.z * half), yaw, pitch: -TILT },
    });

    // Where the deck comes out of the ground, and the foot of the ramp it stood on.
    b.way(add(end, along, -(end.y - 0.6) / along.y), 'Up the deck'); b.way(vec(-7, 0.3, -25), 'Up the ramp');

    // Whoever runs up meets it halfway or at the top.
    b.spawn('titan', vec(-34, 4.7, -25));
    b.spawn('titan', vec(30, 8, -24));
    for (const at of [vec(-22, 7, -25), vec(8, 4.3, -25), vec(27, 8, -19), vec(33, 8, -28)]) b.spawn('infantry', at);
  },
});
