import fs from 'node:fs';
import path from 'node:path';
import type { BannerAsset, BannerPreset, RenderContext, ThemeVariant } from '../types.js';
import { assetName } from '../naming.js';
import { decodePng } from '../encoders/png-decode.js';
import { encodePng } from '../encoders/png.js';
import type { RasterFrame } from '../encoders/raster.js';
import {
  blurMask,
  compositeAlpha,
  darkenRightEdge,
  fitLine,
  fitTitle,
  loadSceneFonts,
  pickFont,
  rasterizeShape,
  textShapeAtTop,
  type SceneTextShape,
} from './scene-text.js';

type SceneBackground = 'scene' | 'theme';

interface SceneOptions {
  readonly source: string;
  readonly sourceLight?: string;
  readonly lightArtMode: 'dots' | 'illustration';
  readonly cell: number;
  readonly radius: number;
  readonly gamma: number;
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly clarity: number;
  readonly glow: number;
  readonly scrim: number;
  readonly fadeStart: number;
  readonly fadeEnd: number;
  readonly artHeight: number;
  readonly artTop: number;
  readonly eyebrow: string;
  readonly subtitle: string;
  readonly titleSize: number;
  readonly subtitleSize: number;
  readonly taglineSize: number;
  readonly eyebrowSize: number;
  readonly textLeft: number;
  readonly textTop: number;
  readonly eyebrowGap: number;
  readonly titleLineGap: number;
  readonly subtitleGap: number;
  readonly taglineGap: number;
  readonly titleMaxWidth: number;
  readonly background: SceneBackground;
  readonly grain: number;
  readonly eyebrowColor?: string;
  readonly titleColor?: string;
  readonly accentColor?: string;
  readonly subtitleColor?: string;
  readonly taglineColor?: string;
}

interface SceneGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;
  readonly width: number;
  readonly height: number;
  readonly lum: Float32Array;
  readonly edge: Float32Array;
  readonly red: Float32Array;
  readonly green: Float32Array;
  readonly blue: Float32Array;
  readonly paper: [number, number, number];
}

interface SceneTextLine {
  readonly text: string;
  readonly shape: SceneTextShape;
  readonly mask: Uint8Array;
  readonly color: string;
  readonly shadow: boolean;
  readonly titleLine: boolean;
}

const DEFAULT_WIDTH = 1440;
const DEFAULT_HEIGHT = 440;
// Optical layout grid for the reference 1440x440 scene. `TEXT_TOP` is the ink top of
// the first headline line; every other block is placed by a measured ink gap so the
// rhythm survives different font sizes and one- or two-line titles.
const TEXT_TOP = 144;
const EYEBROW_GAP = 42;
const TITLE_LINE_GAP = 21;
const SUBTITLE_GAP = 22;
const TAGLINE_GAP = 23;
const TEXT_X = 84;
const TITLE_EDGE = 60;

const BAYER_8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
] as const;

const COLOR_DEFAULTS: Readonly<Record<ThemeVariant, Readonly<Record<'eyebrow' | 'title' | 'accent' | 'subtitle' | 'tagline', string>>>> = {
  dark: {
    eyebrow: '#6fe0f2',
    title: '#f2f8ff',
    accent: '#8ec2ff',
    subtitle: '#dae9f8',
    tagline: '#8fa9c8',
  },
  light: {
    eyebrow: '#0369a1',
    title: '#0f172a',
    accent: '#2563eb',
    subtitle: '#1e293b',
    tagline: '#475569',
  },
};

function unknownOption(key: string): never {
  throw new Error(`Unknown scene option "${key}".`);
}

function numberOption(raw: Record<string, unknown>, key: string, min: number, max: number, fallback: number): number {
  const value = raw[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`options.${key} must be a number.`);
  if (value < min || value > max) throw new Error(`options.${key} must be between ${min} and ${max}.`);
  return value;
}

function stringOption(raw: Record<string, unknown>, key: string, fallback: string): string {
  const value = raw[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'string') throw new Error(`options.${key} must be a string.`);
  if (value.length > 512) throw new Error(`options.${key} must be at most 512 characters.`);
  return value;
}

