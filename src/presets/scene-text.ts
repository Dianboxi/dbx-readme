import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, type Font, type PathCommand } from 'opentype.js';
import type { RasterFrame } from '../encoders/raster.js';

export interface ScenePoint {
  readonly x: number;
  readonly y: number;
}

export interface SceneBounds {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** A rendered text outline: compact SVG path data plus flattened contours for the rasterizer. */
export interface SceneTextShape {
  readonly d: string;
  readonly contours: readonly (readonly ScenePoint[])[];
  readonly bounds: SceneBounds;
}

export interface SceneFonts {
  readonly display: Font;
  readonly sans: Font;
  readonly cjk: Font;
}

const FONT_DIR = fileURLToPath(new URL('../../assets/fonts/', import.meta.url));
const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/u;
const CUBIC_STEPS = 14;
const QUAD_STEPS = 10;

let cachedFonts: SceneFonts | undefined;

function loadFont(file: string): Font {
  const buffer = readFileSync(path.join(FONT_DIR, file));
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return parse(arrayBuffer);
}

/** Load the three fonts bundled with the package. Parsing is cached for the process lifetime. */
export function loadSceneFonts(): SceneFonts {
  if (cachedFonts) return cachedFonts;
  cachedFonts = {
    display: loadFont('Anton-Regular.ttf'),
    sans: loadFont('SpaceGrotesk.ttf'),
    cjk: loadFont('GlowSansSC-Condensed-Bold.otf'),
  };
  return cachedFonts;
}

export function hasCjk(text: string): boolean {
  return CJK_RE.test(text);
}

export function pickFont(fonts: SceneFonts, text: string, role: 'display' | 'sans' | 'cjk' = 'sans'): Font {
  if (role === 'cjk' || hasCjk(text)) return fonts.cjk;
  return role === 'display' ? fonts.display : fonts.sans;
}

export function measureText(font: Font, text: string, size: number): number {
  return font.getAdvanceWidth(text, size, { kerning: true });
}

function quadraticPoint(p0: ScenePoint, c: ScenePoint, p1: ScenePoint, t: number): ScenePoint {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * c.x + t * t * p1.x,
    y: mt * mt * p0.y + 2 * mt * t * c.y + t * t * p1.y,
  };
}

function cubicPoint(p0: ScenePoint, c1: ScenePoint, c2: ScenePoint, p1: ScenePoint, t: number): ScenePoint {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
  };
}

function flattenPath(commands: readonly PathCommand[]): ScenePoint[][] {
  const contours: ScenePoint[][] = [];
  let current: ScenePoint[] | undefined;
  let cursor: ScenePoint = { x: 0, y: 0 };
  let start: ScenePoint = { x: 0, y: 0 };

  const begin = (point: ScenePoint): void => {
    if (current && current.length > 0) contours.push(current);
    current = [point];
    cursor = point;
    start = point;
  };

  for (const command of commands) {
    switch (command.type) {
      case 'M':
        begin({ x: command.x, y: command.y });
        break;
      case 'L':
        if (!current) begin(cursor);
        current!.push({ x: command.x, y: command.y });
        cursor = { x: command.x, y: command.y };
        break;
      case 'Q': {
        if (!current) begin(cursor);
        const control = { x: command.x1, y: command.y1 };
        const end = { x: command.x, y: command.y };
        for (let step = 1; step <= QUAD_STEPS; step += 1) {
          current!.push(quadraticPoint(cursor, control, end, step / QUAD_STEPS));
        }
        cursor = end;
        break;
      }
      case 'C': {
        if (!current) begin(cursor);
        const c1 = { x: command.x1, y: command.y1 };
        const c2 = { x: command.x2, y: command.y2 };
        const end = { x: command.x, y: command.y };
        for (let step = 1; step <= CUBIC_STEPS; step += 1) {
          current!.push(cubicPoint(cursor, c1, c2, end, step / CUBIC_STEPS));
        }
        cursor = end;
        break;
      }
      case 'Z':
        if (current && current.length > 0) {
          const first = current[0]!;
          const last = current[current.length - 1]!;
          if (first.x !== last.x || first.y !== last.y) current.push(first);
          contours.push(current);
          current = undefined;
        }
        cursor = start;
        break;
    }
  }
  if (current && current.length > 0) contours.push(current);
  return contours;
}

