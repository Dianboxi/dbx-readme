import { isPiece, load } from 'ascii.rest';
import { banner, drawable, fonts, type BannerOptions, type BannerPiece, type FontName } from 'ascii.rest/banner';
import { sample, snapshot } from 'ascii.rest/kit';
import { bannerSvg } from 'ascii.rest/svg';
import type { BannerAsset, BannerConfig, BannerPreset, ThemePalette, ThemeVariant } from '../types.js';
import { assetName } from '../naming.js';
import { parseHex, rasterizeGrid, stackFrames, type RasterFrame } from '../encoders/raster.js';
import { encodeApng, encodePng } from '../encoders/png.js';
import { encodeGif } from '../encoders/gif.js';

const ENUMS = {
  font: Object.keys(fonts),
  shadow: ['double', 'single', 'heavy', 'rounded', 'ascii', 'none'],
  effect: ['glint', 'type', 'still'],
  place: ['left', 'right', 'above', 'below'],
} as const;
const KEYS = new Set([...Object.keys(ENUMS), 'art', 'fill', 'speed', 'background']);

/** Pixels per character cell in raster exports. */
const RASTER_CELL = 18;
/** Default frame rate and length for animated exports. */
const RASTER_FPS = 12;
const RASTER_MAX_SECONDS = 2.4;
const RASTER_MAX_FRAMES = 48;

const TITLE_ERROR = (font: FontName): string =>
  `ASCII font "${font}" cannot draw every character in the title. Use Latin letters, digits, spaces, or . , ! ? ' : - + = / _. Non-Latin taglines are allowed.`;

/** A fill must be exactly one visible character (no blanks or control characters). */
function isSingleVisibleChar(value: string): boolean {
  if (value.length !== 1) return false;
  const code = value.charCodeAt(0);
  return code > 32 && code !== 127;
}

/** Build the animated SVG the preset has always produced. */
async function buildSvg(config: BannerConfig, palette: ThemePalette, variant: ThemeVariant): Promise<string> {
  const settings = config.options;
  const font = (settings.font ?? 'block') as FontName;
  if (drawable(config.title, font) !== config.title) throw new Error(TITLE_ERROR(font));
  const options: Parameters<typeof bannerSvg>[1] = {
    dark: variant === 'dark',
    font,
    shadow: (settings.shadow ?? 'double') as BannerOptions['shadow'] & string,
    effect: (settings.effect ?? 'glint') as NonNullable<BannerOptions['effect']>,
    color: config.colors ?? palette.colors,
    taglineColor: palette.foreground,
    label: config.tagline ? `${config.title} — ${config.tagline}` : config.title,
    fps: 8,
    scale: 5,
  };
  if (config.tagline !== undefined) options.tagline = config.tagline;
  if (settings.fill !== undefined) options.fill = settings.fill as string;
  if (settings.speed !== undefined) options.speed = settings.speed as number;
  if (settings.place !== undefined) options.place = settings.place as 'left' | 'right' | 'above' | 'below';
  if (settings.background === true) options.background = palette.background;
  if (typeof settings.art === 'string' && isPiece(settings.art)) {
    const piece = await load[settings.art]();
    if ('clock' in piece.meta && piece.meta.clock) throw new Error(`Artwork "${settings.art}" depends on real time. Choose a non-clock piece for reproducible banner assets.`);
    options.art = piece;
  }
  return bannerSvg(config.title, options);
}

/** Build the bare banner piece whose frames raster exports sample over time. */
function buildPiece(config: BannerConfig, palette: ThemePalette, variant: ThemeVariant, font: FontName): BannerPiece {
  const settings = config.options;
  const fill = typeof settings.fill === 'string' ? settings.fill : variant === 'dark' ? '▓' : '█';
  const options: BannerOptions = {
    font,
    shadow: (settings.shadow ?? 'double') as NonNullable<BannerOptions['shadow']>,
    effect: (settings.effect ?? 'glint') as NonNullable<BannerOptions['effect']>,
    color: config.colors ?? palette.colors,
    fill,
    name: config.tagline ? `${config.title} — ${config.tagline}` : config.title,
  };
  if (settings.speed !== undefined) options.speed = settings.speed as number;
  return banner(config.title, options);
}

export const asciiPreset: BannerPreset = {
  id: 'ascii',
  description: 'ASCII block-letter banners powered by ascii.rest, with optional built-in art',
  defaultOptions() { return { effect: 'glint' }; },
  exportDefaults: { readme: 'svg', still: 'png' },
  validateOptions(options) {
    for (const key of Object.keys(options)) {
      if (!KEYS.has(key)) throw new Error(`Unknown ASCII option "${key}".`);
    }
    for (const [key, allowed] of Object.entries(ENUMS)) {
      const value = options[key];
      if (value !== undefined && (typeof value !== 'string' || !(allowed as readonly string[]).includes(value))) {
        throw new Error(`options.${key} must be one of: ${allowed.join(', ')}.`);
      }
    }
    if (options.art !== undefined && (typeof options.art !== 'string' || !isPiece(options.art))) {
      throw new Error('options.art must name a built-in ascii.rest piece, e.g. "donut", "rust", or "typescript". Paths, URLs, and raw SVG are not accepted.');
    }
    if (options.fill !== undefined && (typeof options.fill !== 'string' || !isSingleVisibleChar(options.fill))) {
      throw new Error('options.fill must be one nonblank character, e.g. "#" or "▓", not a URL-style fill name.');
    }
    if (options.speed !== undefined && (typeof options.speed !== 'number' || !Number.isFinite(options.speed) || options.speed < 0.25 || options.speed > 4)) {
      throw new Error('options.speed must be a number from 0.25 to 4.');
    }
    if (options.background !== undefined && typeof options.background !== 'boolean') {
      throw new Error('options.background must be a boolean.');
    }
  },
  render(context) {
    return buildSvg(context.config, context.palette, context.variant);
  },
  renderAssets(context): readonly BannerAsset[] | Promise<readonly BannerAsset[]> {
    return renderAssets(context.config, context.palette, context.variant);
  },
};

