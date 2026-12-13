import * as THREE from 'three';

// Picking is in CSS pixels, like PointerEvent.clientX/Y, regardless of DPR.
export function validSceneHit(hit: THREE.Intersection, camera: THREE.PerspectiveCamera) {
  const z = hit.point.clone().project(camera).z;
  if (!Number.isFinite(z) || z < -1 || z > 1) return false;
  const fraction = hit.object.userData.labelTextFraction;
  return !fraction || Boolean(
    hit.uv && Math.abs(hit.uv.x - 0.5) <= fraction / 2 + 0.035
    && hit.uv.y > 0.2 && hit.uv.y < 0.8,
  );
}

/** A survey proxy is a generous cursor target, not an opaque surface.
 * Give the current stellar member precedence only if it is the nearest valid
 * non-survey hit. A foreground planet or another solid still masks the member. */
export function preferResolvedStarHit(
  hits: readonly THREE.Intersection[],
  camera: THREE.PerspectiveCamera,
  direct: THREE.Intersection | undefined,
  activeAnchorId: string | null,
) {
  if (!activeAnchorId || !direct?.object.userData.stellarId) return direct;
  const resolved = hits.find(hit =>
    !hit.object.userData.stellarId && validSceneHit(hit, camera));
  return resolved?.object.userData.systemObjectId &&
    resolved.object.parent?.userData.destinationAnchorId === activeAnchorId
    ? resolved
    : direct;
}

/** After an exact miss, assist tiny planets only. A ray through the candidate's
 * center must still reach its real surface first; a hidden planet is not a shortcut. */
export function pickSmallPlanet(
  targets: THREE.Object3D[], camera: THREE.PerspectiveCamera, pointer: THREE.Vector2,
  width: number, height: number, tolerance: number,
): { object: THREE.Object3D } | undefined {
  if (width <= 0 || height <= 0 || Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return;
  const center = new THREE.Vector3(), scale = new THREE.Vector3(), probe = new THREE.Raycaster();
  const candidates: { obj: THREE.Object3D; dist: number; x: number; y: number }[] = [];
  for (const obj of targets) {
    const radius: number = obj.userData.planetAimRadius;
    if (!(radius > 0)) continue;
    obj.getWorldPosition(center).applyMatrix4(camera.matrixWorldInverse);
    const depth = -center.z;
    if (depth <= camera.near || depth >= camera.far) continue;
    const projectedRadius = radius * obj.getWorldScale(scale).x
      * height * camera.projectionMatrix.elements[5] / (2 * depth);
    if (projectedRadius >= tolerance) continue;
    center.applyMatrix4(camera.projectionMatrix);
    if (Math.abs(center.x) > 1 || Math.abs(center.y) > 1) continue;
    const dist = Math.hypot((center.x - pointer.x) * width / 2, (center.y - pointer.y) * height / 2);
    if (dist <= tolerance) candidates.push({ obj, dist, x: center.x, y: center.y });
  }
  for (const { obj, x, y } of candidates.sort((a, b) => a.dist - b.dist)) {
    probe.setFromCamera(new THREE.Vector2(x, y), camera);
    const front = probe.intersectObjects(targets, false).find((hit) => validSceneHit(hit, camera));
    if (front?.object === obj) return { object: obj };
  }
}
