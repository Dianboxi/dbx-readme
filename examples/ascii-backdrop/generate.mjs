import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import earthrise, { meta } from 'ascii.rest/pieces/earthrise';

const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const cell = 6.4;
const rows = 55;
const width = meta.cols * cell;
const height = rows * cell;
const top = 4;
const colors = new Uint8Array(meta.cols * meta.rows);
const frame = earthrise()(24, { color: colors }).split('\n');
const palette = meta.palette.map((hex) => hex.slice(1).match(/../g).map((byte) => parseInt(byte, 16)));
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (min, max, x) => {
  const t = Math.max(0, Math.min(1, (x - min) / (max - min)));
  return t * t * (3 - 2 * t);
};
function grain(x, y) {
  const bits = Math.imul(x + 157, 0x45d9f3b) ^ Math.imul(y + 37, 0x27d4eb2d);
  return ((Math.imul(bits ^ (bits >>> 16), 0x45d9f3b) >>> 0) / 2 ** 32);
}
const glyphs = ['.', ':', '+', '*', '=', '%', '#', '@'];
const themes = {
  dark: { paper: '#0a161b', ink: '#e4f5ee', sub: '#a7c0bb', accent: '#78d8b4', edge: '#254642', earth: [148, 240, 217], moon: [102, 162, 147] },
  light: { paper: '#eff5eb', ink: '#142c29', sub: '#425e57', accent: '#21624e', edge: '#bad1c2', earth: [17, 100, 84], moon: [63, 106, 95] },
};

function backdrop(theme, variant) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < meta.cols; x++) {
      const char = frame[y + top][x];
      const index = colors[(y + top) * meta.cols + x];
      const earth = index >= 17;
      const reveal = smooth(30, 127, x); // continuous fade through the copy and into the art
      const chance = grain(x, y);
      const [r, g, b] = palette[index];
      const tone = (0.23 * r + 0.61 * g + 0.16 * b) / 255;
      const density = char === '●' ? 2 : char === '•' ? 1 : 0;
      // Sparse sky grain fills the negative space without replacing the scene's real stars.
      const dust = char === ' ';
      if (dust ? chance > mix(0.018, 0.095, reveal) : chance > mix(0.12, 1, reveal)) continue;
      const strength = dust ? mix(0.08, 0.28, reveal) : mix(0.09, 1, reveal) * mix(0.26, 1, tone ** 0.64) * (earth ? 1 : 0.77);
      const level = dust ? 0 : Math.min(glyphs.length - 1, density + Math.floor(tone * (earth ? 5 : 4)));
      const glyph = glyphs[Math.round(level * mix(0.45, 1, reveal))];
      // Keep the blue/green hue variation of the official planet in a coordinated palette.
      const tint = earth && b > g * 1.15 ? (variant === 'dark' ? [132, 189, 253] : [38, 89, 149]) : earth ? theme.earth : theme.moon;
      const fill = `#${tint.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      cells.push(`<text x="${((x + 0.5) * cell).toFixed(1)}" y="${((y + 0.79) * cell).toFixed(1)}" fill="${fill}" opacity="${strength.toFixed(2)}">${glyph}</text>`);
    }
  }
  return cells.join('\n');
}

function banner(theme, variant) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title description">
  <title id="title">dbx-readme</title>
  <desc id="description">Reusable banners for every repository. Sparse ASCII characters fade into a moonlit horizon and the Earth on the right.</desc>
  <defs><clipPath id="frame"><rect width="${width}" height="${height}" rx="16"/></clipPath></defs>
  <g clip-path="url(#frame)">
    <rect width="${width}" height="${height}" fill="${theme.paper}"/>
    <g data-layer="ascii-backdrop" aria-hidden="true" text-anchor="middle" font-family="Consolas, Menlo, monospace" font-size="9.6">${backdrop(theme, variant)}</g>
  </g>
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="15.5" fill="none" stroke="${theme.edge}"/>
  <g font-family="'Cascadia Mono', Consolas, Menlo, monospace" aria-hidden="true">
    <text x="76" y="107" font-size="16" font-weight="600" letter-spacing="2.3" fill="${theme.accent}">${escape('>_  README TOOLKIT')}</text>
    <text x="72" y="184" font-size="71" font-weight="700" letter-spacing="-3.4" fill="${theme.ink}">dbx-readme</text>
    <text x="76" y="225" font-size="20" fill="${theme.sub}">Reusable banners for every repository</text>
  </g>
</svg>\n`;
}

for (const [variant, theme] of Object.entries(themes)) {
  const url = new URL(`./earthrise.${variant}.svg`, import.meta.url);
  const content = banner(theme, variant);
  if (check) assert.equal((await readFile(url, 'utf8')).replaceAll('\r\n', '\n'), content, `${variant} SVG drift`);
  else await writeFile(url, content);
}
