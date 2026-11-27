import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, generateBanner } from '../dist/index.js';
import { rasterizeGrid } from '../dist/encoders/raster.js';

const config = (overrides = {}) => ({
  schemaVersion: 1,
  preset: 'ascii',
  theme: 'ocean',
  title: 'MOTION',
  outputDir: 'assets',
  options: { effect: 'glint' },
  ...overrides,
});

const bytesOf = (file) => (Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content));
const findFile = (files, suffix) => files.find((file) => file.path.endsWith(suffix));
const countGifFrames = (buf) => {
  let count = 0;
  for (let i = 0; i + 2 < buf.length; i += 1) {
    if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 0x04) count += 1;
  }
  return count;
};

test('ascii exports a GIF with a static fallback and an accessible snippet', async () => {
  const result = await generateBanner(config({ export: { readme: 'gif', still: 'png' } }), createRegistry());
  const gifs = result.files.filter((file) => file.path.endsWith('.motion.gif'));
  assert.equal(gifs.length, 2, 'light and dark GIFs');
  for (const gif of gifs) {
    const buf = bytesOf(gif);
    assert.equal(buf.subarray(0, 6).toString('latin1'), 'GIF89a');
    assert.ok(buf.length > 1000);
    assert.ok(countGifFrames(buf) >= 2, 'GIF has several frames');
  }
  const still = findFile(result.files, '.still.png');
  assert.ok(still, 'a reduced-motion still fallback exists');
  assert.equal(bytesOf(still).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.match(result.snippet, /prefers-reduced-motion/);
  assert.match(result.snippet, /banner\.light\.motion\.gif/);
  assert.match(result.snippet, /banner\.dark\.motion\.gif/);
  assert.match(result.snippet, /width="960"/);
});

test('ascii exports an APNG whose acTL reports several frames', async () => {
  const result = await generateBanner(config({ export: { readme: 'apng', still: 'png' } }), createRegistry());
  const apng = findFile(result.files, '.motion.apng');
  assert.ok(apng, 'an APNG motion asset exists');
  const buf = bytesOf(apng);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const at = buf.indexOf(Buffer.from('acTL', 'latin1'));
  assert.ok(at > 0, 'acTL chunk present');
  assert.ok(buf.readUInt32BE(at + 4) >= 2, 'APNG has several frames');
});

test('ascii png export writes only still images', async () => {
  const result = await generateBanner(config({ export: { readme: 'png' } }), createRegistry());
  assert.equal(result.files.length, 2);
  for (const file of result.files) {
    assert.ok(file.path.endsWith('.still.png'));
    assert.equal(bytesOf(file).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  }
});

test('ascii rejects an export format it cannot produce', async () => {
  await assert.rejects(
    () => generateBanner(config({ export: { readme: 'mp4' } }), createRegistry()),
    /does not support export "mp4"/,
  );
});

test('a Latin tagline makes the raster taller, non-Latin taglines are skipped', async () => {
  const widthOf = (result) => Buffer.from(result.files[0].content).readUInt32BE(16);
  const heightOf = (result) => Buffer.from(result.files[0].content).readUInt32BE(20);
  const without = await generateBanner(config({ export: { readme: 'png' } }), createRegistry());
  const latin = await generateBanner(config({ tagline: 'reusable banners for every repository', export: { readme: 'png' } }), createRegistry());
  assert.ok(heightOf(latin) > heightOf(without), 'tagline adds rows below the banner');
  assert.ok(widthOf(latin) <= widthOf(without) * 1.3, 'tagline is scaled to roughly fit the banner width');
  const cjk = await generateBanner(config({ tagline: '支持中文副标题', export: { readme: 'png' } }), createRegistry());
  assert.equal(heightOf(cjk), heightOf(without), 'unrenderable tagline falls back to the plain banner');
});

test('procedural shading changes the raster frame over time', () => {  const text = '██\n██';
  const color = Uint8Array.from([0, 0, 0, 0]);
  const grid = { cell: 8, background: [0, 0, 0], foreground: [255, 255, 255], palette: [[255, 255, 255]] };
  const bright = rasterizeGrid(text, color, { ...grid, shade: () => 1 });
  const dim = rasterizeGrid(text, color, { ...grid, shade: () => 0.4 });
  assert.equal(bright.width, 16);
  assert.notDeepEqual(Array.from(bright.rgba), Array.from(dim.rgba));
});
