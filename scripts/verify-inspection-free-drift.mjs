import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import {
  inspectionReleaseRequested,
  releaseInspectionControls,
} from '../app/inspectionRelease.ts';
import { solarInspectionNavigation } from '../app/solarInspection.ts';
import { destinationInspectionNavigation } from '../app/destinationNavigation.ts';
import { solarSystem } from '../app/spatial.ts';
import { destinationSystems } from '../app/destinationSystems.ts';
import {
  constrainSolarCameraStep,
  solarOutsideBodies,
} from '../app/solarCameraSafety.ts';

const near = (a, b, why) => assert(a.distanceTo(b) < 1e-7, why);
function controls(
  radius = 48,
  damping = false,
  up = new THREE.Vector3(0, 1, 0),
) {
  const camera = new THREE.PerspectiveCamera(34, 1.7, 0.01, 65000);
  camera.up.copy(up);
  camera.position.set(10, 5, radius);
  const c = new UniverseOrbitControls(camera, null);
  c.target.set(10, 5, 0);
  c.enableDamping = damping;
  c.zoomSpeed = 0.75;
  c.update();
  c.freeDolly = true;
  // Exercise installed Three input handlers without a browser or WebGL.
  c.domElement = {
    clientWidth: 900,
    clientHeight: 600,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 600 }),
  };
  return c;
}
const wheel = (c, deltaY) =>
  c._handleMouseWheel({ deltaY, clientX: 340, clientY: 250 });
const routes = {
  wheel: (c) => wheel(c, 120),
  trackpadPinch: (c) =>
    c._handleMouseWheel(
      c._customWheelEvent({
        deltaY: 20,
        deltaMode: 0,
        ctrlKey: true,
        clientX: 340,
        clientY: 250,
      }),
    ),
  touchPinch: (c) => {
    c._pointers = [1, 2];
    c._pointerPositions[2] = new THREE.Vector2(100, 100);
    c._dollyStart.set(0, 200);
    c._handleTouchMoveDolly({ pointerId: 1, pageX: 260, pageY: 100 });
    c.update();
  },
  middleDrag: (c) => {
    c._dollyStart.set(0, 0);
    c._handleMouseMoveDolly({ clientX: 0, clientY: 20 });
  },
  publicDolly: (c) => c.dollyOut(0.9),
};
let inputCases = 0;
for (const radius of [0.2, 7, 48, 90, 324])
  for (const damping of [false, true])
    for (const up of [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)])
      for (const [route, apply] of Object.entries(routes)) {
        const c = controls(radius, damping, up);
        const p = c.object.position.clone(),
          t = c.target.clone(),
          q = c.object.quaternion.clone();
        releaseInspectionControls(c);
        near(c.object.position, p, 'handoff never moves camera');
        near(c.target, t, 'handoff never jumps pivot');
        apply(c);
        const moved = c.object.position.clone().sub(p);
        assert(moved.length() > 0, route + ' moves');
        near(
          c.target.clone().sub(t),
          moved,
          route + ' translates both endpoints',
        );
        assert(
          c.object.quaternion.angleTo(q) < 1e-7,
          route + ' preserves heading',
        );
        assert(
          Math.abs(c.getDistance() - radius) < 1e-7,
          route + ' keeps look distance',
        );
        assert.equal(c.consumeZoomDirection(), 1, route + ' outward intent');
        assert.equal(c.consumeZoomDirection(), 0, 'intent consumed once');
        c.clearMotion();
        const settled = c.object.position.clone();
        for (let i = 0; i < 10; i++) c.update();
        near(c.object.position, settled, 'no idle drift/reacquisition');
        inputCases++;
      }
