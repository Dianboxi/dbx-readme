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
      rgba[o + 2] = 128;
      rgba[o + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dbx-halftone-'));
  fs.writeFileSync(path.join(root, 'art.png'), Buffer.from(encodePng(makeGradient(60, 40))));
  return root;
}

const base = (overrides = {}) => ({
  schemaVersion: 1,
  preset: 'halftone',
  theme: 'ocean',
  title: 'HALFTONE',
  outputDir: 'assets',
  options: { source: 'art.png', cell: 5, motion: 'none', ...(overrides.options ?? {}) },
  ...overrides,
});

function apngFrameCount(bytes) {
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if (type === 'acTL') return bytes.readUInt32BE(offset + 8);
    offset += length + 12;
  }
  return 0;
}

test('decodePng round-trips an encoded frame', () => {
  const frame = makeGradient(13, 7);
  const decoded = decodePng(encodePng(frame));
  assert.equal(decoded.width, 13);
  assert.equal(decoded.height, 7);
  assert.deepEqual(Array.from(decoded.rgba.subarray(0, 4)), Array.from(frame.rgba.subarray(0, 4)));
});

test('halftone PNG export writes still assets and a static snippet', async () => {
  const root = makeRoot();
  const result = await generateBanner(base(), createRegistry(), 'README.md', root);
  assert.deepEqual(result.files.map((f) => f.path).sort(), ['assets/banner.dark.still.png', 'assets/banner.light.still.png']);
  for (const file of result.files) {
    assert.ok(file.content instanceof Uint8Array);
    assert.equal(Buffer.from(file.content.subarray(0, 8)).toString('hex'), '89504e470d0a1a0a');
    const decoded = decodePng(file.content);
    assert.equal(decoded.width % 5, 0);
  }
  assert.match(result.snippet, /banner\.light\.still\.png/);
});

test('halftone SVG export emits a valid svg still', async () => {
  const root = makeRoot();
  const result = await generateBanner(base({ export: { readme: 'svg' } }), createRegistry(), 'README.md', root);
  assert.deepEqual(result.files.map((f) => f.path).sort(), ['assets/banner.dark.svg', 'assets/banner.light.svg']);
  for (const file of result.files) {
    assert.equal(typeof file.content, 'string');
    assert.match(file.content, /^<svg\b/);
    assert.match(file.content, /<circle\b/);
    assert.ok(Buffer.byteLength(file.content) < 2_000_000);
  }
});

test('halftone APNG motion export has multiple frames plus a still fallback', async () => {
  const root = makeRoot();
  const result = await generateBanner(
    base({ options: { source: 'art.png', cell: 5, motion: 'sweep', motionAmplitude: 0.4, motionSpeed: 2 }, export: { readme: 'apng', still: 'png', motion: { fps: 10, duration: 1 } } }),
    createRegistry(),
    'README.md',
    root,
  );
  const paths = result.files.map((f) => f.path).sort();
  assert.deepEqual(paths, ['assets/banner.dark.motion.apng', 'assets/banner.dark.still.png', 'assets/banner.light.motion.apng', 'assets/banner.light.still.png']);
  const motion = result.files.find((f) => f.path === 'assets/banner.light.motion.apng');
  assert.ok(motion.content instanceof Uint8Array);
  assert.equal(Buffer.from(motion.content.subarray(0, 8)).toString('hex'), '89504e470d0a1a0a');
  assert.ok(apngFrameCount(Buffer.from(motion.content)) > 1);
  assert.match(result.snippet, /prefers-reduced-motion/);
});

test('halftone validates its options and source path', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ options: { cell: 5 } }), registry, 'README.md', root), /options\.source/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.jpg' } }), registry, 'README.md', root), /must be a \.png/);
  await assert.rejects(generateBanner(base({ options: { source: 'E:/secret.png' } }), registry, 'README.md', root), /relative to the repository/);
  await assert.rejects(generateBanner(base({ options: { source: '../outside.png' } }), registry, 'README.md', root), /stay inside the repository/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', cell: 99 } }), registry, 'README.md', root), /options\.cell/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', wat: true } }), registry, 'README.md', root), /Unknown halftone option/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', motion: 'spin' } }), registry, 'README.md', root), /options\.motion/);
});

