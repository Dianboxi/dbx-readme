import gifenc from 'gifenc';
import type { RasterFrame } from './raster.js';

const { GIFEncoder, applyPalette, quantize } = gifenc;

/**
 * Encode frames as an animated GIF. Colours are quantised per frame (local colour table),
 * the animation loops forever, and frames advance at `fps`.
 */
export function encodeGif(frames: readonly RasterFrame[], fps: number): Uint8Array {
  const first = frames[0];
  if (!first) throw new Error('GIF needs at least one frame.');
  const safeFps = fps > 0 && Number.isFinite(fps) ? fps : 12;
  const delay = Math.max(20, Math.round(1000 / safeFps / 10) * 10);

  const encoder = GIFEncoder();
  frames.forEach((frame, index) => {
    if (frame.width !== first.width || frame.height !== first.height) {
      throw new Error('GIF frames must share one size.');
    }
    const palette = quantize(frame.rgba, 256, { format: 'rgb444' });
    const indexed = applyPalette(frame.rgba, palette, 'rgb444');
    encoder.writeFrame(indexed, frame.width, frame.height, {
      palette,
      delay,
      dispose: 1,
      ...(index === 0 ? { repeat: 0 } : {}),
    });
  });
  encoder.finish();
  return encoder.bytes();
}
