import * as THREE from 'three';

/** uv rectangle: u0, v0 is the bottom left. */
export type Cell = readonly [u0: number, v0: number, u1: number, v1: number];

const GUTTER = 6;
const FLAT = 128;

export const grey = (value: number): string => {
  const g = Math.round(Math.min(1, Math.max(0, 0.5 + value)) * 255);
  return `rgb(${g},${g},${g})`;
};

/**
 * One brightness texture for a whole kit. The ink material adds (grey - 0.5) to
 * a surface's tone, so a single material can print any paint value: flat paint
 * points at one texel of a ramp, plates and markings point at a painted cell.
 */
export class Atlas {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly cells = new Map<string, Cell>();
  private x = 0;
  private y = 24;
  private row = 0;

  constructor(readonly width = 2048, readonly height = 1024) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.g = this.canvas.getContext('2d');
    this.g.fillStyle = grey(0);
    this.g.fillRect(0, 0, width, height);
    for (let i = 0; i < FLAT; i++) {
      this.g.fillStyle = grey(i / (FLAT - 1) - 0.5);
      this.g.fillRect(i * 16, 0, 16, 16);
    }
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** Reserve a cell and paint it. The background is filled with `value` first, gutter included. */
  paint(name: string, w: number, h: number, value: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    if (this.x + w + GUTTER * 2 > this.width) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.y + h + GUTTER * 2 > this.height) throw new Error(`Kit atlas is full at '${name}'`);
    const g = this.g, x = this.x + GUTTER, y = this.y + GUTTER;
    g.save();
    g.beginPath();
    g.rect(this.x, this.y, w + GUTTER * 2, h + GUTTER * 2);
    g.clip();
    g.fillStyle = grey(value);
    g.fillRect(this.x, this.y, w + GUTTER * 2, h + GUTTER * 2);
    g.translate(x, y);
    draw(g, w, h);
    g.restore();
    this.cells.set(name, [x / this.width, 1 - (y + h) / this.height, (x + w) / this.width, 1 - y / this.height]);
    this.x += w + GUTTER * 2;
    this.row = Math.max(this.row, h + GUTTER * 2);
  }

  cell(name: string): Cell {
    const c = this.cells.get(name);
    if (!c) throw new Error(`Kit atlas has no cell '${name}'`);
    return c;
  }

  /** One flat paint value, -0.5 (darkest) to 0.5. */
  flat(value: number): readonly [number, number] {
    const i = Math.round(Math.min(1, Math.max(0, value + 0.5)) * (FLAT - 1));
    return [(i * 16 + 8) / this.width, 1 - 8 / this.height];
  }

  dispose(): void {
    this.texture.dispose();
  }
}
