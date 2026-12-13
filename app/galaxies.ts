/** HELIOS curated snapshot 2026-11-09. Facts and render parameters are deliberately separate. */
import { galaxyLibraryIds } from './galaxyLibraryIds.ts';
import { buildGalaxyLibrary } from './galaxyLibrary.ts';
import { buildNebulaCatalog } from './nebulae.ts';
import type { GalaxyGraphicsQuality } from './graphicsQuality';
export type GalaxyId = (typeof galaxyLibraryIds)[number];
export type UniverseView = GalaxyId | 'atlas';
export type GalaxyRecord = {
  id: GalaxyId;
  name: string;
  alias: string;
  kind: 'galaxy' | 'black-hole' | 'nebula';
  morphology: string;
  raDeg: number;
  decDeg: number;
  coordinateBibcode: string;
  coordinateFrame?: string;
  coordinateSource?: string;
  sourceGroup?: string;
  presentationScale?: number;
  distanceKpc: number;
  distanceRangeKpc?: [number, number];
  distanceUncertaintyKpc?: number;
  distanceNote: string;
  distanceSource: string;
  description: string;
  reference: string;
  mass?: string;
  parent?: GalaxyId;
  nebula?: {
    shape:
      'orion' | 'pillars' | 'cliffs' | 'horsehead' | 'tarantula' | 'ngc604';
    extentLy: number;
    depthLy: number;
    scaleNote: string;
  };
  orientation?: { inclination: number; pa: number; source: string };
  model: {
    form:
      | 'spiral'
      | 'barred'
      | 'irregular'
      | 'elliptical'
      | 'sombrero'
      | 'lenticular'
      | 'ring'
      | 'interacting'
      | 'starburst'
      | 'dust-elliptical'
      | 'black-hole'
      | 'nebula';
    radius: number;
    seed: number;
    arms: number;
    bulge: number;
    phase?: number;
    ring?: number;
  };
};
export const KPC_TO_LY = 3261.563777;
const nasa =
  'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/';
