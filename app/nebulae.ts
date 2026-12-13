import type { GalaxyId, GalaxyRecord } from './galaxies';

/** Primary-source snapshot 2026-11-11. Quantities below retain their object/field scope. */
export type NebulaEvidence = {
  id: GalaxyId;
  name: string;
  alias: string;
  host: GalaxyId;
  shape: NonNullable<GalaxyRecord['nebula']>['shape'];
  raHms: readonly [number, number, number];
  decDms: readonly [number, number, number];
  reportedDistanceLy: number;
  extentLy: number;
  depthLy: number;
  footprint: string;
  scaleNote: string;
  referenceFootprint: string;
  summary: string;
  observedStructure: string;
  placement: string;
  distanceSource: string;
  facts: readonly { text: string; source: string }[];
  image: {
    title: string;
    url: string;
    credit: string;
    reuse: string;
    policy: string;
  };
};
const orionSource =
  'https://science.nasa.gov/missions/hubble/nasa-space-telescopes-provide-a-3d-journey-through-the-orion-nebula/';
const pillarsSource =
  'https://science.nasa.gov/missions/hubble/new-hubble-webb-pillars-of-creation-visualization/';
const cliffsSource =
  'https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-compass-image/';
const horseheadSource = 'https://www.nasa.gov/image-article/the-horses-mane/';
const tarantulaSource =
  'https://science.nasa.gov/missions/webb/a-cosmic-tarantula-caught-by-nasas-webb/';
const ngc604Source =
  'https://science.nasa.gov/missions/webb/peering-into-the-tendrils-of-ngc-604-with-nasas-webb/';
const reuse =
  'The linked image is offered under Creative Commons Attribution 4.0 unless otherwise stated on its source page; no exception was listed at this snapshot. Credit does not imply endorsement.';
const mwPlacement =
  'The adopted sky direction and rounded Sun-to-region distance place the field relative to the Sun inside the Milky Way frame. This is not a fitted location within a measured spiral arm. The geometry’s orientation around that line of sight, internal depth and unobserved back side are inferred.';
const externalPlacement =
  'Sky-projected offset is calculated relative to the host center using its adopted distance. The cloud is placed at zero additional line-of-sight offset from the host, an explicit artistic assumption. Differing rounded outreach distances are not subtracted to invent a physical depth within the galaxy.';