test('halftone rejects unsupported export formats and missing source files', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ export: { readme: 'webm' } }), registry, 'README.md', root), /does not support export/);
  await assert.rejects(generateBanner(base({ options: { source: 'missing.png' } }), registry, 'README.md', root), /Cannot read options\.source/);
});

test('halftone output is deterministic across runs', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  const a = await generateBanner(base(), registry, 'README.md', root);
  const b = await generateBanner(base(), registry, 'README.md', root);
  assert.deepEqual(a.files.map((f) => Buffer.from(f.content)), b.files.map((f) => Buffer.from(f.content)));
});

test('halftone contrast and threshold reshape the dots', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  const count = (text) => (text.match(/<circle\b/g) ?? []).length;
  const lightSvg = (result) => result.files.find((f) => f.path.endsWith('light.svg')).content;

  const baseResult = await generateBanner(base({ export: { readme: 'svg' } }), registry, 'README.md', root);
  const contrastResult = await generateBanner(
    base({ export: { readme: 'svg' }, options: { source: 'art.png', cell: 5, motion: 'none', contrast: 3 } }),
    registry,
    'README.md',
    root,
  );
  assert.notEqual(lightSvg(baseResult), lightSvg(contrastResult));

  const thresholdResult = await generateBanner(
    base({ export: { readme: 'svg' }, options: { source: 'art.png', cell: 5, motion: 'none', threshold: 0.5 } }),
    registry,
    'README.md',
    root,
  );
  assert.ok(count(lightSvg(thresholdResult)) > 0);
  assert.ok(count(lightSvg(thresholdResult)) < count(lightSvg(baseResult)));
});

test('halftone validates contrast and threshold ranges', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', contrast: 10 } }), registry, 'README.md', root), /options\.contrast/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', threshold: 2 } }), registry, 'README.md', root), /options\.threshold/);
});

test('halftone defaultOptions carries contrast 1', () => {
  const preset = createRegistry().list().find((entry) => entry.id === 'halftone');
  assert.equal(preset.defaultOptions().contrast, 1);
});

test('halftone brightness lightens and posterize quantizes the dots', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  const svgOf = async (options) => {
    const result = await generateBanner(base({ export: { readme: 'svg' }, options: { source: 'art.png', cell: 5, motion: 'none', ...options } }), registry, 'README.md', root);
    return result.files.find((f) => f.path.endsWith('light.svg')).content;
  };
  const baseText = await svgOf({});
  const count = (text) => (text.match(/<circle\b/g) ?? []).length;
  const radii = (text) => new Set([...text.matchAll(/<circle[^>]*r="([0-9.]+)"/g)].map((m) => m[1]));

  const brighter = await svgOf({ brightness: 0.3 });
  assert.notEqual(baseText, brighter);
  assert.ok(count(brighter) < count(baseText));

  const posterized = await svgOf({ posterize: 3 });
  assert.notEqual(baseText, posterized);
  assert.ok(radii(posterized).size <= 3);
});

test('halftone saturation 0 renders grey dots', async () => {
  const root = makeRoot();
  const result = await generateBanner(base({ export: { readme: 'svg' }, options: { source: 'art.png', cell: 5, motion: 'none', saturation: 0 } }), createRegistry(), 'README.md', root);
  const text = result.files.find((f) => f.path.endsWith('light.svg')).content;
  const fills = [...text.matchAll(/<circle[^>]*fill="#([0-9a-f]{6})"/g)].map((m) => m[1]);
  assert.ok(fills.length > 0);
  for (const hex of fills) {
    assert.equal(hex.slice(0, 2), hex.slice(2, 4));
    assert.equal(hex.slice(2, 4), hex.slice(4, 6));
  }
});

test('halftone validates brightness/saturation/posterize ranges', async () => {
  const root = makeRoot();
  const registry = createRegistry();
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', brightness: 1 } }), registry, 'README.md', root), /options\.brightness/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', saturation: -1 } }), registry, 'README.md', root), /options\.saturation/);
  await assert.rejects(generateBanner(base({ options: { source: 'art.png', posterize: 9 } }), registry, 'README.md', root), /options\.posterize/);
});
