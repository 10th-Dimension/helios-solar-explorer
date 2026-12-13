/** Navigation thresholds in the existing compressed Solar System render frame.
 * These are usability distances, not measured astronomical distances. */
export function solarInspectionNavigation(radius: number, distance: number) {
  const exitDistance = Math.max(48, radius * 15);
  const fadeStart = Math.max(20, radius * 8);
  const t = Math.max(
    0,
    Math.min(1, (distance - fadeStart) / (exitDistance - fadeStart)),
  );
  return {
    exitDistance,
    blend: 1 - t * t * (3 - 2 * t),
    released: distance >= exitDistance,
  };
}

/** Arrival-only display framing. A sphere bounds every orientation of the rings;
 * no physical size, navigation threshold or manual zoom limit is changed.
 * At extreme viewports fitting can conflict with staying inside inspection:
 * `fits` reports that honestly rather than silently releasing the destination. */
export function solarInspectionArrival(
  id: string,
  radius: number,
  aspect: number,
  verticalFov = 34,
) {
  const r = Number.isFinite(radius) && radius > 0 ? radius : 1;
  const a = Number.isFinite(aspect) && aspect > 0 ? Math.max(0.05, aspect) : 1;
  const extent =
    r *
    (id === 'saturn'
      ? 2.335
      : id === 'uranus'
        ? 1.98
        : id === 'sun'
          ? 1.24
          : 1.04);
  const safeHalf = Math.min(0.6, 0.9 * a);
  const base = Number.isFinite(verticalFov)
    ? Math.min(60, Math.max(20, verticalFov))
    : 34;
  const fadeStart = Math.max(20, r * 8);
  const exitDistance = Math.max(48, r * 15);
  const preferredDistance = fadeStart * 0.94;
  // tan(asin(extent/distance)) is the projected sphere radius in camera units.
  const preferredSlope =
    extent /
    Math.sqrt(
      Math.max(
        0.000001,
        preferredDistance * preferredDistance - extent * extent,
      ),
    );
  const fov = Math.min(
    60,
    Math.max(base, (2 * Math.atan(preferredSlope / safeHalf) * 180) / Math.PI),
  );
  const halfAngle = Math.atan(safeHalf * Math.tan((fov * Math.PI) / 360));
  const requiredDistance = extent / Math.sin(halfAngle);
  const distance = Math.min(requiredDistance, exitDistance * 0.94);
  return { distance, fov, extent, fits: requiredDistance <= distance + 1e-9 };
}
