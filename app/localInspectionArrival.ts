/** Arrival-only display fitting. No catalog geometry, orbit or release limits change.
 * Reserve the centered body's lower half above the existing information dock.
 * A modest luminous-limb allowance is not a promise to fit the entire faint halo. */
export function localInspectionDockTop(
  viewportWidth: number,
  viewportHeight: number,
  dock?: { left: number; right: number; top: number },
) {
  if (!dock) return undefined;
  // The arrival envelope is at most .56 of viewport height in diameter.
  // Add the same 16px clearance used by vertical fitting. Side cards that
  // cannot touch this envelope must not shrink an otherwise centered body.
  if (![viewportWidth, viewportHeight, dock.left, dock.right, dock.top].every(Number.isFinite)
      || viewportWidth <= 0 || viewportHeight <= 0) return dock.top;
  const halfWidth = Math.min(.28 * viewportHeight, .43 * viewportWidth) + 16;
  const center = viewportWidth * .5;
  return dock.right >= center - halfWidth && dock.left <= center + halfWidth
    ? dock.top : undefined;
}

export function localInspectionArrival(
  radius: number,
  kind: string,
  aspect: number,
  viewportHeight: number,
  dockTop?: number,
) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 1;
  const a = Number.isFinite(aspect) && aspect > 0 ? Math.max(0.05, aspect) : 1;
  const h =
    Number.isFinite(viewportHeight) && viewportHeight > 0
      ? viewportHeight
      : 855;
  const top = Number.isFinite(dockTop)
    ? Math.min(h, Math.max(0, dockTop!))
    : h * 0.78;
  const available = Math.min(0.56, (2 * (top - h * 0.5 - 16)) / h);
  const safeHalf = Math.min(Math.max(0.12, available), 0.86 * a);
  const envelope =
    kind === 'EXOPLANET'
      ? 1.04
      : kind === 'BROWN_DWARF'
        ? 1.25
        : kind === 'WHITE_DWARF'
          ? 1.15
          : 1.32;
  const extent = r * envelope;
  const preferred = Math.max(5, r * 7.5);
  const slope =
    extent /
    Math.sqrt(Math.max(0.000001, preferred * preferred - extent * extent));
  const fov = Math.min(
    60,
    Math.max(32, (2 * Math.atan(slope / safeHalf) * 180) / Math.PI),
  );
  const required =
    extent / Math.sin(Math.atan(safeHalf * Math.tan((fov * Math.PI) / 360)));
  const distance = Math.min(required, Math.max(36, r * 12) * 0.9);
  return {
    distance,
    fov,
    extent,
    fits: required <= distance + 1e-9 && available >= 0.12,
  };
}
