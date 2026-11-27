import type { BannerRuntimeMeta } from '../types.js';

export interface BannerEmbedOptions {
  readonly title: string;
  readonly lightAtlas: string;
  readonly darkAtlas: string;
  readonly lightStill?: string;
  readonly darkStill?: string;
  readonly meta: BannerRuntimeMeta;
  readonly darkMeta: BannerRuntimeMeta;
}

function escapeAttr(value: string): string {
  return value.replace(/&/gu, '&amp;').replace(/"/gu, '&quot;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
}

/**
 * A standalone page for `banner.embed.html`. The atlas and player live in the
 * same folder as this file, so every path is a bare filename.
 */
export function buildEmbedHtml(options: BannerEmbedOptions): string {
  const { meta } = options;
  const lines = [
    '<!doctype html>',
    '<html lang="en" data-dbx-theme="dark">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<link rel="icon" href="data:,">',
    `<title>${escapeAttr(options.title)}</title>`,
    '<style>html,body{margin:0;min-height:100%;background:#0d1117}body{display:grid;place-items:center;padding:24px;box-sizing:border-box}.dbx-banner{max-width:960px}</style>',
    '</head>',
    '<body>',
    '<div class="dbx-banner" data-dbx-banner',
    `  data-atlas-light="${escapeAttr(options.lightAtlas)}"`,
    `  data-atlas-dark="${escapeAttr(options.darkAtlas)}"`,
  ];
  if (options.lightStill && options.darkStill) {
    lines.push(`  data-still-light="${escapeAttr(options.lightStill)}"`, `  data-still-dark="${escapeAttr(options.darkStill)}"`);
  }
  lines.push(
    `  data-frames="${meta.frames}" data-cols="${meta.cols}" data-rows="${meta.rows}" data-fps="${meta.fps}"`,
    `  data-width="${meta.width}" data-height="${meta.height}"`,
    `  data-bg-light="${meta.background}" data-bg-dark="${options.darkMeta.background}"`,
    `  data-label="${escapeAttr(options.title)}"></div>`,
    '<script src="banner.player.js"></script>',
    '</body>',
    '</html>',
    '',
  );
  return lines.join('\n');
}
