/** Original illustrative portraits, not measurements or projected imagery.
 * M82: NASA/ESA Hubble + Webb comparison; NGC 253: ESO visible-light portrait. */
export const starburstMode = (id: string) =>
  id === 'm82' ? 1 : id === 'ngc-253' ? 2 : 0;
const SCULPTOR_WINDING = 2.65;
const SCULPTOR_CORE = 0.085;
export const sculptorArmAzimuth = (r: number, phase: number) =>
  phase + Math.log(r + SCULPTOR_CORE) * SCULPTOR_WINDING;
export const sculptorSpiralGLSL = `
float sculptorWave(float theta,float r,float phase){
 return 2.*(theta-phase-log(r+${SCULPTOR_CORE})*${SCULPTOR_WINDING});
}
`;
