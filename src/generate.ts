import path from 'node:path';
import type { BannerAsset, BannerConfig, GeneratedBanner, RenderContext, AssetFormat, AssetRole, ThemeVariant } from './types.js';
import { parseConfig } from './config.js';
import { relativePath } from './files.js';
import { getTheme } from './themes.js';
import { PresetRegistry } from './registry.js';
import { bannerSnippet, escapeHtml, type BannerSnippetOptions } from './readme.js';
import { assetName, FORMAT_EXT, MOTION_FORMATS } from './naming.js';

const SVG_RE = /^\s*(?:<\?xml[^>]*>\s*)?<svg\b/u;
const TEXT_FORMATS: ReadonlySet<AssetFormat> = new Set<AssetFormat>(['svg', 'js', 'html']);
const ASSET_LIMIT: Readonly<Record<AssetFormat, number>> = {
  svg: 2_000_000, png: 4_000_000, apng: 4_000_000, gif: 4_000_000, mp4: 8_000_000, webm: 8_000_000,
  js: 1_000_000, html: 1_000_000,
};

function byteLength(content: string | Uint8Array): number {
  return typeof content === 'string' ? Buffer.byteLength(content) : content.byteLength;
}

/** Validate one produced asset; normalise SVG text to end with a newline. */
function checkAsset(asset: BannerAsset, presetId: string): BannerAsset {
  if (!(asset.format in FORMAT_EXT)) throw new Error(`Preset "${presetId}" produced an asset with unknown format "${String(asset.format)}".`);
  if (asset.role !== 'still' && asset.role !== 'motion' && asset.role !== 'runtime') throw new Error(`Preset "${presetId}" produced an asset with unknown role "${String(asset.role)}".`);
  const normalized = relativePath(asset.path);
  if (!normalized.toLowerCase().endsWith(`.${FORMAT_EXT[asset.format]}`)) {
    throw new Error(`Preset "${presetId}" asset "${asset.path}" must end with .${FORMAT_EXT[asset.format]} for format ${asset.format}.`);
  }
  if (asset.format === 'svg') {
    if (typeof asset.content !== 'string') throw new Error(`Preset "${presetId}" produced an SVG asset with non-text content.`);
    if (!SVG_RE.test(asset.content)) throw new Error(`Preset "${presetId}" did not return an SVG.`);
  } else if (TEXT_FORMATS.has(asset.format)) {
    if (typeof asset.content !== 'string') throw new Error(`Preset "${presetId}" produced a ${asset.format} asset with non-text content.`);
  } else if (typeof asset.content === 'string') {
    throw new Error(`Preset "${presetId}" produced a ${asset.format} asset with text content; expected bytes.`);
  }
  if (byteLength(asset.content) > ASSET_LIMIT[asset.format]) {
    throw new Error(`Preset "${presetId}" generated a ${asset.format} asset over the ${ASSET_LIMIT[asset.format] / 1_000_000} MB asset limit.`);
  }
  const content = asset.format === 'svg' && typeof asset.content === 'string' && !asset.content.endsWith('\n') ? `${asset.content}\n` : asset.content;
  return { path: normalized, format: asset.format, role: asset.role, variant: asset.variant, content, ...(asset.runtime ? { runtime: asset.runtime } : {}) };
}

function buildSnippet(config: BannerConfig, presetId: string, exportDefaults: { readme: AssetFormat; still?: AssetFormat } | undefined, exportConfig: BannerConfig['export'], assets: readonly BannerAsset[], readme: string): string {
  const readmeFormat = exportConfig?.readme ?? exportDefaults?.readme ?? 'svg';
  const motionPrimary = MOTION_FORMATS.has(readmeFormat);
  const stillFormat = motionPrimary ? (exportConfig?.still ?? exportDefaults?.still) : undefined;
  if (readmeFormat === 'svg') return bannerSnippet(config.title, config.outputDir, readme);
  const present = new Set(assets.map((asset) => asset.path));
  const primaryRole: AssetRole = motionPrimary ? 'motion' : 'still';
  const nameFor = (variant: ThemeVariant, role: AssetRole, format: AssetFormat): string => {
    const target = assetName(config.outputDir, variant, role, format);
    if (!present.has(target)) throw new Error(`Preset "${presetId}" did not produce required asset ${target}.`);
    return path.posix.basename(target);
  };
  const options: BannerSnippetOptions = {
    light: nameFor('light', primaryRole, readmeFormat),
    dark: nameFor('dark', primaryRole, readmeFormat),
  };
  if (motionPrimary && stillFormat !== undefined) {
    Object.assign(options, {
      lightStatic: nameFor('light', 'still', stillFormat),
      darkStatic: nameFor('dark', 'still', stillFormat),
    });
  }
  return bannerSnippet(config.title, config.outputDir, readme, options);
}

