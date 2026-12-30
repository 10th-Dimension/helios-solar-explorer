import type { Texture } from 'three';
import type { GraphicsQuality } from './graphicsQuality';

/** Keep one shared texture handle for the globe, cutaway and any other samplers. */
export function resizePlanetTexture(
  texture: Texture,
  quality: GraphicsQuality,
  maxTextureSize: number,
) {
  const original = texture.userData.originalImage as HTMLImageElement | undefined;
  if (!original) return;
  const limit = quality === 'ULTRA' ? 5400 : quality === 'HIGH' ? 4096 : 2048;
  const width = Math.min(limit, maxTextureSize, original.width);
  const height = Math.round((width * original.height) / original.width);
  const current = texture.image as HTMLImageElement | HTMLCanvasElement;
  if (current.width === width && current.height === height) return;

  // Always derive a smaller tier from the original, never a previous downsample.
  let image: HTMLImageElement | HTMLCanvasElement = original;
  if (width < original.width) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.drawImage(original, 0, 0, width, height);
    image = canvas;
  }

  // WebGL2 storage has immutable dimensions. A plain needsUpdate would write
  // the new map into a corner of the old allocation, or fail when growing.
  // Release the old GPU storage before the next full upload by every sampler.
  texture.dispose();
  texture.image = image;
  texture.needsUpdate = true;
}
