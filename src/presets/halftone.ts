import fs from 'node:fs';
import path from 'node:path';
import type { BannerAsset, BannerConfig, BannerPreset, RenderContext, ThemePalette } from '../types.js';
import { assetName } from '../naming.js';
import { decodePng, type DecodedImage } from '../encoders/png-decode.js';
import { encodeApng, encodePng } from '../encoders/png.js';
import { encodeGif } from '../encoders/gif.js';
import { getTheme } from '../themes.js';
import { BANNER_PLAYER_JS } from '../runtime/player.js';
import { buildEmbedHtml } from '../runtime/embed.js';
import type { RasterFrame } from '../encoders/raster.js';

type DotMode = 'color' | 'mono';
type MotionStyle = 'none' | 'breathe' | 'sweep';

interface HalftoneOptions {
  readonly source: string;
  readonly cell: number;
  readonly radius: number;
  readonly gamma: number;
  readonly contrast: number;
  readonly brightness: number;
  readonly saturation: number;
  readonly posterize: number;
  readonly threshold: number | undefined;
  readonly invert: boolean;
  readonly mode: DotMode;
  readonly color: string | undefined;
  readonly motion: MotionStyle;
  readonly motionAmplitude: number;
  readonly motionSpeed: number;
  readonly maxWidth: number;
}

const KEYS = new Set(['source', 'cell', 'radius', 'gamma', 'contrast', 'brightness', 'saturation', 'posterize', 'threshold', 'invert', 'mode', 'color', 'motion', 'motionAmplitude', 'motionSpeed', 'maxWidth']);
const DEFAULT_FPS = 8;
const DEFAULT_SECONDS = 2;
const MAX_FRAMES = 48;
const FRAME_PIXEL_BUDGET = 4_000_000;

const imageCache = new Map<string, DecodedImage>();

function fail(message: string): never {
  throw new Error(message);
}

function readNumber(raw: Record<string, unknown>, key: string, fallback: number, min: number, max: number, integer = false): number {
  const value = raw[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`options.${key} must be a number.`);
  if (integer && !Number.isInteger(value)) fail(`options.${key} must be an integer.`);
  if (value < min || value > max) fail(`options.${key} must be between ${min} and ${max}.`);
  return value;
}

