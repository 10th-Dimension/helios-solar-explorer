import { Vector3, type PerspectiveCamera } from 'three';

export type LocalOrbitCandidate = {
  id: string;
  center: Vector3;
  visible: boolean;
  /** Recently released hosts cannot become sticky at an old system's full distance. */
  maxDistance?: number;
};

type LocalOrbitChoices = {
  focused?: LocalOrbitCandidate;
  arrived?: LocalOrbitCandidate;
  released?: LocalOrbitCandidate;
  catalog: Iterable<LocalOrbitCandidate>;
};

const minRadius = 1e-5;
const localManualOrbitLimit = 18_000;
const forwardAim = Math.cos(Math.PI / 36);
const finite = (point: Vector3) =>
  Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);

/** Destination inspection belongs to Local even though PLANETARY also describes Solar. */
export function usesLocalStellarCamera(
  scale: 'PLANETARY' | 'SYSTEM' | 'LOCAL_STELLAR' | 'STELLAR_SYSTEM',
  hasArrivedHost: boolean,
  hasFocusedDestination: boolean,
) {
  return scale === 'LOCAL_STELLAR' || scale === 'STELLAR_SYSTEM' ||
    hasArrivedHost || hasFocusedDestination;
}

/** Resolve an explicit Orbit press, not a navigation command or new destination.
 *
 * Actual focus owns its anchor. Without focus, choose a visible catalog star only
 * when it is near the current optical direction and plausible working distance.
 * An unvisited/stale choice in the Catalog never becomes a surprise re-center.
 * Inputs are already in the renderer's rebased coordinates. Do not mutate them.
 */
export function resolveLocalStellarOrbitAnchor(
  camera: PerspectiveCamera,
  previousPivot: Vector3,
  options: LocalOrbitChoices,
): Vector3 | null {
  const eye = camera.position;
  if (!finite(eye)) return null;

  function inRange(candidate: LocalOrbitCandidate | undefined, limit: number) {
    if (!candidate?.visible || !finite(candidate.center)) return false;
    const distance = eye.distanceTo(candidate.center);
    const maxDistance = candidate.maxDistance === undefined
      ? limit : Math.min(candidate.maxDistance, limit);
    return Number.isFinite(distance) && distance > minRadius && distance <= maxDistance;
  }
  // A purposefully inspected body/host remains the anchor even after looking away.
  for (const candidate of [options.focused, options.arrived, options.released]) {
    if (candidate && inRange(candidate, localManualOrbitLimit))
      return candidate.center.clone();
  }

  const forward = camera.getWorldDirection(new Vector3());
  const pivotRadius = finite(previousPivot) ? eye.distanceTo(previousPivot) : NaN;
  if (!finite(forward) || forward.lengthSq() < 0.5)
    return Number.isFinite(pivotRadius) && pivotRadius > minRadius
      ? previousPivot.clone() : null;
  const aimLimit = Math.min(
    localManualOrbitLimit,
    Math.max(520, Number.isFinite(pivotRadius) ? pivotRadius * 2.5 : 0),
  );

  let nearest: { candidate: LocalOrbitCandidate; cosine: number; distance: number } | undefined;
  for (const candidate of options.catalog) {
    if (!inRange(candidate, aimLimit)) continue;
    const direction = candidate.center.clone().sub(eye);
    const distance = direction.length();
    const cosine = direction.dot(forward) / distance;
    if (cosine < forwardAim) continue;
    const screen = candidate.center.clone().project(camera);
    if (!finite(screen) || Math.abs(screen.x) > 1 ||
        Math.abs(screen.y) > 1 || Math.abs(screen.z) > 1) continue;
    const tie = nearest && Math.abs(cosine - nearest.cosine) <= 1e-10;
    if (!nearest || (!tie && cosine > nearest.cosine) ||
        (tie && (distance < nearest.distance - 1e-8 ||
          (Math.abs(distance - nearest.distance) <= 1e-8 &&
            candidate.id < nearest.candidate.id))))
      nearest = { candidate, cosine, distance };
  }
  if (nearest) return nearest.candidate.center.clone();
  return Number.isFinite(pivotRadius) && pivotRadius > minRadius
    ? previousPivot.clone()
    : eye.clone().addScaledVector(forward, 24);
}
