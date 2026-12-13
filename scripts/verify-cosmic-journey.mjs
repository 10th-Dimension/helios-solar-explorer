import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as THREE from 'three';
import * as journey from '../app/cosmicJourney.ts';
import { traceNullOrbit } from '../app/lensPhysics.ts';
import {
  galaxyCatalog,
  galaxyPosition,
  atlasPosition,
} from '../app/galaxies.ts';
const require = createRequire(import.meta.url),
  exports = {};
new Function(
  'require',
  'exports',
  ts.transpileModule(
    fs.readFileSync(new URL('../app/ScaleBridge.ts', import.meta.url), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
)(
  (id) =>
    id === './cosmicJourney' ? journey : id === 'three' ? THREE : require(id),
  exports,
);

assert.equal(journey.bridgeWeight(0), 0);
assert.equal(journey.bridgeWeight(journey.GALAXY_REVEAL_OUT), 1);
assert.ok(
  journey.bridgeWeight(journey.BRIDGE_OUT) < 0.5,
  'The stellar background must survive the handoff deep inside the Milky Way',
);
let prev = 0;
for (let i = 0; i < 1000; i++) {
  let w = journey.bridgeWeight((journey.GALAXY_REVEAL_OUT * i) / 999);
  assert.ok(w >= prev && w >= 0 && w <= 1);
  prev = w;
}
for (const p of [
  [0, 0, 0],
  [12000, 810, -1234],
  [-65000, 35000, 1],
]) {
  const v = new THREE.Vector3(...p),
    out = exports.fromGalaxyFrame(exports.toGalaxyFrame(v));
  assert.ok(
    out.distanceTo(v) < 1e-8,
    'Reversible double-precision frame transform',
  );
}
assert.deepEqual(
  exports.toGalaxyFrame(new THREE.Vector3()).toArray(),
  journey.SUN_ANCHOR,
);
const localCamera = new THREE.PerspectiveCamera();
localCamera.position.set(12000, 810, -1234);
localCamera.lookAt(0, 0, 0);
const galacticCamera = new THREE.PerspectiveCamera();
galacticCamera.position.copy(exports.toGalaxyFrame(localCamera.position));
galacticCamera.up.copy(exports.galaxyFrameUp(0));
galacticCamera.lookAt(exports.toGalaxyFrame(new THREE.Vector3()));
assert.ok(
  galacticCamera.quaternion.angleTo(
    exports.localFrameRotation.clone().multiply(localCamera.quaternion),
  ) < 1e-7,
  'The interface preserves screen orientation as well as position and target',
);
assert.deepEqual(exports.galaxyFrameUp(1).toArray(), [0, 1, 0]);
for (const g of galaxyCatalog.filter(
  (g) => g.kind === 'galaxy' && g.id !== 'milky-way',
)) {
  const rendered = exports
    .atlasToGalactic(atlasPosition(g))
    .sub(new THREE.Vector3().fromArray(journey.SUN_ANCHOR))
    .normalize();
  const direction = new THREE.Vector3()
    .fromArray(galaxyPosition(g))
    .applyQuaternion(exports.localFrameRotation)
    .normalize();
  assert.ok(
    rendered.distanceTo(direction) < 1e-12,
    `${g.id}: compressed direction is preserved from the Sun in the Galactic frame`,
  );
}
const ra = (266.416816625 * Math.PI) / 180,
  dec = (-29.0078249722 * Math.PI) / 180,
  d = journey.SUN_RADIUS_KPC * 3261.563777 * 148;
const gc = new THREE.Vector3(
  d * Math.cos(dec) * Math.cos(ra),
  d * Math.sin(dec),
  -d * Math.cos(dec) * Math.sin(ra),
);
assert.ok(
  exports.toGalaxyFrame(gc).length() < 1e-12,
  'Sgr A* direction, distance and Sun height agree with the Galactic origin',
);
assert.equal(traceNullOrbit([0, 0, 80], [0, 0, -1]).captured, true);
assert.equal(traceNullOrbit([2.58, 0, 80], [0, 0, -1]).captured, true);
assert.equal(
  traceNullOrbit([2.62, 0, 80], [0, 0, -1]).captured,
  false,
  'Near-infinity critical impact lies close to sqrt(27)/2 rs',
);
let previous = Infinity;
for (const b of [3, 6, 12, 24]) {
  const ray = traceNullOrbit([b, 0, 80], [0, 0, -1]);
  assert.equal(ray.captured, false);
  const angle = Math.acos(-ray.direction[2] / Math.hypot(...ray.direction));
  assert.ok(angle < previous);
  previous = angle;
}
const coarse = traceNullOrbit([3, 0, 80], [0, 0, -1], 0.035),
  fine = traceNullOrbit([3, 0, 80], [0, 0, -1], 0.0175);
assert.ok(
  Math.hypot(...coarse.direction.map((v, i) => v - fine.direction[i])) < 0.003,
  'Leapfrog reference converges away from the critical curve',
);
console.log(
  'Cosmic journey: reversible ICRS/Galactic bridge, continuous overlap, sourced Sun/center consistency, capture/escape threshold, deflection and convergence pass.',
);

assert.equal(journey.BLACK_HOLE_HOST_SCALE, 1 / 256);
assert.ok(
  (11 * journey.BLACK_HOLE_HOST_SCALE) / 6 < 0.01,
  'Disk occupies less than one percent of the host radius',
);
assert.ok(
  journey.BLACK_HOLE_ENTER <
    journey.BLACK_HOLE_EXIT * journey.BLACK_HOLE_HOST_SCALE,
  'Reversible nucleus boundary has hysteresis',
);
assert.equal(journey.blackHoleSkyWeight(80), 0);
assert.equal(journey.blackHoleSkyWeight(30), 1);
for (let r = 30; r <= 80; r += 0.01)
  assert.ok(
    journey.blackHoleSkyWeight(r) >= 0 && journey.blackHoleSkyWeight(r) <= 1,
  );

assert.equal(journey.blackHoleVisibility(14), 1);
assert.equal(
  journey.blackHoleVisibility(Math.hypot(16, 4.5, 24) * 1.55),
  1,
  'Default mobile close-up remains fully visible',
);
assert.equal(journey.blackHoleVisibility(48), 1);
assert.equal(journey.blackHoleVisibility(72), 0.5);
assert.equal(journey.blackHoleVisibility(96), 0);
assert.equal(
  journey.blackHoleVisibility(10000),
  0,
  'Galaxy views have no black-hole dot',
);
let visibility = 1;
for (let r = 0; r < 150; r += 0.01) {
  const v = journey.blackHoleVisibility(r);
  assert.ok(v >= 0 && v <= visibility + 1e-12);
  visibility = v;
}