function readHex(raw: Record<string, unknown>, key: string): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/u.test(value)) {
    fail(`options.${key} must be a hex colour like "#38bdf8".`);
  }
  return value.length === 4 ? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}` : value.toLowerCase();
}

function readOptionalNumber(raw: Record<string, unknown>, key: string, min: number, max: number): number | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`options.${key} must be a number.`);
  if (value < min || value > max) fail(`options.${key} must be between ${min} and ${max}.`);
  return value;
}

function parseOptions(raw: Record<string, unknown>): HalftoneOptions {
  for (const key of Object.keys(raw)) {
    if (!KEYS.has(key)) fail(`Unknown halftone option "${key}". Supported: ${[...KEYS].sort().join(', ')}.`);
  }
  const source = raw.source;
  if (typeof source !== 'string' || source.trim() === '') fail('options.source must be a repository-relative path to a .png image.');
  if (!/\.png$/iu.test(source)) fail('options.source must be a .png file; PNG is the only supported image format.');
  if (path.isAbsolute(source) || /^[a-zA-Z]:/u.test(source)) fail('options.source must be relative to the repository, not an absolute path.');
  const mode = raw.mode ?? 'color';
  if (mode !== 'color' && mode !== 'mono') fail('options.mode must be "color" or "mono".');
  const motion = raw.motion ?? 'breathe';
  if (motion !== 'none' && motion !== 'breathe' && motion !== 'sweep') fail('options.motion must be "none", "breathe" or "sweep".');
  const invert = raw.invert ?? false;
  if (typeof invert !== 'boolean') fail('options.invert must be true or false.');
  return {
    source: source.trim(),
    cell: readNumber(raw, 'cell', 9, 4, 32, true),
    radius: readNumber(raw, 'radius', 0.46, 0.1, 0.5),
    gamma: readNumber(raw, 'gamma', 1, 0.2, 3),
    contrast: readNumber(raw, 'contrast', 1, 0.1, 4),
    brightness: readNumber(raw, 'brightness', 0, -0.5, 0.5),
    saturation: readNumber(raw, 'saturation', 1, 0, 2),
    posterize: readNumber(raw, 'posterize', 0, 0, 8, true),
    threshold: readOptionalNumber(raw, 'threshold', 0, 1),
    invert,
    mode,
    color: readHex(raw, 'color'),
    motion,
    motionAmplitude: readNumber(raw, 'motionAmplitude', 0.18, 0, 0.9),
    motionSpeed: readNumber(raw, 'motionSpeed', 1, 0.1, 4),
    maxWidth: readNumber(raw, 'maxWidth', 960, 200, 4096, true),
  };
}

function resolveSource(root: string, source: string): string {
  const full = path.resolve(root, source);
  const rel = path.relative(root, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) fail(`options.source "${source}" must stay inside the repository.`);
  return full;
}

function loadImage(root: string, source: string): DecodedImage {
  const full = resolveSource(root, source);
  const cached = imageCache.get(full);
  if (cached) return cached;
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(full);
  } catch (error) {
    fail(`Cannot read options.source "${source}": ${error instanceof Error ? error.message : String(error)}`);
  }
  const image = decodePng(bytes);
  imageCache.set(full, image);
  return image;
}

interface Grid {
  readonly cols: number;
  readonly rows: number;
  readonly cell: number;
  readonly width: number;
  readonly height: number;
  readonly lum: Float32Array;
  readonly red: Float32Array;
  readonly green: Float32Array;
  readonly blue: Float32Array;
}

function buildGrid(image: DecodedImage, options: HalftoneOptions): Grid {
  const cell = options.cell;
  const targetWidth = Math.max(1, Math.min(image.width, options.maxWidth));
  const cols = Math.max(1, Math.round(targetWidth / cell));
  const rows = Math.max(1, Math.round((cols * image.height) / image.width));
  const width = cols * cell;
  const height = rows * cell;
  const lum = new Float32Array(cols * rows);
  const red = new Float32Array(cols * rows);
  const green = new Float32Array(cols * rows);
  const blue = new Float32Array(cols * rows);

  for (let cy = 0; cy < rows; cy += 1) {
    const sy0 = Math.floor((cy * image.height) / rows);
    const sy1 = Math.max(sy0 + 1, Math.floor(((cy + 1) * image.height) / rows));
    for (let cx = 0; cx < cols; cx += 1) {
      const sx0 = Math.floor((cx * image.width) / cols);
      const sx1 = Math.max(sx0 + 1, Math.floor(((cx + 1) * image.width) / cols));
      const samples = (sx1 - sx0) * (sy1 - sy0);
      const step = Math.max(1, Math.floor(Math.sqrt(samples / 256)));
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let weight = 0;
      for (let y = sy0; y < sy1; y += step) {
        for (let x = sx0; x < sx1; x += step) {
          const o = (y * image.width + x) * 4;
          const alpha = image.rgba[o + 3]! / 255;
          if (alpha <= 0) continue;
          sumR += image.rgba[o]! * alpha;
          sumG += image.rgba[o + 1]! * alpha;
          sumB += image.rgba[o + 2]! * alpha;
          weight += alpha;
        }
      }
      const index = cy * cols + cx;
      if (weight === 0) {
        lum[index] = 1;
        red[index] = 255;
        green[index] = 255;
        blue[index] = 255;
      } else {
        const r = sumR / weight;
        const g = sumG / weight;
        const b = sumB / weight;
        red[index] = r;
        green[index] = g;
        blue[index] = b;
        lum[index] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      }
    }
  }

  return { cols, rows, cell, width, height, lum, red, green, blue };
}

function channel(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function tonalize(luminance: number, options: HalftoneOptions): number {
  let value = Math.max(0, Math.min(1, luminance + options.brightness));
  if (options.contrast !== 1) value = Math.max(0, Math.min(1, 0.5 + (value - 0.5) * options.contrast));
  if (options.posterize > 1) {
    const steps = options.posterize - 1;
    value = Math.round(value * steps) / steps;
  }
  if (options.threshold === undefined) return value;
  return value <= options.threshold ? 0 : 1;
}

function applySaturation(red: number, green: number, blue: number, saturation: number): [number, number, number] {
  if (saturation === 1) return [red, green, blue];
  const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const mix = (channel: number) => Math.max(0, Math.min(255, luma + (channel - luma) * saturation));
  return [mix(red), mix(green), mix(blue)];
}

function dotRadius(grid: Grid, options: HalftoneOptions, index: number, scale: number): number {
  const luminance = tonalize(grid.lum[index]!, options);
  const darkness = options.invert ? luminance : 1 - luminance;
  const coverage = Math.max(0, Math.min(1, darkness));
  const radius = options.radius * grid.cell * Math.pow(coverage, options.gamma) * scale;
  return Math.min(radius, grid.cell * 0.5);
}

function motionScale(options: HalftoneOptions, grid: Grid, cx: number, cy: number, phase: number, total: number): number {
  if (options.motion === 'none' || total <= 1) return 1;
  const t = phase * options.motionSpeed;
  let wave: number;
  if (options.motion === 'breathe') {
    wave = Math.sin(2 * Math.PI * t - (cx + cy) * 0.6);
  } else {
    const diagonal = (cx + cy) / (grid.cols + grid.rows);
    wave = Math.cos(2 * Math.PI * (diagonal - t));
  }
  return Math.max(0.15, Math.min(1.6, 1 + options.motionAmplitude * wave));
}

function dotColor(grid: Grid, options: HalftoneOptions, palette: ThemePalette, index: number): string {
  if (options.mode === 'mono') return options.color ?? palette.foreground;
  const [r, g, b] = applySaturation(grid.red[index]!, grid.green[index]!, grid.blue[index]!, options.saturation);
  return rgbToHex(r, g, b);
}

function buildSvg(grid: Grid, options: HalftoneOptions, palette: ThemePalette): string {
  const mono = options.mode === 'mono';
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${grid.width}" height="${grid.height}" viewBox="0 0 ${grid.width} ${grid.height}" role="img">`,
    `<rect width="${grid.width}" height="${grid.height}" fill="${palette.background}"/>`,
  ];
  const circles: string[] = [];
  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      const index = cy * grid.cols + cx;
      const radius = dotRadius(grid, options, index, 1);
      if (radius < 0.12) continue;
      const px = ((cx + 0.5) * grid.cell).toFixed(2);
      const py = ((cy + 0.5) * grid.cell).toFixed(2);
      const r = radius.toFixed(2);
      circles.push(mono ? `<circle cx="${px}" cy="${py}" r="${r}"/>` : `<circle cx="${px}" cy="${py}" r="${r}" fill="${dotColor(grid, options, palette, index)}"/>`);
    }
  }
  const group = mono ? `<g fill="${options.color ?? palette.foreground}">` : '<g>';
  parts.push(group, circles.join(''), '</g>', '</svg>');
  return parts.join('');
}

