import assert from 'node:assert/strict';
import {
  solarInspectionArrival,
  solarInspectionNavigation,
} from '../app/solarInspection.ts';
import { solarSystem } from '../app/spatial.ts';
let count = 0;
for (const e of solarSystem.entities)
  for (const aspect of [
    0.05,
    0.1,
    0.25,
    390 / 844,
    844 / 390,
    1,
    1920 / 855,
    3,
    8,
  ]) {
    const x = solarInspectionArrival(e.id, e.renderRadius, aspect);
    assert.ok(
      Object.values(x).every(
        (v) => typeof v === 'boolean' || Number.isFinite(v),
      ),
    );
    assert.ok(x.fov >= 34 && x.fov <= 60);
    assert.ok(x.distance > x.extent);
    assert.equal(
      solarInspectionNavigation(e.renderRadius, x.distance).released,
      false,
    );
    const projected =
      x.extent /
      Math.sqrt(x.distance * x.distance - x.extent * x.extent) /
      Math.tan((x.fov * Math.PI) / 360);
    if (x.fits) assert.ok(projected <= Math.min(0.6, 0.9 * aspect) + 1e-9);
    if (aspect >= 390 / 844)
      assert.equal(x.fits, true, `${e.id} fits regular portrait/landscape`);
    count++;
  }
for (const bad of [0, -1, NaN, Infinity]) {
  const x = solarInspectionArrival('earth', bad, bad, bad);
  assert.ok(Number.isFinite(x.distance) && Number.isFinite(x.fov));
}
const sat = solarInspectionArrival('saturn', 4.1, 390 / 844);
assert.equal(sat.fov, 60);
assert.equal(sat.fits, true);
assert.equal(solarInspectionArrival('saturn', 4.1, 0.05).fits, false);
console.log(
  `${count} Solar arrival cases: finite bounded FOV, full extent in regular viewports, no automatic release even in extreme aspect; no manual zoom or navigation thresholds changed.`,
);
