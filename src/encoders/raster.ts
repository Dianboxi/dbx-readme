/** A rendered frame: width × height pixels, RGBA, row-major, 8 bits per channel. */
export interface RasterFrame {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export type Rgb = readonly [number, number, number];

export interface RasterGridOptions {
  /** Pixels per grid cell (a cell is one character). */
  readonly cell: number;
  readonly background: Rgb;
  readonly foreground: Rgb;
  /** Palette that `color` indices point into (already parsed to RGB). */
  readonly palette: ReadonlyArray<Rgb>;
  /** Blank pixels left between cells; 0 draws touching cells. */
  readonly gap?: number;
  /** Brightness multiplier per cell (column, row); 1 leaves the colour unchanged. */
  readonly shade?: (col: number, row: number) => number;
}

/** Parse `#rgb`, `#rrggbb`, or `#rrggbbaa` (alpha ignored) into an opaque RGB triple. */
export function parseHex(hex: string): Rgb {
  const value = hex.trim();
  const short = /^#([0-9a-fA-F]{3})$/u.exec(value);
  if (short) {
    const digits = short[1] ?? '000';
    return [
      parseInt(digits[0]! + digits[0]!, 16),
      parseInt(digits[1]! + digits[1]!, 16),
      parseInt(digits[2]! + digits[2]!, 16),
    ];
  }
  const long = /^#([0-9a-fA-F]{6})/u.exec(value);
  if (long) {
    const digits = long[1]!;
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16),
    ];
  }
  return [0, 0, 0];
}

function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

/**
 * Paint a character grid (as produced by ascii.rest's `snapshot`) into RGBA pixels.
 *
 * Every non-blank cell becomes a filled square in its cell's colour, which reproduces
 * block/pixel fonts and their box-drawing drop shadows. Blank cells keep the background.
 */
export function rasterizeGrid(text: string, color: Uint8Array | null, options: RasterGridOptions): RasterFrame {
  const { cell, background, foreground, palette, shade } = options;
  const gap = options.gap ?? 0;
  const lines = text.split('\n');
  const rows = lines.length;
  let cols = 0;
  for (const line of lines) if (line.length > cols) cols = line.length;
  const width = Math.max(1, cols * cell);
  const height = Math.max(1, rows * cell);
  const rgba = new Uint8Array(width * height * 4);

  // Paint the background.
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4;
    rgba[o] = background[0];
    rgba[o + 1] = background[1];
    rgba[o + 2] = background[2];
    rgba[o + 3] = 255;
  }

  const inset = clamp(gap, 0, Math.max(0, cell - 1));
  const size = Math.max(1, cell - inset);

  for (let y = 0; y < rows; y += 1) {
    const line = lines[y] ?? '';
    for (let x = 0; x < line.length; x += 1) {
      const ch = line[x]!;
      if (ch === ' ' || ch === '\t' || ch === '\r') continue;
      const index = color ? color[y * cols + x] : undefined;
      const base = index !== undefined && index >= 0 && index < palette.length ? palette[index] ?? foreground : foreground;
      const mult = shade ? shade(x, y) : 1;
      const rgb: Rgb = mult === 1
        ? base
        : [clamp(Math.round(base[0] * mult), 0, 255), clamp(Math.round(base[1] * mult), 0, 255), clamp(Math.round(base[2] * mult), 0, 255)];
      const px0 = x * cell;
      const py0 = y * cell;
      const px1 = px0 + size;
      const py1 = py0 + size;
      for (let py = py0; py < py1 && py < height; py += 1) {
        let o = (py * width + px0) * 4;
        for (let px = px0; px < px1 && px < width; px += 1) {
          rgba[o] = rgb[0];
          rgba[o + 1] = rgb[1];
          rgba[o + 2] = rgb[2];
          rgba[o + 3] = 255;
          o += 4;
        }
      }
    }
  }

  return { width, height, rgba };
}

/**
 * Stack one frame above another, centred horizontally, with `gap` background pixels between
 * them. The result is as wide as the wider frame and as tall as both plus the gap.
 */
export function stackFrames(top: RasterFrame, bottom: RasterFrame, gap: number, background: Rgb): RasterFrame {
  const width = Math.max(top.width, bottom.width);
  const height = top.height + Math.max(0, gap) + bottom.height;
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4;
    rgba[o] = background[0];
    rgba[o + 1] = background[1];
    rgba[o + 2] = background[2];
    rgba[o + 3] = 255;
  }
  const blit = (frame: RasterFrame, offsetY: number): void => {
    const offsetX = Math.floor((width - frame.width) / 2);
    for (let y = 0; y < frame.height; y += 1) {
      const dy = offsetY + y;
      if (dy < 0 || dy >= height) continue;
      for (let x = 0; x < frame.width; x += 1) {
        const dx = offsetX + x;
        if (dx < 0 || dx >= width) continue;
        const s = (y * frame.width + x) * 4;
        const d = (dy * width + dx) * 4;
        rgba[d] = frame.rgba[s]!;
        rgba[d + 1] = frame.rgba[s + 1]!;
        rgba[d + 2] = frame.rgba[s + 2]!;
        rgba[d + 3] = frame.rgba[s + 3]!;
      }
    }
  };
  blit(top, 0);
  blit(bottom, top.height + Math.max(0, gap));
  return { width, height, rgba };
}