function colorOption(raw: Record<string, unknown>, key: string): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/u.test(value)) {
    throw new Error(`options.${key} must be a #rrggbb color.`);
  }
  return value;
}

function parseOptions(raw: Record<string, unknown>): SceneOptions {
  const known = new Set([
    'source', 'sourceLight', 'lightArtMode', 'cell', 'radius', 'gamma', 'brightness', 'contrast', 'saturation', 'clarity',
    'glow', 'scrim', 'fadeStart', 'fadeEnd', 'artHeight', 'artTop', 'eyebrow', 'subtitle',
    'titleSize', 'subtitleSize', 'taglineSize', 'eyebrowSize', 'textLeft', 'textTop', 'eyebrowGap',
    'titleLineGap', 'subtitleGap', 'taglineGap', 'titleMaxWidth',
    'background', 'grain', 'eyebrowColor', 'titleColor', 'accentColor', 'subtitleColor', 'taglineColor',
  ]);
  for (const key of Object.keys(raw)) if (!known.has(key)) unknownOption(key);

  const source = raw.source;
  if (typeof source !== 'string' || source.length === 0) throw new Error('options.source is required.');
  if (!source.toLowerCase().endsWith('.png')) throw new Error('options.source must point to a .png inside the repository.');
  if (path.isAbsolute(source) || path.win32.isAbsolute(source) || source.includes('\\') || source.split('/').includes('..')) {
    throw new Error('options.source must be a relative path that stays inside the repository.');
  }

  let sourceLight: string | undefined;
  if (raw.sourceLight !== undefined) {
    if (typeof raw.sourceLight !== 'string' || raw.sourceLight.length === 0) {
      throw new Error('options.sourceLight must be a non-empty string when set.');
    }
    if (!raw.sourceLight.toLowerCase().endsWith('.png')) {
      throw new Error('options.sourceLight must point to a .png inside the repository.');
    }
    if (path.isAbsolute(raw.sourceLight) || path.win32.isAbsolute(raw.sourceLight) || raw.sourceLight.includes('\\') || raw.sourceLight.split('/').includes('..')) {
      throw new Error('options.sourceLight must be a relative path that stays inside the repository.');
    }
    sourceLight = raw.sourceLight;
  }

  const lightArtMode = raw.lightArtMode === undefined ? 'dots' : raw.lightArtMode;
  if (lightArtMode !== 'dots' && lightArtMode !== 'illustration') {
    throw new Error('options.lightArtMode must be "dots" or "illustration".');
  }

  const background = raw.background === undefined ? 'theme' : raw.background;
  if (background !== 'scene' && background !== 'theme') throw new Error('options.background must be "scene" or "theme".');

  return {
    source,
    ...(sourceLight === undefined ? {} : { sourceLight }),
    lightArtMode,
    cell: numberOption(raw, 'cell', 4, 16, 6),
    radius: numberOption(raw, 'radius', 0.1, 0.5, 0.46),
    gamma: numberOption(raw, 'gamma', 0.4, 2.5, 1.18),
    brightness: numberOption(raw, 'brightness', 0.25, 2, 1),
    contrast: numberOption(raw, 'contrast', 0.1, 4, 1),
    saturation: numberOption(raw, 'saturation', 0, 2, 1.1),
    clarity: numberOption(raw, 'clarity', 0, 2, 1.1),
    glow: numberOption(raw, 'glow', 0, 0.65, 0.21),
    scrim: numberOption(raw, 'scrim', 0, 1, 0.48),
    fadeStart: numberOption(raw, 'fadeStart', 0, 0.48, 0.34),
    fadeEnd: numberOption(raw, 'fadeEnd', 0.5, 1, 0.65),
    artHeight: numberOption(raw, 'artHeight', 300, 900, 520),
    artTop: numberOption(raw, 'artTop', 0, 400, 8),
    eyebrow: stringOption(raw, 'eyebrow', '>_'),
    subtitle: stringOption(raw, 'subtitle', ''),
    titleSize: numberOption(raw, 'titleSize', 24, 136, 82),
    subtitleSize: numberOption(raw, 'subtitleSize', 12, 72, 26),
    taglineSize: numberOption(raw, 'taglineSize', 8, 48, 15),
    eyebrowSize: numberOption(raw, 'eyebrowSize', 8, 48, 20),
    textLeft: numberOption(raw, 'textLeft', 0, 240, TEXT_X),
    textTop: numberOption(raw, 'textTop', 0, 400, TEXT_TOP),
    eyebrowGap: numberOption(raw, 'eyebrowGap', 0, 120, EYEBROW_GAP),
    titleLineGap: numberOption(raw, 'titleLineGap', 0, 80, TITLE_LINE_GAP),
    subtitleGap: numberOption(raw, 'subtitleGap', 0, 100, SUBTITLE_GAP),
    taglineGap: numberOption(raw, 'taglineGap', 0, 100, TAGLINE_GAP),
    titleMaxWidth: numberOption(raw, 'titleMaxWidth', 120, 1000, 500),
    background,
    grain: numberOption(raw, 'grain', 0, 12, 2.2),
    ...(colorOption(raw, 'eyebrowColor') === undefined ? {} : { eyebrowColor: colorOption(raw, 'eyebrowColor')! }),
    ...(colorOption(raw, 'titleColor') === undefined ? {} : { titleColor: colorOption(raw, 'titleColor')! }),
    ...(colorOption(raw, 'accentColor') === undefined ? {} : { accentColor: colorOption(raw, 'accentColor')! }),
    ...(colorOption(raw, 'subtitleColor') === undefined ? {} : { subtitleColor: colorOption(raw, 'subtitleColor')! }),
    ...(colorOption(raw, 'taglineColor') === undefined ? {} : { taglineColor: colorOption(raw, 'taglineColor')! }),
  };
}

