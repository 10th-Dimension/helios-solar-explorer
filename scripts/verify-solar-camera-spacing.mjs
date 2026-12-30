import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { solarSystem } from '../app/spatial.ts';
import {
  solarRenderOrbit,
  solarOverviewFrame,
  solarNavigationEnvelope,
  solarLightingDistanceScale,
  solarOverviewLabels,
  SOLAR_DISPLAY_EXTENT,
} from '../app/solarDisplayScale.ts';
import {
  solarInspectionArrival,
  solarInspectionNavigation,
} from '../app/solarInspection.ts';
import { canonicalSolarFocusTarget } from '../app/solarFocusTarget.ts';
import * as safety from '../app/solarCameraSafety.ts';

const {
  solarArrivalDirection,
  solarCameraClearance,
  solarSegmentClear,
  planSolarCameraPath,
  sampleSolarCameraPath,
  constrainSolarCameraStep,
} = safety;
const legacy = [0, 12, 17, 23, 29, 40, 54, 69, 86];
const au = [0, 0.387, 0.723, 1, 1.524, 5.203, 9.537, 19.191, 30.069];
const radii = [6, 1.1, 1.55, 1.65, 1.35, 4.6, 4.1, 2.8, 2.75];
assert.ok(solarCameraClearance('earth', 1.65) < 1.65 * 1.035, 'Earth aurora horizon minimum remains reachable');
assert.deepEqual(
  solarSystem.entities.map((e) => e.actualOrbitAU),
  au,
  'physical AU unchanged',
);
assert.deepEqual(
  solarSystem.entities.map((e) => e.renderRadius),
  radii,
  'enlarged radii unchanged',
);
for (const [i, e] of solarSystem.entities.entries()) {
  assert.equal(e.renderOrbit, solarRenderOrbit(e.actualOrbitAU));
  if (i > 0) assert.ok(e.renderOrbit > legacy[i]);
  const ratio = e.renderOrbit / 48;
  if (i <= 4) assert.ok(Math.abs(ratio - au[i]) < 1e-12);
  else assert.ok(Math.abs(ratio - au[i]) < Math.abs(legacy[i] / 23 - au[i]));
}
for (let au = 0.01, last = 0; au < 32; au += 0.01) {
  const next = solarRenderOrbit(au);
  assert.ok(next > last);
  last = next;
}
assert.ok(
  Math.abs(solarRenderOrbit(1.524 + 1e-8) - solarRenderOrbit(1.524 - 1e-8)) <
    1e-5,
);

function makeRuntime(aspect = 1920 / 855) {
  const cosmicRoot = new THREE.Group(),
    solarGroup = new THREE.Group();
  solarGroup.rotation.x = THREE.MathUtils.degToRad(23.439291);
  cosmicRoot.add(solarGroup);
  const bodyGroups = new Map();
  for (const e of solarSystem.entities) {
    const g = new THREE.Group(),
      inc = THREE.MathUtils.degToRad(e.inclination);
    g.position.set(
      Math.cos(e.phase) * e.renderOrbit,
      Math.sin(e.phase) * Math.sin(inc) * e.renderOrbit,
      Math.sin(e.phase) * e.renderOrbit,
    );
    g.userData.entity = e;
    solarGroup.add(g);
    bodyGroups.set(e.id, g);
  }
  const camera = new THREE.PerspectiveCamera(34, aspect, 0.035, 65000);
  const controls = {
    target: new THREE.Vector3(),
    update() {},
    enableDamping: true,
    enabled: true,
  };
  return {
    cosmicRoot,
    solarGroup,
    bodyGroups,
    camera,
    controls,
    renderOriginOffset: new THREE.Vector3(),
    focusedId: 'earth',
    stellarTravel: null,
  };
}
const runtime = makeRuntime();
const obstacles = solarSystem.entities.map((e) => ({
  id: e.id,
  center: runtime.bodyGroups.get(e.id).getWorldPosition(new THREE.Vector3()),
  radius: solarCameraClearance(e.id, e.renderRadius, true),
}));
const solidObstacles = obstacles.map((o, i) => ({
  ...o,
  radius: solarCameraClearance(o.id, radii[i]),
}));
let arrivals = 0,
  paths = 0,
  detours = 0;
