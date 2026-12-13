import * as THREE from 'three';
import assert from 'node:assert/strict';
import { catalogObjects } from '../app/catalog.ts';
import { destinationSystems } from '../app/destinationSystems.ts';
import {
  destinationApproachTarget,
  destinationInspectionNavigation,
  destinationSystemNavigation,
} from '../app/destinationNavigation.ts';

// All data cases exercise the production helpers; rendered input/pose ownership
// is deliberately verified separately in neighborhood-navigation.spec.ts.
const objects = new Set();
const kinds = new Set();
const roles = new Set();
let samples = 0;
for (const system of destinationSystems) {
  const initial = destinationSystemNavigation(system, 0);
  assert(
    Number.isFinite(initial.fadeStart) && Number.isFinite(initial.exitDistance),
    system.id,
  );
  assert(
    initial.fadeStart > system.arrivalStandOff,
    system.id + ': arrival is fully resolved',
  );
  assert(
    initial.exitDistance > initial.fadeStart,
    system.id + ': nonzero crossfade interval',
  );
  assert(
    initial.exitDistance < 12000,
    system.id + ': neighborhood precedes galactic handoff',
  );
  assert.equal(initial.reveal, 1);
  assert.equal(initial.released, false);
  assert.equal(
    destinationSystemNavigation(system, initial.fadeStart).reveal,
    1,
  );
  assert.equal(
    destinationSystemNavigation(system, initial.exitDistance - 1e-7).released,
    false,
  );
  assert.equal(
    destinationSystemNavigation(system, initial.exitDistance).released,
    true,
  );
  assert.equal(
    destinationSystemNavigation(system, initial.exitDistance).reveal,
    0,
  );
  assert.equal(destinationSystemNavigation(system, 18000).reveal, 0);
  assert.equal(destinationSystemNavigation(system, Infinity).released, true);
  assert.equal(destinationSystemNavigation(system, -1).reveal, 1);
  const midpoint = (initial.fadeStart + initial.exitDistance) / 2;
  assert(
    Math.abs(destinationSystemNavigation(system, midpoint).reveal - 0.5) <
      1e-12,
  );
  const outward = [];
  for (let step = 0; step <= 1000; step++) {
    const distance = (initial.exitDistance * 1.2 * step) / 1000;
    const result = destinationSystemNavigation(system, distance);
    assert(Number.isFinite(result.reveal), system.id + ': finite reveal');
    assert(
      result.reveal >= 0 && result.reveal <= 1,
      system.id + ': bounded reveal',
    );
    assert.equal(result.released, distance >= initial.exitDistance);
    if (step) {
      assert(
        result.reveal <= outward[step - 1] + 1e-12,
        system.id + ': monotonic outward',
      );
      assert(
        outward[step - 1] - result.reveal < 0.01,
        system.id + ': no reveal discontinuity',
      );
    }
    outward.push(result.reveal);
    samples++;
  }
  // Simulated interruption/reversal is history-independent: the same distance
  // restores exactly the same reveal, not a latched irreversible state.
  for (let step = 1000; step >= 0; step--) {
    const distance = (initial.exitDistance * 1.2 * step) / 1000;
    assert.equal(
      destinationSystemNavigation(system, distance).reveal,
      outward[step],
    );
  }
  const epsilon = (initial.exitDistance - initial.fadeStart) * 1e-5;
  assert(
    1 -
      destinationSystemNavigation(system, initial.fadeStart + epsilon).reveal <
      1e-8,
  );
  assert(
    destinationSystemNavigation(system, initial.exitDistance - epsilon).reveal <
      1e-8,
  );
  for (const body of system.bodies) {
    objects.add(body.objectId);
    kinds.add(body.kind);
    roles.add(body.role);
    const inspection = destinationInspectionNavigation(body.render.radius, 0);
    const approach =
      body.kind === 'EXOPLANET'
        ? Math.hypot(
            Math.max(6.5, body.render.radius * 7.4),
            body.render.radius * 0.45,
          )
        : Math.hypot(
            Math.max(
              9,
              body.render.radius * (body.kind === 'WHITE_DWARF' ? 14 : 5.5),
            ),
            body.render.radius * 0.4,
          );
    assert(Number.isFinite(inspection.exitDistance));
    assert(
      inspection.exitDistance > approach,
      body.objectId + ': approach cannot immediately release',
    );
    assert.equal(inspection.released, false);
    assert.equal(
      destinationInspectionNavigation(
        body.render.radius,
        inspection.exitDistance - 1e-7,
      ).released,
      false,
    );
    assert.equal(
      destinationInspectionNavigation(
        body.render.radius,
        inspection.exitDistance,
      ).released,
      true,
    );
    assert.equal(
      destinationInspectionNavigation(body.render.radius, 18000).released,
      true,
    );
    assert.equal(
      destinationInspectionNavigation(body.render.radius, approach).released,
      false,
    );
    assert(
      Math.hypot(...body.render.position) + inspection.exitDistance <
        initial.exitDistance,
      body.objectId + ': body release leaves room for the containing system',
    );
  }
}
assert.deepEqual(
  [...objects].sort(),
  catalogObjects
    .filter((object) => object.id !== 'sol')
    .map((object) => object.id)
    .sort(),
  'Every real catalog destination is covered, including companions and planets',
);
assert.deepEqual([...kinds].sort(), [
  'BROWN_DWARF',
  'CATALOG_STAR',
  'EXOPLANET',
  'WHITE_DWARF',
]);
assert.deepEqual([...roles].sort(), ['ANCHOR', 'COMPANION', 'ORBITER']);
console.log(
  `Destination navigation: ${destinationSystems.length} systems, ${objects.size} catalog bodies, ${samples} outward samples and matching reverse samples pass. Body release and system crossfade boundaries cover every star/remnant/brown-dwarf/planet role. Browser QA is separate.`,
);

// Approach coordinates must not move with the system's decorative reveal scale.
let approachCases = 0;
for (const system of destinationSystems) {
  const origin = new THREE.Group();
  origin.position.set(-4500, 180, 720);
  const anchor = new THREE.Group();
  anchor.position.set(23, 41, -87);
  anchor.rotation.set(0.12, 0.24, -0.08);
  origin.add(anchor);
  const frame = new THREE.Group();
  frame.position.set(2, -1, 3);
  frame.rotation.set(0.06, 0.03, -0.02);
  anchor.add(frame);
  for (const body of system.bodies) {
    const group = new THREE.Group();
    group.position.fromArray(body.render.position);
    group.userData.destinationBody = body;
    frame.add(group);
    frame.scale.setScalar(1);
    const expected = group.getWorldPosition(new THREE.Vector3());
    for (const reveal of [0.001, 0.1, 0.25, 0.5, 0.75, 1]) {
      frame.scale.setScalar(reveal);
      assert(
        destinationApproachTarget(group).distanceTo(expected) < 1e-8,
        body.objectId + ': resolved approach is independent of reveal',
      );
      approachCases++;
    }
    frame.remove(group);
  }
  assert(
    destinationApproachTarget(anchor).distanceTo(
      anchor.getWorldPosition(new THREE.Vector3()),
    ) < 1e-8,
    'Anchor overview preserves normal world frame',
  );
}
console.log(
  approachCases +
    ' full-scale body approach frames pass across all106 bodies, including rebased/rotated frames and partial-fade companions.',
);
