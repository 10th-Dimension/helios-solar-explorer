import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import { solarSystem } from '../app/spatial.ts';
import { solarInspectionNavigation } from '../app/solarInspection.ts';
import { destinationSystems } from '../app/destinationSystems.ts';
import {
  destinationInspectionNavigation,
  destinationSystemNavigation,
} from '../app/destinationNavigation.ts';

const close = (a, b, message, epsilon = 1e-8) =>
  assert(a.distanceTo(b) < epsilon, message + ': ' + a.distanceTo(b));
function pair(up = new THREE.Vector3(0, 1, 0), radius = 65, damping = false) {
  const make = () => {
    const camera = new THREE.PerspectiveCamera(42, 1.5, 0.00001, 65000);
    camera.up.copy(up);
    camera.position
      .set(0, 0, radius)
      .applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          up,
        ),
      );
    const c = new UniverseOrbitControls(camera, null);
    c.enableDamping = damping;
    c.dampingFactor = 0.055;
    c.screenSpacePanning = true;
    c.update();
    return c;
  };
  return [make(), make()];
}
let cases = 0;
for (const up of [
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0.2, -0.8, 0.3).normalize(),
]) {
  for (const radius of [0.2, 3.8, 36, 48, 65, 324, 1800])
    for (const damping of [false, true]) {
      const [orbit, free] = pair(up, radius, damping);
      free.freeLook = true;
      const before = free.object.position.clone(),
        target = free.target.clone(),
        q = free.object.quaternion.clone();
      free.update();
      close(free.object.position, before, 'mode handoff position');
      close(free.target, target, 'mode handoff target');
      assert(free.object.quaternion.angleTo(q) < 1e-7);
      orbit.rotateLeft(0.34);
      free.rotateLeft(0.34);
      orbit.rotateUp(0.13);
      free.rotateUp(0.13);
      for (let i = 0; i < (damping ? 400 : 1); i++) {
        orbit.update();
        free.update();
        close(
          free.object.position,
          before,
          'free look never orbits abandoned object',
        );
        assert(Math.abs(free.getDistance() - radius) < 1e-8);
      }
      assert(
        orbit.object.position.distanceTo(before) > radius * 0.1,
        'locked orbit still moves',
      );
      assert(
        free.object.quaternion.angleTo(orbit.object.quaternion) < 1e-7,
        'same angular look including alternate up',
      );
      free.clearMotion();
      assert.equal(free.update(), false, 'no stale settled-state pose caches');
      cases++;
    }
}
for (const damping of [false, true])
  for (const cursor of [false, true])
    for (const rotate of [false, true]) {
      const [orbit, free] = pair(undefined, 65, damping);
      free.freeLook = true;
      for (const c of [orbit, free]) {
        c.zoomToCursor = cursor;
        c._panOffset.set(2, 1, -0.5);
        c._scale = 1.25;
        if (cursor) {
          c._performCursorZoom = true;
          c._dollyDirection.set(0.3, 0.1, -1).normalize();
        }
        if (rotate) {
          c._sphericalDelta.theta = -0.3;
          c._sphericalDelta.phi = -0.12;
        }
      }
      const old = free.object.position.clone().sub(free.target);
      orbit.update();
      free.update();
      const correction = rotate
        ? orbit.object
            .getWorldDirection(new THREE.Vector3())
            .multiplyScalar(old.length())
            .add(old)
        : new THREE.Vector3();
      close(
        free.object.position,
        orbit.object.position.clone().add(correction),
        'pan/dolly translation preserved',
      );
      close(
        free.target,
        orbit.target.clone().add(correction),
        'pan/dolly target preserved',
      );
      assert(
        free.object.quaternion.angleTo(orbit.object.quaternion) < 1e-7,
        'combined angular orientation',
      );
      cases++;
    }
// Controls disabled for inspection/scripts must remain identical to installed Three.
{
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
  camera.position.set(4, 9, 30);
  const baseline = new OrbitControls(camera.clone(), null),
    adapted = new UniverseOrbitControls(camera.clone(), null);
  for (const c of [baseline, adapted]) {
    c.rotateLeft(0.35);
    c.rotateUp(-0.12);
    c.dollyOut(0.8);
    c._panOffset.set(1, 2, 3);
    c.update();
  }
  close(
    adapted.object.position,
    baseline.object.position,
    'locked adapter parity',
  );
  close(adapted.target, baseline.target, 'locked pivot parity');
}
// Existing body thresholds remain unchanged and cover every real modeled object.
let bodies = 0;
for (const body of solarSystem.entities) {
  const threshold = solarInspectionNavigation(
    body.renderRadius,
    0,
  ).exitDistance;
  assert(threshold >= 48 && threshold < 18000);
  assert(solarInspectionNavigation(body.renderRadius, threshold).released);
  bodies++;
}
for (const system of destinationSystems) {
  const host = destinationSystemNavigation(system, 0);
  assert(host.exitDistance < 18000);
  for (const body of system.bodies) {
    const d = destinationInspectionNavigation(
      body.render.radius,
      0,
    ).exitDistance;
    assert(d < host.exitDistance);
    assert(destinationInspectionNavigation(body.render.radius, d).released);
    bodies++;
  }
}
console.log(
  `Focus release: ${cases} real OrbitControls free-look/pan/dolly/damping/up-axis cases and ${bodies} Solar/catalog-body thresholds pass. Boundary pose/pivot, locked parity and reverse-dolly path are preserved. Browser state wiring is verified separately.`,
);

// New local free-drift opt-in; legacy Galaxy adapter cases above stay intact.
await import('./verify-inspection-free-drift.mjs');
