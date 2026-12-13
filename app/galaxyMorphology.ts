import type { GalaxyRecord } from './galaxies';

// Preserve the six approved legacy shader profiles exactly. New records must use
// a declared morphology profile; an unknown ID must never become the Milky Way.
const legacyProfiles: Readonly<Record<string, number>> = {
  'milky-way': 0,
  m31: 1,
  m33: 2,
  lmc: 3,
  m87: 4,
  m104: 5,
};
const morphologyProfiles: Record<GalaxyRecord['model']['form'], number> = {
  spiral: 6,
  barred: 7,
  irregular: 8,
  elliptical: 9,
  lenticular: 10,
  ring: 11,
  interacting: 12,
  starburst: 13,
  'dust-elliptical': 14,
  sombrero: 5,
  'black-hole': -1,
  nebula: -1,
};
export function galaxyShaderKind(g: GalaxyRecord) {
  if (g.kind !== 'galaxy')
    throw new Error('A black hole has no galaxy density profile.');
  return legacyProfiles[g.id] ?? morphologyProfiles[g.model.form];
}
export const GALAXY_DETAIL_CACHE_LIMIT = 4;
export const galaxyAtlasStarCount = (compact: boolean) =>
  compact ? 2000 : 4000;
export const galaxyDetailStarCount = (compact: boolean) =>
  compact ? 48000 : 125000;
