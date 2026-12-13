import * as THREE from 'three';

/** Focus ownership changes only on deliberate outward navigation, never because a
 * scripted arrival, body animation or resize happened to cross the boundary.
 * Released focus returns only after a separate deliberate inward approach. */
export function inspectionReleaseRequested(
  distance: number,
  exitDistance: number,
  outwardIntent: number,
  scripted: boolean,
) {
  return (
    !scripted &&
    outwardIntent > 0 &&
    Number.isFinite(distance) &&
    distance >= exitDistance
  );
}

type InspectionControls = {
  freeLook: boolean;
  enablePan: boolean;
  zoomToCursor: boolean;
  minDistance: number;
  maxDistance: number;
  getDistance(): number;
  clearMotion(): void;
};

/** Never move the camera or pivot during release. The next dolly translates
 * both endpoints in opted-in free-drift controls. Discard residual orbit/pan
 * damping so the handoff itself cannot turn the view or retrigger inspection. */
export function releaseInspectionControls(controls: InspectionControls) {
  controls.clearMotion();
  controls.freeLook = true;
  controls.enablePan = true;
  controls.zoomToCursor = false;
  controls.minDistance = Math.min(5, controls.getDistance());
  controls.maxDistance = 18000;
}

export type ReleasedInspection = {
  id: string;
  domain: 'solar' | 'exoplanet' | 'system-object';
  anchorId?: string;
};

/** Hysteresis stays outside the current arrival envelope, even on narrow views. */
export function inspectionReentryDistance(
  exitDistance: number,
  arrivalDistance: number,
) {
  return Math.min(
    exitDistance * 0.99,
    Math.max(exitDistance * 0.85, arrivalDistance * 1.05),
  );
}

/** Only a remembered body, forward of the camera and close to its sightline,
 * can recapture. Angular input, stale intent and mere LOD reveal are insufficient. */
export function inspectionReentryRequested(
  position: THREE.Vector3,
  previous: THREE.Vector3,
  forward: THREE.Vector3,
  center: THREE.Vector3,
  radius: number,
  extent: number,
  entryDistance: number,
  inwardIntent: boolean,
) {
  const offset = center.clone().sub(position);
  const distance = offset.length();
  const ahead = offset.dot(forward);
  const miss = Math.sqrt(Math.max(0, distance * distance - ahead * ahead));
  return (
    inwardIntent &&
    Number.isFinite(distance) &&
    distance > radius * 1.005 &&
    distance <= entryDistance + 1e-7 &&
    ahead > 0 &&
    ahead / distance >= Math.cos(Math.PI / 15) &&
    miss <= Math.max(extent * 1.5, entryDistance * 0.14) &&
    previous.distanceTo(center) - distance > Math.max(1e-6, distance * 1e-7)
  );
}

/** Bound a large intentionally aimed step before it can jump through the remembered
 * body. Other bodies and arbitrary lateral/free passes are not captured. */
export function inspectionReentryPoint(
  position: THREE.Vector3,
  previous: THREE.Vector3,
  forward: THREE.Vector3,
  center: THREE.Vector3,
  radius: number,
  extent: number,
  entryDistance: number,
  inwardIntent: boolean,
): THREE.Vector3 | null {
  if (
    inspectionReentryRequested(
      position,
      previous,
      forward,
      center,
      radius,
      extent,
      entryDistance,
      inwardIntent,
    )
  )
    return position.clone();
  if (!inwardIntent) return null;
  const motion = position.clone().sub(previous);
  const length = motion.length();
  if (!(length > 1e-6) || motion.dot(forward) / length < Math.cos(Math.PI / 15))
    return null;
  const relative = previous.clone().sub(center);
  const captureRadius = Math.min(entryDistance, relative.length() * 0.98);
  if (captureRadius <= radius * 1.005) return null;
  const a = motion.lengthSq(),
    b = 2 * relative.dot(motion);
  const discriminant =
    b * b - 4 * a * (relative.lengthSq() - captureRadius * captureRadius);
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / (2 * a);
  if (t < 0 || t > 1) return null;
  const point = previous.clone().addScaledVector(motion, t);
  return inspectionReentryRequested(
    point,
    previous,
    forward,
    center,
    radius,
    extent,
    entryDistance,
    true,
  )
    ? point
    : null;
}