function buildWebSnippet(config: BannerConfig, assets: readonly BannerAsset[]): string | undefined {
  const atlases = assets.filter((asset) => asset.role === 'runtime' && asset.format === 'png' && asset.runtime);
  if (atlases.length === 0) return undefined;
  const light = atlases.find((asset) => asset.variant === 'light');
  const dark = atlases.find((asset) => asset.variant === 'dark');
  const player = assets.find((asset) => asset.format === 'js');
  if (!light?.runtime || !dark?.runtime || !player) {
    throw new Error('Preset "' + config.preset + '" set export.web but did not produce both atlases and a player script.');
  }
  const url = (value: string): string => value.split('/').map((part) => encodeURIComponent(part)).join('/');
  const still = (variant: ThemeVariant): BannerAsset | undefined => assets.find((asset) => asset.variant === variant && asset.role === 'still' && asset.format === 'png');
  const lightStill = still('light');
  const darkStill = still('dark');
  const lines = [
    '<div class="dbx-banner" data-dbx-banner',
    `  data-atlas-light="${url(light.path)}"`,
    `  data-atlas-dark="${url(dark.path)}"`,
  ];
  if (lightStill && darkStill) {
    lines.push(`  data-still-light="${url(lightStill.path)}"`, `  data-still-dark="${url(darkStill.path)}"`);
  }
  lines.push(
    `  data-frames="${light.runtime.frames}" data-cols="${light.runtime.cols}" data-rows="${light.runtime.rows}" data-fps="${light.runtime.fps}"`,
    `  data-width="${light.runtime.width}" data-height="${light.runtime.height}"`,
    `  data-bg-light="${light.runtime.background}" data-bg-dark="${dark.runtime.background}"`,
    `  data-label="${escapeHtml(config.title)}"></div>`,
    `<script src="${url(player.path)}"></script>`,
  );
  return lines.join('\n');
}

/** Pure rendering: configuration in, one or more encoded assets and a snippet out. */
export async function generateBanner(input: BannerConfig, registry: PresetRegistry, readme = 'README.md', root = process.cwd()): Promise<GeneratedBanner> {
  const config = parseConfig(input);
  config.outputDir = relativePath(config.outputDir);
  relativePath(readme);
  const preset = registry.get(config.preset);
  const theme = getTheme(config.theme);
  preset.validateOptions(config.options);
  const exportConfig = config.export;
  const usesAssets = typeof preset.renderAssets === 'function';
  const readmeFormat = exportConfig?.readme ?? preset.exportDefaults?.readme ?? 'svg';
  if (!usesAssets && readmeFormat !== 'svg') {
    throw new Error(`Preset "${preset.id}" does not support export "${readmeFormat}". Remove export.readme or choose "svg".`);
  }
  if (exportConfig?.web === true && !usesAssets) {
    throw new Error(`Preset "${preset.id}" does not support export.web; it has no runtime renderer.`);
  }
  const assets: BannerAsset[] = [];
  for (const variant of ['light', 'dark'] as const) {
    const context: RenderContext = { config, palette: theme[variant], variant, root };
    if (usesAssets) {
      const produced = await preset.renderAssets!(context);
      if (produced.length === 0) throw new Error(`Preset "${preset.id}" returned no assets for the ${variant} variant.`);
      for (const asset of produced) assets.push(checkAsset({ ...asset, variant: asset.variant ?? variant }, preset.id));
    } else {
      const content = await preset.render(context);
      if (!SVG_RE.test(content)) throw new Error(`Preset "${preset.id}" did not return an SVG.`);
      if (Buffer.byteLength(content) > 2_000_000) throw new Error(`Preset "${preset.id}" generated an SVG over the 2 MB asset limit. Use effect "still", a shorter title, or simpler art.`);
      assets.push({ path: `${config.outputDir}/banner.${variant}.svg`, format: 'svg', role: 'still', variant, content: content.endsWith('\n') ? content : `${content}\n` });
    }
  }
  const files = assets.map((asset) => ({ path: asset.path, content: asset.content }));
  const snippet = buildSnippet(config, preset.id, preset.exportDefaults, exportConfig, assets, readme);
  const webSnippet = exportConfig?.web === true ? buildWebSnippet(config, assets) : undefined;
  return { config, files, snippet, ...(webSnippet !== undefined ? { webSnippet } : {}) };
}
