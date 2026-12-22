import type { Controls } from './controls';

/** One jump of the mouse bigger than this is a browser glitch after locking, not a hand. */
const GLITCH = 600;

/** Listens to the page and feeds `Controls`. Owns the mouse lock. */
export class Listener {
  /** Keys reach the game only while this is on. */
  playing = false;
  /** The mouse was let go without us asking: Escape, or another window. */
  onLost: () => void = () => {};
  private readonly off = new AbortController();
  private letting = false;

  constructor(private readonly target: HTMLElement, private readonly controls: Controls) {
    const { signal } = this.off, on = <K extends keyof WindowEventMap>(name: K, f: (e: WindowEventMap[K]) => void) => window.addEventListener(name, f, { signal });
    on('keydown', (e) => {
      if (!this.playing || e.ctrlKey || e.metaKey) return;
      // Space scrolls, quote and slash open the finder, Tab walks away.
      if (e.code !== 'Escape' && !/^F\d/.test(e.code)) e.preventDefault();
      controls.press(e.code);
    });
    on('keyup', (e) => controls.lift(e.code));
    on('mousedown', (e) => {
      if (!this.playing) return;
      if (!this.locked) this.lock();
      controls.press(`Mouse${e.button}`);
    });
    on('mouseup', (e) => controls.lift(`Mouse${e.button}`));
    on('wheel', (e) => { if (this.playing && Math.abs(e.deltaY) > 2) controls.press('Wheel'); });
    on('contextmenu', (e) => e.preventDefault());
    on('mousemove', (e) => {
      if (!this.playing || !this.locked || Math.abs(e.movementX) > GLITCH || Math.abs(e.movementY) > GLITCH) return;
      controls.move(e.movementX, e.movementY);
    });
    on('blur', () => { controls.release(); if (this.playing) this.onLost(); });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked || this.letting) { this.letting = false; return; }
      controls.release();
      if (this.playing) this.onLost();
    }, { signal });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.target;
  }

  /** Needs a click or key press just before. Without it the game still plays, only without the mouse. */
  lock(tries = 8): void {
    if (this.locked) return;
    const ask = (o?: object) => Promise.resolve(this.target.requestPointerLock(o as never) as unknown as Promise<void> | undefined);
    // For about a second after Escape the browser says no to everybody, so ask again for as long as the click still counts.
    const later = (): void => { if (tries > 0) setTimeout(() => { if (this.playing) this.lock(tries - 1); }, 300); };
    // Raw counts where the system offers them, so aiming does not depend on pointer acceleration.
    ask({ unadjustedMovement: true }).catch(() => ask().catch(later));
  }
  unlock(): void {
    this.controls.release();
    if (!this.locked) return;
    this.letting = true;
    document.exitPointerLock();
  }

  dispose(): void {
    this.off.abort();
    this.unlock();
  }
}