function fillCircle(rgba: Uint8Array, width: number, height: number, cx: number, cy: number, radius: number, r: number, g: number, b: number, alpha: number): void {
  if (radius <= 0) return;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(height - 1, Math.ceil(cy + radius));
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y += 1) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const cover = Math.min(1, (r2 - d2) / (radius * 2) + 0.5);
      const a = alpha * cover;
      const o = (y * width + x) * 4;
      rgba[o] = Math.round(rgba[o]! * (1 - a) + r * a);
      rgba[o + 1] = Math.round(rgba[o + 1]! * (1 - a) + g * a);
      rgba[o + 2] = Math.round(rgba[o + 2]! * (1 - a) + b * a);
      rgba[o + 3] = 255;
    }
  }
}

function renderFrame(grid: Grid, options: HalftoneOptions, palette: ThemePalette, phase: number, total: number): RasterFrame {
  const { width, height } = grid;
  const rgba = new Uint8Array(width * height * 4);
  const [bgR, bgG, bgB] = hexToRgb(palette.background);
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4;
    rgba[o] = bgR;
    rgba[o + 1] = bgG;
    rgba[o + 2] = bgB;
    rgba[o + 3] = 255;
  }
  const monoColor = options.color ?? palette.foreground;
  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      const index = cy * grid.cols + cx;
      const scale = motionScale(options, grid, cx, cy, phase, total);
      const radius = dotRadius(grid, options, index, scale);
      if (radius < 0.12) continue;
      const color = options.mode === 'mono' ? hexToRgb(monoColor) : applySaturation(grid.red[index]!, grid.green[index]!, grid.blue[index]!, options.saturation);
      fillCircle(rgba, width, height, (cx + 0.5) * grid.cell, (cy + 0.5) * grid.cell, radius, color[0], color[1], color[2], 1);
    }
  }
  return { width, height, rgba };
}

