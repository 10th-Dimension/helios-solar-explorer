/** One zoom currency across Solar, nearby systems, and Universe. Distances are
 * multiplicative: the same gesture covers the same fraction of any orbit.
 * These are deliberate-input limits, not simulation/animation time steps. */
export const ZOOM_LOG_PER_PIXEL = Math.log(1.45) / 100;
export const ZOOM_TAP_PIXELS = 100;
export const ZOOM_HELD_LOG_PER_SECOND = 2.6;
export const ZOOM_TAP_LOG = ZOOM_TAP_PIXELS * ZOOM_LOG_PER_PIXEL;
const MAX_EVENT = 320;
const MAX_PENDING = 480;
const MAX_FRAME_PIXELS = 200;
const PIXELS_PER_SECOND = 2000;
const EASING = 24;
export function zoomSeconds(seconds: number) {
  return Number.isFinite(seconds) ? Math.min(0.25, Math.max(0, seconds)) : 0;
}
export function wheelPixels(delta: number, mode: number, ctrl = false) {
  if (!Number.isFinite(delta)) return 0;
  // Line/page are conventional wheel units, independent of viewport height.
  // Ctrl-wheel trackpad pinch has smaller deltas than a mouse notch.
  const unit = mode === 1 ? 16 : mode === 2 ? 100 : 1;
  return Math.max(-MAX_EVENT, Math.min(MAX_EVENT, delta * unit * (ctrl ? 3 : 1)));
}
export function queueZoom(pending: number, input: number) {
  if (!Number.isFinite(pending)) pending = 0;
  if (!Number.isFinite(input) || input === 0) return pending;
  if (Math.sign(input) !== Math.sign(pending)) pending = 0;
  return Math.max(-MAX_PENDING, Math.min(MAX_PENDING, pending + input));
}
/** Exact integration of a constant-rate cap followed by exponential easing;
 * normal refresh rates deliver the same motion at the same wall-clock time.
 * A stalled tab can never apply an unbounded step or keep seconds of inertia. */
export function smoothWheelStep(pending: number, seconds: number, reduced = false) {
  const dt = zoomSeconds(seconds);
  if (!Number.isFinite(pending)) return { applied: 0, pending: 0 };
  if (!dt || !pending) return { applied: 0, pending };
  const magnitude = Math.abs(pending);
  const knee = PIXELS_PER_SECOND / EASING;
  const linearTime = Math.min(dt, Math.max(0, (magnitude - knee) / PIXELS_PER_SECOND));
  const remaining = reduced ? 0 :
    (magnitude - linearTime * PIXELS_PER_SECOND) * Math.exp(-EASING * (dt - linearTime));
  const applied = Math.sign(pending) *
    Math.min(MAX_FRAME_PIXELS, remaining < 0.02 ? magnitude : magnitude - remaining);
  return { applied, pending: pending - applied };
}
/** Map our log-distance change to the pinned Three wheel path without changing
 * its zoomSpeed (which would also amplify native touch/middle-drag). Caller
 * forwards a pixel-mode event without ctrl, since it was normalized at intake. */
export function orbitWheelDelta(pixels: number, zoomSpeed: number) {
  return zoomSpeed > 0 ? pixels * ZOOM_LOG_PER_PIXEL / (-Math.log(0.95) * 0.01 * zoomSpeed) : 0;
}