const gravity = 'https://doi.org/10.1051/0004-6361/202040208';
const eht = 'https://arxiv.org/abs/1906.11243';
const existingGalaxyCatalog: readonly GalaxyRecord[] = [
  {
    id: 'milky-way',
    name: 'Milky Way',
    alias: 'Our galaxy',
    kind: 'galaxy',
    morphology: 'Barred spiral',
    raDeg: 266.416816625,
    decDeg: -29.0078249722,
    coordinateBibcode: '2011AJ....142...35P (Sgr A* anchor)',
    distanceKpc: 8.275,
    distanceNote:
      'Distance to the center, not to our own galaxy: 8.275 ± 0.009 statistical ± 0.033 systematic kpc. GRAVITY 2021 snapshot; not a latest-value claim.',
    distanceSource: gravity,
    description:
      'Our Solar System is embedded in a disk of stars, gas and dust. The central bar and spiral arms here are a schematic reconstruction; the Sun marker supplies a way back to your local neighborhood.',
    reference: 'https://science.nasa.gov/resource/the-milky-way-galaxy/',
    model: { form: 'barred', radius: 16, seed: 17, arms: 2, bulge: 0.22 },
  },
  {
    id: 'm31',
    name: 'Andromeda',
    alias: 'M31 · NGC 224',
    kind: 'galaxy',
    morphology: 'Spiral with prominent bulge',
    raDeg: 10.684708333333333,
    decDeg: 41.26875,
    coordinateBibcode: '2006AJ....131.1163S',
    distanceKpc: 2500000 / KPC_TO_LY,
    distanceNote:
      'Approximately 2.5 million light-years: rounded NASA outreach estimate, no numerical uncertainty supplied. Not a homogeneous precision distance catalog.',
    distanceSource:
      'https://science.nasa.gov/asset/hubble/hubble-m31-phatphast-mosaic/',
    description:
      'A warm central bulge, an extended disk and lanes of dust distinguish Andromeda. Its Hubble mosaic informs this model’s palette and broad structure; no depth map or unseen far side has been observed here.',
    reference: 'https://esahubble.org/images/heic2501a/',
    orientation: {
      inclination: 77.7,
      pa: 38,
      source: 'https://doi.org/10.1051/0004-6361/200913297',
    },
    model: { form: 'spiral', radius: 30, seed: 31, arms: 2, bulge: 0.3 },
  },
  {
    id: 'm33',
    name: 'Triangulum',
    alias: 'M33 · NGC 598',
    kind: 'galaxy',
    morphology: 'Open spiral · small bulge',
    raDeg: 23.46206906218,
    decDeg: 30.66017511198,
    coordinateBibcode: '2020yCat.1350....0G',
    distanceKpc: 3000000 / KPC_TO_LY,
    distanceNote:
      'Approximately 3 million light-years: rounded NASA outreach estimate, no numerical uncertainty supplied.',
    distanceSource: nasa + 'messier-33/',
    description:
      'Triangulum has a less dominant central bulge and patchy star-forming arms. Blue and rose-colored knots evoke observed regions, but their generated positions are not individual identified stars or nebulae.',
    reference: 'https://esahubble.org/images/heic1901a/',
    orientation: {
      inclination: 56,
      pa: 23,
      source: 'https://www.aanda.org/articles/aa/pdf/2014/01/aa21441-13.pdf',
    },
    model: { form: 'spiral', radius: 9, seed: 33, arms: 3, bulge: 0.09 },
  },
  {
    id: 'lmc',
    name: 'Large Magellanic Cloud',
    alias: 'LMC',
    kind: 'galaxy',
    morphology: 'Irregular dwarf · asymmetric bar',
    raDeg: 80.89416666666666,
    decDeg: -69.75611111111111,
    coordinateBibcode: '2003A&A...412...45P',
    distanceKpc: 49.59,
    distanceNote:
      '49.59 ± 0.09 statistical ± 0.54 systematic kpc, from 20 eclipsing binaries (Pietrzyński et al. 2019). The adopted reference center is not every star’s distance.',
    distanceSource: 'https://arxiv.org/abs/1903.08096',
    description:
      'A nearby companion of the Milky Way with an irregular, asymmetric stellar distribution. The bar, diffuse envelope and luminous clumps here are illustrative rather than a fitted three-dimensional stellar census.',
    reference:
      'https://science.nasa.gov/earth/earth-observatory/the-galaxy-next-door/',
    model: { form: 'irregular', radius: 5, seed: 49, arms: 1, bulge: 0.12 },
  },
  {
    id: 'm87',
    name: 'Messier 87',
    alias: 'M87 · Virgo A · NGC 4486',
    kind: 'galaxy',
    morphology: 'Giant elliptical',
    raDeg: 187.70593076725,
    decDeg: 12.391123246083334,
    coordinateBibcode: '2020A&A...644A.159C',
    distanceKpc: 16800,
    distanceNote:
      '16.8 (+0.8 / −0.7) Mpc adopted by EHT 2019 Paper VI; 1 Mpc = 1,000 kpc. This nearby extragalactic distance is not inferred from redshift.',
    distanceSource: eht,
    description:
      'A giant elliptical galaxy in Virgo: a deep, smooth stellar envelope instead of spiral arms. Its central black hole is separately visitable. This model does not reconstruct the galaxy’s jet or individual globular clusters.',
    reference: nasa + 'messier-87/',
    model: { form: 'elliptical', radius: 45, seed: 87, arms: 0, bulge: 1 },
  },
  {
    id: 'm104',
    name: 'Sombrero',
    alias: 'M104 · NGC 4594',
    kind: 'galaxy',
    morphology: 'Disk galaxy · large spheroid',
    raDeg: 189.99763274591663,
    decDeg: -11.623054494444448,
    coordinateBibcode: '2020A&A...644A.159C',
    distanceKpc: 28000000 / KPC_TO_LY,
    distanceNote:
      'Approximately 28 million light-years: NASA outreach estimate, no numerical uncertainty supplied.',
    distanceSource: nasa + 'messier-104/',
    description:
      'A luminous spheroid surrounds a thin disk with a striking dark dust lane. The viewing tilt is chosen to reveal this observed morphology, not a fitted orientation. NASA’s Hubble catalog classifies it as a spiral.',
    reference: nasa + 'messier-104/',
    model: { form: 'sombrero', radius: 15, seed: 104, arms: 0, bulge: 0.7 },
  },
  {
    id: 'sgr-a',
    name: 'Sagittarius A*',
    alias: 'Sgr A* · Galactic center',
    kind: 'black-hole',
    morphology: 'Supermassive black hole',
    raDeg: 266.416816625,
    decDeg: -29.0078249722,
    coordinateBibcode: '2011AJ....142...35P',
    distanceKpc: 8.275,
    distanceNote:
      'Center anchor: GRAVITY 2021, 8.275 ± 0.009 statistical ± 0.033 systematic kpc.',
    distanceSource: gravity,
    mass: 'About 4 million solar masses (ESO/EHT 2022 rounded summary; numerical uncertainty not supplied there).',
    parent: 'milky-way',
    description:
      'The black hole at the center of our galaxy. EHT reconstructed radio emission around it using 2017 observations, released in 2022. Here light rays bend through an approximate non-spinning model. Its luminous thin disk is an illustration, not an inferred structure of Sgr A*.',
    reference: 'https://www.eso.org/public/news/eso2208-eht-mw/',
    model: { form: 'black-hole', radius: 7, seed: 13, arms: 0, bulge: 0 },
  },
  {
    id: 'm87-bh',
    name: 'M87*',
    alias: 'Black hole in Messier 87',
    kind: 'black-hole',
    morphology: 'Supermassive black hole',
    raDeg: 187.70593076725,
    decDeg: 12.391123246083334,
    coordinateBibcode: '2020A&A...644A.159C (M87 nucleus anchor)',
    distanceKpc: 16800,
    distanceNote:
      'Parent/nucleus anchor: EHT 2019 adopted 16.8 (+0.8 / −0.7) Mpc; no resolved offset is modeled.',
    distanceSource: eht,
    mass: '6.5 ± 0.2 statistical ± 0.7 systematic billion solar masses (EHT 2019 Paper VI).',
    parent: 'm87',
    description:
      'The first black hole whose shadow was imaged by EHT. This view uses approximate non-spinning light bending and a generated thin disk for exploration; it does not model spin, plasma physics or the observed radio brightness distribution.',
    reference: 'https://www.eso.org/public/news/eso1907/',
    model: { form: 'black-hole', radius: 7, seed: 87, arms: 0, bulge: 0 },
  },
];
export const galaxyCatalog: readonly GalaxyRecord[] = [
  ...existingGalaxyCatalog,
  ...buildGalaxyLibrary(existingGalaxyCatalog),
  ...buildNebulaCatalog(existingGalaxyCatalog),
];
export const galaxyById = (id: UniverseView) =>
  galaxyCatalog.find((g) => g.id === id);
