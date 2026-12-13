import {
  galaxyCatalog,
  atlasPosition,
  ATLAS_DISPLAY_SPACING,
} from './galaxies.ts';
/** The overview fits the admitted catalog, including narrow portraits. All lengths are display units. */
export const ATLAS_EXTENT =
  Math.max(
    ...galaxyCatalog
      .filter((g) => g.kind === 'galaxy')
      .map((g) => Math.hypot(...atlasPosition(g))),
  ) + 8;
export function atlasFrameDistance(aspect: number, verticalFov = 42) {
  const halfVertical = (verticalFov * Math.PI) / 360;
  const halfHorizontal = Math.atan(
    Math.tan(halfVertical) * Math.max(0.1, aspect),
  );
  return (
    (ATLAS_EXTENT / Math.sin(Math.min(halfVertical, halfHorizontal))) * 1.35
  );
}

/** Default browsing retains the pre-expansion camera stand-off: automatically
 * fitting the enlarged extent would visually cancel the extra separation.
 * Not every destination must be onscreen; wheel-out can still fit the atlas. */
export function atlasBrowseDistance(aspect: number, verticalFov = 42) {
  const unexpandedExtent = (ATLAS_EXTENT - 8) / ATLAS_DISPLAY_SPACING + 8;
  return (
    (atlasFrameDistance(aspect, verticalFov) * unexpandedExtent) / ATLAS_EXTENT
  );
}
