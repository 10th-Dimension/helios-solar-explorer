import type { GalaxyRecord } from './galaxies';

const KPC_TO_LY = 3261.563777;
export type NebulaHostScale = {
  adoptedDiameterLy: number;
  sourceDiameterLy: number;
  sourceRangeLy?: readonly [number, number];
  definition: string;
  adoptionNote: string;
  source: string;
  sourceTitle: string;
  checked: string;
};
/** Physical calibration of the normalized 12-unit host reference span.
 * These rounded outreach sizes are not common-isophote measurements or halo edges.
 * model.radius remains solely the legacy shape-generation parameter.
 */
export const nebulaHostScales: Readonly<Record<string, NebulaHostScale>> = {
  'milky-way': {
    adoptedDiameterLy: 32 * KPC_TO_LY,
    sourceDiameterLy: 100000,
    definition:
      'Approximate stellar-disk diameter; not the stellar halo or dark-matter halo.',
    adoptionNote:
      'NASA describes a stellar disk about 100,000 light-years across. This frame retains its existing 32 kpc reference span (about 104,000 light-years), a roughly 4% modeling approximation, to keep the Sun and local-star coordinate bridge consistent. It is not a new measured disk diameter.',
    source: 'https://imagine.gsfc.nasa.gov/science/objects/milkyway1.html',
    sourceTitle: 'NASA/Goddard: The Milky Way Galaxy',
    checked: '2026-11-11',
  },
  lmc: {
    adoptedDiameterLy: 14000,
    sourceDiameterLy: 14000,
    definition:
      'Approximate galaxy span in ESO’s visible-light description. The source does not specify an isophote, fitted edge, or halo boundary.',
    adoptionNote:
      'The normalized host reference span adopts ESO’s approximate 14,000-light-year diameter. This calibrates cloud sizes, projected offsets and camera distances together; the existing irregular luminous shape remains illustrative.',
    source: 'https://www.eso.org/public/news/eso1816/',
    sourceTitle: 'ESO: A Crowded Neighbourhood',
    checked: '2026-11-11',
  },
  m33: {
    adoptedDiameterLy: 60000,
    sourceDiameterLy: 60000,
    sourceRangeLy: [50000, 60000],
    definition:
      'Approximate luminous spiral-galaxy span in ESO’s photographic description. No formal surface-brightness boundary or halo diameter is specified.',
    adoptionNote:
      'ESO gives approximately 50,000–60,000 light-years across. The frame adopts 60,000 light-years, the upper end of that descriptive range, not an exact measurement or statistical uncertainty limit.',
    source: 'https://www.eso.org/public/images/b13/',
    sourceTitle: 'ESO: The Triangulum Galaxy',
    checked: '2026-11-11',
  },
};
export function hostScaleEvidence(host: Pick<GalaxyRecord, 'id'>) {
  return nebulaHostScales[host.id];
}
export function hostDiameterLy(host: Pick<GalaxyRecord, 'id'>) {
  const reference = hostScaleEvidence(host);
  if (!reference)
    throw new Error(`No sourced nebula host scale for ${host.id}`);
  return reference.adoptedDiameterLy;
}
export function hostPhysicalRadiusKpc(host: Pick<GalaxyRecord, 'id'>) {
  return hostDiameterLy(host) / (2 * KPC_TO_LY);
}
