import { diskPortrait } from './galaxyPortrait.ts';
import raw from '../data/galaxy-library.json' with { type: 'json' };
import type { GalaxyId, GalaxyRecord } from './galaxies';

type Distance = {
  value: number | null;
  unit: string;
  range: { lower: number; upper: number } | null;
  uncertainty?: { symmetric?: number } | null;
  method?: string | null;
  sources: string[];
};
type Coordinates = {
  raDeg: number;
  decDeg: number;
  frame: string;
  reference: string;
  source: string;
};
type Reference = {
  url: string;
  footprint?: string | null;
  assetCredit?: string | null;
  assetLicense?: string | null;
  rightsStatus: string;
};
type Target = {
  id?: string;
  appId: string;
  name: string;
  aliases?: string[];
  sample?: string;
  distance: Distance;
  morphology?: string | null;
  catalogMorphology?: { value: string; reference: string; source: string };
  inclinationDeg?: number | null;
  positionAngleDeg?: number | null;
  orientationSource?: string;
  coordinates: Coordinates;
  references: Reference[];
  blackHoleEvidence?: string | null;
  caveats?: string[];
};
type Mass = {
  value: number | null;
  range: { lower: number; upper: number } | null;
  uncertainty: {
    symmetric?: number;
    lower?: number;
    upper?: number;
    plus?: number;
    minus?: number;
    type?: string;
  } | null;
  method: string | null;
  publicationYear: number | null;
  sources: string[];
};
type Pair = {
  id: string;
  name: string;
  host: string;
  hostRecordId: string | null;
  massSolar: Mass;
  evidence: string;
  alternativeMasses: {
    value: number;
    method?: { value: string | null };
    publication_year?: { value: number | null };
    status?: string;
    source_urls?: string[];
    verification_note?: string;
  }[];
  references: Reference[];
  physicalReference: {
    definition: string;
    diameter: {
      value: number | null;
      range: { lower: number; upper: number } | null;
      unit: string;
    };
    relative_to_sgr_a_star: {
      value: number | null;
      range: { lower: number; upper: number } | null;
    };
  };
};
const facts = raw as unknown as {
  galaxyTargets: Target[];
  extraHosts: Target[];
  blackHolePairs: Pair[];
  coordinateNotes: string;
  nedAcknowledgement: string;
};
const hosts: Record<string, GalaxyId> = {
  M31: 'm31',
  M87: 'm87',
  'NGC 5128': 'ngc-5128',
  M81: 'm81',
  'NGC 4258': 'm106',
  M104: 'm104',
  Circinus: 'circinus',
  'NGC 3115': 'ngc-3115',
  'NGC 1600': 'ngc-1600',
  'NGC 1068': 'm77',
  'NGC 1277': 'ngc-1277',
  'NGC 4151': 'ngc-4151',
};
const LY_PER_KPC = 3261.563777;
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
function number(n: number) {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
function distanceValue(d: Distance) {
  return d.value ?? d.range?.lower;
}
function kpc(d: Distance) {
  const value = distanceValue(d);
  if (value === undefined || !(value > 0))
    throw new Error('A destination requires a sourced positive distance.');
  return d.unit === 'Mpc'
    ? value * 1000
    : d.unit === 'million light-years'
      ? (value * 1e6) / LY_PER_KPC
      : d.unit === 'light-year'
        ? value / LY_PER_KPC
        : NaN;
}
function distanceFields(d: Distance) {
  const f =
    d.unit === 'Mpc'
      ? 1000
      : d.unit === 'million light-years'
        ? 1e6 / LY_PER_KPC
        : 1 / LY_PER_KPC;
  return {
    ...(d.range
      ? {
          distanceRangeKpc: [d.range.lower * f, d.range.upper * f] as [
            number,
            number,
          ],
        }
      : {}),
    ...(d.uncertainty?.symmetric
      ? { distanceUncertaintyKpc: d.uncertainty.symmetric * f }
      : {}),
  };
}
function distanceNote(d: Distance) {
  const range = d.range;
  return (
    (range
      ? `Published source range ${number(range.lower)}–${number(range.upper)} ${d.unit}. The schematic atlas uses ${number(distanceValue(d)!)} ${d.unit} as its navigation anchor, not a new preferred measurement. `
      : `Adopted ${number(d.value!)}${d.uncertainty?.symmetric ? ' ± ' + number(d.uncertainty.symmetric) : ''} ${d.unit}. `) +
    (d.method
      ? `Distance method: ${d.method}. `
      : 'Rounded source-specific estimate; no precision or uncertainty was supplied in this research. ') +
    (range
      ? 'The range is not asserted to be a statistical confidence interval.'
      : '')
  );
}
/** Gentle presentation compression, never an inferred physical disk dimension. */
export function illustrativeBlackHoleScale(m: Mass) {
  const mass = m.value ?? Math.sqrt(m.range!.lower * m.range!.upper);
  return Math.max(0.9, Math.min(1.1, 1 + 0.025 * Math.log10(mass / 4000000)));
}
export function formatBlackHoleMass(m: Mass) {
  let text =
    m.value !== null
      ? `${number(m.value)} solar masses`
      : `${number(m.range!.lower)}–${number(m.range!.upper)} solar masses`;
  const u = m.uncertainty;
  if (u?.symmetric) text += ` ± ${number(u.symmetric)}`;
  if (u?.plus && u?.minus)
    text += ` (+${number(u.plus)} / −${number(u.minus)})`;
  if (u?.lower && u?.upper)
    text += `; broader modeled range ${number(u.lower)}–${number(u.upper)}`;
  return (
    text +
    `. ${m.method ?? 'Source-specific estimate'}${m.publicationYear ? ' (' + m.publicationYear + ')' : ''}. ${u?.type ?? 'No unified latest-mass ranking is implied.'}`
  );
}
function form(g: Target): GalaxyRecord['model']['form'] {
  if (g.appId === 'cartwheel') return 'ring';
  if (g.appId === 'antennae') return 'interacting';
  if (g.appId === 'ngc-5128') return 'dust-elliptical';
  if (g.appId === 'm82' || g.appId === 'ngc-253') return 'starburst';
  if (g.appId === 'ngc-3115' || g.appId === 'ngc-1277') return 'lenticular';
  const m = g.morphology ?? g.catalogMorphology?.value ?? '';
  if (/elliptical|^E\d/.test(m)) return 'elliptical';
  if (/irregular|^I[B0]/i.test(m)) return 'irregular';
  if (/SAB|SB|barred/i.test(m)) return 'barred';
  return 'spiral';
}
function seed(id: string) {
  return [...id].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 29) >>> 0;
}
const names: Record<string, string> = {
  m51: 'Whirlpool',
  m81: 'Messier 81',
  m101: 'Pinwheel',
  m82: 'Cigar',
  smc: 'Small Magellanic Cloud',
  'ngc-6822': 'Barnard’s Galaxy',
  'ngc-253': 'Sculptor',
  'ngc-5128': 'Centaurus A',
  cartwheel: 'Cartwheel',
  antennae: 'Antennae',
  m106: 'Messier 106',
  m77: 'Messier 77',
  circinus: 'Circinus Galaxy',
};
function galaxyRecord(g: Target): GalaxyRecord {
  const f = form(g);
  const portrait = diskPortrait(g.appId);
  const i = g.coordinates;
  if (!i || !Number.isFinite(i.raDeg) || !Number.isFinite(i.decDeg))
    throw new Error('Unverified coordinates: ' + g.appId);
  const baseMorphology =
    g.morphology ?? g.catalogMorphology?.value ?? 'Sourced galaxy host';
  const ring =
    portrait?.ring ||
    (
      { 'ngc-1433': 0.45, 'ngc-3351': 0.33, 'ngc-1512': 0.55 } as Record<
        string,
        number
      >
    )[g.appId];
  const morphology = ring
    ? 'Barred spiral with rings · ' + baseMorphology
    : baseMorphology;
  const bulge =
    g.appId === 'm81'
      ? 0.36
      : /(?:^|\s)(?:cd|dm|c|d)(?:\s|$)/i.test(baseMorphology)
        ? 0.1
        : /(?:^|\s)a(?:\s|$)/i.test(baseMorphology)
          ? 0.42
          : 0.24;
  const caveat =
    g.appId === 'antennae'
      ? 'The destination uses NGC4038’s catalog center as its sky anchor. The two bodies and tidal tails are an interpretive scene; their depth and orbital history are not measured by an image. '
      : g.appId === 'cartwheel'
        ? 'The ring and spokes are modeled; individual-star detail and collision history are not recovered. '
        : g.appId === 'm51'
          ? 'The generated disk does not reconstruct the companion’s depth or orbit. '
          : '';
  return {
    id: g.appId as GalaxyId,
    name: names[g.appId] ?? g.name,
    alias: [g.name, ...(g.aliases ?? [])].filter(Boolean).join(' · '),
    kind: 'galaxy',
    morphology,
    raDeg: i.raDeg,
    decDeg: i.decDeg,
    coordinateBibcode: i.reference,
    coordinateFrame: i.frame,
    coordinateSource: i.source,
    distanceKpc: kpc(g.distance),
    ...distanceFields(g.distance),
    distanceNote: distanceNote(g.distance),
    distanceSource: g.distance.sources[0],
    reference: g.references[0].url,
    sourceGroup:
      g.sample === 'phangs_initial_19'
        ? 'PHANGS-JWST'
        : 'Nearby galaxies & black-hole hosts',
    description: `${morphology}. ${caveat}Statistical stars, dust, depth and unseen structure are original illustrative models, not a resolved three-dimensional survey.${facts.blackHolePairs.some((b) => hosts[b.host] === g.appId) ? ' Its documented central black hole is separately visitable.' : g.blackHoleEvidence && !/pair record|record_id/.test(g.blackHoleEvidence) ? ' ' + plain(g.blackHoleEvidence) : ''}`,
    ...(g.positionAngleDeg != null && g.inclinationDeg != null
      ? {
          orientation: {
            inclination: g.inclinationDeg,
            pa: g.positionAngleDeg,
            source: g.orientationSource!,
          },
        }
      : {}),
    model: {
      form: f,
      radius:
        f === 'irregular'
          ? 5
          : f === 'elliptical' || f === 'dust-elliptical'
            ? 35
            : 16,
      seed: seed(g.appId),
      phase: (seed(g.appId) % 6283) / 1000,
      ...(ring ? { ring } : {}),
      arms: portrait?.arms ?? (f === 'spiral' || f === 'barred' ? 2 : 0),
      bulge:
        f === 'elliptical' || f === 'dust-elliptical'
          ? 1
          : f === 'lenticular'
            ? 0.75
            : f === 'irregular'
              ? 0.08
              : f === 'ring'
                ? 0.16
                : (portrait?.bulge ?? bulge),
    },
  };
}
export function buildGalaxyLibrary(
  existing: readonly GalaxyRecord[],
): GalaxyRecord[] {
  const records: GalaxyRecord[] = [];
  const known = new Set(existing.map((g) => g.id));
  for (const g of [...facts.galaxyTargets, ...facts.extraHosts])
    if (!known.has(g.appId as GalaxyId)) {
      const r = galaxyRecord(g);
      records.push(r);
      known.add(r.id);
    }
  const all = [...existing, ...records];
  for (const b of facts.blackHolePairs) {
    const parent = hosts[b.host];
    const id = (parent + '-bh') as GalaxyId;
    if (known.has(id)) continue;
    const host = all.find((g) => g.id === parent);
    if (!host)
      throw new Error('Black hole requires its sourced host: ' + b.name);
    records.push({
      id,
      name: b.name,
      alias: host.name + ' · central black hole',
      kind: 'black-hole',
      morphology: 'Supermassive black hole',
      parent,
      raDeg: host.raDeg,
      decDeg: host.decDeg,
      coordinateFrame: host.coordinateFrame ?? 'ICRS J2000',
      coordinateSource:
        host.coordinateSource ??
        'https://simbad.cfa.harvard.edu/simbad/sim-tap/',
      coordinateBibcode:
        host.coordinateBibcode +
        ' (host-center display anchor; separate black-hole astrometry not imported)',
      distanceKpc: host.distanceKpc,
      distanceRangeKpc: host.distanceRangeKpc,
      distanceUncertaintyKpc: host.distanceUncertaintyKpc,
      distanceNote:
        'Uses the host galaxy’s adopted distance. ' + host.distanceNote,
      distanceSource: host.distanceSource,
      reference: b.massSolar.sources[0],
      mass: formatBlackHoleMass(b.massSolar),
      presentationScale: illustrativeBlackHoleScale(b.massSolar),
      sourceGroup: 'Evidenced black-hole hosts',
      description:
        plain(b.evidence) +
        ' The shared close-up is illustrative, not a resolved horizon photograph. Disk brightness, extent, spin and viewing geometry are not inferred from mass alone.',
      model: {
        form: 'black-hole',
        radius: 7,
        seed: seed(id),
        arms: 0,
        bulge: 0,
      },
    });
    known.add(id);
  }
  return records;
}
export function libraryEvidence(id: GalaxyId) {
  const target =
    facts.galaxyTargets.find((g) => g.appId === id) ??
    facts.extraHosts.find((g) => g.appId === id);
  const pair = facts.blackHolePairs.find((b) => hosts[b.host] + '-bh' === id);
  return { target, pair };
}
export const libraryCoordinateNotes = facts.coordinateNotes;
export const libraryNedAcknowledgement = facts.nedAcknowledgement;
