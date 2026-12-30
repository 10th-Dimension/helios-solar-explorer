import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import {
  inspectionReentryPoint,
  inspectionReentryDistance,
  releaseInspectionControls,
} from '../app/inspectionRelease.ts';
import {
  solarInspectionArrival,
  solarInspectionNavigation,
} from '../app/solarInspection.ts';
import { localInspectionArrival } from '../app/localInspectionArrival.ts';
import {
  destinationApproachTarget,
  destinationInspectionNavigation,
} from '../app/destinationNavigation.ts';
import { solarOutsideBodies } from '../app/solarCameraSafety.ts';
import { canonicalSolarFocusTarget } from '../app/solarFocusTarget.ts';
import { solarSystem } from '../app/spatial.ts';
import { destinationSystems } from '../app/destinationSystems.ts';
import { smoothWheelStep, orbitWheelDelta } from '../app/smoothWheel.ts';
const near = (a, b, why) =>
  assert(a.distanceTo(b) < 1e-7, why + ': ' + a.distanceTo(b));
const records = [
  ...solarSystem.entities.map((entity) => ({
    id: entity.id,
    domain: 'solar',
    entity,
    radius: entity.renderRadius,
  })),
  ...destinationSystems.flatMap((system) =>
    system.bodies.map((body) => ({
      id: body.id,
      domain: body.kind === 'EXOPLANET' ? 'exoplanet' : 'system-object',
      body,
      anchorId: system.anchorObjectId,
      radius: body.render.radius,
    })),
  ),
];
let cases = 0;
for (const r of records)
  for (const aspect of [0.1, 390 / 844, 1, 1920 / 855, 3]) {
    const a = r.entity
      ? solarInspectionArrival(r.id, r.radius, aspect)
      : localInspectionArrival(r.radius, r.body.kind, aspect, 855);
    const exit = r.entity
      ? solarInspectionNavigation(r.radius, 0).exitDistance
      : destinationInspectionNavigation(r.radius, 0).exitDistance;
    const entry = inspectionReentryDistance(exit, a.distance);
    assert(
      entry > a.distance && entry < exit,
      r.id + ': arrival and reentry hysteresis',
    );
    const center = new THREE.Vector3(1500, -60, 300),
      forward = new THREE.Vector3(0, 0, -1);
    const p = center
      .clone()
      .add(new THREE.Vector3(entry * 0.05, 0, entry * 0.95));
    const prev = p.clone().add(new THREE.Vector3(0, 0, entry * 0.1));
    assert(
      inspectionReentryPoint(
        p,
        prev,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        true,
      ),
      r.id + ': off-axis inward return',
    );
    assert.equal(
      inspectionReentryPoint(
        p,
        prev,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        false,
      ),
      null,
      'look/lateral/outward intent excluded',
    );
    assert.equal(
      inspectionReentryPoint(
        p,
        p,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        true,
      ),
      null,
      'stale intent excluded',
    );
    assert.equal(
      inspectionReentryPoint(
        prev,
        p,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        true,
      ),
      null,
      'actual retreat excluded',
    );
    for (const start of [entry * 2, entry * 0.6]) {
      const before = center.clone().add(new THREE.Vector3(0, 0, start));
      const behind = center.clone().add(new THREE.Vector3(0, 0, -entry * 2));
      const clipped = inspectionReentryPoint(
        behind,
        before,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        true,
      );
      assert(
        clipped && clipped.z > center.z + r.radius,
        r.id + ': swept aimed overshoot remains exterior',
      );
    }
    const sideways = center.clone().add(new THREE.Vector3(entry, 0, entry));
    assert.equal(
      inspectionReentryPoint(
        sideways,
        prev,
        forward,
        center,
        r.radius,
        a.extent,
        entry,
        true,
      ),
      null,
      'unrelated pass not grabbed',
    );
    cases++;
  }
