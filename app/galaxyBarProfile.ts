import { GALAXY_ARM_FIELD } from './galaxyArmField.ts';
/** Qualitative NASA/Hubble/Webb morphology informs artistic display choices.
 * NOT measured bar lengths, strengths, pitches, or recovered 3D geometry.
 * Only three opt-in targets; all other profiles unchanged. */
const profiles: Readonly<Record<string, readonly [number, number, number]>> = {
  'ngc-1300': [1.35, 1.1, 0.26],
  'ngc-1365': [1.4, 1.15, 0.3],
  'ngc-1566': [0.65, 0.45, 0.12],
};
export function galaxyBarProfile(id: string) {
  const row = profiles[id];
  return row
    ? {
        length: row[0],
        strength: row[1],
        armStart: row[2],
        phase:
          -Math.log(row[2] + GALAXY_ARM_FIELD.core) * GALAXY_ARM_FIELD.pitch,
      }
    : null;
}
export const galaxyBarMaskGLSL = `float galaxyBarArmMask(float r,float start){
 return start>0.?smoothstep(start*.75,start,r):1.;
}
`;
