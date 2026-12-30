import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import ts from 'typescript';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import { smoothWheelStep, ZOOM_LOG_PER_PIXEL } from '../app/smoothWheel.ts';
import { destinationSystemNavigation } from '../app/destinationNavigation.ts';
import { getDestinationSystemByAnchor } from '../app/destinationSystems.ts';
import { solarRenderOrbit } from '../app/solarDisplayScale.ts';

// Exercise the actual scene callback (not a reimplementation) together with the
// pinned OrbitControls and smooth-wheel code. No renderer, browser or clock.
const ast = ts.createSourceFile('SolarSystemScene.tsx',
  readFileSync('app/SolarSystemScene.tsx', 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const assignments = [];
function visit(node) {
  if (ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      node.left.getText(ast) === 'controls.freeDollyReferenceDistance') {
    assignments.push(node);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.equal(assignments.length, 1);
const compile = ts.transpileModule(assignments[0].getText(ast) + ';', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const install = new Function('controls', 'runtimeRef', 'camera', 'dollyReference',
  'arrivedStellarRef', compile);

const hostId = '2mass-0939';
const hostCenter = new THREE.Vector3(-1828.9515, -1033.6333, -1285.2917);
const start = new THREE.Vector3(-1737.0153, -955.2935, -1164.2170);
const sightDistance = 37.42677;
const direction = start.clone().sub(hostCenter).normalize();
const system = getDestinationSystemByAnchor(hostId);
assert(system);
const nav = (distance) => destinationSystemNavigation(system, distance);
assert.equal(nav(0).fadeStart, 180);
assert.equal(nav(0).exitDistance, 324);

function setup(offset = new THREE.Vector3()) {
  const root = new THREE.Group(), solar = new THREE.Group(), field = new THREE.Group();
  root.add(solar, field);
  root.position.copy(offset).negate();
  const star = new THREE.Group(), detail = new THREE.Group(), member = new THREE.Group();
  const otherStar = new THREE.Group(), sun = new THREE.Group(), earth = new THREE.Group();
  solar.add(sun, earth);
  earth.position.set(solarRenderOrbit(1), 0, 0);
  earth.visible = false;
  field.add(star, otherStar);
  star.position.copy(hostCenter);
  otherStar.position.set(-900, 500, -400);
  star.add(detail);
  detail.add(member);
  const camera = new THREE.PerspectiveCamera(50, 16/9, .035, 65000);
  camera.position.copy(start).sub(offset);
  const controls = new UniverseOrbitControls(camera, null);
  const center = () => star.getWorldPosition(new THREE.Vector3());
  controls.target.copy(center());
  controls.freeLook = true;
  controls.freeDolly = true;
  controls.minDistance = .3;
  controls.maxDistance = 18000;
  controls.enableDamping = true;
  // Seed the real drift distance at the measured arrival; then translate the
  // virtual sightline as it is after body release. Do not seed private state.
  controls.update();
  controls.target.copy(camera.position).addScaledVector(direction, -sightDistance);
  controls.update();
  const arrivedStellarRef = { current: hostId };
  const rt = {
    renderOriginOffset: offset,
    bodyGroups: new Map([['sun', sun], ['earth', earth]]),
    stellarGroups: new Map([[hostId, star], ['other', otherStar]]),
    systemObjectGroups: new Map([[hostId, member]]),
    exoplanetGroups: new Map(),
    cosmicScale: 'STELLAR_SYSTEM',
    releasedDestinationId: null,
    releasedInspection: { anchorId: hostId },
  };
  const runtimeRef = { current: rt };
  install(controls, runtimeRef, camera, new THREE.Vector3(), arrivedStellarRef);
  return { camera, controls, rt, runtimeRef, arrivedStellarRef, star, detail, member,
    otherStar, sun, earth, center };
}

const failures = [];
let checked = 0;
function near(got, expected, label, tolerance = 1e-6) {
  checked++;
  if (!Number.isFinite(got) || Math.abs(got - expected) > tolerance) {
    failures.push({ label, got, expected, tolerance });
  }
}
function at(a, d) {
  a.camera.position.copy(a.center()).addScaledVector(direction, d);
  a.detail.visible = nav(d).reveal > .001;
}
function distance(a, group) {
  return a.camera.position.distanceTo(group.getWorldPosition(new THREE.Vector3()));
}
for (const offset of [new THREE.Vector3(), new THREE.Vector3(50, 30, -10)]) {
  const a = setup(offset);
  const label = (name) => name + ' offset=' + offset.toArray().join(',');
  const ref = () => a.controls.freeDollyReferenceDistance();
  at(a, 320);
  near(ref(), 320, label('before fade gap'));
  at(a, 322);
  assert(!a.detail.visible && !nav(322).released);
  near(ref(), 322, label('invisible detail before owned host exit'));
  a.star.visible = false;
  near(ref(), 322, label('owned host marker can also be invisible'));
  a.star.visible = true;
  a.detail.visible = true;
  a.member.position.copy(direction).multiplyScalar(200);
  near(ref(), 122, label('existing nearer visible member wins'));
  a.member.position.set(0, 0, 0);

  at(a, 325);
  a.arrivedStellarRef.current = null;
  a.rt.releasedDestinationId = hostId;
  a.rt.cosmicScale = 'LOCAL_STELLAR';
  near(ref(), 325, label('recently released center'));
  a.star.visible = false;
  near(ref(), 325, label('recently released hidden marker'));
  a.otherStar.position.copy(hostCenter).addScaledVector(direction, 250);
  near(ref(), 75, label('neighbor physically nearer than retained host wins'));
  a.otherStar.position.set(-900, 500, -400);

  a.rt.releasedDestinationId = null;
  // Body re-entry history alone is not active/recent host ownership.
  a.rt.releasedInspection = { anchorId: hostId };
  const fieldDistance = Math.min(distance(a, a.sun), distance(a, a.otherStar));
  near(ref(), fieldDistance, label('unowned local field with stale body history'));
  a.rt.releasedInspection = null;
  a.rt.stellarTravel = { targetId: hostId };
  near(ref(), fieldDistance, label('travel target is not actual ownership'));
  a.rt.stellarTravel = null;
  a.rt.releasedDestinationId = 'missing-host';
  near(ref(), fieldDistance, label('missing retained host safe fallback'));
  a.rt.releasedDestinationId = null;

  a.rt.cosmicScale = 'SYSTEM';
  a.earth.visible = true;
  a.camera.position.set(60, 0, 0).sub(offset);
  near(ref(), 12, label('ordinary solar physical reference'));
  a.runtimeRef.current = null;
  near(ref(), 0, label('unmounted scene safe fallback'));
  a.controls.dispose();
}

// Exact normal/reduced wheel integration across the narrow visibility interval.
// This is deliberately high-refresh (144 and 240Hz): lower frame rates can
// skip the faulty interval and falsely appear healthy.
const initial = start.distanceTo(hostCenter);
const expected = initial * Math.exp(197 * ZOOM_LOG_PER_PIXEL);
for (const [fps, reduced] of [[30, false], [60, false], [144, false], [240, false],
  [30, true], [144, true]]) {
  const a = setup();
  const label = 'wheel ' + fps + 'Hz reduced=' + reduced;
  const center = a.center();
  let pending = 197, crossedHiddenOwned = false, returned = false;
  function drive(pixels) {
    pending = pixels;
    for (let frame = 0; frame < 10000 && pending !== 0; frame++) {
      const before = a.camera.position.distanceTo(center);
      if (!a.detail.visible && a.arrivedStellarRef.current && !nav(before).released) {
        crossedHiddenOwned = true;
      }
      const step = smoothWheelStep(pending, 1/fps, reduced);
      pending = step.pending;
      a.controls.dollyOut(Math.exp(-step.applied * ZOOM_LOG_PER_PIXEL));
      const after = a.camera.position.distanceTo(center);
      a.detail.visible = nav(after).reveal > .001;
      if (a.arrivedStellarRef.current && nav(after).released) {
        a.arrivedStellarRef.current = null;
        a.rt.releasedDestinationId = hostId;
        a.rt.cosmicScale = 'LOCAL_STELLAR';
      } else if (a.rt.releasedDestinationId && after < nav(after).fadeStart * .95) {
        a.arrivedStellarRef.current = hostId;
        a.rt.releasedDestinationId = null;
        a.rt.cosmicScale = 'STELLAR_SYSTEM';
        returned = true;
      }
    }
    assert.equal(pending, 0, label + ' drained actual queue');
  }
  drive(197);
  near(a.camera.position.distanceTo(center), expected, label + ' outward distance', expected*.03);
  near(a.controls.target.distanceTo(a.camera.position), sightDistance, label + ' outward sightline');
  near(a.camera.position.clone().sub(center).normalize().distanceTo(direction), 0, label + ' outward ray');
  assert.equal(a.rt.releasedDestinationId, hostId, label + ' released actual host');
  if (!reduced && fps >= 144) assert(crossedHiddenOwned, label + ' must sample hidden-owned interval');
  // Cross the hysteresis threshold: initial radius is 171.0218, slightly above
  // fadeStart * .95 = 171. Two extra real wheel pixels enter below 171.
  const reverseExpected = initial * Math.exp(-2 * ZOOM_LOG_PER_PIXEL);
  drive(-199);
  near(a.camera.position.distanceTo(center), reverseExpected, label + ' reverse distance', reverseExpected*.03);
  near(a.controls.target.distanceTo(a.camera.position), sightDistance, label + ' reverse sightline');
  near(a.camera.position.clone().sub(center).normalize().distanceTo(direction), 0, label + ' reverse ray');
  checked++;
  if (!returned || a.arrivedStellarRef.current !== hostId) failures.push({ label:label + ' actual host re-entry', returned });
  a.controls.dispose();
}

console.log(JSON.stringify({ checked, failures }, null, 2));
assert.equal(failures.length, 0, 'Physical dolly reference must retain active/recent owned host independently of visual LOD');
console.log('Physical free-dolly ownership and cross-cadence wheel regression passed.');
