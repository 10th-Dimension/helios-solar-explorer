/**
 * Per-object, original procedural interpretations. All numeric coefficients in
 * this file are ART DIRECTION, not measured pitch angles, depths or bar sizes.
 * Sky orientation/distances, when measured, stay in the sourced catalog.
 * No observation pixels are sampled, redistributed or projected onto the mesh.
 */
export type DiskPortrait = {
  arms: number;
  winding: number;
  coherence: number;
  uneven: number;
  bulge: number;
  barStart: number;
  barWidth: number;
  ring: number;
};
type Row = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
// illustrative ridge count, winding, coherence, arm imbalance, bulge population,
// end of the bar (disk fraction), relative bar width, optional ring (disk fraction).
const disks = {
  "ngc-628": [2, 2.58, 0.86, 0.14, 0.13, 0, 0, 0],
  "ngc-1087": [3, 1.95, 0.4, 0.63, 0.1, 0.22, 0.75, 0],
  "ngc-1300": [2, 1.68, 0.97, 0.07, 0.21, 0.43, 0.58, 0],
  "ngc-1365": [2, 2.68, 0.86, 0.3, 0.27, 0.33, 1.2, 0],
  "ngc-1385": [3, 1.47, 0.33, 0.94, 0.08, 0.15, 0.72, 0],
  "ngc-1433": [2, 3.5, 0.6, 0.14, 0.31, 0.31, 0.52, 0.43],
  "ngc-1512": [2, 2.34, 0.53, 0.31, 0.2, 0.34, 0.7, 0.54],
  "ngc-1566": [2, 2.3, 0.97, 0.11, 0.18, 0.11, 0.65, 0],
  "ngc-1672": [2, 2.15, 0.77, 0.27, 0.24, 0.37, 0.9, 0],
  "ngc-2835": [3, 2.44, 0.42, 0.56, 0.13, 0.17, 0.58, 0],
  "ngc-3351": [2, 4.0, 0.49, 0.1, 0.28, 0.24, 0.78, 0.32],
  "ngc-3627": [2, 1.83, 0.78, 0.79, 0.23, 0.28, 0.77, 0],
  "ngc-4254": [3, 1.53, 0.88, 0.98, 0.1, 0, 0, 0],
  "ngc-4303": [3, 2.74, 0.38, 0.21, 0.17, 0.15, 0.98, 0],
  "ngc-4321": [2, 3.04, 0.86, 0.36, 0.11, 0.11, 0.77, 0],
  "ngc-4535": [2, 1.96, 0.68, 0.31, 0.16, 0.16, 0.65, 0],
  "ngc-5068": [4, 1.6, 0.39, 0.59, 0.07, 0.23, 0.63, 0],
  "ngc-7496": [2, 2.2, 0.83, 0.17, 0.2, 0.27, 0.51, 0],
  "ic-5332": [4, 4.12, 0.54, 0.15, 0.14, 0.032, 0.82, 0],
  m51: [2, 2.4, 0.97, 0.45, 0.17, 0, 0, 0],
  m81: [2, 2.97, 0.79, 0.23, 0.39, 0, 0, 0],
  m101: [4, 2.44, 0.69, 0.84, 0.09, 0, 0, 0],
  m106: [2, 2.2, 0.76, 0.41, 0.25, 0.19, 0.67, 0],
  circinus: [2, 1.68, 0.70, 0.67, 0.23, 0, 0, 0],
  m77: [3, 3.34, 0.69, 0.45, 0.34, 0, 0, 0],
  "ngc-4151": [2, 4.08, 0.25, 0.57, 0.43, 0.13, 1.19, 0],
} satisfies Record<string, Row>;

const diskMap = new Map<string, Readonly<DiskPortrait>>(
  Object.entries(disks).map(([id, r]) => [
    id,
    Object.freeze({
      arms: r[0],
      winding: r[1],
      coherence: r[2],
      uneven: r[3],
      bulge: r[4],
      barStart: r[5],
      barWidth: r[6],
      ring: r[7],
    }),
  ]),
);
export const diskPortrait = (id: string) => diskMap.get(id) ?? null;

// Paired nonspiral families have distinct, original silhouettes as well.
// These are intrinsic display proportions, NOT on-sky ellipse measurements.
// The six original renderers and isolated, already-distinct singletons are excluded.
const aspectMap: Record<string, readonly [number, number, number]> = {
  "ngc-1600": [1, 0.71, 0.67],
  "ngc-4321": [1, 0.91, 0.87],
  circinus: [1, 0.70, 0.30],
  "ngc-6822": [1.0, 0.88, 0.59],
  smc: [0.87, 1.15, 1.0],
  "ngc-3115": [1.0, 0.39, 0.95],
  "ngc-1277": [0.93, 0.78, 0.84],
  m82: [1, 0.76, 0.6],
  "ngc-253": [1, 0.85, 0.92],
};
export const portraitAspect = (id: string) =>
  Object.hasOwn(aspectMap, id) ? aspectMap[id] : null;

// Broader, broken patches rather than uniformly populated rings; anchored in
// the same local frame in CPU sampling, luminous gas and tracer attenuation.
// Extra inner features are schematic nuclear rings, not precise radial measurements.
const innerRings: Record<string, number> = {
  "ngc-1512": 0.11,
  "ngc-1672": 0.115,
  "ngc-3351": 0.095,
  "ngc-4303": 0.095,
  "ngc-4321": 0.19,
  m77: 0.13,
};
export const portraitInnerRing = (id: string) =>
  Object.hasOwn(innerRings, id) ? innerRings[id] : 0;

export const COSMIC_CORE = 0.055;
export function portraitPhase(d: DiskPortrait, seedPhase: number) {
  return d.barStart > 0
    ? -Math.log(d.barStart + COSMIC_CORE) * d.winding
    : seedPhase;
}
export function portraitRidge(r: number, w: number, phase: number) {
  return Math.log(r + COSMIC_CORE) * w + phase;
}
export function portraitArmWeight(theta: number, r: number, uneven: number) {
  return 1 - uneven * (0.5 - 0.5 * Math.cos(theta + 0.9 * r));
}
// Patch centers are generated before sampling, not catalogued H II regions.
// Distribute many low-contrast concentrations on incomplete arcs, preferentially
// on the strong side, rather than simulating a tidy symmetric pair of arms.
export function portraitPatches(d: DiskPortrait, phase: number) {
  if (d.coherence >= 0.68) return [];
  const points = [];
  for (let i = 0; i < 23; i++) {
    const f = (i * 0.61803398875 + 0.19) % 1,
      r = 0.21 + 0.59 * f;
    const arm = i % d.arms,
      a =
        portraitRidge(r, d.winding, phase) +
        (2 * Math.PI * arm) / d.arms +
        0.2 * Math.sin(i * 1.37);
    if (portraitArmWeight(a, r, d.uneven) < 0.47) continue;
    points.push({
      x: r * Math.cos(a),
      z: r * Math.sin(a),
      c: Math.cos(a + 0.9),
      s: Math.sin(a + 0.9),
      spread: 0.019 + 0.014 * ((i % 5) / 4),
    });
  }
  return points;
}
export const portraitGLSL = `
uniform vec4 portrait; // winding, coherence, asymmetry, bar width
float portraitRidgeAngle(float r,float phase){return log(r+.055)*portrait.x+phase;}
float portraitArmWeight(float a,float r){return 1.-portrait.z*(.5-.5*cos(a+.9*r));}
float portraitWave(float a,float r,float count,float phase){return (a-portraitRidgeAngle(r,phase))*count;}
`;
