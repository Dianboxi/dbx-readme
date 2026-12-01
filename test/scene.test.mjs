import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRegistry, generateBanner } from '../dist/index.js';
import { encodePng } from '../dist/encoders/png.js';
import { decodePng } from '../dist/encoders/png-decode.js';

function makeArt(width = 160, height = 120) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4;
      const radial = Math.max(0, 1 - Math.hypot(x - width * 0.7, y - height * 0.45) / (width * 0.55));
      rgba[o] = Math.round(20 + radial * 180);
      rgba[o + 1] = Math.round(40 + radial * 150);
      rgba[o + 2] = Math.round(80 + radial * 170);
      rgba[o + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbx-scene-'));
  fs.writeFileSync(path.join(root, 'art.png'), Buffer.from(encodePng(makeArt())));
  const light = makeArt();
  for (let offset = 0; offset < light.rgba.length; offset += 4) {
    const ink = light.rgba[offset] < 120 ? 20 : 245;
    light.rgba[offset] = ink;
    light.rgba[offset + 1] = ink;
    light.rgba[offset + 2] = ink;
  }
  fs.writeFileSync(path.join(root, 'art-light.png'), Buffer.from(encodePng(light)));
  return root;
}

const base = (overrides = {}) => ({
  schemaVersion: 1,
  preset: 'scene',
  theme: 'ocean',
  title: 'DeepSeek Harness',
  outputDir: 'assets',
  options: {
    source: 'art.png',
    cell: 8,
    artHeight: 300,
    eyebrow: '>_ DSH',
    subtitle: '为终端而生的智能体框架',
    ...(overrides.options ?? {}),
  },
  ...overrides,
});

test('scene PNG export writes 1440x440 still assets and a static snippet', async () => {
  const root = makeRoot();
  const result = await generateBanner(base(), createRegistry(), 'README.md', root);
  assert.deepEqual(result.files.map((file) => file.path).sort(), ['assets/banner.dark.still.png', 'assets/banner.light.still.png']);
  for (const file of result.files) {
    assert.ok(file.content instanceof Uint8Array);
    assert.equal(Buffer.from(file.content.subarray(0, 8)).toString('hex'), '89504e470d0a1a0a');
    const decoded = decodePng(file.content);
    assert.equal(decoded.width, 1440);
    assert.equal(decoded.height, 440);
  }
  assert.match(result.snippet, /banner\.light\.still\.png/);
});

test('scene SVG export emits a valid svg with dot and text paths', async () => {
  const root = makeRoot();
  const result = await generateBanner(base({ export: { readme: 'svg' } }), createRegistry(), 'README.md', root);
  assert.deepEqual(result.files.map((file) => file.path).sort(), ['assets/banner.dark.svg', 'assets/banner.light.svg']);
  for (const file of result.files) {
    assert.equal(typeof file.content, 'string');
    assert.match(file.content, /^<svg\b/);
    assert.match(file.content, /<circle\b/);
    assert.match(file.content, /<path\b/);
    assert.match(file.content, /aria-label="DeepSeek Harness"/);
    assert.ok(Buffer.byteLength(file.content) < 2_000_000);
  }
});

test('scene output is deterministic across runs', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  const first = await generateBanner(base({ export: { readme: 'svg' } }), registry, 'README.md', root);
  const second = await generateBanner(base({ export: { readme: 'svg' } }), registry, 'README.md', root);
  assert.deepEqual(first.files.map((file) => file.content), second.files.map((file) => file.content));
});

test('scene validates its options and source path', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ options: { cell: 8 } }), registry, 'README.md', root), /options\.source/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.jpg' } }), registry, 'README.md', root), /must point to a \.png/);
  await assert.rejects(generateBanner(base({ options: { source: 'E:/secret.png' } }), registry, 'README.md', root), /relative path/);
  await assert.rejects(generateBanner(base({ options: { source: '../outside.png' } }), registry, 'README.md', root), /relative path/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', cell: 99 } }), registry, 'README.md', root), /options\.cell/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', wat: true } }), registry, 'README.md', root), /Unknown scene option/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', titleColor: 'blue' } }), registry, 'README.md', root), /#rrggbb/);
  await assert.rejects(generateBanner(base({ options: { source: 'missing.png' } }), registry, 'README.md', root), /Cannot read options\.source/);
});

test('scene uses a dedicated light artwork when sourceLight is set', async () => {
  const root = makeRoot();
  const result = await generateBanner(base({ options: { source: 'art.png', sourceLight: 'art-light.png' } }), createRegistry(), 'README.md', root);
  const byName = new Map(result.files.map((file) => [file.path, file.content]));
  const dark = byName.get('assets/banner.dark.still.png');
  const light = byName.get('assets/banner.light.still.png');
  assert.ok(dark instanceof Uint8Array && light instanceof Uint8Array);
  assert.notDeepEqual(Buffer.from(dark), Buffer.from(light));
});

test('scene validates sourceLight and lightArtMode', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', sourceLight: '../outside.png' } }), registry, 'README.md', root), /sourceLight/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', lightArtMode: 'glow' } }), registry, 'README.md', root), /lightArtMode/);
});

test('scene defaultOptions keeps source empty and visual defaults stable', async () => {
  const { scenePreset } = await import('../dist/presets/scene.js');
  const defaults = scenePreset.defaultOptions();
  assert.equal(defaults.source, '');
  assert.equal(defaults.cell, 6);
  assert.equal(defaults.titleSize, 82);
  assert.equal(defaults.background, 'theme');
});
