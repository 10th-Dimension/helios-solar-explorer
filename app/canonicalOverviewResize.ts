type Point = { x: number; y: number; z: number };
export type OverviewResizeState = {
  eligible: boolean;
  localSystem: boolean;
  enabled: boolean;
  following: boolean;
  freeLook: boolean;
  galaxyOwned: boolean;
  traveling: boolean;
  focused: boolean;
  arrived: boolean;
  released: boolean;
  interiorVisible: boolean;
  auroraPreview: boolean;
  originOffset: Point;
};
const near = (a: Point, b: Point, tolerance: number) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= tolerance;
/** Only an explicitly owned, still-canonical Home overview may be reframed.
 * This is not a domain threshold override and never authorizes a rebase. */
export function canResizeCanonicalOverview(
  state: OverviewResizeState,
  position: Point,
  target: Point,
  up: Point,
  expectedPosition: Point,
  fov: number,
  expectedFov: number,
) {
  const zero = { x: 0, y: 0, z: 0 };
  return state.eligible && state.localSystem && state.enabled && state.following &&
    !state.freeLook && !state.galaxyOwned && !state.traveling && !state.focused &&
    !state.arrived && !state.released && !state.interiorVisible && !state.auroraPreview &&
    near(state.originOffset, zero, 1e-10) && near(target, zero, 1e-10) &&
    near(up, { x: 0, y: 1, z: 0 }, 1e-10) &&
    near(position, expectedPosition, 1e-7) && Math.abs(fov - expectedFov) <= 1e-9;
}