const aspects = [390 / 844, 844 / 390, 1, 1920 / 855, 3];
for (const aspect of aspects) {
  const overview = solarOverviewFrame(aspect),
    envelope = solarNavigationEnvelope(aspect);
  assert.ok(overview.distance < envelope.stellarStart);
  assert.ok(envelope.neighborhoodDistance > envelope.stellarEnd);
  assert.ok(
    envelope.neighborhoodDistance < 12000,
    'overview/neighborhood do not auto-enter Universe',
  );
  const projected =
    SOLAR_DISPLAY_EXTENT /
    Math.sqrt(overview.distance ** 2 - SOLAR_DISPLAY_EXTENT ** 2) /
    Math.tan((overview.fov * Math.PI) / 360);
  assert.ok(
    projected < 1 && projected < aspect,
    'full overview bound fits both axes',
  );
  const endpoints = [];
  for (const [i, e] of solarSystem.entities.entries()) {
    const center = obstacles[i].center;
    for (let n = 0; n < 24; n++) {
      const inherited = new THREE.Vector3(
        Math.cos(n * 2.4),
        Math.sin(n * 0.7) * 0.5,
        Math.sin(n * 2.4),
      ).normalize();
      const direction = solarArrivalDirection(
        inherited,
        center,
        new THREE.Vector3(),
        e.id,
      );
      const arrival = solarInspectionArrival(e.id, e.renderRadius, aspect);
      const point = center.clone().addScaledVector(direction, arrival.distance);
      assert.ok(
        solarSegmentClear(point, point, obstacles),
        `${e.id} arrival outside all bodies/rings`,
      );
      assert.equal(
        solarInspectionNavigation(e.renderRadius, point.distanceTo(center))
          .released,
        false,
      );
      if (e.id !== 'sun')
        assert.ok(
          direction.dot(center.clone().negate().normalize()) >= -0.25 - 1e-10,
          `${e.id} not a dark arrival`,
        );
      assert.ok(
        e.renderOrbit +
          solarInspectionNavigation(e.renderRadius, 0).exitDistance <
          envelope.stellarStart,
      );
      endpoints.push(point);
      arrivals++;
    }
  }
  // All source/target body pairs, varied inherited orientation, desktop/mobile.
  for (let source = 0; source < 9; source++)
    for (let target = 0; target < 9; target++) {
      const from = endpoints[source * 24 + ((target * 7) % 24)],
        to = endpoints[target * 24 + ((source * 5) % 24)];
      const path = planSolarCameraPath(from, to, obstacles);
      assert.equal(path.clear, true);
      assert.ok(path.points[0].distanceTo(from) < 1e-8);
      assert.ok(path.points.at(-1).distanceTo(to) < 1e-8);
      path.points
        .slice(1)
        .forEach((p, i) =>
          assert.ok(solarSegmentClear(path.points[i], p, obstacles)),
        );
      for (let t = 0; t <= 1; t += 0.025)
        assert.ok(
          solarSegmentClear(
            sampleSolarCameraPath(path.points, t, new THREE.Vector3()),
            sampleSolarCameraPath(path.points, t, new THREE.Vector3()),
            obstacles,
          ),
        );
      if (path.points.length > 2) detours++;
      paths++;
    }
}
assert.ok(detours > 0, 'the fixture actually exercises blocked flights');
for (const obstacle of solidObstacles) {
  for (const direction of [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0.3, 0.7, -0.8).normalize(),
  ]) {
    const start = obstacle.center
      .clone()
      .addScaledVector(direction, obstacle.radius * 3);
    const end = obstacle.center
      .clone()
      .addScaledVector(direction, -obstacle.radius * 3);
    const safe = constrainSolarCameraStep(start, end, solidObstacles);
    assert.ok(solarSegmentClear(start, safe, solidObstacles));
    assert.ok(
      safe.clone().sub(obstacle.center).dot(direction) > 0,
      'swept motion cannot tunnel through',
    );
    const recovered = constrainSolarCameraStep(
      obstacle.center,
      obstacle.center,
      solidObstacles,
    );
    assert.ok(
      solarSegmentClear(recovered, recovered, solidObstacles),
      'inside-body recovery',
    );
  }
}
{
  const globe = [{ id: 'earth', center: new THREE.Vector3(), radius: 1 }];
  const from = new THREE.Vector3(1.14, 0, 0),
    to = new THREE.Vector3(-1.14, 0, 0);
  assert.ok(
    constrainSolarCameraStep(from, to, globe, 'earth').distanceTo(to) < 1e-12,
    'a large intended orbital arc is not mistaken for a through-body chord',
  );
  assert.ok(
    constrainSolarCameraStep(
      from,
      new THREE.Vector3(0.2, 0, 0),
      globe,
      'earth',
    ).length() >= 1,
    'orbit endpoint still cannot enter its own body',
  );
}
const sunward = new THREE.Vector3(1, 0, 0),
  center = new THREE.Vector3(-10, 0, 0);
