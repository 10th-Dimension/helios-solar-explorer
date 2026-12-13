import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  nebulaReferenceImage,
  nebulaReferenceAlt,
} from '../app/nebulaReferenceImages.ts';
import {
  galaxyCatalog,
  galaxyById,
  KPC_TO_LY,
  widerView,
} from '../app/galaxies.ts';
import { nebulae, nebulaEvidence } from '../app/nebulae.ts';
import {
  hostDiameterLy,
  hostPhysicalRadiusKpc,
  hostScaleEvidence,
} from '../app/nebulaHostScale.ts';

const ids = [
  'orion-nebula',
  'pillars-of-creation',
  'cosmic-cliffs',
  'horsehead-nebula',
  'tarantula-nebula',
  'ngc-604',
];
assert.deepEqual(
  nebulae.map((n) => n.id),
  ids,
);
assert.equal(galaxyCatalog.filter((g) => g.kind === 'nebula').length, 6);
assert.equal(
  new Set(galaxyCatalog.map((g) => g.id)).size,
  galaxyCatalog.length,
);
for (const id of ids) {
  const g = galaxyById(id),
    evidence = nebulaEvidence(id),
    host = galaxyById(g.parent);
  assert(g && evidence && host);
  assert.equal(host.kind, 'galaxy');
  assert.equal(widerView(id), host.id);
  assert.equal(g.model.form, 'nebula');
  assert.equal(g.nebula.extentLy, evidence.extentLy);
  assert.equal(g.nebula.depthLy, evidence.depthLy);
  assert(g.nebula.extentLy > 0 && g.nebula.depthLy > 0);
  assert(Math.abs(g.model.radius * 2 * KPC_TO_LY - g.nebula.extentLy) < 1e-9);
  assert(g.nebula.extentLy < 2 * host.model.radius * KPC_TO_LY);
  assert(g.raDeg >= 0 && g.raDeg < 360 && Math.abs(g.decDeg) <= 90);
  assert.equal(g.coordinateSource, evidence.image.url);
  assert(evidence.facts.length >= 3);
  for (const fact of evidence.facts)
    assert(fact.text && fact.source.startsWith('https://'));
  assert(evidence.image.credit && evidence.image.policy.startsWith('https://'));
  assert(evidence.image.reuse.includes('Creative Commons Attribution 4.0'));
  assert(
    evidence.footprint &&
      evidence.scaleNote &&
      evidence.referenceFootprint &&
      evidence.placement,
  );
  assert(g.distanceNote.includes('No numerical uncertainty'));
  if (host.id === 'milky-way')
    assert.equal(g.distanceKpc, evidence.reportedDistanceLy / KPC_TO_LY);
  else {
    assert.equal(
      g.distanceKpc,
      host.distanceKpc,
      'External regions must retain host placement',
    );
    assert(evidence.placement.includes('zero additional line-of-sight offset'));
    assert(g.distanceNote.includes('not a line-of-sight offset'));
  }
}
assert.equal(galaxyById('milky-way').model.radius, 16);
assert.equal(galaxyById('lmc').distanceKpc, 49.59);
assert.equal(galaxyById('m33').distanceKpc, 3000000 / KPC_TO_LY);
assert.deepEqual(
  nebulae.map((n) => n.extentLy),
  [24, 6.73, 16, 5, 1000, 1300],
);
assert(
  nebulaEvidence('pillars-of-creation').scaleNote.includes(
    '3 light-years tall',
  ),
);
assert(nebulaEvidence('cosmic-cliffs').footprint.includes('neither the whole'));
assert(nebulaEvidence('horsehead-nebula').scaleNote.includes('1,500'));
assert(nebulaEvidence('tarantula-nebula').scaleNote.includes('lower bound'));
assert(nebulaEvidence('ngc-604').referenceFootprint.includes('1,715'));
const coords = [
  [83.790541667, -5.413977778],
  [274.726208333, -13.843236111],
  [159.212625, -58.620016667],
  [85.254125, -2.453311111],
  [84.698375, -69.095266667],
  [23.641416667, 30.782533333],
];
ids.forEach((id, i) => {
  const g = galaxyById(id);
  assert(Math.abs(g.raDeg - coords[i][0]) < 1e-8);
  assert(Math.abs(g.decDeg - coords[i][1]) < 1e-8);
});
const info = readFileSync('app/NebulaInformation.tsx', 'utf8').replace(
  /\s+/g,
  ' ',
);
assert(info.includes('Distance / research source'));
assert(
  info.includes('artistic parameter, not an observed line-of-sight thickness'),
);
assert(info.includes('Picker markers and text labels are enlarged'));
assert(info.includes('Image credit:'));
assert(info.includes('Image-use policy'));
const navigator = readFileSync('app/GalaxyNavigator.tsx', 'utf8');
assert(navigator.includes("['all', 'galaxy', 'nebula', 'black-hole']"));
assert(navigator.includes('NebulaInformation record={g}'));
assert(navigator.includes('Explore nebulae'));
console.log(
  'Nebula catalog: six distinct sourced regions, scoped physical sizes, preserved host distances, field-center coordinates, credits, and fallback-readable science pass.',
);

