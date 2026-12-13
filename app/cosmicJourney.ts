/** Display bridges, not a claim of one physical metric across the existing render domains. */
export const SUN_RADIUS_KPC = 8.275;
export const SUN_HEIGHT_KPC = 0.0208;
export const MILKY_WAY_RADIUS_KPC = 16;
export const SUN_ANCHOR: [number, number, number] = [
  (Math.sqrt(SUN_RADIUS_KPC ** 2 - SUN_HEIGHT_KPC ** 2) * 6) / 16,
  (SUN_HEIGHT_KPC * 6) / 16,
  0,
];
export const LOCAL_TO_GALAXY = 6 / (16 * 3261.563777 * 148);
export const BRIDGE_IN = 5000 * LOCAL_TO_GALAXY;
export const BRIDGE_OUT = 18000 * LOCAL_TO_GALAXY;
export const GALAXY_REVEAL_OUT = 1.6;
export function bridgeWeight(distance: number) {
  const t = Math.max(
    0,
    Math.min(
      1,
      (Math.log(Math.max(distance, BRIDGE_IN)) - Math.log(BRIDGE_IN)) /
        Math.log(GALAXY_REVEAL_OUT / BRIDGE_IN),
    ),
  );
  return t * t * (3 - 2 * t);
}
export function approachStep(
  current: number,
  target: number,
  dt: number,
  reduced = false,
) {
  return reduced
    ? target
    : current +
        (target - current) *
          (1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 12));
}
export const journeySources = {
  center: 'https://doi.org/10.1051/0004-6361/202040208',
  height: 'https://arxiv.org/abs/1809.03507',
  arms: 'https://arxiv.org/abs/1910.03357',
  oort: 'https://science.nasa.gov/solar-system/oort-cloud/facts/',
  lens: 'https://arxiv.org/abs/1502.03808',
  inspiration: 'https://arxiv.org/abs/1502.03808',
  visualReference: 'https://svs.gsfc.nasa.gov/13326/',
};

/** Navigation display bridge only, not a physical kpc/Schwarzschild conversion.
 * A fixed small footprint prevents the nucleus inflating with the host handoff. */
export const BLACK_HOLE_HOST_SCALE = 1 / 256;
export const BLACK_HOLE_ENTER = 64 * BLACK_HOLE_HOST_SCALE;
export const BLACK_HOLE_EXIT = 65;
export function blackHoleSkyWeight(radius: number) {
  const t = Math.max(0, Math.min(1, (80 - radius) / 50));
  return t * t * (3 - 2 * t);
}

/** Reveal only the close-up nucleus. The surrounding galaxy must not retain a
 * conspicuous artificial black dot or disk at its normal viewing scales. */
export function blackHoleVisibility(radius: number) {
  const t = Math.max(0, Math.min(1, (radius - 48) / 48));
  return 1 - t * t * (3 - 2 * t);
}