/**
 * Build a text outline positioned by its visual bottom edge, not by its font baseline.
 * This mirrors the reference generator's `draw.text((x, bottom - bbox[3]))` placement.
 */
export function textShape(font: Font, text: string, x: number, bottom: number, size: number): SceneTextShape {
  const probe = font.getPath(text, 0, 0, size);
  const probeBounds = probe.getBoundingBox();
  const baseline = bottom - probeBounds.y2;
  const path = font.getPath(text, x, baseline, size);
  const bounds = path.getBoundingBox();
  return {
    d: path.toPathData(2),
    contours: flattenPath(path.commands),
    bounds: { x1: bounds.x1, y1: bounds.y1, x2: bounds.x2, y2: bounds.y2 },
  };
}

/**
 * Build a text outline positioned by the top edge of its visible ink. Layout code uses
 * this so a stack of type blocks can be spaced by real optical gaps, not guessed bottoms.
 */
export function textShapeAtTop(font: Font, text: string, x: number, top: number, size: number): SceneTextShape {
  const probe = textShape(font, text, x, 0, size);
  const height = Math.max(1, probe.bounds.y2 - probe.bounds.y1);
  return textShape(font, text, x, top + height, size);
}

export function fitLine(font: Font, text: string, preferredSize: number, maxWidth: number, minScale = 0.55): { size: number; width: number } {
  let size = preferredSize;
  let width = measureText(font, text, size);
  const floor = Math.max(1, preferredSize * minScale);
  while (width > maxWidth && size > floor) {
    size = Math.max(floor, size - 1);
    width = measureText(font, text, size);
  }
  return { size, width };
}

