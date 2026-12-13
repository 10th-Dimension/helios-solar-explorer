import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogObjects } from '../app/catalog.ts';
import { getDestinationBody } from '../app/destinationSystems.ts';
import { destinationInspectionNavigation } from '../app/destinationNavigation.ts';
import { localInspectionArrival, localInspectionDockTop } from '../app/localInspectionArrival.ts';
assert.equal(localInspectionDockTop(1920, 855, { left: 20, right: 360, top: 506 }), undefined);
assert.equal(localInspectionDockTop(390, 844, { left: 20, right: 370, top: 600 }), 600);
assert.equal(localInspectionDockTop(844, 390, { left: 20, right: 360, top: 280 }), 280);
assert.equal(localInspectionDockTop(1920, 855, { left: 1500, right: 1900, top: 506 }), undefined);
assert.equal(localInspectionDockTop(1920, 855, { left: 700, right: 1100, top: 506 }), 506);
assert.equal(localInspectionDockTop(1920, 855), undefined);
const proximaFit = localInspectionArrival(4.5, 'CATALOG_STAR', 1920/855, 855,
  localInspectionDockTop(1920, 855, { left: 20, right: 360, top: 506 }));
assert.ok(proximaFit.fits);
assert.ok(proximaFit.distance < 48.6);
const proximaDisk = 855 * 4.5 / Math.sqrt(proximaFit.distance ** 2 - 4.5 ** 2)
  / Math.tan(proximaFit.fov * Math.PI / 360);
assert.ok(proximaDisk > 300 && proximaDisk < 400);
const ids = catalogObjects.filter((x) => x.id !== 'sol');
assert.equal(ids.length, 106);
let cases = 0;
for (const item of ids) {
  const entry = getDestinationBody(item.id);
  assert.ok(entry, item.id);
  const b = entry.body;
  for (const [w, h] of [
    [1920, 855],
    [390, 844],
    [844, 390],
    [320, 568],
    [2560, 1440],
    [100, 1000],
  ])
    for (const dock of [0.78, 0.68, 0.48]) {
      const x = localInspectionArrival(
        b.render.radius,
        b.kind,
        w / h,
        h,
        h * dock,
      );
      assert.ok(Number.isFinite(x.distance) && Number.isFinite(x.fov));
      assert.ok(x.fov >= 32 && x.fov <= 60);
      assert.ok(x.distance > x.extent);
      assert.equal(
        destinationInspectionNavigation(b.render.radius, x.distance).released,
        false,
        item.id,
      );
      if (x.fits) {
        const half =
          x.extent /
          Math.sqrt(x.distance * x.distance - x.extent * x.extent) /
          Math.tan((x.fov * Math.PI) / 360);
        assert.ok(half <= (0.86 * w) / h + 1e-9);
        assert.ok(h * (0.5 + half * 0.5) + 16 <= h * dock + 1e-8);
      }
      if (dock === 0.48)
        assert.equal(
          x.fits,
          false,
          'Cannot guarantee centered fit if dock crosses center',
        );
      cases++;
    }
}
const s = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
assert.match(s, /\blocalInspectionArrival\(\s*planet\.renderRadius,\s*'EXOPLANET',/);
// Two explicit arrivals plus the new reentry-envelope measurement.
assert.equal((s.match(/localInspectionArrival\(/g) || []).length, 3);
assert.equal((s.match(/localInspectionDockTop\(/g) || []).length, 2);
assert.ok(s.includes('planet.hostStarId !== arrivedStellarRef.current'));
assert.ok(
  s.includes(
    'group.userData.destinationAnchorId !== arrivedStellarRef.current',
  ),
);
assert.ok(s.includes("targetDomain: 'exoplanet'"));
assert.ok(s.includes("targetDomain: 'system-object'"));
for (const bad of [0, -1, NaN, Infinity]) {
  const x = localInspectionArrival(bad, 'EXOPLANET', bad, bad, bad);
  assert.ok(Number.isFinite(x.distance) && Number.isFinite(x.fov));
}
console.log(
  `Local arrival: ${ids.length} actual catalog IDs, ${cases} aspect/dock cases; finite, bounded FOV, no release, guaranteed projected fit when fits=true. GPU/UI acceptance pending.`,
);