// Execute the current Scene candidate owner and real transition/arrival block.
const source = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const file = ts.createSourceFile(
    'scene.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  ),
  nodes = [];
(function visit(n) {
  nodes.push(n);
  ts.forEachChild(n, visit);
})(file);
const pick = nodes.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression.getText(file).includes('runtime?.releasedInspection'),
);
const tween = nodes.find(
  (n) =>
    ts.isIfStatement(n) && n.expression.getText(file) === 'runtime?.transition',
);
assert(pick && tween);
const js = (node) =>
  ts.transpileModule(node.getText(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
const pickCode = js(pick),
  tweenCode = js(tween);
const queuedOwner = nodes.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression.getText(file).replace(/\s+/g, ' ') ===
      'pendingWheel && !runtime?.transition && !runtime?.stellarTravel',
);
const queuedCode = js(queuedOwner);
let sceneCases = 0;
for (const r of records)
  for (const origin of [
    new THREE.Vector3(),
    new THREE.Vector3(5000, -30, 400),
  ]) {
    const root = new THREE.Group(),
      frame = new THREE.Group(),
      group = new THREE.Group();
    root.position.copy(origin).negate();
    root.add(frame);
    frame.add(group);
    if (r.entity) {
      group.position.set(r.entity.renderOrbit, 2, 3);
      group.userData.entity = r.entity;
    } else {
      frame.position.set(350, -40, 200);
      group.position.fromArray(r.body.render.position);
      group.userData.destinationBody = r.body;
      group.userData.destinationAnchorId = r.anchorId;
      frame.scale.setScalar(0.7);
    }
    const center = r.entity
      ? canonicalSolarFocusTarget(group, frame, root, new THREE.Vector3())
      : destinationApproachTarget(group);
    const radius = r.radius;
    const exit = r.entity
      ? solarInspectionNavigation(radius, 0).exitDistance
      : destinationInspectionNavigation(radius, 0).exitDistance;
    const camera = new THREE.PerspectiveCamera(34, 1920 / 855, 0.01, 65000);
    camera.position
      .copy(center)
      .add(new THREE.Vector3(exit * 0.04, 0, exit * 0.8));
    const controls = new UniverseOrbitControls(camera, null);
    controls.freeDolly = true;
    controls.target.copy(camera.position).add(new THREE.Vector3(0, 0, -exit));
    controls.update();
    releaseInspectionControls(controls);
    const previous = camera.position
      .clone()
      .add(new THREE.Vector3(0, 0, exit * 0.2));
    const candidate = { id: r.id, domain: r.domain, anchorId: r.anchorId };
    const runtime = {
      releasedInspection: candidate,
      stellarBlend: r.entity ? 0 : 1,
      solarGroup: frame,
      cosmicRoot: root,
      transition: null,
      stellarTravel: null,
      focusedId: null,
      focusedExoplanetId: null,
      focusedSystemObjectId: null,
    };
    let arrived = null,
      selection = null;
    const map = new Map([[r.id, group]]);
    const context = vm.createContext({
      THREE,
      runtime,
      camera,
      controls,
      solarSystem,
      bodyGroups: map,
      exoplanetGroups: map,
      systemObjectGroups: map,
      arrivedStellarRef: { current: r.anchorId },
      host: { clientHeight: 855 },
      solarMotionStart: previous,
      solarInspectionNavigation,
      solarInspectionArrival,
      localInspectionArrival,
      destinationInspectionNavigation,
      destinationApproachTarget,
      canonicalSolarFocusTarget,
      solarOutsideBodies,
      solarCameraObstacles: () => [],
      pendingWheel: 0,
      onStellarArriveRef: { current() {} },
      inspectionReentryPoint,
      inspectionReentryDistance,
      zoomDirection: -1,
      manualTranslation: false,
      pressed: new Set(),
      pauseAnimationsRef: { current: false },
      prefersReducedMotion: false,
      now: 100,
      pointerStart: { x: 10, y: 10 },
      easeInOutCubic: (t) => t,
      renderer: { domElement: { style: {} } },
      onSelectExoplanetRef: { current: (id) => (selection = id) },
      onSelectSystemObjectRef: { current: (id) => (selection = id) },
      onArriveRef: { current: (id) => (arrived = id) },
      onExoplanetArriveRef: { current: (id) => (arrived = id) },
      onSystemObjectArriveRef: { current: (id) => (arrived = id) },
    });
    const before = camera.position.clone();
    // Opposing W/S cancels forward intent even when a strafe approaches an
    // off-axis remembered body. Looking at it is not permission to capture.
    context.zoomDirection = 0;
    context.manualTranslation = true;
    context.pressed = new Set(['w', 's', 'a']);
    context.solarMotionStart = before
      .clone()
      .add(new THREE.Vector3(exit * 0.01, 0, 0));
    vm.runInContext(pickCode, context);
    assert.equal(runtime.transition, null, 'W+S+strafe is not forward intent');
    context.zoomDirection = -1;
    context.manualTranslation = false;
    context.pressed.clear();
    context.solarMotionStart = previous;
    vm.runInContext(pickCode, context);
    assert(
      runtime.transition?.inspectionReentry,
      r.id + ': real candidate owner',
    );
    assert.equal(
      context.pointerStart,
      null,
      'no delayed click from old gesture',
    );
    near(
      runtime.transition.toTarget,
      center,
      'canonical target, not sightline projection',
    );
    assert.equal(controls.enabled, false);
    assert.equal(controls.freeLook, false);
    for (const time of [100, 150, 200, 250, 300]) {
      context.now = time;
      vm.runInContext(tweenCode, context);
      controls.update();
      near(camera.position, before, 'centering never moves camera');
    }
    assert.equal(arrived, r.id);
    if (!r.entity) assert.equal(selection, r.id);
    assert.equal(runtime.releasedInspection, null);
    assert.equal(runtime.transition, null);
    near(controls.target, center, 'settled true center');
    const distance = camera.position.distanceTo(center);
    controls.rotateLeft(0.3);
    controls.rotateUp(0.12);
    controls.update();
    near(controls.target, center, 'subsequent rotation owns true center');
    assert(Math.abs(camera.position.distanceTo(center) - distance) < 1e-7);
    // Resume the actual queued-wheel owner after centering, under body orbit.
    Object.assign(context, {
      pendingWheel: -240,
      forwardingWheel: false,
      smoothWheelStep, orbitWheelDelta,
      frameInterval: 1000 / 60,
      motionPaused: false,
      wheelX: 0,
      wheelY: 0,
      wheelCtrl: false,
      wheelSteps: 0,
      wheelAppliedPeak: 0,
      WheelEvent: class {
        constructor(_type, init) {
          Object.assign(this, init);
        }
      },
    });
    context.renderer.domElement.dispatchEvent = (event) =>
      controls._handleMouseWheel(event);
    for (let i = 0; i < 100 && context.pendingWheel; i++)
      vm.runInContext(queuedCode, context);
    assert.equal(
      context.pendingWheel,
      0,
      'queued inward wheel drains after center acquisition',
    );
    near(
      controls.target,
      center,
      'resumed queue never shifts canonical orbit pivot',
    );
    assert(camera.position.distanceTo(center) >= controls.minDistance - 1e-7);
    // Unrelated host ownership must not capture the remembered previous system.
    if (!r.entity) {
      runtime.releasedInspection = candidate;
      controls.freeLook = true;
      context.arrivedStellarRef.current = 'different-host';
      vm.runInContext(pickCode, context);
      assert.equal(runtime.transition, null);
    }
    sceneCases++;
    // One raw inward step can skip the entire small body and its host context.
    runtime.releasedInspection = candidate;
    runtime.focusedId =
      runtime.focusedExoplanetId =
      runtime.focusedSystemObjectId =
        null;
    controls.freeLook = true;
    runtime.stellarBlend = 1;
    if (!r.entity) {
      context.arrivedStellarRef.current = null;
      runtime.releasedDestinationId = r.anchorId;
    }
    camera.position.copy(center).add(new THREE.Vector3(0, 0, -exit * 4));
    controls.target.copy(camera.position).add(new THREE.Vector3(0, 0, -exit));
    camera.lookAt(controls.target);
    context.solarMotionStart = center
      .clone()
      .add(new THREE.Vector3(0, 0, exit * 2));
    context.pendingWheel = -4000;
    vm.runInContext(pickCode, context);
    assert(
      runtime.transition?.inspectionReentry,
      r.id + ': skipped-domain return captured',
    );
    assert(
      camera.position.z > center.z + radius,
      'actual owner clips overshoot outside body',
    );
    assert.equal(context.pendingWheel, 0, 'skipped input remainder discarded');
    if (r.entity) assert.equal(runtime.stellarBlend, 0);
    else
      assert.equal(
        context.arrivedStellarRef.current,
        r.anchorId,
        'same host ownership restored',
      );
    near(
      runtime.transition.toTarget,
      center,
      'swept capture also owns canonical center',
    );
    sceneCases++;
  }
// Native installed Three pointer lifecycle; CPU/DOM stand-ins, not physical touch.
class Element extends EventTarget {
  style = {};
  clientWidth = 900;
  clientHeight = 600;
  captures = new Set();
  ownerDocument = new EventTarget();
  setPointerCapture(id) {
    this.captures.add(id);
  }
  releasePointerCapture(id) {
    this.captures.delete(id);
  }
  hasPointerCapture(id) {
    return this.captures.has(id);
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 900, height: 600 };
  }
}
function event(type, id, kind, x, y, button = 0) {
  return Object.assign(new Event(type), {
    pointerId: id,
    pointerType: kind,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    button,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
  });
}
for (const kind of ['touch', 'mouse']) {
  const el = new Element(),
    camera = new THREE.PerspectiveCamera(34, 1.5, 0.01, 65000);
  camera.position.z = 48;
  const c = new UniverseOrbitControls(camera, el);
  c.enablePan = false;
  el.dispatchEvent(
    event('pointerdown', 1, kind, 100, 100, kind === 'mouse' ? 1 : 0),
  );
  if (kind === 'touch')
    el.dispatchEvent(event('pointerdown', 2, kind, 300, 100));
  c.cancelPointerGesture();
  c.enabled = false;
  const position = camera.position.clone();
  el.ownerDocument.dispatchEvent(event('pointermove', 1, kind, 900, 900));
  c.enabled = true;
  el.ownerDocument.dispatchEvent(event('pointermove', 1, kind, 910, 910));
  el.ownerDocument.dispatchEvent(event('pointerup', 1, kind, 910, 910));
  el.dispatchEvent(event('pointercancel', 2, kind, 300, 100));
  near(
    camera.position,
    position,
    'old continuing/ending/cancelled gesture cannot replay',
  );
  assert.equal(c._pointers.length, 0);
  assert.equal(el.captures.size, 0);
  el.dispatchEvent(
    event('pointerdown', 3, kind, 100, 100, kind === 'mouse' ? 1 : 0),
  );
  if (kind === 'touch')
    el.dispatchEvent(event('pointerdown', 4, kind, 300, 100));
  el.ownerDocument.dispatchEvent(
    event(
      'pointermove',
      kind === 'touch' ? 4 : 3,
      kind,
      kind === 'touch' ? 301 : 100,
      kind === 'touch' ? 100 : 101,
    ),
  );
  assert(camera.position.distanceTo(position) > 0, 'fresh gesture responds');
  assert(
    camera.position.distanceTo(position) < 2,
    'fresh gesture delta is bounded, not old baseline',
  );
  c.cancelPointerGesture();
  c.dispose();
}
console.log(
  `Reentry: ${cases} all-body/aspect threshold/swept cases; ${sceneCases} actual Scene canonical/refocus/rotation cases; native Three canceled-pinch/middle cleanup and fresh restart pass. Physical touch/GPU acceptance remains separate.`,
);

