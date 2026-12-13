import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import ts from 'typescript';
import { destinationOrbitGuidesVisible as visible } from '../app/destinationOrbitGuides.ts';
import {
  pickSmallPlanet,
  preferResolvedStarHit,
  validSceneHit,
} from '../app/planetPointerPick.ts';

const system = new THREE.Group();
const guides = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.SphereGeometry(1),
  new THREE.MeshBasicMaterial(),
);
body.userData.exoplanetId = 'example-exoplanet';
const line = new THREE.LineLoop(
  new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.25, 0, 2),
    new THREE.Vector3(0.25, 0, 2),
    new THREE.Vector3(0.25, 0.25, 2),
    new THREE.Vector3(-0.25, 0.25, 2),
  ]),
);
system.add(body, guides);
guides.add(line);
system.updateMatrixWorld(true);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
camera.position.z = 5;
camera.updateMatrixWorld(true);
const event = { clientX: 200, clientY: 200, pointerType: 'mouse' };
const ray = new THREE.Raycaster();
ray.setFromCamera(new THREE.Vector2(), camera);
const rawIntersections = ray.intersectObjects([body, line], false);
assert.equal(
  rawIntersections[0]?.object,
  line,
  'Negative control: a clickable orbit line would steal the center hit',
);

const source = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const scene = ts.createSourceFile(
  'SolarSystemScene.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let hitAtDeclaration;
function visit(node) {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(scene) === 'hitAt'
  ) {
    assert.equal(hitAtDeclaration, undefined, 'One scene hitAt owns this path');
    hitAtDeclaration = node;
  }
  ts.forEachChild(node, visit);
}
visit(scene);
assert.ok(hitAtDeclaration, 'Scene pick handler is present');
const compiled = ts.transpileModule(
  'const hitAt = ' + hitAtDeclaration.initializer.getText(scene),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;
const stellarPickTargets = [];
const arrivedStellarRef = { current: 'example-host' };
const env = {
  THREE,
  camera,
  renderer: {
    domElement: {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 400,
        height: 400,
      }),
    },
  },
  raycaster: new THREE.Raycaster(),
  pointer: new THREE.Vector2(),
  runtimeRef: { current: { stellarBlend: 1 } },
  arrivedStellarRef,
  planetPickTargets: [],
  stellarPickTargets,
  exoplanetPickTargets: [body],
  systemObjectPickTargets: [],
  validSceneHit,
  pickSmallPlanet,
  preferResolvedStarHit,
};
const hitAt = Function(...Object.keys(env), compiled + '\nreturn hitAt;')(
  ...Object.values(env),
);

for (const [arrived, focused, transition, expected] of [
  [true, false, null, true],
  [true, true, null, false],
  [true, false, { targetId: 'planet', targetDomain: 'exoplanet' }, false],
  [true, false, { targetId: 'star', targetDomain: 'system-object' }, false],
  [true, false, { targetId: null, targetDomain: 'system-object' }, true],
  [true, false, { targetId: null, targetDomain: 'exoplanet' }, true],
  [true, false, { targetId: 'earth', targetDomain: 'solar' }, true],
  [false, true, null, true],
  [true, false, null, true],
]) {
  guides.visible = visible(arrived, focused, transition);
  assert.equal(guides.visible, expected);
  const drawn = [];
  system.traverseVisible((object) => drawn.push(object));
  assert.equal(drawn.includes(line), expected);
  assert.ok(drawn.includes(body));
  assert.ok(ray.intersectObjects([body], false).length > 0);
  arrivedStellarRef.current = arrived ? 'example-host' : null;
  assert.equal(
    hitAt(event)?.object,
    arrived ? body : undefined,
    'Guide visibility must neither steal body picks nor enable an unarrived body',
  );
}

system.visible = false;
assert.equal(hitAt(event), undefined, 'A hidden ancestor excludes the body');
system.visible = true;
assert.equal(hitAt(event)?.object, body, 'The visible body is selectable again');
assert.equal(hitAt(event, true), undefined, 'Only survey stars are selectable mid-flight');
const stellar = new THREE.Mesh(
  new THREE.SphereGeometry(1),
  new THREE.MeshBasicMaterial(),
);
stellar.userData.stellarId = 'example-star';
stellar.position.z = -4;
stellar.updateMatrixWorld(true);
stellarPickTargets.push(stellar);
assert.equal(
  hitAt(event, true)?.object,
  stellar,
  'A centered stellar marker remains selectable mid-flight past the body',
);
assert.equal(
  hitAt({ ...event, clientX: event.clientX + 18 }, true),
  undefined,
  'An oversized marker proxy does not accept a near miss mid-flight',
);
assert.ok(source.includes('orbitGuides.add(new THREE.LineLoop(orbitGeometry, orbitMaterial))'));
assert.ok(source.includes('systemGroup.add(hostGroup)'));
console.log(
  'Guide overview/approach/focus/back/release visibility, guide non-interference, real ordinary body picks and stellar-only mid-flight picks passed. Browser QA separate.',
);
