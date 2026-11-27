import path from 'node:path';

export const START_MARKER = '<!-- readme-banner:start -->';
export const END_MARKER = '<!-- readme-banner:end -->';

export function escapeHtml(input: string): string {
  return input.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&#39;');
}

/** Explicit filenames for a non-default snippet. Defaults reproduce the historic SVG snippet exactly. */
export interface BannerSnippetOptions {
  /** Light-theme primary file (basename), e.g. "banner.light.gif". */
  readonly light: string;
  /** Dark-theme primary file (basename). */
  readonly dark: string;
  /** Light-theme still fallback for users who prefer reduced motion. */
  readonly lightStatic?: string;
  /** Dark-theme still fallback for users who prefer reduced motion. */
  readonly darkStatic?: string;
  readonly width?: number;
}

function snippetFrom(title: string, outputDir: string, readme: string, light: string, dark: string, width: number, lightStatic?: string, darkStatic?: string): string {
  const prefix = path.posix.relative(path.posix.dirname(readme.replace(/\\/gu, '/')), outputDir.replace(/\\/gu, '/'));
  const url = (name: string) => [...(prefix ? prefix.split('/') : []), name].map((part) => encodeURIComponent(part)).join('/');
  const lines = [START_MARKER, '<picture>'];
  if (lightStatic !== undefined) lines.push(`  <source media="(prefers-color-scheme: dark) and (prefers-reduced-motion: reduce)" srcset="${url(darkStatic ?? lightStatic)}">`);
  if (lightStatic !== undefined) lines.push(`  <source media="(prefers-reduced-motion: reduce)" srcset="${url(lightStatic)}">`);
  lines.push(`  <source media="(prefers-color-scheme: dark)" srcset="${url(dark)}">`);
  lines.push(`  <img alt="${escapeHtml(title)}" src="${url(light)}" width="${width}">`);
  lines.push('</picture>', END_MARKER);
  return lines.join('\n');
}

export function bannerSnippet(title: string, outputDir: string, readme = 'README.md', options?: BannerSnippetOptions): string {
  const light = options?.light ?? 'banner.light.svg';
  const dark = options?.dark ?? 'banner.dark.svg';
  const width = options?.width ?? 960;
  return snippetFrom(title, outputDir, readme, light, dark, width, options?.lightStatic, options?.darkStatic);
}

/** Only replace our unambiguous managed block; preserve all other text. */
export function updateReadme(current: string, snippet: string): string {
  const starts = current.split(START_MARKER).length - 1;
  const ends = current.split(END_MARKER).length - 1;
  if (starts === 0 && ends === 0) {
    const bom = current.startsWith('\uFEFF') ? '\uFEFF' : '';
    const body = bom ? current.slice(1) : current;
    const eol = current.includes('\r\n') ? '\r\n' : '\n';
    return `${bom}${snippet.replace(/\n/gu, eol)}${eol}${eol}${body}`;
  }
  const start = current.indexOf(START_MARKER);
  const end = current.indexOf(END_MARKER);
  if (starts !== 1 || ends !== 1 || end < start) {
    throw new Error('README banner markers are incomplete, duplicated, or reversed. Fix them before generating.');
  }
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  return current.slice(0, start) + snippet.replace(/\n/gu, eol) + current.slice(end + END_MARKER.length);
}