function frameTiming(config: BannerConfig, grid: Grid, motion: MotionStyle): { fps: number; frames: number } {
  const fps = config.export?.motion?.fps ?? DEFAULT_FPS;
  const duration = config.export?.motion?.duration ?? DEFAULT_SECONDS;
  if (motion === 'none') return { fps, frames: 1 };
  let frames = Math.max(2, Math.min(MAX_FRAMES, Math.round(fps * duration)));
  const area = grid.width * grid.height;
  if (area * frames > FRAME_PIXEL_BUDGET) frames = Math.max(2, Math.min(frames, Math.floor(FRAME_PIXEL_BUDGET / area)));
  return { fps, frames };
}

/**
 * One pixel per dot: RGB is the dot colour, alpha is its radius as a share of
 * half a cell. A full-size sprite would be megabytes; this atlas is a few
 * hundred kilobytes for the same 1000+ pixel banner.
 */
function atlasFrame(grid: Grid, options: HalftoneOptions, palette: ThemePalette, phase: number, total: number): RasterFrame {
  const rgba = new Uint8Array(grid.cols * grid.rows * 4);
  const mono = options.color ?? palette.foreground;
  const monoColor = options.mode === 'mono' ? hexToRgb(mono) : null;
  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      const index = cy * grid.cols + cx;
      const radius = dotRadius(grid, options, index, motionScale(options, grid, cx, cy, phase, total));
      if (radius < 0.12) continue;
      const color = monoColor ?? applySaturation(grid.red[index]!, grid.green[index]!, grid.blue[index]!, options.saturation);
      const offset = (cy * grid.cols + cx) * 4;
      rgba[offset] = Math.round(color[0]);
      rgba[offset + 1] = Math.round(color[1]);
      rgba[offset + 2] = Math.round(color[2]);
      rgba[offset + 3] = Math.round(Math.max(0, Math.min(1, radius / (grid.cell * 0.5))) * 255);
    }
  }
  return { width: grid.cols, height: grid.rows, rgba };
}

function runtimeAssets(context: RenderContext, grid: Grid, options: HalftoneOptions, timing: { fps: number; frames: number }): BannerAsset[] {
  if (context.config.export?.web !== true) return [];
  const frames = Array.from({ length: timing.frames }, (_, index) => atlasFrame(grid, options, context.palette, index / timing.frames, timing.frames));
  const rgba = new Uint8Array(grid.cols * timing.frames * grid.rows * 4);
  for (let frame = 0; frame < timing.frames; frame += 1) {
    for (let row = 0; row < grid.rows; row += 1) {
      const sourceStart = row * grid.cols * 4;
      const targetStart = (row * grid.cols * timing.frames + frame * grid.cols) * 4;
      rgba.set(frames[frame]!.rgba.subarray(sourceStart, sourceStart + grid.cols * 4), targetStart);
    }
  }
  const meta = {
    frames: timing.frames,
    cols: grid.cols,
    rows: grid.rows,
    fps: timing.fps,
    width: grid.width,
    height: grid.height,
    background: context.palette.background,
  };
  const assets: BannerAsset[] = [{
    path: assetName(context.config.outputDir, context.variant, 'runtime', 'png'),
    format: 'png',
    role: 'runtime',
    variant: context.variant,
    content: encodePng({ width: grid.cols * timing.frames, height: grid.rows, rgba }),
    runtime: meta,
  }];
  if (context.variant === 'light') {
    const outputDir = context.config.outputDir;
    assets.push({
      path: assetName(outputDir, 'light', 'runtime', 'js'),
      format: 'js',
      role: 'runtime',
      variant: 'light',
      content: BANNER_PLAYER_JS,
    });
    const dark = getTheme(context.config.theme).dark;
    assets.push({
      path: assetName(outputDir, 'light', 'runtime', 'html'),
      format: 'html',
      role: 'runtime',
      variant: 'light',
      content: buildEmbedHtml({
        title: context.config.title,
        lightAtlas: 'banner.light.atlas.png',
        darkAtlas: 'banner.dark.atlas.png',
        lightStill: 'banner.light.still.png',
        darkStill: 'banner.dark.still.png',
        meta,
        darkMeta: { ...meta, background: dark.background },
      }),
    });
  }
  return assets;
}

