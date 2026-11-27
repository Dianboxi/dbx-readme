import type { AssetFormat, BannerConfig, BannerExportConfig, BannerMotion } from './types.js';
import { ASSET_FORMATS } from './naming.js';

export const DEFAULT_CONFIG = 'banner.config.json';
const ALLOWED_KEYS = new Set(['$schema', 'schemaVersion', 'preset', 'theme', 'title', 'tagline', 'colors', 'outputDir', 'options', 'export']);
const EXPORT_KEYS = new Set(['readme', 'still', 'motion', 'web']);
const FORMATS = new Set<string>(ASSET_FORMATS);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function nonemptyString(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`${name} must be a nonempty single-line string of at most ${max} characters.`);
  }
  return value;
}

function parseFormat(value: unknown, name: string): AssetFormat {
  if (typeof value !== 'string' || !FORMATS.has(value)) {
    throw new Error(`${name} must be one of: ${ASSET_FORMATS.join(', ')}.`);
  }
  return value as AssetFormat;
}

function parseMotion(value: unknown): BannerMotion {
  if (!isRecord(value)) throw new Error('export.motion must be a JSON object.');
  for (const key of Object.keys(value)) {
    if (key !== 'fps' && key !== 'duration') throw new Error(`Unknown export.motion key "${key}".`);
  }
  const motion: { fps?: number; duration?: number } = {};
  if (value.fps !== undefined) {
    if (typeof value.fps !== 'number' || !Number.isInteger(value.fps) || value.fps < 1 || value.fps > 60) {
      throw new Error('export.motion.fps must be an integer from 1 to 60.');
    }
    motion.fps = value.fps;
  }
  if (value.duration !== undefined) {
    if (typeof value.duration !== 'number' || !Number.isFinite(value.duration) || value.duration < 0.1 || value.duration > 30) {
      throw new Error('export.motion.duration must be a number of seconds from 0.1 to 30.');
    }
    motion.duration = value.duration;
  }
  return motion;
}

function parseExport(value: unknown): BannerExportConfig {
  if (!isRecord(value)) throw new Error('export must be a JSON object.');
  for (const key of Object.keys(value)) {
    if (!EXPORT_KEYS.has(key)) throw new Error(`Unknown export key "${key}".`);
  }
  const out: { readme?: AssetFormat; still?: AssetFormat; motion?: BannerMotion; web?: boolean } = {};
  if (value.readme !== undefined) out.readme = parseFormat(value.readme, 'export.readme');
  if (value.still !== undefined) out.still = parseFormat(value.still, 'export.still');
  if (value.motion !== undefined) out.motion = parseMotion(value.motion);
  if (value.web !== undefined) {
    if (typeof value.web !== 'boolean') throw new Error('export.web must be a boolean.');
    out.web = value.web;
  }
  return out;
}

/** JSON only: project configuration cannot import modules or run shell commands. */
export function parseConfig(input: unknown): BannerConfig {
  if (!isRecord(input)) throw new Error('Banner configuration must be a JSON object.');
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) throw new Error(`Unknown configuration key "${key}".`);
  }
  if (input.schemaVersion !== 1) throw new Error('schemaVersion must be 1.');
  const preset = nonemptyString(input.preset, 'preset', 64);
  const theme = nonemptyString(input.theme, 'theme', 64);
  const title = nonemptyString(input.title, 'title', 120);
  const outputDir = nonemptyString(input.outputDir ?? 'assets/banner', 'outputDir', 240);
  const options = input.options ?? {};
  if (!isRecord(options)) throw new Error('options must be a JSON object.');
  const config: BannerConfig = { schemaVersion: 1, preset, theme, title, outputDir, options };
  if (input.$schema !== undefined) config.$schema = nonemptyString(input.$schema, '$schema', 1000);
  if (input.tagline !== undefined) config.tagline = nonemptyString(input.tagline, 'tagline', 240);
  if (input.colors !== undefined) {
    if (!Array.isArray(input.colors) || input.colors.length < 1 || input.colors.length > 8 || !input.colors.every((color: unknown) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color))) {
      throw new Error('colors must contain 1 to 8 hex colors, e.g. ["#38bdf8", "#a78bfa"].');
    }
    config.colors = [...input.colors] as string[];
  }
  if (input.export !== undefined) config.export = parseExport(input.export);
  return config;
}

export function readConfigText(text: string): BannerConfig {
  try {
    return parseConfig(JSON.parse(text.replace(/^\uFEFF/u, '')) as unknown);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(`Invalid JSON configuration: ${error.message}`);
    throw error;
  }
}
