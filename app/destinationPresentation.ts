import type { DestinationSystemRecord } from './destinationSystems';
import { nearbyCatalog } from './nearbyCatalog.ts';
import {
  getStellarObject,
  getStellarSystem,
  type StellarObjectRecord,
} from './stellar.ts';

const isCompositeAnchor = (id: string) =>
  nearbyCatalog.find((row) => row.id === id)?.componentPolicy ===
  'UNRESOLVED_SOURCE_ANCHOR';

/** Presentation only: one catalog anchor does not imply one physical object. */
export function destinationNarrative(destination: DestinationSystemRecord) {
  const anchor = getStellarObject(destination.anchorObjectId);
  const architecture = getStellarSystem(
    destination.stellarSystemId,
  )?.architecture;
  if (isCompositeAnchor(destination.anchorObjectId)) {
    const family =
      architecture === 'binary'
        ? 'BINARY SYSTEM'
        : architecture === 'multiple'
          ? 'MULTIPLE SYSTEM'
          : 'CATALOG SYSTEM';
    return {
      label: family + ' · COMPOSITE CATALOG ANCHOR',
      headline:
        anchor?.objectClass === 'BROWN_DWARF'
          ? 'A brown-dwarf system, shown as one catalog anchor.'
          : 'A system represented by one catalog anchor.',
      guidance:
        'This scene uses a composite catalog entry. Components, separation and orbit are not resolved in this view.',
    };
  }
  return {
    label: destination.kind.replaceAll('_', ' '),
    headline: destination.headline,
    guidance: destination.guidance,
  };
}

export function stellarInspectionLabel(
  object: Pick<StellarObjectRecord, 'id' | 'objectClass'>,
) {
  if (isCompositeAnchor(object.id)) return 'INSPECT CATALOG ANCHOR';
  if (object.objectClass === 'BROWN_DWARF') return 'INSPECT BROWN DWARF';
  if (object.objectClass === 'WHITE_DWARF') return 'INSPECT WHITE DWARF';
  return 'INSPECT STAR';
}
