import type { GalaxyRecord } from './galaxies';
import { galaxyShaderKind } from './galaxyMorphology.ts';
/** Shared baseline only: procedural morphology, not a measured pitch or recovered map.
 * Volume cloud noise and particle scatter remain separate illustrative detail. */
export const GALAXY_ARM_FIELD = Object.freeze({
  pitch: 3.1,
  core: 0.055,
  dustPhase: 0.5,
});
export const GALAXY_ARM_PROVENANCE =
  'Illustrative logarithmic-arm baseline; not an observed pitch measurement';
export function usesSharedGalaxyArms(g: GalaxyRecord) {
  if (g.kind !== 'galaxy') return false;
  const kind = galaxyShaderKind(g);
  return kind === 6 || kind === 7;
}
export function galaxyArmAngle(radiusFraction: number, phase: number) {
  return (
    Math.log(radiusFraction + GALAXY_ARM_FIELD.core) * GALAXY_ARM_FIELD.pitch +
    phase
  );
}
/** Shared byte-for-byte by volume and tracer attenuation. */
export const galaxyArmFieldGLSL = `
float galaxyArmPhase(float angle,float radius,float count,float phase){
 return (angle-phase)*count-log(radius+${GALAXY_ARM_FIELD.core})*count*${GALAXY_ARM_FIELD.pitch};
}
`;