// Actual Escape owner restores the pre-refocus free pose, not a half-centered orbit.
const cancelNode = nodes.find(
  (n) =>
    ts.isVariableDeclaration(n) &&
    n.name.getText(file) === 'cancelInspectionReentry',
);
const keepQueue = nodes.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression
      .getText(file)
      .replace(/\s+/g, ' ')
      .includes('!controls.enabled && !runtime?.transition && !runtime?.stellarTravel'),
);
const applyQueue = nodes.find(
  (n) =>
    ts.isIfStatement(n) &&
    n.expression.getText(file).replace(/\s+/g, ' ') ===
      'pendingWheel && !runtime?.transition && !runtime?.stellarTravel',
);
assert(cancelNode && keepQueue && applyQueue);
{
  const camera = new THREE.PerspectiveCamera(34, 1.5, 0.01, 65000);
  camera.position.set(4, 2, 30);
  const controls = new UniverseOrbitControls(camera, null);
  controls.freeDolly = true;
  controls.target.set(4, 2, -10);
  controls.update();
  const from = {
    fromPosition: camera.position.clone(),
    fromTarget: controls.target.clone(),
    fromFov: 34,
    inspectionReentry: true,
  };
  const runtime = {
    transition: from,
    stellarTravel: null,
    releasedInspection: { id: 'earth', domain: 'solar' },
  };
  controls.enabled = false;
  controls.target.lerp(new THREE.Vector3(), 0.5);
  const context = vm.createContext({
    runtime,
    runtimeRef: { current: runtime },
    camera,
    controls,
    galaxy: null,
    releaseInspectionControls,
    pendingWheel: -600,
    pressed: new Set(['w']),
    document: { hidden: false },
  });
  vm.runInContext(js(keepQueue), context);
  assert.equal(
    context.pendingWheel,
    -600,
    'refocus holds existing smooth-wheel queue',
  );
  vm.runInContext(js(applyQueue), context);
  assert.equal(
    context.pendingWheel,
    -600,
    'held queue not applied mid-centering',
  );
  const cancel = vm.runInContext(
    ts.transpileModule('(' + cancelNode.initializer.getText(file) + ')', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  let stopped = 0;
  cancel({
    key: 'Escape',
    preventDefault() {
      stopped++;
    },
    stopImmediatePropagation() {
      stopped++;
    },
  });
  assert.equal(stopped, 2);
  assert.equal(runtime.transition, null);
  assert.equal(context.pendingWheel, 0);
  assert.equal(context.pressed.size, 0);
  assert(controls.freeLook && controls.enabled);
  near(camera.position, from.fromPosition, 'cancel position');
  near(controls.target, from.fromTarget, 'cancel complete free heading');
  assert.equal(
    runtime.releasedInspection.id,
    'earth',
    'cancel permits a later fresh retry',
  );
}
// Context exits/classification must not mistake fixed free-look length for distance.
const boundary = nodes.find(
  (n) =>
    ts.isVariableDeclaration(n) &&
    n.name.getText(file) === 'galacticBoundaryDistance',
).initializer;
const scale = nodes.find(
  (n) =>
    ts.isVariableDeclaration(n) &&
    n.name.getText(file) === 'scale' &&
    n.type?.getText(file) === 'CosmicScale',
).initializer;
const evaluate = (node, scope) =>
  vm.runInNewContext(
    ts.transpileModule('(' + node.getText(file) + ')', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    scope,
  );
const camera = new THREE.PerspectiveCamera();
camera.position.set(0, 0, 200);
const host = new THREE.Group();
host.position.set(0, 0, 50);
const context = {
  THREE,
  camera,
  keyboardNeighborhood: false,
  distance: 0.2,
  runtime: { renderOriginOffset: new THREE.Vector3() },
  activeFocus: null,
  solarEnvelope: { stellarClassification: 1000 },
  arrivedStellarRef: { current: null },
  stellarGroups: new Map([['host', host]]),
};
// Rebind the actual bridge closures after their extraction from the render loop;
// this fixture must exercise production origin/host math, not a mocked radius.
context.runtime.stellarGroups = context.stellarGroups;
context.runtimeRef = { current: context.runtime };
for (const name of ['localBridgeAnchor', 'localBridgeRadius']) {
  const init = nodes.find(n => ts.isVariableDeclaration(n) && n.name.getText(file) === name)?.initializer;
  assert(init, 'actual production helper ' + name);
  context[name] = evaluate(init, context);
}
assert.equal(
  evaluate(scale, context),
  'SYSTEM',
  'free near-pivot length cannot claim planetary scale far from Sun',
);
assert.equal(evaluate(boundary, context), 200);
assert.equal(evaluate(scale, { ...context, keyboardNeighborhood: true }), 'LOCAL_STELLAR', 'A keyboard flight near the origin retains Local Neighborhood');
context.arrivedStellarRef.current = 'host';
assert.equal(evaluate(boundary, context), 150, 'actual host distance');
context.arrivedStellarRef.current = null;
context.runtime.releasedDestinationId = 'host';
context.runtime.renderOriginOffset.set(0, 0, 700);
assert.equal(evaluate(boundary, context), 150, 'actual released host survives a common floating-origin offset');
context.runtime.releasedDestinationId = null;
assert.equal(evaluate(boundary, context), 900, 'Sun distance uses the unre-based camera position');
console.log(
  'Actual reentry Escape, held wheel queue and free-drift context-distance regressions pass.',
);