export const nebulae: readonly NebulaEvidence[] = [
  {
    id: 'orion-nebula',
    name: 'Orion Nebula',
    alias: 'M42 · NGC 1976 · Orion',
    host: 'milky-way',
    shape: 'orion',
    raHms: [5, 35, 9.73],
    decDms: [-5, 24, 50.32],
    reportedDistanceLy: 1300,
    extentLy: 24,
    depthLy: 12,
    footprint:
      'A broad, approximately 24-light-year Orion Nebula envelope. This is an illustrative whole-nebula extent, not the much smaller field of any one telescope image.',
    scaleNote:
      'The 24-light-year major-axis span follows NASA/JPL Night Sky Network’s approximate physical size. The assumed 12-light-year depth completes an original volume; it is not a measured thickness.',
    referenceFootprint:
      'The linked Hubble mosaic spans 30.03 × 30.03 arcminutes, approximately 11.36 × 11.36 light-years at 1,300 light-years. It informs the bright inner region, not the entire 24-light-year envelope.',
    summary:
      'A luminous stellar nursery opens into a sculpted cavity of glowing gas, with dark dust against the surrounding cloud.',
    observedStructure:
      'Observations motivate the bright central cavity, surrounding molecular-cloud material and illumination by young stars. NASA’s own visualization combines visible and infrared views with scientific interpretation; it is not a direct scan of every hidden surface.',
    placement: mwPlacement,
    distanceSource: orionSource,
    facts: [
      {
        text: 'NASA describes Orion as roughly 1,300 light-years away and one of the nearest stellar nurseries.',
        source: orionSource,
      },
      {
        text: 'The young stars of the Trapezium illuminate the central region and help shape its cavity.',
        source: orionSource,
      },
      {
        text: 'NASA/JPL Night Sky Network gives an approximate 24-light-year size for the nebula.',
        source:
          'https://nightsky.jpl.nasa.gov/media/documents/resources/DiscoveryFebruary.pdf',
      },
    ],
    image: {
      title: 'Hubble’s sharpest view of the Orion Nebula',
      url: 'https://esahubble.org/images/heic0601a/',
      credit:
        'NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team',
      reuse,
      policy: 'https://esahubble.org/copyright/',
    },
  },
  {
    id: 'pillars-of-creation',
    name: 'Pillars of Creation',
    alias: 'Eagle Nebula · M16 · Pillars',
    host: 'milky-way',
    shape: 'pillars',
    raHms: [18, 18, 54.29],
    decDms: [-13, 50, 35.65],
    reportedDistanceLy: 6500,
    extentLy: 6.73,
    depthLy: 3,
    footprint:
      'The selected Pillars reference region inside the Eagle Nebula, not the whole M16 nebula. The adopted 6.73-light-year major-axis span is the reference field’s width.',
    scaleNote:
      'Width is derived from the published 3.56-arcminute image field at a rounded 6,500-light-year distance. NASA’s 2024 visualization describes the tallest pillar as about 3 light-years tall; this height is not the width of the whole group. Older 4–5-light-year descriptions use different source definitions.',
    referenceFootprint:
      'The linked NIRCam/MIRI composite covers 3.56 × 3.33 arcminutes, about 6.73 × 6.30 light-years at the adopted distance. This small field is not the full Eagle Nebula.',
    summary:
      'Dense columns of cool gas and dust stand against a glowing stellar nursery, their illuminated edges being sculpted by nearby young stars.',
    observedStructure:
      'Visible and infrared observations motivate the pillar silhouettes, bright rims and dusty knots. Different wavelengths reveal different material; the modeled backs and connecting sheets are interpretations, not directly observed surfaces.',
    placement: mwPlacement,
    distanceSource: pillarsSource,
    facts: [
      {
        text: 'These pillars lie within the Eagle Nebula, about 6,500 light-years away.',
        source: pillarsSource,
      },
      {
        text: 'NASA’s 2024 Hubble/Webb visualization describes the tallest pillar as spanning about 3 light-years.',
        source: pillarsSource,
      },
      {
        text: 'The Webb composite combines near- and mid-infrared views, showing stars and dust in complementary ways.',
        source: 'https://esawebb.org/images/pillarsofcreation_composite/',
      },
    ],
    image: {
      title: 'Pillars of Creation: NIRCam and MIRI composite',
      url: 'https://esawebb.org/images/pillarsofcreation_composite/',
      credit:
        'NASA, ESA, CSA, STScI, J. DePasquale (STScI), A. Pagan (STScI), A. M. Koekemoer (STScI)',
      reuse,
      policy: 'https://esawebb.org/copyright/',
    },
  },
  {
    id: 'cosmic-cliffs',
    name: 'Cosmic Cliffs',
    alias: 'NGC 3324 · Carina region · Cliffs',
    host: 'milky-way',
    shape: 'cliffs',
    raHms: [10, 36, 51.03],
    decDms: [-58, 37, 12.06],
    reportedDistanceLy: 7600,
    extentLy: 16,
    depthLy: 6,
    footprint:
      'A 16-light-year-wide reference region along the edge of the star-forming region NGC 3324. This is neither the whole NGC 3324 region nor the whole Carina Nebula.',
    scaleNote:
      'The 16-light-year width follows the Webb compass image. The 6-light-year depth is artistic; a cliff-like appearance does not measure a vertical wall in space.',
    referenceFootprint:
      'The linked Webb field is 7.29 × 4.22 arcminutes. NASA labels the image width as about 16 light-years, at roughly 7,600 light-years distance.',
    summary:
      'A rugged rim of dust and gas meets a luminous cavity, where radiation from young stars carves ridges, peaks and sheltered pockets.',
    observedStructure:
      'The observed bright edge, dust ridges and peaks guide the morphology. This is the edge of a gaseous cavity, not a mountain range on a solid surface.',
    placement: mwPlacement,
    distanceSource: cliffsSource,
    facts: [
      {
        text: 'The Cosmic Cliffs image shows a region in NGC 3324, approximately 7,600 light-years away.',
        source: cliffsSource,
      },
      {
        text: 'NASA’s compass image marks a field about 16 light-years wide.',
        source: cliffsSource,
      },
      {
        text: 'The image’s apparent cliffs are the edge of a giant gaseous cavity sculpted by young stars.',
        source: 'https://esawebb.org/images/weic2205a/',
      },
    ],
    image: {
      title: 'Cosmic Cliffs in NGC 3324: Webb NIRCam',
      url: 'https://esawebb.org/images/weic2205a/',
      credit: 'NASA, ESA, CSA, and STScI',
      reuse,
      policy: 'https://esawebb.org/copyright/',
    },
  },
  {
    id: 'horsehead-nebula',
    name: 'Horsehead Nebula',
    alias: 'Barnard 33 · B33 · Horsehead',
    host: 'milky-way',
    shape: 'horsehead',
    raHms: [5, 41, 0.99],
    decDms: [-2, 27, 11.92],
    reportedDistanceLy: 1300,
    extentLy: 5,
    depthLy: 2,
    footprint:
      'An approximate 5-light-year-tall interpretation of the full dark Horsehead feature, not the much smaller Webb “mane” field.',
    scaleNote:
      'The roughly 5-light-year feature height is an outreach estimate, not a fitted boundary. The source giving that height uses roughly 1,500 light-years distance, while the newer Webb description uses roughly 1,300. Both are retained as source-specific approximations, not silently reconciled into precision measurements.',
    referenceFootprint:
      'The linked Hubble infrared image spans 5.78 × 6.04 arcminutes, about 2.19 × 2.28 light-years at 1,300 light-years. The separate Webb mane image covers only about 0.8 light-years across.',
    summary:
      'A dark, sculpted plume rises from its parent cloud, its illuminated upper edge revealing how stellar radiation shapes dense interstellar dust.',
    observedStructure:
      'The recognizable silhouette and illuminated mane guide the model. Infrared images expose structures that differ from the familiar visible-light dark silhouette; the surrounding sheet and hidden surfaces are inferred.',
    placement: mwPlacement,
    distanceSource: horseheadSource,
    facts: [
      {
        text: 'NASA’s Webb description places the Horsehead roughly 1,300 light-years away.',
        source: horseheadSource,
      },
      {
        text: 'The Webb mane image is about 0.8 light-years across and does not depict the whole Horsehead.',
        source: horseheadSource,
      },
      {
        text: 'A NASA Astronomy Picture of the Day description gives about 5 light-years for the dark feature’s height, using a rounded 1,500-light-year distance.',
        source:
          'https://science.nasa.gov/image-article/apod-2025-december-10-the-horsehead-nebula/',
      },
    ],
    image: {
      title: 'Horsehead Nebula: Hubble infrared view',
      url: 'https://esahubble.org/images/heic1307a/',
      credit: 'NASA, ESA, and the Hubble Heritage Team (AURA/STScI)',
      reuse,
      policy: 'https://esahubble.org/copyright/',
    },
  },
  {
    id: 'tarantula-nebula',
    name: 'Tarantula Nebula',
    alias: '30 Doradus · NGC 2070 · Tarantula',
    host: 'lmc',
    shape: 'tarantula',
    raHms: [5, 38, 47.61],
    decDms: [-69, 5, 42.96],
    reportedDistanceLy: 161000,
    extentLy: 1000,
    depthLy: 400,
    footprint:
      'A broad, original interpretation of the Tarantula star-forming complex. Its 1,000-light-year span is a conservative illustrative envelope based on a source describing the complex as more than 1,000 light-years across, not an exact measured diameter.',
    scaleNote:
      'The source’s “more than 1,000” lower bound is represented by a 1,000-light-year display span. It is not a precision edge, and the 340-light-year Webb field must not be mistaken for the entire complex.',
    referenceFootprint:
      'The selected Webb image covers roughly 340 light-years across. It informs central cavities and filamentary texture; it does not observe the entire modeled 1,000-light-year envelope.',
    summary:
      'A vast network of luminous filaments and wind-carved cavities surrounds an intense stellar nursery in the Large Magellanic Cloud.',
    observedStructure:
      'The bright central cluster, cavities and tangled filaments motivate the appearance. The outer envelope and complete depth are generated context beyond the selected Webb field.',
    placement: externalPlacement,
    distanceSource: tarantulaSource,
    facts: [
      {
        text: 'Webb’s release places the Tarantula in the Large Magellanic Cloud, about 161,000 light-years away.',
        source: tarantulaSource,
      },
      {
        text: 'The Webb near-infrared image spans about 340 light-years and reveals previously hidden young stars.',
        source: tarantulaSource,
      },
      {
        text: 'ESO describes the wider nebula as stretching more than 1,000 light-years across.',
        source: 'https://www.eso.org/public/news/eso1816/',
      },
    ],
    image: {
      title: 'A cosmic Tarantula: Webb NIRCam',
      url: 'https://esawebb.org/images/weic2212a/',
      credit: 'NASA, ESA, CSA, and STScI',
      reuse,
      policy: 'https://esawebb.org/copyright/',
    },
  },
  {
    id: 'ngc-604',
    name: 'NGC 604',
    alias: 'Triangulum star-forming region · M33',
    host: 'm33',
    shape: 'ngc604',
    raHms: [1, 34, 33.94],
    decDms: [30, 46, 57.12],
    reportedDistanceLy: 2730000,
    extentLy: 1300,
    depthLy: 600,
    footprint:
      'The roughly 1,300-light-year-wide glowing cloud NGC 604 inside Triangulum. The linked Webb field includes the cloud and surrounding context.',
    scaleNote:
      'The cloud diameter is NASA’s rounded physical estimate. The assumed 600-light-year depth is an artistic reconstruction, not a measured line-of-sight dimension.',
    referenceFootprint:
      'The linked NIRCam field spans 2.16 × 1.76 arcminutes, approximately 1,715 × 1,398 light-years at its source-reported 2.73-million-light-year distance. An image field and the glowing cloud’s approximate 1,300-light-year extent are different definitions.',
    summary:
      'An immense glowing cloud in Triangulum, patterned by shells and cavities around a population of hot, massive young stars.',
    observedStructure:
      'Observed bubbles, filaments and emission around massive stars motivate the model. A complete shell volume, its far surfaces and small-scale knots remain original interpretation.',
    placement: externalPlacement,
    distanceSource: ngc604Source,
    facts: [
      {
        text: 'NASA’s Webb release places NGC 604 in Triangulum, about 2.73 million light-years away.',
        source: ngc604Source,
      },
      {
        text: 'The glowing cloud spans about 1,300 light-years and is estimated to be around 3.5 million years old.',
        source: ngc604Source,
      },
      {
        text: 'The region contains more than 200 of the hottest and most massive types of stars, described by NASA as B- and O-type stars.',
        source: ngc604Source,
      },
    ],
    image: {
      title: 'NGC 604: Webb NIRCam',
      url: 'https://esawebb.org/images/weic2407a/',
      credit: 'NASA, ESA, CSA, STScI',
      reuse,
      policy: 'https://esawebb.org/copyright/',
    },
  },
];
const KPC_TO_LY = 3261.563777;
export function nebulaEvidence(id: GalaxyId) {
  return nebulae.find((n) => n.id === id);
}
export function buildNebulaCatalog(
  hosts: readonly GalaxyRecord[],
): GalaxyRecord[] {
  return nebulae.map((n, index) => {
    const host = hosts.find((h) => h.id === n.host);
    if (!host) throw new Error(`Missing nebula host: ${n.host}`);
    const external = n.host !== 'milky-way';
    const [rh, rm, rs] = n.raHms;
    const [dd, dm, ds] = n.decDms;
    return {
      id: n.id,
      name: n.name,
      alias: n.alias,
      kind: 'nebula',
      parent: n.host,
      morphology: 'Star-forming nebula',
      sourceGroup: 'Nebulae · observed structure, inferred depth',
      raDeg: (rh + rm / 60 + rs / 3600) * 15,
      decDeg: Math.sign(dd) * (Math.abs(dd) + dm / 60 + ds / 3600),
      coordinateBibcode:
        'ESA/Hubble or ESA/Webb reference-image center, retrieved 2026-11-11',
      coordinateFrame:
        'Equatorial reference-image sky direction, as published by ESA/Hubble or ESA/Webb; approximate static field anchor, not precision astrometry.',
      coordinateSource: n.image.url,
      distanceKpc: external
        ? host.distanceKpc
        : n.reportedDistanceLy / KPC_TO_LY,
      distanceNote: external
        ? `The source reports approximately ${n.reportedDistanceLy.toLocaleString('en-US')} light-years. Navigation adopts the existing ${host.name} host distance (${Math.round(host.distanceKpc * KPC_TO_LY).toLocaleString('en-US')} light-years) consistently for host and nebula; the different rounded estimate is not a line-of-sight offset. No numerical uncertainty is supplied by the cited outreach source.`
        : `Approximately ${n.reportedDistanceLy.toLocaleString('en-US')} light-years from the Sun: a rounded outreach estimate, not a precision distance determination. No numerical uncertainty is supplied by the cited source.`,
      distanceSource: n.distanceSource,
      reference: n.image.url,
      description: n.summary,
      nebula: {
        shape: n.shape,
        extentLy: n.extentLy,
        depthLy: n.depthLy,
        scaleNote: n.scaleNote,
      },
      model: {
        form: 'nebula',
        radius: n.extentLy / (2 * KPC_TO_LY),
        seed: 6101 + index * 137,
        arms: 0,
        bulge: 0,
      },
    };
  });
}
