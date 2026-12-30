/** Navigation/display coordinates, never astronomical measurements.
 * Inner semimajor-axis ratios are linear; outer spacing is still compressed.
 * Existing exaggerated body sizes and illustrative orbital phases are separate. */
export const SOLAR_DISPLAY_SCALE = {
  unitsPerInnerAU: 48,
  linearThroughAU: 1.524,
  outerExponent: 0.6,
} as const;

export function solarRenderOrbit(au: number) {
  if (!Number.isFinite(au) || au <= 0) return 0;
  const { unitsPerInnerAU, linearThroughAU, outerExponent } =
    SOLAR_DISPLAY_SCALE;
  return (
    unitsPerInnerAU *
    (au <= linearThroughAU
      ? au
      : linearThroughAU * Math.pow(au / linearThroughAU, outerExponent))
  );
}

// Bounds the outer orbit's inclination as well as its enlarged planet/label.
export const SOLAR_DISPLAY_EXTENT = solarRenderOrbit(30.069) * 1.01 + 10;

export function solarOverviewFrame(aspect: number) {
  const a = Number.isFinite(aspect) && aspect > 0 ? Math.max(0.2, aspect) : 1;
  const fov = a < 1 ? 60 : 50;
  const safeHalf = Math.min(0.84, 0.88 * a);
  const halfAngle = Math.atan(safeHalf * Math.tan((fov * Math.PI) / 360));
  return { distance: SOLAR_DISPLAY_EXTENT / Math.sin(halfAngle), fov };
}

/** A full Solar overview and every planet's inspection exit stay Solar.
 * Do not reuse the old 175/330 thresholds after expanding the display orbits. */
export function solarNavigationEnvelope(aspect: number) {
  const overview = solarOverviewFrame(aspect);
  const stellarStart = Math.max(
    SOLAR_DISPLAY_EXTENT + 100,
    overview.distance * 1.12,
  );
  const stellarEnd = stellarStart * 1.6;
  return {
    stellarStart,
    stellarEnd,
    stellarClassification: (stellarStart + stellarEnd) / 2,
    neighborhoodDistance: Math.max(1500, stellarEnd * 1.08),
  };
}

/** Blend camera speed across the rendered Solar-to-stellar overlap, not the
 * discrete HUD label. Use the unre-based position so origin shifts do not pulse
 * the speed when the camera and target translate without changing their pose. */
export function neighborhoodDriftSpeed(
  sunDistance: number,
  pivotDistance: number,
  envelope: Pick<ReturnType<typeof solarNavigationEnvelope>, 'stellarStart' | 'stellarEnd'>,
) {
  const solarSpeed = Math.max(0.8, pivotDistance * 0.62);
  const stellarSpeed = Math.min(360, Math.max(85, sunDistance * 0.5));
  const t = Math.min(1, Math.max(0,
    (sunDistance - envelope.stellarStart) /
    (envelope.stellarEnd - envelope.stellarStart),
  ));
  const share = t * t * (3 - 2 * t);
  return solarSpeed + (stellarSpeed - solarSpeed) * share;
}

/** Preserve the pre-expansion illustrative incident exposure of the two
 * standard-material ice giants. Only light attenuation distance is remapped;
 * positions, light directions, terminators and material detail are untouched. */
export function solarLightingDistanceScale(id: string, renderOrbit: number) {
  const legacyOrbit =
    id === 'uranus' ? 69 : id === 'neptune' ? 86 : renderOrbit;
  return renderOrbit > 0 ? legacyOrbit / renderOrbit : 1;
}

export type SolarOverviewLabel = {
  id: string;
  x: number;
  y: number;
  width: number;
  radius: number;
};

/** Labels, not enlarged fake planets, retain a legible screen size in overview.
 * Small deterministic vertical lanes avoid ambiguous overlapping inner names. */
export function solarOverviewLabels(
  candidates: SolarOverviewLabel[],
  width: number,
  height: number,
) {
  const placed: Array<SolarOverviewLabel & { labelX: number; labelY: number }> =
    [];
  const top = Math.min(132, height * 0.22),
    bottom = height - Math.min(102, height * 0.2);
  for (const candidate of candidates) {
    for (let lane = 0; lane < 54; lane++) {
      const verticalLane = lane % 18;
      const sign = verticalLane % 2 === 0 ? -1 : 1;
      const x =
        candidate.x +
        (lane < 18 ? 0 : lane < 36 ? 1 : -1) * (candidate.width + 16);
      const y =
        candidate.y +
        sign * (candidate.radius + 18 + Math.floor(verticalLane / 2) * 24);
      if (
        y - 12 < top ||
        y + 12 > bottom ||
        x - candidate.width / 2 < 8 ||
        x + candidate.width / 2 > width - 8
      )
        continue;
      if (
        placed.some(
          (other) =>
            Math.abs(other.labelX - x) <
              (other.width + candidate.width) / 2 + 8 &&
            Math.abs(other.labelY - y) < 24,
        )
      )
        continue;
      placed.push({ ...candidate, labelX: x, labelY: y });
      break;
    }
  }
  return placed;
}
