import * as THREE from 'three';
import { newPose, poseOf } from '../../game/sprint';
import type { Show } from './look';

const e = new THREE.Euler(0, 0, 0, 'YXZ'), pose = newPose();

/** Where a piece is on a tick, but at least the share `least` of its way: that is how something strains before it gives. */
export function strained({ def, movesAt, restsAt }: Show['change']['pieces'][number], tick: number, least: number, out: THREE.Matrix4): THREE.Matrix4 {
  const { from, to } = def, { at } = poseOf({ def, movesAt, restsAt } as Show['change']['pieces'][number], tick, pose), all = Math.abs(to.pitch - from.pitch);
  if (all > 0 && Math.abs(pose.pitch - from.pitch) < all * least) {
    at.x = from.at.x + (to.at.x - from.at.x) * least; at.y = from.at.y + (to.at.y - from.at.y) * least; at.z = from.at.z + (to.at.z - from.at.z) * least;
    pose.yaw = from.yaw + (to.yaw - from.yaw) * least; pose.pitch = from.pitch + (to.pitch - from.pitch) * least;
  }
  return out.makeRotationFromEuler(e.set(pose.pitch, pose.yaw, pose.roll)).setPosition(at.x, at.y, at.z);
}
