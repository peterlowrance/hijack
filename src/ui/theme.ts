// The parts of the look that have to be calculated: colours shared with
// look.ts, and the halftone ramp every printed edge uses.
import './ui.css';
import { CORAL, ELEMENT, GOLD, PAPER, RIP } from './look';

/** Rows of dots that shrink to nothing, used as a mask, so any colour can fade out like print. */
function ramp(): string {
  const rows = 10, step = 8;
  let dots = '';
  for (let r = 0; r < rows; r++) {
    const size = 6.2 * (1 - r / rows) ** 0.8, shift = r % 2 ? step / 2 : 0, y = (r + 0.5) * step;
    for (const x of [shift - step, shift, shift + step]) dots += `<circle cx="${x}" cy="${y}" r="${size.toFixed(2)}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${step}" height="${rows * step}" viewBox="0 0 ${step} ${rows * step}">${dots}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

let mounted = false;
export function mountTheme(): void {
  if (mounted) return;
  mounted = true;
  const { style } = document.documentElement;
  for (const [name, e] of Object.entries(ELEMENT)) style.setProperty(`--${name}`, e.colour);
  style.setProperty('--rip', RIP);
  style.setProperty('--paper', PAPER);
  style.setProperty('--coral', CORAL);
  style.setProperty('--gold', GOLD);
  style.setProperty('--ramp', ramp());
}