function parseHex(hex: string): [number, number, number] {
  const value = hex.replace(/^#/u, '');
  if (!/^[0-9a-fA-F]{6}$/u.test(value)) throw new Error(`Invalid scene color "${hex}".`);
  return [Number.parseInt(value.slice(0, 2), 16), Number.parseInt(value.slice(2, 4), 16), Number.parseInt(value.slice(4, 6), 16)];
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function resizeBilinear(image: { width: number; height: number; rgba: Uint8Array }, outWidth: number, outHeight: number): RasterFrame {
  const rgba = new Uint8Array(outWidth * outHeight * 4);
  const scaleX = image.width / outWidth;
  const scaleY = image.height / outHeight;
  for (let y = 0; y < outHeight; y += 1) {
    const sourceY = (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(image.height - 1, Math.floor(sourceY)));
    const y1 = Math.max(0, Math.min(image.height - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, sourceY - y0));
    for (let x = 0; x < outWidth; x += 1) {
      const sourceX = (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(image.width - 1, Math.floor(sourceX)));
      const x1 = Math.max(0, Math.min(image.width - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sourceX - x0));
      const out = (y * outWidth + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const top = image.rgba[(y0 * image.width + x0) * 4 + channel]! * (1 - fx)
          + image.rgba[(y0 * image.width + x1) * 4 + channel]! * fx;
        const bottom = image.rgba[(y1 * image.width + x0) * 4 + channel]! * (1 - fx)
          + image.rgba[(y1 * image.width + x1) * 4 + channel]! * fx;
        rgba[out + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return { width: outWidth, height: outHeight, rgba };
}

function buildArtFrame(
  image: { width: number; height: number; rgba: Uint8Array },
  options: SceneOptions,
  width: number,
  height: number,
  background: [number, number, number],
): RasterFrame {
  const artHeight = Math.max(1, Math.round(options.artHeight));
  const artWidth = Math.max(1, Math.round((image.width / image.height) * artHeight));
  const art = resizeBilinear(image, artWidth, artHeight);
  const frame: RasterFrame = { width, height, rgba: new Uint8Array(width * height * 4) };
  const artX = Math.max(0, width - artWidth);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(art.height - 1, Math.max(0, y + options.artTop));
    for (let x = 0; x < width; x += 1) {
      const out = (y * width + x) * 4;
      if (x < artX) {
        const source = (sourceY * art.width) * 4;
        frame.rgba[out] = art.rgba[source]!;
        frame.rgba[out + 1] = art.rgba[source + 1]!;
        frame.rgba[out + 2] = art.rgba[source + 2]!;
        frame.rgba[out + 3] = 255;
      } else {
        const sourceX = Math.min(art.width - 1, Math.max(0, x - artX));
        const source = (sourceY * art.width + sourceX) * 4;
        const alpha = art.rgba[source + 3]! / 255;
        frame.rgba[out] = Math.round(art.rgba[source]! * alpha + background[0] * (1 - alpha));
        frame.rgba[out + 1] = Math.round(art.rgba[source + 1]! * alpha + background[1] * (1 - alpha));
        frame.rgba[out + 2] = Math.round(art.rgba[source + 2]! * alpha + background[2] * (1 - alpha));
        frame.rgba[out + 3] = 255;
      }
    }
  }
  return frame;
}

function buildGrid(art: RasterFrame, options: SceneOptions): SceneGrid {
  const paper: [number, number, number] = [art.rgba[0]!, art.rgba[1]!, art.rgba[2]!];
  const cols = Math.ceil(art.width / options.cell);
  const rows = Math.ceil(art.height / options.cell);
  const lum = new Float32Array(cols * rows);
  const edge = new Float32Array(cols * rows);
  const red = new Float32Array(cols * rows);
  const green = new Float32Array(cols * rows);
  const blue = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      const x0 = col * options.cell;
      const y0 = row * options.cell;
      for (let y = y0; y < Math.min(art.height, y0 + options.cell); y += 1) {
        for (let x = x0; x < Math.min(art.width, x0 + options.cell); x += 1) {
          const offset = (y * art.width + x) * 4;
          r += art.rgba[offset]!;
          g += art.rgba[offset + 1]!;
          b += art.rgba[offset + 2]!;
          count += 1;
        }
      }
      const index = row * cols + col;
      r /= Math.max(1, count);
      g /= Math.max(1, count);
      b /= Math.max(1, count);
      const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = gray + (r - gray) * options.saturation;
      g = gray + (g - gray) * options.saturation;
      b = gray + (b - gray) * options.saturation;
      r = (r - 127.5) * options.contrast + 127.5;
      g = (g - 127.5) * options.contrast + 127.5;
      b = (b - 127.5) * options.contrast + 127.5;
      r *= options.brightness;
      g *= options.brightness;
      b *= options.brightness;
      red[index] = Math.max(0, Math.min(255, r));
      green[index] = Math.max(0, Math.min(255, g));
      blue[index] = Math.max(0, Math.min(255, b));
      lum[index] = clamp01((0.2126 * red[index]! + 0.7152 * green[index]! + 0.0722 * blue[index]!) / 255);
    }
  }
  // Local contrast: enhance the difference between a cell and its neighbourhood.
  const local = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const y = row + dy;
          const x = col + dx;
          if (y < 0 || y >= rows || x < 0 || x >= cols) continue;
          sum += lum[y * cols + x]!;
          count += 1;
        }
      }
      local[row * cols + col] = sum / Math.max(1, count);
    }
  }
  for (let index = 0; index < lum.length; index += 1) {
    const detail = Math.abs(lum[index]! - local[index]!);
    const value = clamp01(lum[index]! + options.clarity * (lum[index]! - local[index]!));
    lum[index] = Math.pow(value, options.gamma);
    edge[index] = clamp01(detail * 4);
  }
  return { cols, rows, cell: options.cell, width: art.width, height: art.height, lum, edge, red, green, blue, paper };
}