export const galaxyProvenance = {
  snapshot: '2026-11-11',
  coordinates:
    'Existing anchors retain ICRS J2000 directions; new PHANGS and NED records declare their tabulated equatorial J2000 or FK5 J2000 frames individually. Static schematic directions, not precision astrometry or epoch propagation.',
  coordinateSource: 'https://simbad.cfa.harvard.edu/simbad/sim-tap',
  coordinateQuery:
    "SELECT ident.id, basic.main_id, basic.ra, basic.dec, basic.coo_bibcode FROM basic JOIN ident ON ident.oidref = basic.oid WHERE ident.id IN ('M 31','M 33','M 87','M 104','LMC','Sgr A*')",
  uncertainty:
    'Coordinate error ellipses are not imported. Decimal digits preserve the source, not a claim of accuracy. Galaxy centers and disk orientations depend on tracer and model.',
  rights:
    'Individual factual values are attributed to SIMBAD/CDS, NASA/IPAC NED and the cited research. The PHANGS-JWST Table 1 source is Lee et al. (arXiv:2212.02667v1, CC BY 4.0). Galaxy-library references remain linked rather than redistributed. Nebula reference previews retain their individual source-specific credits and reuse policies. Original procedural code is MIT. Existing Hubble previews retain CC BY 4.0 and full credits.',
};
/** Scientific Cartesian coordinates remain JS doubles, heliocentric kpc. Y up; −Z toward RA 90°. */
export function galaxyPosition(
  g: Pick<GalaxyRecord, 'raDeg' | 'decDeg' | 'distanceKpc'>,
): [number, number, number] {
  const ra = (g.raDeg * Math.PI) / 180,
    dec = (g.decDeg * Math.PI) / 180,
    d = g.distanceKpc;
  return [
    d * Math.cos(dec) * Math.cos(ra),
    d * Math.sin(dec),
    -d * Math.cos(dec) * Math.sin(ra),
  ];
}
/** Illustrative atlas spacing, not a change to measured catalog distances.
 * Uniformly expands the existing radially compressed display map. */
