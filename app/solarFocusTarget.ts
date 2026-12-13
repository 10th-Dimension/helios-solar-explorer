import type * as THREE from 'three';

/** Solar bodies are direct children of solarGroup. Ignore only its temporary
 * neighborhood display compression when computing a solar inspection endpoint. */
export function canonicalSolarFocusTarget(
  body: THREE.Object3D,
  solarGroup: THREE.Object3D,
  cosmicRoot: THREE.Object3D,
  target: THREE.Vector3,
) {
  target
    .copy(body.position)
    .applyQuaternion(solarGroup.quaternion)
    .add(solarGroup.position);
  return cosmicRoot.localToWorld(target);
}