function fillCircle(frame: RasterFrame, cx: number, cy: number, radius: number, color: [number, number, number]): void {
  if (radius <= 0.15) return;
  const minX = Math.max(0, Math.floor(cx - radius - 1));
  const maxX = Math.min(frame.width - 1, Math.ceil(cx + radius + 1));
  const minY = Math.max(0, Math.floor(cy - radius - 1));
  const maxY = Math.min(frame.height - 1, Math.ceil(cy + radius + 1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const coverage = Math.max(0, Math.min(1, radius + 0.5 - distance));
      if (coverage <= 0) continue;
      const offset = (y * frame.width + x) * 4;
      frame.rgba[offset] = Math.round(frame.rgba[offset]! * (1 - coverage) + color[0] * coverage);
      frame.rgba[offset + 1] = Math.round(frame.rgba[offset + 1]! * (1 - coverage) + color[1] * coverage);
      frame.rgba[offset + 2] = Math.round(frame.rgba[offset + 2]! * (1 - coverage) + color[2] * coverage);
      frame.rgba[offset + 3] = 255;
    }
  }
}

function addGlow(frame: RasterFrame, cx: number, cy: number, radius: number, color: [number, number, number], strength: number): void {
  if (radius <= 0.5 || strength <= 0) return;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(frame.width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(frame.height - 1, Math.ceil(cy + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (distance > radius) continue;
      const falloff = Math.pow(1 - distance / radius, 2);
      const amount = strength * falloff;
      const offset = (y * frame.width + x) * 4;
      frame.rgba[offset] = Math.min(255, frame.rgba[offset]! + color[0] * amount);
      frame.rgba[offset + 1] = Math.min(255, frame.rgba[offset + 1]! + color[1] * amount);
      frame.rgba[offset + 2] = Math.min(255, frame.rgba[offset + 2]! + color[2] * amount);
    }
  }
}

function dotLevel(grid: SceneGrid, index: number, variant: ThemeVariant): number {
  if (variant === 'dark') return grid.lum[index]!;
  // Light artwork keeps its paper bright; dots are driven by ink density and
  // distance from the paper colour, so pale skin and white clothing still register.
  const distance = Math.max(
    Math.abs(grid.red[index]! - grid.paper[0]),
    Math.abs(grid.green[index]! - grid.paper[1]),
    Math.abs(grid.blue[index]! - grid.paper[2]),
  ) / 255;
  return clamp01(Math.max(1 - grid.lum[index]!, grid.edge[index]! * 0.55, distance * 1.4));
}

function dotColor(grid: SceneGrid, index: number, variant: ThemeVariant): [number, number, number] {
  const color: [number, number, number] = [
    Math.round(grid.red[index]!),
    Math.round(grid.green[index]!),
    Math.round(grid.blue[index]!),
  ];
  if (variant === 'dark') return color;
  return [Math.round(color[0] * 0.9), Math.round(color[1] * 0.9), Math.round(color[2] * 0.96)];
}

function paintDots(
  frame: RasterFrame,
  grid: SceneGrid,
  options: SceneOptions,
  variant: ThemeVariant,
): void {
  const radiusMax = options.cell * options.radius;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const index = row * grid.cols + col;
      const dither = (BAYER_8[row % 8]![col % 8]! + 0.5) / 64;
      const sourceLevel = dotLevel(grid, index, variant);
      const level = clamp01((sourceLevel - dither * 0.12) / (1 - dither * 0.12));
      const radius = radiusMax * Math.sqrt(level);
      const cx = (col + 0.5) * options.cell;
      const cy = (row + 0.5) * options.cell;
      const color = dotColor(grid, index, variant);
      if (variant === 'dark' && options.glow > 0 && level > 0.34) {
        addGlow(frame, cx, cy, radius * 3.2, color, options.glow * level * 0.22);
      }
      if (level < 0.02) continue;
      fillCircle(frame, cx, cy, radius, color);
    }
  }
}

