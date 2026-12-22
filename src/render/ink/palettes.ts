// Biome palettes as plain data. Every lit surface is one of four flat inks:
// [ink, shade, mid, light]. Nothing here may use the magenta reserved for 'signal'.

/** ink = solid black areas, shade = unlit, mid = half lit, light = fully lit. */
export type InkRampColors = readonly [ink: number, shade: number, mid: number, light: number];

/**
 * Which family of four inks a surface prints in.
 * `enemy` and `hero` also switch on the contrast treatment in the outline pass.
 */
export type InkRamp = 'scenery' | 'ground' | 'accent' | 'enemy' | 'hero';

export interface InkPalette {
  name: string;
  ramps: Record<InkRamp, InkRampColors>;
  /** Outline colour. */
  line: number;
  /** Colour of linework drawn inside solid black areas. */
  lineOnInk: number;
  /** Halo printed around enemies, the player's gear and rip targets. */
  keyline: number;
  /** Distant scenery flattens towards this. */
  fog: { color: number; near: number; far: number; max: number };
  glass: number;
  sky: {
    zenith: number;
    middle: number;
    horizon: number;
    cloud: number;
    /** 0 = clear, 1 = overcast. */
    cloudCover: number;
    /** Elevations in degrees over which middle and then zenith dots grow in. */
    fades: readonly [number, number, number, number];
  };
}

export type BiomeId = 'shipyard' | 'refinery' | 'skycity' | 'graveyard';

export const INK_PALETTES: Record<BiomeId, InkPalette> = {
  shipyard: {
    name: 'Frozen Shipyard',
    ramps: {
      scenery: [0x04111d, 0x1c5a76, 0x5fa39b, 0xf0ece0],
      ground: [0x0a2a3d, 0x226a86, 0xa6d0b4, 0xf5f1e6],
      accent: [0x04111d, 0x0d3049, 0x1f6884, 0x9fcdb4],
      enemy: [0x0b0710, 0x92292f, 0xe5533b, 0xffd3a3],
      hero: [0x04090f, 0x0b2233, 0x1f6884, 0xa6d0b4],
    },
    line: 0x04101b,
    lineOnInk: 0x1c5a76,
    keyline: 0xfbf7ec,
    fog: { color: 0xa9d0b8, near: 28, far: 95, max: 0.85 },
    glass: 0xa6d0b4,
    sky: {
      zenith: 0x5f9f9b, middle: 0xa6cfb6, horizon: 0xf3efe3, cloud: 0xf3efe3,
      cloudCover: 0.25, fades: [6, 26, 26, 62],
    },
  },
  refinery: {
    name: 'Overgrown Refinery',
    ramps: {
      scenery: [0x04140f, 0x12492f, 0x4f8f2c, 0xb4d43c],
      ground: [0x06241a, 0x175838, 0x9cc238, 0xf6e9cb],
      accent: [0x04140f, 0x0d3527, 0x2a6b3a, 0xf6e9cb],
      enemy: [0x120806, 0x96301f, 0xe8542f, 0xffe0ae],
      hero: [0x030a07, 0x0a2a1e, 0x2a6b3a, 0xf6e9cb],
    },
    line: 0x04120d,
    lineOnInk: 0x12492f,
    keyline: 0xfdf3da,
    fog: { color: 0xc9d27c, near: 28, far: 95, max: 0.82 },
    glass: 0xb4d43c,
    sky: {
      zenith: 0x7fa82f, middle: 0xb2cf4c, horizon: 0xf7ead0, cloud: 0xf7ead0,
      cloudCover: 0.5, fades: [11, 34, 34, 74],
    },
  },
  skycity: {
    name: 'Sky City',
    ramps: {
      scenery: [0x05070f, 0x2f44a8, 0x7fb0e6, 0xffffff],
      ground: [0x101c5a, 0x3347ac, 0xb5d6f2, 0xffffff],
      accent: [0x05070f, 0x6b4a1c, 0xba8a3c, 0xe8c26c],
      enemy: [0x0b0508, 0x942426, 0xe84a2c, 0xffdca8],
      hero: [0x03040a, 0x111a4c, 0x2f44a8, 0xb5d6f2],
    },
    line: 0x04060e,
    lineOnInk: 0x2f44a8,
    keyline: 0xffffff,
    fog: { color: 0xa9cdee, near: 34, far: 110, max: 0.8 },
    glass: 0xb5d6f2,
    sky: {
      zenith: 0x2f49b5, middle: 0x7eaee6, horizon: 0xc2def5, cloud: 0xffffff,
      cloudCover: 0.6, fades: [8, 24, 20, 52],
    },
  },
  graveyard: {
    name: 'Titan Graveyard',
    ramps: {
      scenery: [0x100605, 0x7a2416, 0xc24a26, 0xe98a3a],
      ground: [0x2a0f0a, 0x9a4a1e, 0xd9903a, 0xf2c06a],
      accent: [0x100605, 0x3c1410, 0x7a2416, 0xe98a3a],
      enemy: [0x050a10, 0x14556b, 0x2f8f9c, 0xf4ecd2],
      hero: [0x080405, 0x5e1a12, 0xcb4526, 0xf6cf86],
    },
    line: 0x0e0504,
    lineOnInk: 0x7a2416,
    keyline: 0xfff1cf,
    fog: { color: 0xe8893c, near: 34, far: 110, max: 0.85 },
    glass: 0x86d8d4,
    sky: {
      zenith: 0xe07a3c, middle: 0x74cfcf, horizon: 0xa9e2d6, cloud: 0xf2c06a,
      cloudCover: 0.2, fades: [2, 10, 20, 58],
    },
  },
};

/** Reserved in every biome for things the player can rip. */
export const SIGNAL_COLOR = 0xff1fc7;
export const SIGNAL_HOT = 0xff9cf0;

/** One flat colour per upgrade element, for 'glow' surfaces. */
export const ELEMENT_COLORS = {
  shock: 0xffe21f,
  fire: 0xff7a1a,
  frost: 0x3fe6ff,
  magnet: 0x9a5cff,
  overdrive: 0xffffff,
} as const;
