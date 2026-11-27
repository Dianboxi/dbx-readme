import type { AssetFormat, AssetRole, ThemeVariant } from './types.js';

/** File extension for each encoded format. */
export const FORMAT_EXT: Readonly<Record<AssetFormat, string>> = {
  svg: 'svg', png: 'png', apng: 'apng', gif: 'gif', mp4: 'mp4', webm: 'webm', js: 'js', html: 'html',
};

/** Every format the core knows how to name and validate. */
export const ASSET_FORMATS: readonly AssetFormat[] = ['svg', 'png', 'apng', 'gif', 'mp4', 'webm'];

/** How motion formats animate (used to decide snippet fallbacks). */
export const MOTION_FORMATS: ReadonlySet<AssetFormat> = new Set<AssetFormat>(['gif', 'apng', 'webm', 'mp4']);

/**
 * Canonical asset path. The SVG still keeps the historic `banner.<variant>.svg` name for backward compatibility;
 * every other role/format uses `banner.<variant>.<role>.<ext>`.
 */
export function assetName(outputDir: string, variant: ThemeVariant, role: AssetRole, format: AssetFormat): string {
  if (format === 'js') return `${outputDir}/banner.player.js`;
  if (format === 'html') return `${outputDir}/banner.embed.html`;
  const ext = FORMAT_EXT[format];
  if (format === 'svg' && role === 'still') return `${outputDir}/banner.${variant}.svg`;
  if (role === 'runtime' && format === 'png') return `${outputDir}/banner.${variant}.atlas.png`;
  return `${outputDir}/banner.${variant}.${role}.${ext}`;
}