function sceneBackgroundColor(art: RasterFrame, options: SceneOptions, themeBackground: string): [number, number, number] {
  if (options.background === 'theme') return parseHex(themeBackground);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let y = 0; y < art.height; y += 1) {
    const offset = (y * art.width) * 4;
    r += art.rgba[offset]!;
    g += art.rgba[offset + 1]!;
    b += art.rgba[offset + 2]!;
    count += 1;
  }
  return [r / Math.max(1, count), g / Math.max(1, count), b / Math.max(1, count)];
}

function applyScrim(frame: RasterFrame, options: SceneOptions, variant: ThemeVariant): void {
  if (options.scrim <= 0) return;
  const [r, g, b] = variant === 'dark' ? [3, 7, 14] : [255, 255, 255];
  const start = options.fadeStart * frame.width;
  const end = options.fadeEnd * frame.width;
  for (let x = 0; x < frame.width; x += 1) {
    const alpha = options.scrim * (1 - smoothstep(start, end, x));
    if (alpha <= 0) continue;
    for (let y = 0; y < frame.height; y += 1) {
      const offset = (y * frame.width + x) * 4;
      frame.rgba[offset] = Math.round(frame.rgba[offset]! * (1 - alpha) + r * alpha);
      frame.rgba[offset + 1] = Math.round(frame.rgba[offset + 1]! * (1 - alpha) + g * alpha);
      frame.rgba[offset + 2] = Math.round(frame.rgba[offset + 2]! * (1 - alpha) + b * alpha);
    }
  }
}

