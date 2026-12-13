import type { PerspectiveCamera, Vector3 } from 'three';
import type { UniverseOrbitControls } from './UniverseOrbitControls';

export type CameraMode = 'orbit' | 'free-roam';
export type CameraModeRequest = { sequence: number; mode: CameraMode };
export type CameraModeStatus = { mode: CameraMode; available: boolean };
export type CameraOrbitAnchor = { center: Vector3; minDistance: number };

export function applySharedCameraMode(
  camera: PerspectiveCamera,
  controls: UniverseOrbitControls,
  mode: CameraMode,
  anchor: CameraOrbitAnchor | null,
) {
  const eye = camera.position;
  if (mode === 'orbit') {
    if (!anchor) return false;
    const distance = eye.distanceTo(anchor.center);
    if (!Number.isFinite(distance) || distance <= 1e-8) return false;
    controls.clearMotion();
    controls.freeLook = false;
    controls.target.copy(anchor.center);
    controls.minDistance = Math.min(distance, anchor.minDistance);
    controls.maxDistance = Math.max(distance, 18000);
    camera.lookAt(controls.target);
  } else {
    const distance = Math.max(1e-6, controls.target.distanceTo(eye));
    const direction = camera.getWorldDirection(eye.clone());
    if (![direction.x, direction.y, direction.z, distance].every(Number.isFinite)) return false;
    controls.clearMotion();
    controls.freeLook = true;
    controls.target.copy(eye).addScaledVector(direction, distance);
    controls.minDistance = Math.min(5, distance);
    controls.maxDistance = Math.max(distance, 18000);
    controls.zoomToCursor = false;
  }
  camera.updateMatrixWorld();
  return true;
}
