import type { GraphicsQuality } from './graphicsQuality';

export type RenderDomain = 'LOCAL' | 'GALACTIC';

/** Explicit local Ultra supersamples at 2x; automatic and Universe budgets stay unchanged. */
export function rendererPixelRatio(
  requested: GraphicsQuality | 'AUTO',
  resolved: GraphicsQuality,
  devicePixelRatio: number,
  domain: RenderDomain,
  maximumPixelRatio: number,
) {
  const previousFloor = resolved === 'ULTRA' ? 1.75 : 1.25;
  const floor = requested === 'ULTRA' && domain === 'LOCAL' ? 2 : previousFloor;
  return Math.min(Math.max(devicePixelRatio || 1, floor), maximumPixelRatio);
}
