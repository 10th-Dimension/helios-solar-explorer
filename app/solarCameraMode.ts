import * as THREE from 'three';

export type SolarOrbitAnchor = {
  bodyId: string;
  center: THREE.Vector3;
  minDistance: number;
};

/** Resolve the existing visible scene, never a UI selection or a camera flight.
 * In particular the overview's default selected Earth is not a focused body.
 * Centers and radii use the live render frame (including an origin rebase). */
export function resolveSolarOrbitAnchor(
  eye: THREE.Vector3,
  bodyGroups: ReadonlyMap<string, THREE.Group>,
  focusedId: string | null,
  releasedSolarId: string | null,
  aurora: boolean,
): SolarOrbitAnchor | null {
  if (![eye.x, eye.y, eye.z].every(Number.isFinite)) return null;
  for (const [id, inspection] of [
    [focusedId, true],
    [releasedSolarId, true],
    ['sun', false],
  ] as const) {
    if (!id) continue;
    const group = bodyGroups.get(id);
    if (!group) continue;
    let visible: THREE.Object3D | null = group;
    while (visible?.visible) visible = visible.parent;
    if (visible) continue;
    const center = group.getWorldPosition(new THREE.Vector3());
    const squared = center.distanceToSquared(eye);
    if (!Number.isFinite(squared) || squared < 1e-12) continue;
    const physicalRadius =
      Number(group.userData.entity?.renderRadius) *
      Math.abs(group.getWorldScale(new THREE.Vector3()).x);
    return {
      bodyId: id,
      center,
      minDistance:
        inspection && Number.isFinite(physicalRadius) && physicalRadius > 0
          ? Math.max(0.3, physicalRadius * (aurora && id === 'earth' ? 0.12 : 1.14))
          : 5,
    };
  }
  return null;
}