export const ATLAS_DISPLAY_SPACING = 2;
/** Overview only: compress radial distance, preserving the adopted direction from the Sun. */
export function atlasPosition(g: GalaxyRecord): [number, number, number] {
  if (g.id === 'milky-way') return [0, 0, 0]; // host sentinel; GalaxyDomain supplies the Galactic center frame
  const scale =
    (ATLAS_DISPLAY_SPACING * 55 * Math.log10(1 + g.distanceKpc / 20)) /
    g.distanceKpc;
  return galaxyPosition(g).map((v) => v * scale) as [number, number, number];
}
export function distanceLabel(kpc: number) {
  const ly = kpc * KPC_TO_LY;
  return ly >= 1e6
    ? `≈ ${(ly / 1e6).toFixed(2)} million light-years`
    : `≈ ${(ly / 1000).toFixed(1)} thousand light-years`;
}
/** Keep source ranges/quoted uncertainty visible instead of replacing them with an invented midpoint. */
export function destinationDistanceLabel(
  g: Pick<
    GalaxyRecord,
    'distanceKpc' | 'distanceRangeKpc' | 'distanceUncertaintyKpc'
  >,
) {
  const range = g.distanceRangeKpc;
  const ly = g.distanceKpc * KPC_TO_LY;
  const unit = ly >= 1e6 ? 1e6 : 1000;
  const words = unit === 1e6 ? 'million light-years' : 'thousand light-years';
  const n = (v: number) =>
    ((v * KPC_TO_LY) / unit).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    });
  if (range) return '≈ ' + n(range[0]) + '–' + n(range[1]) + ' ' + words;
  if (g.distanceUncertaintyKpc)
    return (
      '≈ ' +
      (ly / unit).toFixed(1) +
      ' ± ' +
      ((g.distanceUncertaintyKpc * KPC_TO_LY) / unit).toFixed(1) +
      ' ' +
      words
    );
  return distanceLabel(g.distanceKpc);
}
export type GalaxyCommand = {
  sequence: number;
  continuous?: boolean;
  action:
    | 'visit'
    | 'back'
    | 'exit'
    | 'cancel'
    | 'wider'
    | 'reset'
    | 'closer'
    | 'farther'
    | 'earth-view'
    | 'sun'
    | 'lensing'
    | 'quality'
    | 'toggle-orbit';
  quality?: GalaxyGraphicsQuality;
  id?: UniverseView;
};
/** Display-only nominal scale; never derives from compressed render coordinates. */
export type GalaxyFlightReadout = {
  distanceKpc: number;
  originLabel: string;
};
export function catalogFlightReference(
  origin: UniverseView | 'solar-reference',
  destination: UniverseView,
): GalaxyFlightReadout | undefined {
  const to = galaxyById(destination);
  if (
    !to ||
    !Number.isFinite(to.distanceKpc) ||
    to.distanceKpc <= 0 ||
    origin === destination
  )
    return;
  if (origin === 'atlas' || origin === 'solar-reference')
    return {
      distanceKpc: to.distanceKpc,
      originLabel: 'Earth-reference model',
    };
  const from = galaxyById(origin);
  if (!from || !Number.isFinite(from.distanceKpc) || from.distanceKpc <= 0)
    return;
  const a = galaxyPosition(from),
    b = galaxyPosition(to);
  const distanceKpc = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  if (Number.isFinite(distanceKpc) && distanceKpc > 1e-8)
    return { distanceKpc, originLabel: `Catalog model from ${from.name}` };
}
export function modeledFlightDistanceLabel(
  distanceKpc: number,
  progress: number,
) {
  if (
    !Number.isFinite(distanceKpc) ||
    distanceKpc <= 0 ||
    !Number.isFinite(progress)
  )
    return null;
  const ly = distanceKpc * KPC_TO_LY * (1 - Math.max(0, Math.min(1, progress)));
  if (ly >= 1e6) return `≈ ${(ly / 1e6).toFixed(2)} million light-years`;
  if (ly >= 1e3) return `≈ ${(ly / 1e3).toFixed(1)} thousand light-years`;
  return `≈ ${Math.round(ly)} light-years`;
}
export type GalaxyState = {
  flightReadout?: GalaxyFlightReadout;
  freeRoam?: boolean;
  active: boolean;
  view: UniverseView;
  target: UniverseView | null;
  progress: number;
  loading?: boolean;
  entryReturn?: boolean;
  error?: string;
  history: number;
  radius: number;
  rotation: number;
  sunDistance?: number;
  quality?: GalaxyGraphicsQuality;
  lensing?: boolean;
};
export const galaxyHome: GalaxyState = {
  active: false,
  view: 'milky-way',
  target: null,
  progress: 1,
  history: 0,
  radius: 0,
  rotation: 0,
};
export function transitionFraction(
  elapsed: number,
  reduced: boolean,
  durationMs = 2400,
) {
  if (reduced) return 1;
  if (
    !Number.isFinite(elapsed) ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  )
    return 0;
  return Math.min(1, Math.max(0, elapsed / durationMs));
}
export function widerView(id: UniverseView): UniverseView {
  return galaxyById(id)?.parent ?? 'atlas';
}