/** Greedy word wrap; a single over-wide word is kept and the caller shrinks the type size. */
function wrapWords(font: Font, text: string, size: number, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measureText(font, candidate, size) <= maxWidth) {
      line = candidate;
    } else if (line) {
      lines.push(line);
      line = word;
    } else {
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Fit a headline into at most two lines, shrinking the type size when necessary. */
export function fitTitle(font: Font, text: string, preferredSize: number, maxWidth: number, maxLines = 2): { lines: string[]; size: number } {
  let size = preferredSize;
  const floor = Math.max(12, preferredSize * 0.5);
  while (true) {
    const lines = wrapWords(font, text, size, maxWidth);
    const fits = lines.length > 0 && lines.length <= maxLines && lines.every((line) => measureText(font, line, size) <= maxWidth);
    if (fits || size <= floor) return { lines: lines.length > 0 ? lines : [text], size };
    size = Math.max(floor, size - 1);
  }
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace(/^#/u, '');
  if (!/^[0-9a-fA-F]{6}$/u.test(value)) throw new Error(`Invalid scene color "${hex}".`);
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

interface Edge {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * Rasterize an outline with a non-zero winding scanline fill. Rendering happens at
 * `supersample` times the target resolution and is box-filtered down, which gives
 * clean antialiased edges without a native canvas dependency.
 */
export function rasterizeShape(shape: SceneTextShape, width: number, height: number, supersample = 3): Uint8Array {
  const out = new Uint8Array(width * height);
  if (shape.contours.length === 0 || width <= 0 || height <= 0) return out;
  const sw = width * supersample;
  const sh = height * supersample;
  const edges: Edge[] = [];
  for (const contour of shape.contours) {
    if (contour.length < 3) continue;
    for (let index = 0; index < contour.length; index += 1) {
      const a = contour[index]!;
      const b = contour[(index + 1) % contour.length]!;
      if (a.y === b.y) continue;
      edges.push({ x1: a.x * supersample, y1: a.y * supersample, x2: b.x * supersample, y2: b.y * supersample });
    }
  }
  if (edges.length === 0) return out;

  const mask = new Uint8Array(sw * sh);
  const crossings: Array<{ x: number; dir: number }> = [];
  for (let y = 0; y < sh; y += 1) {
    const sy = y + 0.5;
    crossings.length = 0;
    for (const edge of edges) {
      const minY = Math.min(edge.y1, edge.y2);
      const maxY = Math.max(edge.y1, edge.y2);
      if (sy < minY || sy >= maxY) continue;
      const x = edge.x1 + ((sy - edge.y1) * (edge.x2 - edge.x1)) / (edge.y2 - edge.y1);
      crossings.push({ x, dir: edge.y2 > edge.y1 ? 1 : -1 });
    }
    if (crossings.length === 0) continue;
    crossings.sort((a, b) => a.x - b.x);
    let winding = 0;
    let startX = 0;
    for (const crossing of crossings) {
      if (winding === 0) startX = crossing.x;
      winding += crossing.dir;
      if (winding === 0) {
        const from = Math.max(0, Math.ceil(startX - 0.5));
        const to = Math.min(sw - 1, Math.floor(crossing.x - 0.5));
        const row = y * sw;
        for (let x = from; x <= to; x += 1) mask[row + x] = 1;
      }
    }
  }

  const area = supersample * supersample;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < supersample; dy += 1) {
        const row = (y * supersample + dy) * sw + x * supersample;
        for (let dx = 0; dx < supersample; dx += 1) sum += mask[row + dx]!;
      }
      out[y * width + x] = Math.round((sum * 255) / area);
    }
  }
  return out;
}

/** Composite an alpha mask onto an RGBA frame using source-over blending. */
export function compositeAlpha(
  frame: RasterFrame,
  mask: Uint8Array,
  color: string,
  opacity = 1,
  offsetX = 0,
  offsetY = 0,
): void {
  const rgb = parseHexColor(color);
  const { width, height, rgba } = frame;
  for (let y = 0; y < height; y += 1) {
    const sourceY = y - offsetY;
    if (sourceY < 0 || sourceY >= height) continue;
    for (let x = 0; x < width; x += 1) {
      const sourceX = x - offsetX;
      if (sourceX < 0 || sourceX >= width) continue;
      const alpha = (mask[sourceY * width + sourceX]! / 255) * opacity;
      if (alpha <= 0) continue;
      const offset = (y * width + x) * 4;
      rgba[offset] = Math.round(rgba[offset]! * (1 - alpha) + rgb.r * alpha);
      rgba[offset + 1] = Math.round(rgba[offset + 1]! * (1 - alpha) + rgb.g * alpha);
      rgba[offset + 2] = Math.round(rgba[offset + 2]! * (1 - alpha) + rgb.b * alpha);
      rgba[offset + 3] = 255;
    }
  }
}

/** Separable box blur for soft shadow masks. */
export function blurMask(mask: Uint8Array, width: number, height: number, radius = 2): Uint8Array {
  if (radius <= 0) return mask;
  const horizontal = new Uint8Array(width * height);
  const window = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -radius; x <= radius; x += 1) sum += mask[row + Math.max(0, Math.min(width - 1, x))]!;
    for (let x = 0; x < width; x += 1) {
      horizontal[row + x] = Math.round(sum / window);
      const remove = mask[row + Math.max(0, Math.min(width - 1, x - radius))]!;
      const add = mask[row + Math.max(0, Math.min(width - 1, x + radius + 1))]!;
      sum += add - remove;
    }
  }
  const out = new Uint8Array(width * height);
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) sum += horizontal[Math.max(0, Math.min(height - 1, y)) * width + x]!;
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = Math.round(sum / window);
      const remove = horizontal[Math.max(0, Math.min(height - 1, y - radius)) * width + x]!;
      const add = horizontal[Math.max(0, Math.min(height - 1, y + radius + 1)) * width + x]!;
      sum += add - remove;
    }
  }
  return out;
}

/** Darken the last `edgeWidth` pixels of a title line within its glyph coverage. */
export function darkenRightEdge(frame: RasterFrame, mask: Uint8Array, bounds: SceneBounds, edgeWidth = 60, strength = 0.1): void {
  const { width, height, rgba } = frame;
  const right = Math.min(width, Math.ceil(bounds.x2));
  const left = Math.max(0, Math.floor(Math.max(bounds.x1, right - edgeWidth)));
  const top = Math.max(0, Math.floor(bounds.y1));
  const bottom = Math.min(height, Math.ceil(bounds.y2));
  const span = Math.max(1, right - left);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const t = (x - left) / span;
      const shade = 1 - (mask[y * width + x]! / 255) * strength * (0.10 * t * t * (3 - 2 * t));
      const offset = (y * width + x) * 4;
      rgba[offset] = Math.round(rgba[offset]! * shade);
      rgba[offset + 1] = Math.round(rgba[offset + 1]! * shade);
      rgba[offset + 2] = Math.round(rgba[offset + 2]! * shade);
    }
  }
}
