import { inflateSync } from 'node:zlib';

/** A decoded raster image, 8 bits per channel, non-premultiplied RGBA. */
export interface DecodedImage {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/**
 * Decode a PNG buffer into RGBA. Supports 8-bit non-interlaced PNGs of colour
 * types 0 (grey), 2 (RGB), 3 (palette), 4 (grey+alpha) and 6 (RGBA). Other
 * depths and interlacing throw a clear error; the caller decides how to fall
 * back. This keeps the toolchain free of native image dependencies.
 */
export function decodePng(input: Uint8Array | Buffer): DecodedImage {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error('Not a PNG file (bad signature).');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  let palette: Buffer | null = null;
  let transparency: Buffer | null = null;
  const idat: Buffer[] = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('latin1', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) throw new Error('Truncated PNG chunk.');
    const data = buf.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8]!;
      colorType = buf[dataStart + 9]!;
      interlace = buf[dataStart + 12]!;
    } else if (type === 'PLTE') {
      palette = Buffer.from(data);
    } else if (type === 'tRNS') {
      transparency = Buffer.from(data);
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0) throw new Error('PNG has no valid IHDR dimensions.');
  if (bitDepth !== 8) throw new Error(`Unsupported PNG bit depth ${bitDepth}; only 8-bit PNGs are supported.`);
  if (interlace !== 0) throw new Error('Interlaced PNGs are not supported; re-save the image without interlacing.');

  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : -1;
  if (channels < 0) throw new Error(`Unsupported PNG colour type ${colorType}.`);
  if (colorType === 3 && palette === null) throw new Error('Palette PNG is missing its PLTE chunk.');

  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  const expected = (stride + 1) * height;
  if (raw.length < expected) throw new Error('PNG IDAT data is truncated.');

  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos]!;
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? cur[x - channels]! : 0;
      const up = prev[x]!;
      const upLeft = x >= channels ? prev[x - channels]! : 0;
      let value = row[x]!;
      switch (filter) {
        case 0: break;
        case 1: value = (value + left) & 0xff; break;
        case 2: value = (value + up) & 0xff; break;
        case 3: value = (value + ((left + up) >> 1)) & 0xff; break;
        case 4: value = (value + paeth(left, up, upLeft)) & 0xff; break;
        default: throw new Error(`Unsupported PNG filter type ${filter}.`);
      }
      cur[x] = value;
    }
    cur.copy(pixels, y * stride);
    prev = cur;
  }

  const rgba = new Uint8Array(width * height * 4);
  const count = width * height;
  for (let i = 0; i < count; i += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 255;
    if (colorType === 0) {
      r = g = b = pixels[i]!;
    } else if (colorType === 4) {
      r = g = b = pixels[i * 2]!;
      a = pixels[i * 2 + 1]!;
    } else if (colorType === 2) {
      r = pixels[i * 3]!;
      g = pixels[i * 3 + 1]!;
      b = pixels[i * 3 + 2]!;
    } else if (colorType === 6) {
      r = pixels[i * 4]!;
      g = pixels[i * 4 + 1]!;
      b = pixels[i * 4 + 2]!;
      a = pixels[i * 4 + 3]!;
    } else {
      const index = pixels[i]!;
      const at = index * 3;
      r = palette![at] ?? 0;
      g = palette![at + 1] ?? 0;
      b = palette![at + 2] ?? 0;
      if (transparency !== null && index < transparency.length) a = transparency[index]!;
    }
    const o = i * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = a;
  }

  return { width, height, rgba };
}