function applyVignetteAndGrain(frame: RasterFrame, grain: number): void {
  for (let y = 0; y < frame.height; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      const nx = x / frame.width - 0.5;
      const ny = y / frame.height - 0.5;
      const factor = 1 - 0.22 * clamp01(Math.hypot(nx, ny) * 1.5 - 0.25);
      const offset = (y * frame.width + x) * 4;
      let r = frame.rgba[offset]! * factor;
      let g = frame.rgba[offset + 1]! * factor;
      let b = frame.rgba[offset + 2]! * factor;
      if (grain > 0) {
        const hash = Math.imul(x * 374761393 + y * 668265263 + 3, 1274126177);
        const noise = ((hash ^ (hash >>> 13)) & 1023) / 1023 - 0.5;
        const amount = noise * grain * 1.8;
        r += amount;
        g += amount;
        b += amount;
      }
      frame.rgba[offset] = Math.max(0, Math.min(255, Math.round(r)));
      frame.rgba[offset + 1] = Math.max(0, Math.min(255, Math.round(g)));
      frame.rgba[offset + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }
}

function buildTextLines(context: RenderContext, options: SceneOptions, width: number, height: number): SceneTextLine[] {
  const fonts = loadSceneFonts();
  const variant = context.variant;
  const colors = COLOR_DEFAULTS[variant];
  const eyebrowColor = options.eyebrowColor ?? colors.eyebrow;
  const titleColor = options.titleColor ?? colors.title;
  const accentColor = options.accentColor ?? colors.accent;
  const subtitleColor = options.subtitleColor ?? colors.subtitle;
  const taglineColor = options.taglineColor ?? colors.tagline;
  const lines: SceneTextLine[] = [];

  const add = (text: string, role: 'display' | 'sans' | 'cjk', top: number, size: number, color: string, titleLine: boolean): number => {
    if (!text) return 0;
    const shape = textShapeAtTop(pickFont(fonts, text, role), text, options.textLeft, top, size);
    const mask = rasterizeShape(shape, width, height, 3);
    lines.push({ text, shape, mask, color, shadow: true, titleLine });
    return shape.bounds.y2 - shape.bounds.y1;
  };

  const title = fitTitle(pickFont(fonts, context.config.title, 'display'), context.config.title, options.titleSize, options.titleMaxWidth, 2);
  let titleBottom = options.textTop;
  title.lines.forEach((line, index) => {
    const top = index === 0 ? options.textTop : titleBottom + options.titleLineGap;
    titleBottom = top + add(line, 'display', top, title.size, index === 0 ? titleColor : accentColor, true);
  });

  if (options.eyebrow) {
    const eyebrowFont = pickFont(fonts, options.eyebrow, 'sans');
    const probe = textShapeAtTop(eyebrowFont, options.eyebrow, options.textLeft, 0, options.eyebrowSize);
    const eyebrowHeight = probe.bounds.y2 - probe.bounds.y1;
    const eyebrowTop = Math.max(0, options.textTop - options.eyebrowGap - eyebrowHeight);
    add(options.eyebrow, 'sans', eyebrowTop, options.eyebrowSize, eyebrowColor, false);
  }

  let contentBottom = titleBottom;
  if (options.subtitle) {
    const top = titleBottom + options.subtitleGap;
    contentBottom = top + add(options.subtitle, 'cjk', top, options.subtitleSize, subtitleColor, false);
  }
  if (context.config.tagline) {
    const fitted = fitLine(pickFont(fonts, context.config.tagline, 'sans'), context.config.tagline, options.taglineSize, width - options.textLeft - 24);
    const top = contentBottom + options.taglineGap;
    add(context.config.tagline, 'sans', top, fitted.size, taglineColor, false);
  }
  return lines;
}

function renderFrame(context: RenderContext, options: SceneOptions, image: { width: number; height: number; rgba: Uint8Array }, width: number, height: number): RasterFrame {
  const art = buildArtFrame(image, options, width, height, parseHex(context.palette.background));
  const background = sceneBackgroundColor(art, options, context.palette.background);
  const frame: RasterFrame = { width, height, rgba: new Uint8Array(width * height * 4) };
  const illustration = context.variant === 'light' && options.sourceLight !== undefined && options.lightArtMode === 'illustration';
  if (illustration) {
    frame.rgba.set(art.rgba);
  } else {
    for (let offset = 0; offset < frame.rgba.length; offset += 4) {
      frame.rgba[offset] = Math.round(background[0]);
      frame.rgba[offset + 1] = Math.round(background[1]);
      frame.rgba[offset + 2] = Math.round(background[2]);
      frame.rgba[offset + 3] = 255;
    }
    const grid = buildGrid(art, options);
    paintDots(frame, grid, options, context.variant);
  }
  applyScrim(frame, options, context.variant);
  applyVignetteAndGrain(frame, options.grain);

  const lines = buildTextLines(context, options, width, height);
  for (const line of lines) {
    if (!line.shadow) continue;
    const shadow = blurMask(line.mask, width, height, 2);
    compositeAlpha(frame, shadow, '#02060e', context.variant === 'dark' ? 0.72 : 0.28, 1, 3);
  }
  for (const line of lines) compositeAlpha(frame, line.mask, line.color, 1);
  for (const line of lines) if (line.titleLine) darkenRightEdge(frame, line.mask, line.shape.bounds, TITLE_EDGE, 0.10);
  return frame;
}

function escapeXml(value: string): string {
  return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;');
}

function renderSvg(context: RenderContext, options: SceneOptions, image: { width: number; height: number; rgba: Uint8Array }, width: number, height: number): string {
  const art = buildArtFrame(image, options, width, height, parseHex(context.palette.background));
  const background = sceneBackgroundColor(art, options, context.palette.background);
  const illustration = context.variant === 'light' && options.sourceLight !== undefined && options.lightArtMode === 'illustration';
  const lines = buildTextLines(context, options, width, height);
  const circles: string[] = [];
  if (!illustration) {
    const grid = buildGrid(art, options);
    const radiusMax = options.cell * options.radius;
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) {
        const index = row * grid.cols + col;
        const dither = (BAYER_8[row % 8]![col % 8]! + 0.5) / 64;
        const sourceLevel = dotLevel(grid, index, context.variant);
        const level = clamp01((sourceLevel - dither * 0.12) / (1 - dither * 0.12));
        const radius = radiusMax * Math.sqrt(level);
        if (radius < 0.18) continue;
        const variantColor = dotColor(grid, index, context.variant);
        circles.push(`<circle cx="${((col + 0.5) * options.cell).toFixed(1)}" cy="${((row + 0.5) * options.cell).toFixed(1)}" r="${radius.toFixed(2)}" fill="${toHex(variantColor[0], variantColor[1], variantColor[2])}"/>`);
      }
    }
  }
  const artMarkup = illustration
    ? `<image x="0" y="0" width="${width}" height="${height}" href="data:image/png;base64,${Buffer.from(encodePng(art)).toString('base64')}"/>`
    : circles.join('');
  const scrim = options.scrim > 0
    ? `<defs><linearGradient id="scene-scrim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${context.variant === 'dark' ? '#03070e' : '#ffffff'}" stop-opacity="${options.scrim}"/><stop offset="${options.fadeEnd}" stop-color="${context.variant === 'dark' ? '#03070e' : '#ffffff'}" stop-opacity="0"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#scene-scrim)"/>`
    : '';
  const shadow = `<g fill="#02060e" opacity="${context.variant === 'dark' ? '0.72' : '0.28'}" transform="translate(1 3)">${lines.map((line) => `<path d="${line.shape.d}"/>`).join('')}</g>`;
  const text = lines.map((line) => `<path d="${line.shape.d}" fill="${line.color}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(context.config.title)}"><rect width="${width}" height="${height}" fill="${toHex(background[0], background[1], background[2])}"/>${artMarkup}${scrim}${shadow}${text}</svg>`;
}

