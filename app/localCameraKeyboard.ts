import { ZOOM_TAP_LOG, ZOOM_HELD_LOG_PER_SECOND, zoomSeconds } from './smoothWheel.ts';
import type { UniverseOrbitControls } from './UniverseOrbitControls';

/** Only the focused local canvas owns these discrete camera commands. */
export function zoomKeyDirection(key: string) {
  return key === '+' || key === '=' ? -1 : key === '-' || key === '_' ? 1 : 0;
}

/** Keep OS repeat delay/rate out of local zoom. A tap still works between two
 * frames. Physical identity avoids sticky +/- when Shift is released first. */
export class LocalZoomHold {
  private keys = new Map<string, number>();
  private sampledAt = 0;
  private identity(e: KeyboardEvent) {
    return e.code && e.code !== 'Unidentified' ? e.code : String(zoomKeyDirection(e.key));
  }
  press(e: KeyboardEvent) {
    const direction = zoomKeyDirection(e.key);
    if (!direction || e.repeat || this.keys.has(this.identity(e))) return false;
    const first = !Array.from(this.keys.values()).includes(direction);
    if (first) this.sampledAt = e.timeStamp;
    this.keys.set(this.identity(e), direction);
    return first;
  }
  release(e: KeyboardEvent) {
    this.keys.delete(this.identity(e));
  }
  get active() {
    return this.keys.size > 0;
  }
  clear() {
    this.keys.clear();
  }
  sample(now: number) {
    const dt = zoomSeconds((now - this.sampledAt) / 1000);
    this.sampledAt = now;
    const keys = new Set(this.keys.values());
    return ((keys.has(1) ? 1 : 0) - (keys.has(-1) ? 1 : 0)) * dt * ZOOM_HELD_LOG_PER_SECOND;
  }
}

/** Apply the same signed log-distance step in both locked orbit and free drift. */
export function applyLocalZoom(controls: UniverseOrbitControls, logDistance: number) {
  if (logDistance && controls.enabled && controls.enableZoom)
    controls.dollyOut(Math.exp(-logDistance));
}

export function isLocalCameraKey(key: string) {
  return [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    '+',
    '=',
    '-',
    '_',
  ].includes(key);
}

/** Use the same audited OrbitControls adapter as pointer navigation. The scene
 * calls this inside its normal frame, before its existing swept collision guard.
 * No wheel queue, cursor anchor, WASD speed or focus-selection state is changed. */
export function applyLocalCameraKey(
  controls: UniverseOrbitControls,
  key: string,
) {
  if (!controls.enabled || !isLocalCameraKey(key)) return false;
  const angle = Math.PI / 36;
  if (key.startsWith('Arrow')) {
    if (!controls.enableRotate) return false;
    if (key === 'ArrowLeft') controls.rotateLeft(angle);
    if (key === 'ArrowRight') controls.rotateLeft(-angle);
    if (key === 'ArrowUp') controls.rotateUp(-angle);
    if (key === 'ArrowDown') controls.rotateUp(angle);
  } else {
    if (!controls.enableZoom) return false;
    applyLocalZoom(controls, zoomKeyDirection(key) * ZOOM_TAP_LOG);
  }
  return true;
}
