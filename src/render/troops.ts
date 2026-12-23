import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { INFANTRY_KINDS, InfantryView, type InfantryAction, type InfantryInput, type InfantryKind, type InfantryStatus, type PoseLibrary } from './infantry';
import { between, findBody, floorUnder, playerBody, type Body, type Frame, type ViewPart } from './part';
import { launch, type Launch } from './throws';

const ACTIONS: ReadonlySet<string> = new Set<InfantryAction>(['idle', 'run', 'aim', 'fire', 'reload', 'hit', 'frozen', 'thrown', 'kneel']);
/** How long the visible shot lasts after a trigger pull, seconds. */
const SHOT = 0.22;
/** How far somebody on a jetpack leans into it, per metre a second. */
const LEAN = 0.055;

interface Notes { firedAt: number; warnUntil: number; seen: number }

/** Every soldier, climber and drone: the simulation's bodies, handed to the crowd renderer. */
export class TroopsView implements ViewPart {
  readonly crowd: InfantryView;
  private readonly notes = new Map<number, Notes>();
  private readonly input = { id: 0, kind: 'grunt', x: 0, y: 0, z: 0, yaw: 0, action: 'idle', actionTime: 0 } as InfantryInput;
  private readonly up = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly host = new THREE.Vector3();
  private readonly flight: Launch = { from: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0 };
  private frame = 0;

  constructor(poses: PoseLibrary) {
    this.crowd = new InfantryView(poses);
  }

  get group(): THREE.Group {
    return this.crowd.group;
  }

  event(ev: SimEvent, w: WorldView): void {
    switch (ev.t) {
      case 'fired': this.note(ev.by).firedAt = w.tick; break;
      case 'warn': this.note(ev.who).warnUntil = w.tick + ev.seconds * 60; break;
      case 'hit': if (!ev.dot) this.crowd.hit(ev.target); break;
      case 'died': {
        if (ev.kind === 'titan' || ev.kind === 'boss' || ev.kind === 'pilot') break;
        const { x, y, z } = ev.at, how = ev.frozen ? 'shatter' : ev.how === 'fall' ? 'shot' : ev.how, floor = floorUnder(w, x, y, z);
        const mine = ev.by === playerBody(w).id || ev.by === w.player.pilot.id;
        // Whoever the player kills flies where the player can see it.
        if (mine && launch(ev, w, this.flight)) {
          const { from, vel, spin } = this.flight;
          this.crowd.kill(ev.target, { dx: vel.x, dz: vel.z, force: Math.hypot(vel.x, vel.z), lift: vel.y, spin, from, how: how === 'stomp' ? 'blast' : how, floor });
        } else {
          const speed = Math.hypot(ev.vel.x, ev.vel.z);
          this.crowd.kill(ev.target, { dx: ev.vel.x, dz: ev.vel.z, force: Math.min(16, 2.5 + speed * 0.8), lift: Math.min(9, 1.2 + Math.max(0, ev.vel.y)), how, floor });
        }
        this.notes.delete(ev.target);
        break;
      }
    }
  }

  private note(id: number): Notes {
    let n = this.notes.get(id);
    if (!n) this.notes.set(id, (n = { firedAt: -1e9, warnUntil: 0, seen: this.frame }));
    return n;
  }

  sync(f: Frame): void {
    this.frame++;
    this.crowd.begin(f.gameDt);
    for (const a of f.w.actors) {
      if (!a.troop || !a.alive) continue;
      this.fill(a as Body, f);
      this.crowd.show(this.input);
    }
    this.crowd.end();
    if (this.frame % 240 === 0) for (const [id, n] of this.notes) if (n.seen < this.frame - 1) this.notes.delete(id);
  }

  private fill(a: Body, f: Frame): void {
    const { w, alpha } = f, i = this.input, n = this.note(a.id);
    n.seen = this.frame;
    between(a, alpha, this.at);
    i.id = a.id;
    i.kind = (INFANTRY_KINDS as readonly string[]).includes(a.def) ? (a.def as InfantryKind) : 'grunt';
    i.x = this.at.x; i.y = this.at.y + (a.kind === 'drone' ? a.height / 2 : 0); i.z = this.at.z;
    // The models face +z, the simulation looks along -z.
    i.yaw = a.yaw + Math.PI;
    i.pitch = a.pitch;
    i.speed = Math.hypot(a.vel.x, a.vel.z);
    i.moveYaw = i.speed > 0.3 ? Math.atan2(a.vel.x, a.vel.z) : undefined;
    // Whoever holds you on a cable stands out like somebody about to strike.
    i.warn = w.tick < n.warnUntil || a.troop.state === 'haul';
    i.up = undefined;
    i.aloft = a.troop.jet.lit && !a.grounded;
    if (i.aloft) {
      i.up = this.up.set(a.vel.x * LEAN, 1, a.vel.z * LEAN);
      i.speed = 0;
    }
    if (a.troop.clingTo !== null) {
      const host = findBody(w, a.troop.clingTo);
      if (host) {
        between(host, alpha, this.host);
        i.up = this.up.set(this.at.x - this.host.x, 0.25, this.at.z - this.host.z);
        i.speed = 0;
      }
    }

    const since = (at: number) => (w.tick + alpha - at) / 60;
    let action: InfantryAction = 'idle', time = 0, length: number | undefined;
    if (a.status.has('frozen')) action = 'frozen';
    else if (a.tow || (!a.grounded && !i.aloft && a.kind !== 'drone' && a.troop.clingTo === null && Math.hypot(i.speed, a.vel.y) > 9)) action = 'thrown';
    else if (since(n.firedAt) < SHOT) { action = 'fire'; time = since(n.firedAt); length = SHOT; }
    else if (ACTIONS.has(a.act.id) && a.act.id !== 'run') {
      action = a.act.id as InfantryAction;
      time = since(a.act.at);
      length = a.act.ticks > 0 ? a.act.ticks / 60 : undefined;
    } else if (i.warn) action = 'aim';
    i.action = action; i.actionTime = Math.max(0, time); i.actionLength = length;

    const s = a.status, down = w.tick < a.dazedUntil;
    // Quick at first, frantic just before they get their wits back.
    i.flash = down && Math.sin(((w.tick + alpha) / 60) * (a.dazedUntil - w.tick < 60 ? 46 : 24)) > 0.35 ? 1 : 0;
    i.status = down && !s.has('frozen') ? 'dazed' : s.has('burning') || s.has('melted') ? 'burning' : s.has('shocked') ? 'shocked' : s.has('pulled') ? 'pulled' : a.buildup.frozen ? 'chilled' : (null as InfantryStatus | null);
  }

  /** World position of a soldier's barrel. False if it is not on screen. */
  muzzle(id: number, out: THREE.Vector3): boolean {
    return this.crowd.muzzle(id, out);
  }

  clear(): void {
    this.crowd.clear();
    this.notes.clear();
  }

  dispose(): void {
    this.crowd.dispose();
  }
}
