import manifest from '../docs/NEBULA_REFERENCE_ASSETS.json' with { type: 'json' };
import type { GalaxyId } from './galaxies';

/** Local publisher-provided previews; credit/policy follow each actual asset. */
export function nebulaReferenceImage(id: GalaxyId) {
  return manifest.assets.find((asset) => asset.id === id);
}
export const nebulaReferenceAlt: Readonly<Record<string, string>> = {
  'orion-nebula':
    'Hubble reference photograph of Orion: bright central stars illuminate pink and green gas around dark, branching dust lanes.',
  'pillars-of-creation':
    'Webb composite reference photograph: elongated dusty pillars with bright rims rise through a dense star field.',
  'cosmic-cliffs':
    'Webb reference photograph of NGC 3324: a gold-brown, rugged cloud edge separates dark dusty material from a blue star-filled cavity.',
  'horsehead-nebula':
    'Hubble infrared reference photograph: a billowing dust column with a bright blue-white upper rim stands against a dark star field.',
  'tarantula-nebula':
    'Webb reference photograph of the Tarantula central region: clustered blue stars sit amid looping bright filaments and dark cavities.',
  'ngc-604':
    'Webb near-infrared reference photograph of NGC 604: an irregular red and pale-blue glowing cloud contains several dark cavities and many stars.',
};