function readSource(root: string, source: string): { width: number; height: number; rgba: Uint8Array } {
  const absolute = path.resolve(root, source);
  const relative = path.relative(root, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('options.source must stay inside the repository.');
  try {
    return decodePng(fs.readFileSync(absolute));
  } catch (error) {
    throw new Error(`Cannot read options.source "${source}": ${(error as Error).message}`);
  }
}

function sourceForVariant(options: SceneOptions, variant: ThemeVariant): string {
  return variant === 'light' && options.sourceLight ? options.sourceLight : options.source;
}

export const scenePreset: BannerPreset = {
  id: 'scene',
  description: 'Illustration-backed dot scene with editorial display type; PNG stills',
  exportDefaults: { readme: 'png', still: 'png' },
  defaultOptions(): Record<string, unknown> {
    return {
      source: '',
      cell: 6,
      radius: 0.46,
      gamma: 1.18,
      brightness: 1,
      contrast: 1,
      saturation: 1.1,
      clarity: 1.1,
      glow: 0.21,
      scrim: 0.48,
      fadeStart: 0.34,
      fadeEnd: 0.65,
      artHeight: 520,
      artTop: 8,
      eyebrow: '>_',
      subtitle: '',
      titleSize: 82,
      subtitleSize: 26,
      taglineSize: 15,
      eyebrowSize: 20,
      textLeft: 84,
      textTop: 144,
      eyebrowGap: 42,
      titleLineGap: 21,
      subtitleGap: 22,
      taglineGap: 23,
      titleMaxWidth: 500,
      background: 'theme',
      grain: 2.2,
    };
  },
  validateOptions(options: Record<string, unknown>): void {
    parseOptions(options);
  },
  render(context: RenderContext): string {
    const options = parseOptions(context.config.options);
    const image = readSource(context.root, sourceForVariant(options, context.variant));
    return renderSvg(context, options, image, DEFAULT_WIDTH, DEFAULT_HEIGHT);
  },
  renderAssets(context: RenderContext): readonly BannerAsset[] {
    const options = parseOptions(context.config.options);
    const image = readSource(context.root, sourceForVariant(options, context.variant));
    const format = context.config.export?.readme ?? 'png';
    if (format !== 'png' && format !== 'svg') throw new Error('scene supports export.readme "png" or "svg".');
    const content = format === 'svg'
      ? renderSvg(context, options, image, DEFAULT_WIDTH, DEFAULT_HEIGHT)
      : encodePng(renderFrame(context, options, image, DEFAULT_WIDTH, DEFAULT_HEIGHT));
    return [{
      path: assetName(context.config.outputDir, context.variant, 'still', format),
      format,
      role: 'still',
      variant: context.variant,
      content,
    }];
  },
};