function renderAssets(context: RenderContext): readonly BannerAsset[] {
  const options = parseOptions(context.config.options);
  const image = loadImage(context.root, options.source);
  const grid = buildGrid(image, options);
  const readmeFormat = context.config.export?.readme ?? halftonePreset.exportDefaults!.readme;
  const outDir = context.config.outputDir;
  const variant = context.variant;
  const assets: BannerAsset[] = [];
  const wantsWeb = context.config.export?.web === true;
  const timing = frameTiming(context.config, grid, options.motion);

  if (readmeFormat === 'svg') {
    assets.push({ path: assetName(outDir, variant, 'still', 'svg'), format: 'svg', role: 'still', variant, content: buildSvg(grid, options, context.palette) });
    if (wantsWeb) {
      assets.push({ path: assetName(outDir, variant, 'still', 'png'), format: 'png', role: 'still', variant, content: encodePng(renderFrame(grid, options, context.palette, 0, 1)) });
      assets.push(...runtimeAssets(context, grid, options, timing));
    }
    return assets;
  }

  if (readmeFormat !== 'png' && readmeFormat !== 'gif' && readmeFormat !== 'apng') {
    throw new Error(`Preset "halftone" does not support export "${readmeFormat}". Use png, gif, apng or svg.`);
  }

  const stillFormat = context.config.export?.still ?? 'png';
  if (stillFormat !== 'png') throw new Error(`Preset "halftone" does not support the "${stillFormat}" still format. Use "png".`);
  const still = encodePng(renderFrame(grid, options, context.palette, 0, 1));
  assets.push({ path: assetName(outDir, variant, 'still', 'png'), format: 'png', role: 'still', variant, content: still });

  if (readmeFormat === 'png') {
    assets.push(...runtimeAssets(context, grid, options, timing));
    return assets;
  }

  const { fps, frames } = timing;
  const rendered: RasterFrame[] = [];
  for (let i = 0; i < frames; i += 1) {
    rendered.push(renderFrame(grid, options, context.palette, i / frames, frames));
  }
  const bytes = readmeFormat === 'gif' ? encodeGif(rendered, fps) : encodeApng(rendered, fps, 0);
  assets.push({ path: assetName(outDir, variant, 'motion', readmeFormat), format: readmeFormat, role: 'motion', variant, content: bytes });
  assets.push(...runtimeAssets(context, grid, options, timing));
  return assets;
}

export const halftonePreset: BannerPreset = {
  id: 'halftone',
  description: 'Image-driven halftone dots; PNG/APNG/GIF motion, SVG still',
  exportDefaults: { readme: 'png', still: 'png' },
  defaultOptions() {
    return { source: '', cell: 9, radius: 0.46, gamma: 1, contrast: 1, brightness: 0, saturation: 1, posterize: 0, invert: false, mode: 'color', motion: 'breathe', motionAmplitude: 0.18, motionSpeed: 1, maxWidth: 960 };
  },
  validateOptions(options) {
    parseOptions(options);
  },
  render(context) {
    const options = parseOptions(context.config.options);
    const image = loadImage(context.root, options.source);
    const grid = buildGrid(image, options);
    return buildSvg(grid, options, context.palette);
  },
  renderAssets,
};
