import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRegistry, generateBanner } from '../dist/index.js';
import { encodePng } from '../dist/encoders/png.js';
import { decodePng } from '../dist/encoders/png-decode.js';

function makeGradient(width, height) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4;
      rgba[o] = Math.round((x / width) * 255);
      rgba[o + 1] = Math.round((y / height) * 255);
      rgba[o + 2] = 96;
      rgba[o + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbx-web-'));
  fs.writeFileSync(path.join(root, 'art.png'), Buffer.from(encodePng(makeGradient(80, 50))));
  return root;
}

const base = (overrides = {}) => ({
  schemaVersion: 1,
  preset: 'halftone',
  theme: 'ocean',
  title: 'WEB',
  outputDir: 'assets',
  options: { source: 'art.png', cell: 5, motion: 'breathe' },
  export: { readme: 'png', still: 'png', web: true },
  ...overrides,
});

function contentOf(result, suffix) {
  const file = result.files.find((entry) => entry.path.endsWith(suffix));
  assert.ok(file, `missing ${suffix}`);
  return file.content;
}

test('web export produces two atlases, a player, and an embed page', async () => {
  const result = await generateBanner(base(), createRegistry(), 'README.md', makeRoot());
  assert.deepEqual(result.files.map((file) => file.path).sort(), [
    'assets/banner.dark.atlas.png',
    'assets/banner.dark.still.png',
    'assets/banner.embed.html',
    'assets/banner.light.atlas.png',
    'assets/banner.light.still.png',
    'assets/banner.player.js',
  ]);

  const match = /data-frames="(\d+)" data-cols="(\d+)" data-rows="(\d+)"/u.exec(result.webSnippet ?? '');
  assert.ok(match, 'web snippet carries atlas dimensions');
  const [, frames, cols, rows] = match.map(Number);

  for (const suffix of ['banner.light.atlas.png', 'banner.dark.atlas.png']) {
    const decoded = decodePng(contentOf(result, suffix));
    assert.equal(decoded.width, cols * frames);
    assert.equal(decoded.height, rows);
    assert.equal(decoded.rgba.length, cols * frames * rows * 4);
  }

  assert.match(result.webSnippet, /data-dbx-banner/u);
  assert.match(result.webSnippet, /banner\.player\.js/u);
  assert.match(result.webSnippet, /banner\.light\.atlas\.png/u);
  assert.match(result.webSnippet, /banner\.dark\.still\.png/u);

  const player = contentOf(result, 'banner.player.js');
  assert.equal(typeof player, 'string');
  assert.match(player, /prefers-reduced-motion/u);
  assert.match(player, /IntersectionObserver/u);
  assert.match(player, /devicePixelRatio/u);

  const embed = contentOf(result, 'banner.embed.html');
  assert.match(embed, /data-dbx-banner/u);
  assert.match(embed, /banner\.player\.js/u);
  assert.match(embed, /banner\.light\.atlas\.png/u);
});

test('web runtime also works with an SVG README still', async () => {
  const result = await generateBanner(base({ export: { readme: 'svg', still: 'png', web: true } }), createRegistry(), 'README.md', makeRoot());
  const paths = result.files.map((file) => file.path);
  assert.ok(paths.includes('assets/banner.light.svg'));
  assert.ok(paths.includes('assets/banner.dark.svg'));
  assert.ok(paths.includes('assets/banner.light.still.png'));
  assert.ok(paths.includes('assets/banner.light.atlas.png'));
  assert.ok(paths.includes('assets/banner.player.js'));
  assert.match(result.snippet, /banner\.light\.svg/u);
});

test('web export rejects unsupported runtime formats', async () => {
  await assert.rejects(
    () => generateBanner(base({ export: { readme: 'png', still: 'gif', web: true } }), createRegistry(), 'README.md', makeRoot()),
    /still format/u,
  );
});