async function renderAssets(config: BannerConfig, palette: ThemePalette, variant: ThemeVariant): Promise<readonly BannerAsset[]> {
  const settings = config.options;
  const font = (settings.font ?? 'block') as FontName;
  if (drawable(config.title, font) !== config.title) throw new Error(TITLE_ERROR(font));
  const outputDir = config.outputDir;
  const readmeFormat = config.export?.readme ?? 'svg';

  if (readmeFormat === 'svg') {
    const svg = await buildSvg(config, palette, variant);
    return [{ path: assetName(outputDir, variant, 'still', 'svg'), format: 'svg', role: 'still', variant, content: svg }];
  }
  if (readmeFormat !== 'png' && readmeFormat !== 'gif' && readmeFormat !== 'apng') {
    throw new Error(`Preset "ascii" does not support export "${readmeFormat}".`);
  }

  const piece = buildPiece(config, palette, variant, font);
  const sampler = sample(piece);
  const paletteRgb = (sampler.palette ?? []).map(parseHex);
  const background = parseHex(palette.background);
  const foreground = parseHex(palette.foreground);
  const grid = { cell: RASTER_CELL, background, foreground, palette: paletteRgb };

  const baseSnap = snapshot(piece, 0);
  const baseCols = baseSnap.text.split('\n').reduce((widest, line) => Math.max(widest, line.length), 1);

  // The tagline is drawn with a smaller pixel font under the banner. Non-Latin taglines
  // cannot be rendered by the pixel fonts, so they appear only in the SVG export.
  const taglineFont: FontName = 'slim';
  const taglineDrawable = config.tagline !== undefined && drawable(config.tagline, taglineFont) === config.tagline;
  const taglinePiece = taglineDrawable
    ? banner(config.tagline!, {
        font: taglineFont,
        shadow: 'none',
        effect: 'still',
        fill: variant === 'dark' ? '▓' : '█',
        color: [palette.foreground],
        name: config.tagline!,
      })
    : null;
  const taglineSnap = taglinePiece ? snapshot(taglinePiece, 0) : null;
  const taglinePalette = taglinePiece ? (sample(taglinePiece).palette ?? []).map(parseHex) : [];
  const bannerWidth = baseCols * RASTER_CELL;
  const taglineCols = taglineSnap ? taglineSnap.text.split('\n').reduce((widest, line) => Math.max(widest, line.length), 1) : 1;
  const TAG_CELL = taglineSnap
    ? Math.max(4, Math.min(Math.round(RASTER_CELL * 0.55), Math.floor(bannerWidth / Math.max(1, taglineCols))))
    : Math.round(RASTER_CELL * 0.55);
  const TAG_GAP = Math.round(RASTER_CELL * 0.6);

  const renderFrame = (shade?: (col: number, row: number) => number): RasterFrame => {
    const bannerFrame = rasterizeGrid(baseSnap.text, baseSnap.color, shade ? { ...grid, shade } : grid);
    if (!taglineSnap) return bannerFrame;
    const taglineGrid = { cell: TAG_CELL, background, foreground, palette: taglinePalette, ...(shade ? { shade } : {}) };
    return stackFrames(bannerFrame, rasterizeGrid(taglineSnap.text, taglineSnap.color, taglineGrid), TAG_GAP, background);
  };

  const stillAsset = (): BannerAsset => ({
    path: assetName(outputDir, variant, 'still', 'png'),
    format: 'png',
    role: 'still',
    variant,
    content: encodePng(renderFrame()),
  });

  if (readmeFormat === 'png') return [stillAsset()];

  const fps = config.export?.motion?.fps ?? RASTER_FPS;
  const loopSeconds = sampler.meta.loop ?? RASTER_MAX_SECONDS;
  const requested = config.export?.motion?.duration ?? RASTER_MAX_SECONDS;
  const duration = Math.min(requested, loopSeconds > 0 ? loopSeconds : requested);
  const frameCount = Math.max(2, Math.min(RASTER_MAX_FRAMES, Math.round(fps * duration)));
  const animate = (settings.effect ?? 'glint') !== 'still';
  const frames: RasterFrame[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    const phase = (i / frameCount) * Math.PI * 2;
    const shade = animate
      ? (cx: number, cy: number): number => {
          const pos = (cx + cy * 0.6) / baseCols;
          const band = Math.pow(0.5 + 0.5 * Math.cos(pos * Math.PI * 2 - phase), 2.5);
          return 0.66 + 0.55 * band;
        }
      : undefined;
    frames.push(renderFrame(shade));
  }

  const motion: BannerAsset = readmeFormat === 'gif'
    ? { path: assetName(outputDir, variant, 'motion', 'gif'), format: 'gif', role: 'motion', variant, content: encodeGif(frames, fps) }
    : { path: assetName(outputDir, variant, 'motion', 'apng'), format: 'apng', role: 'motion', variant, content: encodeApng(frames, fps) };

  const assets: BannerAsset[] = [motion];
  if ((config.export?.still ?? 'png') === 'png') assets.push(stillAsset());
  return assets;
}