// Reverse an ordinary gesture retraces its translation, but repeated inward
// travel is not trapped at the abandoned target or OrbitControls minDistance.
{
  const c = controls(48);
  releaseInspectionControls(c);
  const p = c.object.position.clone(),
    t = c.target.clone();
  wheel(c, 120);
  wheel(c, -120);
  near(c.object.position, p, 'reversible free wheel');
  near(c.target, t, 'reversible target translation');
  for (let i = 0; i < 500; i++) wheel(c, -120);
  assert(c.object.position.z < 0, 'free drift can pass abandoned pivot');
  near(
    c.object.position.clone().sub(c.target),
    p.clone().sub(t),
    'no pivot shrink',
  );
}
// Normal orbit remains orbit, including every input route: Galaxy opt-in is off.
for (const apply of Object.values(routes)) {
  const c = controls();
  c.freeLook = false;
  const t = c.target.clone();
  apply(c);
  near(c.target, t, 'locked body pivot retained');
  assert(c.getDistance() > 48, 'locked outward dolly still increases distance');
}
let thresholds = 0;
for (const [radius, exit] of [
  ...solarSystem.entities.map((e) => [
    e.renderRadius,
    solarInspectionNavigation(e.renderRadius, 0).exitDistance,
  ]),
  ...destinationSystems.flatMap((s) =>
    s.bodies.map((b) => [
      b.render.radius,
      destinationInspectionNavigation(b.render.radius, 0).exitDistance,
    ]),
  ),
]) {
  assert(exit > radius * 10, 'inspection threshold is outside globe/arrival');
  assert(
    !inspectionReleaseRequested(exit * 2, exit, 0, false),
    'no script/idle/resize release',
  );
  assert(
    !inspectionReleaseRequested(exit, exit, -1, false),
    'inward does not release',
  );
  assert(
    !inspectionReleaseRequested(exit - 1e-7, exit, 1, false),
    'close inspection retained',
  );
  assert(
    !inspectionReleaseRequested(exit * 2, exit, 1, true),
    'scripted arrival protected',
  );
  assert(
    inspectionReleaseRequested(exit, exit, 1, false),
    'outward crossing releases',
  );
  thresholds++;
}
// Execute actual Scene handoff blocks, not copies, including callback cardinality.
const source = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const file = ts.createSourceFile(
  'SolarSystemScene.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const nodes = [];
(function visit(n) {
  nodes.push(n);
  ts.forEachChild(n, visit);
})(file);
const gates = nodes.filter(
  (n) =>
    ts.isIfStatement(n) &&
    ts.isCallExpression(n.expression) &&
    n.expression.expression.getText(file) === 'inspectionReleaseRequested',
);
assert.equal(gates.length, 2, 'one Solar and one local focus release owner');
for (const gate of gates) {
  const solar = gate.getText(file).includes('distanceFromBody');
  const c = controls(90);
  let callbacks = 0;
  const runtime = {
    focusedId: solar ? 'sun' : null,
    focusedExoplanetId: solar ? null : 'planet',
    focusedSystemObjectId: null,
  };
  const context = {
    runtime,
    controls: c,
    entity: { renderRadius: 6 },
    body: { render: { radius: 2 } },
    focusId: 'planet',
    focusGroup: { userData: { destinationAnchorId: 'host' } },
    distanceFromBody: 90,
    distance: 36,
    zoomDirection: 1,
    manualTranslation: false,
    solarTransitionRunning: false,
    inspectionReleaseRequested,
    releaseInspectionControls,
    solarInspectionNavigation,
    destinationInspectionNavigation,
    onArriveRef: {
      current: (id) => {
        assert.equal(id, null);
        callbacks++;
      },
    },
    destinationFocusReleaseRef: { current: () => callbacks++ },
  };
  const p = c.object.position.clone(),
    t = c.target.clone();
  vm.runInNewContext(
    ts.transpileModule(gate.getText(file), {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  assert.equal(runtime.focusedId, null);
  assert.equal(runtime.focusedExoplanetId, null);
  assert.equal(runtime.focusedSystemObjectId, null);
  assert.equal(callbacks, 1);
  assert(c.freeLook && c.enablePan && !c.zoomToCursor);
  near(c.object.position, p, 'actual Scene handoff camera');
  near(c.target, t, 'actual Scene handoff target');
  wheel(c, 120);
  near(
    c.object.position.clone().sub(p),
    c.target.clone().sub(t),
    'actual Scene post-release drift',
  );
}
const followingEffect = nodes.find(
  (n) =>
    ts.isCallExpression(n) &&
    n.expression.getText(file) === 'useEffect' &&
    n.arguments[1]?.getText(file) === '[following]',
);
assert(followingEffect);
for (const scripted of [false, true]) {
  const c = controls(20);
  let callback = 0;
  const runtime = {
    controls: c,
    focusedId: 'sun',
    transition: scripted ? {} : null,
    stellarTravel: null,
  };
  c.domElement.focus = () => {};
  vm.runInNewContext(
    ts.transpileModule(
      '(' + followingEffect.arguments[0].getText(file) + ')()',
      { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
    ).outputText,
    {
      following: false,
      followingRef: { current: true },
      runtimeRef: { current: runtime },
      releaseInspectionControls,
      onArriveRef: { current: () => callback++ },
    },
  );
  assert.equal(runtime.focusedId, scripted ? 'sun' : null);
  assert.equal(callback, scripted ? 0 : 1);
}
assert.match(source, /controls\.freeDolly = true/);
console.log(
  `Inspection drift: ${inputCases} real Three wheel/trackpad/touch/middle/public-dolly cases, ${thresholds} body thresholds, actual Scene auto/manual handoffs and scripted-arrival immunity pass. No browser/GPU proof claimed.`,
);

// Mixed rotation/pan/dolly respects the existing free-look orientation, while
// the opted-in dolly adds only a translation in that resulting heading.
for (const damping of [false, true])
  for (const cursor of [false, true]) {
    const a = controls(65, damping),
      b = controls(65, damping);
    for (const c of [a, b]) {
      releaseInspectionControls(c);
      c.zoomToCursor = cursor;
      c._panOffset.set(2, 1, -0.5);
      c._sphericalDelta.theta = -0.3;
      c._sphericalDelta.phi = -0.12;
    }
    b._scale = 1.25;
    b._performCursorZoom = cursor;
    b._dollyDirection.set(0.3, 0.1, -1).normalize();
    a.update();
    b.update();
    const movement = b.object
      .getWorldDirection(new THREE.Vector3())
      .multiplyScalar(-65 * 0.25);
    near(
      b.object.position,
      a.object.position.clone().add(movement),
      'mixed free drift camera',
    );
    near(b.target, a.target.clone().add(movement), 'mixed free drift target');
    assert(b.object.quaternion.angleTo(a.object.quaternion) < 1e-7);
  }
// Execute the real prior-frame guard-origin expression after an input jumps
// entirely through the Sun. Origin rebasing must not hide this swept segment.
const startExpression = nodes
  .find(
    (n) =>
      ts.isVariableDeclaration(n) &&
      n.name.getText(file) === 'solarMotionStart',
  )
  .initializer.getText(file);
for (const origin of [new THREE.Vector3(), new THREE.Vector3(1200, -40, 600)]) {
  const previous = new THREE.Vector3(0, 0, 20),
    camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 0, -20).sub(origin);
  const start = vm.runInNewContext(
    ts.transpileModule('(' + startExpression + ')', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      THREE,
      camera,
      solarGuardPreviousPosition: previous,
      runtime: { renderOriginOffset: origin },
    },
  );
  near(
    start,
    previous.clone().sub(origin),
    'prior validated pose in current render frame',
  );
  const obstacle = { id: 'sun', center: origin.clone().negate(), radius: 6 };
  const safe = constrainSolarCameraStep(start, camera.position, [obstacle]);
  assert(
    safe.z + origin.z > 6,
    'swept guard blocks through-body between-frame input',
  );
  assert(safe.distanceTo(obstacle.center) >= obstacle.radius - 1e-7);
}
console.log(
  'Mixed input and between-frame/rebased Solar swept-guard regressions pass.',
);

// Residual eased wheel input survives a threshold handoff and keeps translating
// rather than snapping the target back or re-entering focus on reverse input.
const { smoothWheelStep } = await import('../app/smoothWheel.ts');
for (const threshold of [90, 48, 61.5]) {
  const c = controls(threshold * 0.95);
  c.target.set(0, 0, 0);
  c.object.position.set(0, 0, threshold * 0.95);
  c.update();
  let focused = true,
    pending = 1000,
    releases = 0;
  for (let i = 0; i < 300 && pending; i++) {
    const step = smoothWheelStep(pending, 1 / 60);
    pending = step.pending;
    const p = c.object.position.clone(),
      t = c.target.clone();
    const wasFree = !focused;
    wheel(c, step.applied);
    const direction = c.consumeZoomDirection();
    if (
      focused &&
      inspectionReleaseRequested(
        c.object.position.length(),
        threshold,
        direction,
        false,
      )
    ) {
      focused = false;
      releases++;
      releaseInspectionControls(c);
    }
    if (wasFree)
      near(
        c.object.position.clone().sub(p),
        c.target.clone().sub(t),
        'residual wheel free translation',
      );
  }
  assert.equal(releases, 1);
  assert.equal(focused, false);
  assert.equal(pending, 0);
  wheel(c, -120);
  assert(c.freeLook, 'reverse does not reacquire focus');
}
// Exercise actual Scene guard and canonical-pose save across a full domain trip.
const guard = nodes.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression.getText(file).includes('runtime.stellarBlend < 0.98'),
);
const save = nodes.find(
  (n) =>
    ts.isExpressionStatement(n) &&
    n.expression
      .getText(file)
      .startsWith('solarGuardPreviousPosition = camera.position'),
);
assert(guard && save);
const code = (text) =>
  ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
const c = controls(20);
releaseInspectionControls(c);
const r = {
  renderOriginOffset: new THREE.Vector3(),
  stellarBlend: 0,
  stellarTravel: null,
  transition: null,
  focusedId: null,
};
const env = vm.createContext({
  THREE,
  camera: c.object,
  controls: c,
  runtime: r,
  solarGuardPreviousPosition: new THREE.Vector3(0, 0, 20),
  solarMotionStart: new THREE.Vector3(),
  solarTransitionRunning: false,
  lockSolarOrbit: false,
  constrainSolarCameraStep,
  solarOutsideBodies,
  solarCameraObstacles: () => [
    { id: 'sun', center: r.renderOriginOffset.clone().negate(), radius: 6.195 },
  ],
});
function frame(canonical, origin, stellar, scripted) {
  r.renderOriginOffset.copy(origin);
  r.stellarBlend = stellar;
  r.transition = scripted ? {} : null;
  env.solarTransitionRunning = scripted;
  c.object.position.copy(canonical).sub(origin);
  c.target.copy(c.object.position).add(new THREE.Vector3(0, 0, -20));
  env.solarMotionStart = vm.runInContext(
    code('(' + startExpression + ')'),
    env,
  );
  vm.runInContext(code(guard.getText(file)), env);
  vm.runInContext(code(save.getText(file)), env);
}
frame(new THREE.Vector3(3000, 40, 20), new THREE.Vector3(2500, 0, 0), 1, false);
near(
  env.solarGuardPreviousPosition,
  new THREE.Vector3(3000, 40, 20),
  'stellar domain saves canonical pose',
);
frame(new THREE.Vector3(0, 0, -20), new THREE.Vector3(1000, -20, 500), 0, true);
near(
  c.object.position.clone().add(r.renderOriginOffset),
  new THREE.Vector3(0, 0, -20),
  'checked scripted route is not replaced by old sweep',
);
frame(new THREE.Vector3(0, 0, 20), new THREE.Vector3(), 0, true);
frame(new THREE.Vector3(0, 0, -20), new THREE.Vector3(400, -60, 25), 0, false);
assert(
  c.object.position.z + r.renderOriginOffset.z > 6,
  'first post-travel free frame is swept from arrival',
);
// Manual RELEASE during scripted Solar/stellar travel is ignored. Ordinary
// Earth release leaves the camera and pivot untouched with the aurora visible.
for (const mode of ['transition', 'stellarTravel', 'ordinary']) {
  const c = controls(20);
  c.domElement.focus = () => {};
  const runtime = {
    controls: c,
    focusedId: 'earth',
    transition: mode === 'transition' ? {} : null,
    stellarTravel: mode === 'stellarTravel' ? {} : null,
  };
  let callbacks = 0;
  const scope = vm.createContext({
    following: false,
    followingRef: { current: true },
    runtimeRef: { current: runtime },
    releaseInspectionControls,
  });
  scope.onArriveRef = {
    current: (id) => {
      callbacks++;
      assert.equal(id, null);
      assert.equal(runtime.focusedId, null, 'Release clears ownership before the callback');
    },
  };
  const p = c.object.position.clone();
  const target = c.target.clone();
  const fov = c.object.fov;
  vm.runInContext(
    code('(' + followingEffect.arguments[0].getText(file) + ')()'),
    scope,
  );
  assert.equal(callbacks, mode === 'ordinary' ? 1 : 0);
  near(c.object.position, p, 'no release camera snap');
  near(c.target, target, 'no release pivot snap');
  assert.equal(c.object.fov, fov);
  if (mode === 'ordinary') {
    assert.equal(runtime.releasedInspection?.id, 'earth');
    assert.equal(runtime.releasedInspection?.domain, 'solar');
  } else {
    assert.equal(runtime.focusedId, 'earth');
    assert.equal(runtime.releasedInspection, undefined);
  }
}
console.log(
  'Residual wheel, Solar/stellar/rebased return guard, scripted manual-release immunity and ordinary Earth handoff regressions pass.',
);

await import('./verify-inspection-reentry.mjs');
