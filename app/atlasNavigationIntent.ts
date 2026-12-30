/** Input intent only: never changes catalog coordinates or display geometry. */
type PickPointer = {
  pointerId: number;
  isPrimary: boolean;
  button: number;
  clientX: number;
  clientY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
};
export const unmodifiedNavigationTap = (
  e: Pick<PickPointer, 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>,
) =>
  !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
export class AtlasPickGesture {
  private down: { id: number; x: number; y: number } | null = null;
  start(e: PickPointer) {
    if (this.down || !e.isPrimary || e.button !== 0 || !unmodifiedNavigationTap(e)) {
      this.cancel();
      return;
    }
    this.down = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  move(e: PickPointer) {
    if (
      this.down &&
      (e.pointerId !== this.down.id ||
        !unmodifiedNavigationTap(e) ||
        Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 3)
    )
      this.cancel();
  }
  finish(e: PickPointer) {
    this.move(e);
    const valid =
      !!this.down &&
      this.down.id === e.pointerId &&
      e.isPrimary &&
      e.button === 0 &&
      unmodifiedNavigationTap(e);
    this.cancel();
    return valid;
  }
  cancel() {
    this.down = null;
  }
}
/** Orbit and pan preserve radius; inward wheel/pinch/middle-dolly reduce it.
 * W translates both endpoints, so needs its explicit intent separately.
 * The caller also requires actual inward motion toward the candidate. */
export function atlasApproachIntent(
  previous: number | null,
  current: number,
  forward: boolean,
  zoomIn: boolean,
) {
  return (
    forward ||
    zoomIn ||
    (previous !== null && current < previous - Math.max(1e-8, previous * 1e-7))
  );
}
export function projectedCoreScore(
  core: { x: number; y: number; z: number },
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (
    ![core.x, core.y, core.z].every(Number.isFinite) ||
    Math.abs(core.x) > 1 ||
    Math.abs(core.y) > 1 ||
    Math.abs(core.z) > 1
  )
    return Infinity;
  return Math.hypot(
    ((core.x + 1) * width) / 2 - x,
    ((1 - core.y) * height) / 2 - y,
  );
}
