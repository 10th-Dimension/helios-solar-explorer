import * as THREE from 'three';
import type { DestinationSystemRecord } from './destinationSystems';

/** These thresholds are schematic render units, not astronomical distances. */
export function destinationInspectionNavigation(
  radius: number,
  distance: number,
) {
  const exitDistance = Math.max(36, radius * 12);
  return { exitDistance, released: distance >= exitDistance };
}

/** Crossfade each resolved system back into its catalog point, beyond its bodies. */
export function destinationSystemNavigation(
  system: DestinationSystemRecord,
  distance: number,
) {
  const extent = Math.max(
    ...system.bodies.map(
      (body) => Math.hypot(...body.render.position) + body.render.radius,
    ),
    1,
  );
  const fadeStart = Math.max(180, system.arrivalStandOff * 2, extent * 3);
  const exitDistance = fadeStart * 1.8;
  const t = Math.max(
    0,
    Math.min(1, (distance - fadeStart) / (exitDistance - fadeStart)),
  );
  return {
    fadeStart,
    exitDistance,
    reveal: 1 - t * t * (3 - 2 * t),
    released: distance >= exitDistance,
  };
}

/** Approach the resolved body, not its temporarily shrinking LOD coordinates.
 * Body groups sit under a reveal-scaled system frame under their catalog anchor.
 * Preserve that frame's orientation/translation but omit its display scale.
 */
export function destinationApproachTarget(
  group: THREE.Object3D,
): THREE.Vector3 {
  const frame = group.parent;
  if (!group.userData.destinationBody || !frame?.parent)
    return group.getWorldPosition(new THREE.Vector3());
  const resolved = group.position
    .clone()
    .applyQuaternion(frame.quaternion)
    .add(frame.position);
  return frame.parent.localToWorld(resolved);
}