for (const direction of [
  sunward,
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(-0.2, 0.2, 1).normalize(),
])
  assert.ok(
    solarArrivalDirection(
      direction,
      center,
      new THREE.Vector3(),
      'mars',
    ).distanceTo(direction) < 1e-12,
    'already useful direction preserved',
  );

// Execute the real Scene Solar focus effect with compressed/rebased origins.
const source = fs.readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const ast = ts.createSourceFile(
  'scene.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let effect, complete, lightHook;
const declarations = {};
function visit(node) {
  if (
    ts.isFunctionDeclaration(node) &&
    ['systemOverviewCamera', 'solarCameraObstacles'].includes(node.name?.text)
  )
    declarations[node.name.text] = node.getText(ast);
  if (
    ts.isCallExpression(node) &&
    node.expression.getText(ast) === 'useEffect' &&
    node.arguments[1]?.getText(ast) === '[focusRequest]'
  )
    effect = node.arguments[0].getText(ast);
  if (
    ts.isIfStatement(node) &&
    node.expression.getText(ast) === 'raw >= 1' &&
    node.thenStatement
      .getText(ast)
      .includes('onArriveRef.current(transition.targetId)')
  )
    complete = node.thenStatement.getText(ast);
  if (
    ts.isIfStatement(node) &&
    node.expression
      .getText(ast)
      .includes('material instanceof THREE.MeshStandardMaterial') &&
    node.thenStatement.getText(ast).includes('solarLightingDistanceScale')
  )
    lightHook = node.thenStatement.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(effect && complete && lightHook);
function run(code, context) {
  return vm.runInNewContext(
    ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
}
for (const aspect of aspects)
  for (const targetId of solarSystem.entities.map((e) => e.id).concat(null))
    for (const scale of [1, 0.055]) {
      const r = makeRuntime(aspect),
        offset = new THREE.Vector3(8000, -1200, 3000);
      r.solarGroup.scale.setScalar(scale);
      r.cosmicRoot.position.copy(offset).negate();
      r.renderOriginOffset.copy(offset);
      r.camera.position.set(600, 500, 1000).sub(offset);
      r.controls.target.copy(offset).negate();
      let wheelClears = 0;
      r.clearPendingWheel = () => { wheelClears += 1; };
      let hover = 'previous-world',
        callback = null;
      const context = {
        THREE,
        solarSystem,
        ...safety,
        solarOverviewFrame,
        canonicalSolarFocusTarget,
        solarInspectionArrival,
        runtimeRef: { current: r },
        focusRequest: { targetId, sequence: 2 },
        hostRef: { current: { dataset: {} } },
        galaxyHandlerRef: { current() {} },
        hoveredStellarRef: { current: 'previous-world' },
        setHovered(value) {
          hover = value;
        },
        performance: { now: () => 100 },
        pauseAnimationsRef: { current: false },
        window: { matchMedia: () => ({ matches: false }) },
        systemTarget: new THREE.Vector3(),
      };
      run(
        Object.values(declarations).join('\n') + '\n(' + effect + ')()',
        context,
      );
      assert.equal(wheelClears, targetId === null ? 1 : 0, 'Only Home clears queued zoom');
      assert.equal(hover, null);
      assert.equal(context.hoveredStellarRef.current, null);
      assert.ok(r.transition?.solarPath?.length >= 2);
      assert.deepEqual(r.renderOriginOffset.toArray(), [0, 0, 0]);
      if (targetId) {
        const g = r.bodyGroups.get(targetId),
          expected = canonicalSolarFocusTarget(
            g,
            r.solarGroup,
            r.cosmicRoot,
            new THREE.Vector3(),
          );
        assert.ok(
          r.transition.toTarget.distanceTo(expected) < 1e-8,
          'canonical endpoint, including Earth return',
        );
        assert.equal(
          solarInspectionNavigation(
            g.userData.entity.renderRadius,
            r.transition.toPosition.distanceTo(expected),
          ).released,
          false,
        );
      }
      const transition = r.transition;
      run(complete, {
        THREE,
        runtime: r,
        transition,
        solarSystem,
        controls: r.controls,
        renderer: { domElement: { style: {} } },
        onArriveRef: { current: (id) => (callback = id) },
      });
      assert.equal(callback, targetId, 'real arrival callback preserved');
      assert.equal(r.focusedId, targetId);
      assert.equal(r.transition, null);
      assert.equal(r.controls.enabled, true);
    }
for (const id of ['uranus', 'neptune']) {
  const entity = solarSystem.entities.find((e) => e.id === id),
    material = new THREE.MeshStandardMaterial();
  run(lightHook, { THREE, entity, material, solarLightingDistanceScale });
  const shader = { fragmentShader: '#include <lights_pars_begin>' };
  material.onBeforeCompile(shader);
  assert.ok(
    shader.fragmentShader.includes('light.direction = normalize( lVector )'),
  );
  assert.ok(
    shader.fragmentShader.includes(
      `lightDistance * ${solarLightingDistanceScale(id, entity.renderOrbit).toPrecision(12)}`,
    ),
  );
  assert.ok(
    Math.abs(
      entity.renderOrbit * solarLightingDistanceScale(id, entity.renderOrbit) -
        (id === 'uranus' ? 69 : 86),
    ) < 1e-10,
  );
  material.dispose();
}
assert.match(
  source,
  /runtimeRef\.current\?\.stellarTravel\s*\|\|\s*runtimeRef\.current\?\.transition/,
);
for (const [width, height] of [
  [1920, 855],
  [390, 844],
  [844, 390],
]) {
  const r = makeRuntime(width / height),
    overview = solarOverviewFrame(width / height);
  r.camera.fov = overview.fov;
  r.camera.position
    .set(0, 57, 122)
    .normalize()
    .multiplyScalar(overview.distance);
  r.camera.lookAt(0, 0, 0);
  r.camera.updateProjectionMatrix();
  r.camera.updateMatrixWorld();
  const candidates = obstacles.map((o) => {
    const p = o.center.clone().project(r.camera);
    return {
      id: o.id,
      x: ((p.x + 1) * width) / 2,
      y: ((1 - p.y) * height) / 2,
      width: 70,
      radius: 5,
    };
  });
  const labels = solarOverviewLabels(candidates, width, height);
  assert.equal(
    labels.length,
    9,
    'all planets discoverable in regular overviews',
  );
  for (let i = 0; i < labels.length; i++)
    for (let j = i + 1; j < labels.length; j++)
      assert.ok(
        Math.abs(labels[i].labelX - labels[j].labelX) >= 78 ||
          Math.abs(labels[i].labelY - labels[j].labelY) >= 24,
      );
}
{
  const r = makeRuntime(),
    saturn = r.bodyGroups.get('saturn');
  const center = saturn.getWorldPosition(new THREE.Vector3());
  const departure = center.clone().add(new THREE.Vector3(0, 6, 0));
  const context = { THREE, ...safety, canonicalSolarFocusTarget, r, departure };
  const obs = run(
    declarations.solarCameraObstacles +
      '\nsolarCameraObstacles(r, true, true, departure)',
    context,
  );
  const path = planSolarCameraPath(
    departure,
    new THREE.Vector3(500, 500, 500),
    obs,
  );
  assert.equal(path.clear, true);
  assert.ok(
    path.points[0].distanceTo(departure) < 1e-12,
    'close ring-gap departure does not jump',
  );
}
console.log(
  JSON.stringify(
    {
      arrivals,
      paths,
      detours,
      relativeNeptuneEarth: solarSystem.entities.at(-1).renderOrbit / 48,
      result:
        'PASS: preserved AU/radii, full overview, 8 planets/rings, safe route segments, swept manual guard, real focus/rebase/callbacks, hover suppression, ice-giant exposure direction',
    },
    null,
    2,
  ),
);
