// LOD fades only the seeded tail. The first 8,000 stars and atlas budgets stay fixed.
export const GALAXY_STAR_PREFIX = 8000;
export const GALAXY_STAR_FADE_START = 48;
export const GALAXY_STAR_FADE_END = 60;

export function galaxyStarTailOpacity(distance: number) {
  const t = Math.max(
    0,
    Math.min(
      1,
      (distance - GALAXY_STAR_FADE_START) /
        (GALAXY_STAR_FADE_END - GALAXY_STAR_FADE_START),
    ),
  );
  return 1 - t * t * (3 - 2 * t);
}

export function galaxyStarDrawCount(count: number, distance: number) {
  return distance >= GALAXY_STAR_FADE_END
    ? Math.min(count, GALAXY_STAR_PREFIX)
    : count;
}

/** Current framebuffer viewport, not CSS height or a guessed device pixel ratio. */
export function galaxyStarPixelScale(
  viewportHeight: number,
  projectionY: number,
) {
  return viewportHeight * projectionY * 0.5;
}
