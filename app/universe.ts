/** Curated observation waypoints, not a 3D galaxy catalog or ephemeris. */
export const universeDestinations = [
  {
    id: 'm31',
    name: 'Andromeda',
    designation: 'M31 · NGC 224',
    distanceLy: 2_500_000,
    distanceSource:
      'https://science.nasa.gov/asset/hubble/hubble-m31-phatphast-mosaic/',
    overview: {
      label: 'Full galaxy · WISE infrared',
      image: '/observations/wide-field/m31-wise-pia12832.jpg',
      width: 6666,
      height: 6666,
      bytes: 5_127_895,
      sha256:
        'ef89fa00f565937bcc6ebdce6045bb17d9add5ca257623595d33f43968c53e17',
      imageSource:
        'https://www.jpl.nasa.gov/images/pia12832-our-neighbor-andromeda/',
      assetUrl:
        'https://d2pn8kiwq2w21t.cloudfront.net/original_images/jpegPIA12832.jpg',
      credit: 'NASA/JPL-Caltech/UCLA',
      rightsLabel: 'JPL image use policy',
      terms: 'https://www.jpl.nasa.gov/jpl-image-use-policy/',
      releaseDate: '2010-02-17',
      alt: 'Wide infrared view of Andromeda with a blue central glow and golden dust rings against a dense blue star field.',
      description:
        'A false-color infrared view. Blue represents 3.4 and 4.6 micrometers; green and red represent 12 and 22 micrometers. The golden rings trace dust, not visible-light color.',
      coverage:
        'The field spans about 5 degrees and includes Andromeda’s full disk in this infrared observation, plus satellites M32 and M110.',
    },
    imageSource: 'https://esahubble.org/images/heic2501a/',
    image: '/observations/universe/heic2501a.jpg',
    imageWidth: 1280,
    highResolution: {
      path: '/observations/high-resolution/m31-4000x935.jpg',
      width: 4000,
      height: 935,
      bytes: 1188951,
    },
    releaseDate: '2025-01-16',
    credit: 'NASA, ESA, B. Williams (University of Washington)',
    description:
      'A neighboring spiral galaxy. This mosaic reveals the bright central region and dark dust lanes across part of its disk. Its stepped boundary follows the telescope coverage.',
    alt: 'Hubble mosaic of Andromeda: an elongated yellow central region, blue outer regions and dark dust lanes, with stepped edges where coverage ends.',
    coverage:
      'Mosaic field: 140.60 × 32.88 arcminutes. The mosaic does not cover every part of the galaxy.',
  },
  {
    id: 'm33',
    name: 'Triangulum',
    designation: 'M33',
    distanceLy: 3_000_000,
    distanceSource:
      'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-33/',
    overview: {
      label: 'Wide field · ESO optical',
      image: '/observations/wide-field/m33-vst-eso1424a.jpg',
      width: 4000,
      height: 3355,
      bytes: 3_788_911,
      sha256:
        '24b3d51ec8f2d1ad998bb5bb6f83111f251df0b64b21bcaafd1c2213a5d00853',
      imageSource: 'https://www.eso.org/public/images/eso1424a/',
      assetUrl: 'https://cdn.eso.org/images/publicationjpg/eso1424a.jpg',
      credit: 'ESO',
      rightsLabel: 'CC BY 4.0',
      terms: 'https://www.eso.org/public/outreach/copyright/',
      releaseDate: '2014-08-06',
      alt: 'Wide optical view of Triangulum with a bright central region and red star-forming clouds along its spiral arms.',
      description:
        'This optical image from the VLT Survey Telescope shows Triangulum’s spiral structure, with glowing red gas clouds and bright star clusters.',
      coverage:
        'This field spans 68.01 × 57.04 arcminutes, showing more of the disk and surrounding sky than the Hubble detail view.',
    },
    imageSource: 'https://esahubble.org/images/heic1901a/',
    image: '/observations/universe/heic1901a.jpg',
    imageWidth: 1280,
    highResolution: {
      path: '/observations/high-resolution/m33-4000x2251.jpg',
      width: 4000,
      height: 2251,
      bytes: 8637009,
    },
    releaseDate: '2019-01-07',
    credit:
      'NASA, ESA, and M. Durbin, J. Dalcanton, and B. F. Williams (University of Washington)',
    description:
      'A spiral galaxy in the Local Group. The Hubble mosaic combines 54 pointings across its central region and inner spiral arms; bright patches trace regions of star formation.',
    alt: 'Hubble mosaic of the central Triangulum galaxy, with a diffuse bright center, dark dust and blue patches along its inner spiral arms.',
    coverage:
      'Mosaic field: 20.18 × 11.36 arcminutes. This is the central region and inner arms, not the whole galaxy.',
  },
] as const;
export type UniverseId = (typeof universeDestinations)[number]['id'];
export const universeProvenance = {
  retrieved: '2026-11-09',
  highResolutionRetrieved: '2026-11-13',
  uncertainty:
    'Rounded outreach distance estimates, not exact positions. These sources give no numerical uncertainty; none is inferred here.',
  license: 'https://creativecommons.org/licenses/by/4.0/',
  terms: 'https://esahubble.org/copyright/',
  visual:
    'These photographs show observed light in the stated wavelength bands, with processed colors. Viewed from near Earth, not from a spacecraft at the galaxy. Enlargement beyond the source resolution adds no measured detail.',
} as const;
export type JourneyState = {
  phase: 'home' | 'traveling' | 'observing';
  target: UniverseId | null;
  progress: number;
};
export type JourneyAction =
  | { type: 'start'; target: UniverseId }
  | { type: 'tick'; progress: number }
  | { type: 'home' };
export const journeyHome: JourneyState = {
  phase: 'home',
  target: null,
  progress: 0,
};
export function journeyReducer(
  state: JourneyState,
  action: JourneyAction,
): JourneyState {
  if (action.type === 'home') return journeyHome;
  if (action.type === 'start')
    return { phase: 'traveling', target: action.target, progress: 0 };
  if (state.phase !== 'traveling' || !Number.isFinite(action.progress))
    return state;
  const progress = Math.max(state.progress, Math.min(1, action.progress));
  return {
    ...state,
    progress,
    phase: progress === 1 ? 'observing' : 'traveling',
  };
}
/** One-dimensional distance ruler only: no fabricated angular/Cartesian placement. */
export function distanceRulerPosition(distanceLy: number): number {
  return Math.log10(1 + Math.max(0, distanceLy)) / Math.log10(1 + 3_000_000);
}
