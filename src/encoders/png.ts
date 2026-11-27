import { deflateSync } from 'node:zlib';
import type { RasterFrame } from './raster.js';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function u32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value >>> 0, false);
  return out;
}

function u16(value: number): Uint8Array {
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, value & 0xffff, false);
  return out;
}

const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(4);
  for (let i = 0; i < 4; i += 1) typeBytes[i] = type.charCodeAt(i) & 0xff;
  const body = concat([typeBytes, data]);
  return concat([u32(data.length), body, u32(crc32(body))]);
}

function ihdr(width: number, height: number): Uint8Array {
  const data = concat([u32(width), u32(height), new Uint8Array([8, 6, 0, 0, 0])]);
  return chunk('IHDR', data);
}

/** Raw scanlines with filter byte 0 per row (RGBA, 8-bit). */
function scanlines(frame: RasterFrame): Uint8Array {
  const stride = frame.width * 4;
  const out = new Uint8Array(frame.height * (stride + 1));
  for (let y = 0; y < frame.height; y += 1) {
    const dst = y * (stride + 1);
    out[dst] = 0;
    out.set(frame.rgba.subarray(y * stride, y * stride + stride), dst + 1);
  }
  return out;
}

function compressed(frame: RasterFrame): Uint8Array {
  return new Uint8Array(deflateSync(Buffer.from(scanlines(frame))));
}

const IEND = chunk('IEND', new Uint8Array(0));

/** Encode one frame as a PNG. */
export function encodePng(frame: RasterFrame): Uint8Array {
  return concat([SIGNATURE, ihdr(frame.width, frame.height), chunk('IDAT', compressed(frame)), IEND]);
}

/**
 * Encode frames as an animated PNG (APNG). Every frame is a full-canvas source image;
 * `loops` of 0 repeats forever. Frame delay is 1 / fps seconds.
 */
export function encodeApng(frames: readonly RasterFrame[], fps: number, loops = 0): Uint8Array {
  const first = frames[0];
  if (!first) throw new Error('APNG needs at least one frame.');
  const safeFps = fps > 0 && Number.isFinite(fps) ? fps : 12;
  const delayNum = Math.max(1, Math.round(1000 / safeFps));
  const delayDen = 1000;
  const parts: Uint8Array[] = [SIGNATURE, ihdr(first.width, first.height), chunk('acTL', concat([u32(frames.length), u32(loops)]))];

  let sequence = 0;
  frames.forEach((frame, index) => {
    if (frame.width !== first.width || frame.height !== first.height) {
      throw new Error('APNG frames must share one size.');
    }
    const fctl = concat([
      u32(sequence),
      u32(frame.width),
      u32(frame.height),
      u32(0),
      u32(0),
      u16(delayNum),
      u16(delayDen),
      new Uint8Array([0, 0]),
    ]);
    sequence += 1;
    parts.push(chunk('fcTL', fctl));
    if (index === 0) {
      parts.push(chunk('IDAT', compressed(frame)));
    } else {
      parts.push(chunk('fdAT', concat([u32(sequence), compressed(frame)])));
      sequence += 1;
    }
  });

  parts.push(IEND);
  return concat(parts);
}