// Host visual shape parameters and independently sourced physical spans are distinct.
for (const [id, diameter] of [
  ['milky-way', 32 * KPC_TO_LY],
  ['lmc', 14000],
  ['m33', 60000],
]) {
  const host = galaxyById(id),
    reference = hostScaleEvidence(host);
  assert.equal(hostDiameterLy(host), diameter);
  assert(
    Math.abs(hostPhysicalRadiusKpc(host) * 2 * KPC_TO_LY - diameter) < 1e-8,
  );
  assert(reference.source.startsWith('https://'));
  assert(
    reference.definition.length > 40 && reference.adoptionNote.length > 40,
  );
  assert.equal(reference.checked, '2026-11-11');
}
assert.equal(
  hostScaleEvidence(galaxyById('milky-way')).sourceDiameterLy,
  100000,
);
assert.equal(
  hostPhysicalRadiusKpc(galaxyById('milky-way')),
  16,
  'Preserve Sun and local-star bridge',
);
assert.deepEqual(
  hostScaleEvidence(galaxyById('m33')).sourceRangeLy,
  [50000, 60000],
);
assert.equal(
  hostScaleEvidence(galaxyById('lmc')).source,
  'https://www.eso.org/public/news/eso1816/',
);
assert.equal(
  hostScaleEvidence(galaxyById('m33')).source,
  'https://www.eso.org/public/images/b13/',
);
assert.equal(
  galaxyById('lmc').model.radius,
  5,
  'Legacy shape generator is unchanged',
);
assert.equal(galaxyById('m33').model.radius, 9);
assert(
  Math.abs(
    galaxyById('tarantula-nebula').nebula.extentLy /
      hostDiameterLy(galaxyById('lmc')) -
      1 / 14,
  ) < 1e-12,
);
assert(
  Math.abs(
    galaxyById('ngc-604').nebula.extentLy / hostDiameterLy(galaxyById('m33')) -
      1300 / 60000,
  ) < 1e-12,
);
assert.throws(
  () => hostDiameterLy(galaxyById('m31')),
  /No sourced nebula host scale/,
);
assert(info.includes('hostDiameterLy(host)'));
assert(navigator.includes('hostPhysicalRadiusKpc(host)'));
console.log(
  'Nebula host scale: source/adoption distinction, LMC14kly, M33 60kly, preserved32kpc Milky Way bridge and independent unchanged art parameters pass.',
);

for (const id of ids) {
  const asset = nebulaReferenceImage(id);
  assert(asset && asset.pixelsInspected && asset.credit && asset.license);
  assert(asset.path === `/nebula-references/${id}.jpg`);
  const bytes = readFileSync(`public${asset.path}`);
  assert.equal(bytes.length, asset.bytes);
  assert.equal(
    createHash('sha256').update(bytes).digest('hex').toUpperCase(),
    asset.sha256,
  );
  assert(nebulaReferenceAlt[id].length > 50);
  assert(
    asset.sourcePage.startsWith('https://') &&
      asset.licenseUrl.startsWith('https://'),
  );
}
assert(info.includes('View larger reference photograph'));
assert(info.includes('referenceImage.credit'));
assert(info.includes('referenceImage.licenseUrl'));
assert(!info.includes('not copied into or projected onto'));
console.log(
  'Six local reference previews: verified bytes and hashes, specific credits and licenses, descriptive alternative text, and larger-image links pass.',
);
