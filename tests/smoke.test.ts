// Pattern for testing game logic without a browser: keep rules in pure
// modules under src/game/ and import them here. three.js math classes are
// safe to use in Node (no WebGL needed).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

describe('environment smoke test', () => {
  it('three.js math works in node (usable for logic tests)', () => {
    const a = new THREE.Vector3(0, 3, 4);
    expect(a.length()).toBe(5);
    const box = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    expect(box.containsPoint(new THREE.Vector3(0, 0.5, 0))).toBe(true);
  });
});
