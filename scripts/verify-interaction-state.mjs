import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { worlds } from '../app/worlds.ts';
import { localStellarObjects, distanceLightYears, getStellarObject, getStellarSystem, separationLightYears, toStellarRenderPosition } from '../app/stellar.ts';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import { getExoplanet } from '../app/exoplanets.ts';
import { catalogObjects } from '../app/catalog.ts';
import { resolvedArrivalOffset } from '../app/resolvedArrival.ts';
import { getDestinationSystemByAnchor } from '../app/destinationSystems.ts';
import { shouldRebaseRenderOrigin } from '../app/cosmicCoordinates.ts';
import { isLocalCameraKey, LocalFlightKeys, LocalZoomHold, zoomKeyDirection } from '../app/localCameraKeyboard.ts';
import { galaxyHome } from '../app/galaxies.ts';

// Exercise the real controller callbacks and drift block without a WebGL/DOM
// dependency. These controlled event/effect tests do not replace browser checks.
function source(file) {
  return ts.createSourceFile(file, readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}
function findAll(node, predicate, result = []) {
  if (predicate(node)) result.push(node);
  ts.forEachChild(node, child => { findAll(child, predicate, result); });
  return result;
}
function compile(text) {
  return ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
}
function expression(node, file, context) {
  assert.ok(node, 'Expected source expression');
  return vm.runInContext(compile(`(${node.getText(file)})`), context);
}
function variable(file, name) {
  return findAll(file, node => ts.isVariableDeclaration(node) && node.name.getText(file) === name)[0];
}
function attribute(element, name) {
  return element.attributes.properties.find(prop => prop.name?.getText() === name).initializer.expression;
}

const page = source('app/page.tsx');
const effect = findAll(page, node => ts.isCallExpression(node) && node.expression.getText(page) === 'useEffect'
  && node.arguments[1]?.getText(page).includes('educationTarget'))[0];
assert.ok(effect, 'Find the pending Education arrival effect');
function pageController(phone = false) {
  const microtasks = [];
  const context = vm.createContext({ phone, HTMLElement: class {}, HTMLCanvasElement: class {}, isLocalCameraKey, requestAnimationFrame: fn => fn(), hiddenUiFocusRef: {current: null}, document: {querySelector:()=>null}, galaxyHome, worlds, getStellarObject, getStellarSystem, separationLightYears, getExoplanet, queueMicrotask: callback => microtasks.push(callback) });
  for (const setter of findAll(page, node => ts.isIdentifier(node) && /^set[A-Z]/.test(node.text))) {
    const key = setter.text[3].toLowerCase() + setter.text.slice(4);
    context[setter.text] = value => { context[key] = typeof value === 'function' ? value(context[key]) : value; };
  }
  Object.assign(context, {
    galaxyState: { ...galaxyHome }, focusedId: null, arrivedStellarId: null, selectedExoplanetId: null, selectedStellarId: null,
    selectedSystemObjectId: null, focusedSystemObjectId: null, destinationInfoOpen: true,
    destinationInfoToggleRef: {current:null}, interiorInspectorRef: {current:null},
    worldInfoButtonRef: {current:null}, quickTravelButtonRef: {current:null},
    hubOpen: false, hubButton: {current:null}, educationButtonRef: {current:null}, scienceControlsOpen:false,
    pendingReadingDestination:null,
    educationOpen: true, educationTarget: null, interiorMode: false,
    educationNavigationRef: { current: null }, educationNavigationRevision: { current: 0 },
    activeLayer: 0, compareOpen: false, minimalUi: false, quickTravelOpen: false,
    sceneUnavailable: false, travelTo: null, stellarTravel: null, stellarEpoch: 2026.81, detailOpen: false, spatialScale: 'SYSTEM',
    experienceMode: 'EXPLORE', arrivalSelectionRef: { current: null }, authoredStellarIntent: { current: null },
    stellarTravelRequest: { sequence: 0 }, exoplanetFocusRequest: { sequence: 0 },
    systemObjectFocusRequest: { sequence: 0 }, focusRequest: { sequence: 0 },
  });
  Object.defineProperty(context, 'selectedStellarObject', { get: () => getStellarObject(context.selectedStellarId) ?? null });
  Object.defineProperty(context, 'selectedExoplanet', { get: () => getExoplanet(context.selectedExoplanetId) ?? null });
  Object.defineProperty(context, 'selectedSystemObject', { get: () => getStellarObject(context.selectedSystemObjectId) ?? null });
  for (const name of ['closeWorldInformation', 'closeQuickTravel', 'closeDestinationInformation', 'cancelEducationNavigation', 'closeEducation', 'travelToWorld', 'handleArrival', 'navigateEducation', 'toggleMinimalUi', 'handleSceneUnavailable', 'returnToSystem', 'applyArrivalSelection', 'travelToStellarObject', 'beginStellarTravel', 'activateSceneStar', 'handleCatalogTravel', 'handleStellarTravelProgress', 'handleStellarArrival', 'approachExoplanet', 'approachSystemObject', 'handleExoplanetArrival', 'handleSystemObjectArrival', 'returnToDestinationSystem']) {
    const declaration = variable(page, name);
    if (declaration) context[name] = expression(declaration.initializer.arguments[0], page, context);
  }
  const readable = variable(page, 'canReadWorld');
  if (readable) Object.defineProperty(context, 'canReadWorld', { get: () => expression(readable.initializer, page, context) });
  let previousDependencies, cleanup;
  const renderEffect = () => {
    const dependencies = expression(effect.arguments[1], page, context);
    if (previousDependencies && dependencies.every((value, index) => Object.is(value, previousDependencies[index]))) return;
    cleanup?.();
    previousDependencies = dependencies;
    // Capture each render's values, as a React effect closure does.
    const names = ['sceneUnavailable', 'educationOpen', 'educationTarget', 'focusedId', 'arrivedStellarId', 'selectedExoplanetId'];
    const callback = vm.runInContext(compile(`((${names.join(',')}) => (${effect.arguments[0].getText(page)}))(${names.join(',')})`), context);
    cleanup = callback();
  };
  return { context, renderEffect, flush: () => { while (microtasks.length) microtasks.shift()(); } };
}
function headerClick(label, context) {
  const button = findAll(page, node => ts.isJsxElement(node) && node.openingElement.tagName.getText(page) === 'button'
    && node.children.some(child => ts.isJsxText(child) && child.text.trim() === label))[0];
  assert.ok(button, `Find ${label} button`);
  expression(attribute(button.openingElement, 'onClick'), page, context)();
}

await test('Dismissal cancels pending interior and comparison actions', async t => {
  for (const target of [{ kind: 'world', id: 'earth', layerIndex: 2 }, { kind: 'world', id: 'neptune', compare: true }]) {
    for (const dismiss of ['CATALOG', 'WORLDS', 'HIDE HUD', 'EDUCATION', 'Exit']) {
      await t.test(`${target.id}: ${dismiss}`, () => {
        const { context, renderEffect, flush } = pageController(target.id === 'neptune');
        context.navigateEducation(target);
        renderEffect(); flush();
        if (dismiss === 'Exit') {
          const panel = findAll(page, node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(page) === 'EducationPanel')[0];
          expression(attribute(panel, 'onClose'), page, context)();
        } else headerClick(dismiss, context);
        renderEffect(); flush();
        context.handleArrival(target.id);
        renderEffect(); flush();
        assert.equal(context.educationOpen, false);
        assert.equal(context.interiorMode, false, 'Dismissed lesson must not open an interior');
        assert.equal(context.compareOpen, false, 'Dismissed lesson must not open a comparison');
        assert.equal(context.educationTarget, null, 'Dismissal invalidates the pending target');
        if (dismiss === 'CATALOG') assert.equal(context.experienceMode, 'CATALOG');
      });
    }
  }
});
await test('Closing Education restores the current scene control and abandons a queued reading trip', () => {
  for (const [phone, inUniverse, expanded, expected] of [
    [true, false, false, 'hub'], [true, true, false, 'hub'],
    [false, true, true, 'education'], [false, true, false, 'universe'], [false, false, false, 'summary'],
  ]) {
    const { context } = pageController(phone), focused = [];
    context.galaxyState = { ...galaxyHome, active: inUniverse, view: inUniverse ? 'm31' : galaxyHome.view };
    context.scienceControlsOpen = expanded;
    const element = name => ({ isConnected:true, closest(){return null;}, focus(){focused.push(name);} });
    context.hubButton.current = element('hub');
    context.educationButtonRef.current = element('education');
    context.destinationInfoToggleRef.current = element('summary');
    context.document.querySelector = sel => sel.includes('galaxy-context-details') ? element('universe') : null;
    context.pendingReadingDestination = {kind:'world',id:'mars'};
    const panel = findAll(page, node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(page) === 'EducationPanel')[0];
    expression(attribute(panel, 'onClose'), page, context)();
    assert.deepEqual(focused,[expected]);
    assert.equal(context.pendingReadingDestination,null);
    assert.equal(context.galaxyState.active,inUniverse);
    assert.equal(context.educationOpen,false);
  }
});
await test('Open Education still applies targets only after matching arrival', () => {
  for (const target of [{ kind: 'world', id: 'earth', layerIndex: 2 }, { kind: 'world', id: 'neptune', compare: true }]) {
    const { context, renderEffect, flush } = pageController();
    context.navigateEducation(target);
    renderEffect(); flush();
    assert.equal(context.interiorMode, false);
    assert.equal(context.compareOpen, false);
    context.handleArrival('mars'); renderEffect(); flush();
    assert.equal(context.educationTarget, target);
    context.handleArrival(target.id); renderEffect(); flush();
    assert.equal(context.educationTarget, null);
    assert.equal(context.interiorMode, target.layerIndex !== undefined);
    if (target.layerIndex !== undefined) assert.equal(context.activeLayer, target.layerIndex);
    assert.equal(context.compareOpen, Boolean(target.compare));
  }
});
await test('Closed Education ignores stale targets and cancels queued arrival effects', () => {
  const { context, renderEffect, flush } = pageController();
  context.educationTarget = { kind: 'world', id: 'earth', layerIndex: 2 };
  context.focusedId = 'earth';
  renderEffect(); // Queue a matching arrival; closure still sees the open panel.
  context.educationOpen = false;
  renderEffect(); // Changing open state must clean up the old effect.
  flush();
  assert.equal(context.interiorMode, false);
  assert.equal(context.compareOpen, false);
});

await test('Changing a lesson topic synchronously revokes already queued arrival effects', () => {
  for (const target of [{ kind: 'world', id: 'earth', layerIndex: 2 }, { kind: 'world', id: 'neptune', compare: true }]) {
    const { context, renderEffect, flush } = pageController();
    context.navigateEducation(target);
    context.handleArrival(target.id);
    renderEffect(); // Capture the matching arrival before React has rerendered.
    const revision = context.educationNavigationRevision.current;
    const panel = findAll(page, node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(page) === 'EducationPanel')[0];
    expression(attribute(panel, 'onCancelNavigation'), page, context)();
    assert.ok(context.educationNavigationRevision.current > revision);
    flush(); // Deliberately no effect cleanup/render between cancellation and flush.
    assert.equal(context.interiorMode, false, 'The synchronous revision guard rejects the old interior');
    assert.equal(context.compareOpen, false, 'The synchronous revision guard rejects the old comparison');
    assert.equal(context.educationTarget, null);
    assert.equal(context.educationNavigationRef.current, null);
    assert.equal(context.educationOpen, true, 'Topic browsing leaves the lesson open');
  }
});
await test('Education cancellation releases only its own pending planet selection and approach', () => {
  const target = { kind: 'exoplanet', id: 'proxima-centauri-b' };
  const { context, renderEffect, flush } = pageController();
  context.navigateEducation(target);
  assert.equal(context.arrivalSelectionRef.current.id, target.id);
  const travel = context.stellarTravel;
  context.cancelEducationNavigation();
  assert.equal(context.arrivalSelectionRef.current, null);
  assert.equal(context.stellarTravel, travel, 'Ordinary camera travel is not canceled by lesson browsing');
  context.handleStellarArrival('proxima-centauri', true, context.stellarTravelRequest.ticket); renderEffect(); flush();
  assert.equal(context.selectedExoplanetId, null, 'A late host arrival does not reselect the old planet');
  context.navigateEducation(target); renderEffect(); flush();
  assert.equal(context.exoplanetFocusRequest.targetId, target.id, 'Matching arrival still starts its legitimate approach');
  const sequence = context.exoplanetFocusRequest.sequence;
  context.cancelEducationNavigation();
  assert.equal(context.exoplanetFocusRequest.targetId, null);
  assert.ok(context.exoplanetFocusRequest.sequence > sequence, 'Cancel a dispatched approach even after the pending target was consumed');
  context.educationNavigationRef.current = target;
  context.arrivalSelectionRef.current = { kind: 'EXOPLANET', id: 'another-planet' };
  context.exoplanetFocusRequest = { targetId: 'another-planet', sequence: 88 };
  context.cancelEducationNavigation();
  assert.equal(context.arrivalSelectionRef.current.id, 'another-planet');
  assert.equal(context.exoplanetFocusRequest.targetId, 'another-planet', 'Do not cancel unrelated exploration ownership');
});

const scene = source('app/SolarSystemScene.tsx');
const render = variable(scene, 'render').initializer;
const movementStatements = render.body.statements.filter(statement => ts.isIfStatement(statement)
  && (statement.expression.getText(scene).includes('pressed.size') || (statement.expression.getText(scene).includes("document.querySelector('dialog[open]')") && statement.getText(scene).includes('pressed.clear()'))));
assert.ok(movementStatements.length, 'Find the actual frame movement path');
class Element {
  constructor(tag, parent = null) { this.tag = tag; this.parent = parent; }
  matches(selector) { return selector.split(',').some(part => part.trim() === this.tag); }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector) ?? null; }
}
class Canvas extends Element {
  constructor() { super('canvas'); }
}
function sceneController() {
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 0, 100);
  const context = vm.createContext({
    THREE, camera, HTMLElement: Element, renderer: {domElement:new Canvas()}, cameraKeys: [], isLocalCameraKey, heldZoom: new LocalZoomHold(), zoomKeyDirection, modal: null, galaxy: null, galaxyLoading: false, pressed: new LocalFlightKeys(), delta: 1 / 60, keyboardNeighborhood:false, frameInterval:1000/60, manualTranslation:false, activeFocus:null,
    controls: { target: new THREE.Vector3(),freeLook:false,enabled:true }, followingRef: { current: true }, arrivedStellarRef: { current: null },
    runtime: { transition: null, stellarTravel: null, focusedId: null, cosmicScale: 'STELLAR_SYSTEM' },
    stellarTravelRunning: false,
  });
  // The added refocus-only Escape owner reads the same runtime as movement.
  context.runtimeRef = { current: context.runtime };
  context.invalidateOverviewResize = () => { context.runtime.canonicalOverviewResizeEligible = false; };
  context.document = { querySelector: selector => selector === 'dialog[open]' ? context.modal : null };
  const events = new (class extends EventTarget { removeEventListener(type,listener,options){ super.removeEventListener(type,listener,typeof options==='boolean'?{capture:options}:options); } })();
  context.window = events;
  const eventNames = ['keydown', 'keyup', 'blur'];
  const registrations = findAll(scene, node => ts.isCallExpression(node) && node.expression.getText(scene) === 'window.addEventListener'
    && eventNames.includes(node.arguments[0]?.text));
  for (const call of registrations) {
    const name = call.arguments[1].getText(scene);
    context[name] = expression(variable(scene, name).initializer, scene, context);
    expression(call, scene, context);
  }
  const cleanup = () => {
    for (const call of findAll(scene, node => ts.isCallExpression(node) && node.expression.getText(scene) === 'window.removeEventListener'
      && eventNames.includes(node.arguments[0]?.text))) expression(call, scene, context);
    for (const name of eventNames) assert.equal(getEventListeners(events, name).length, 0, `Clean up ${name} listener`);
  };
  const down = expression(variable(scene, 'onKeyDown').initializer, scene, context);
  const up = expression(variable(scene, 'onKeyUp').initializer, scene, context);
  const explicitlyOrbiting = variable(scene, 'explicitlyOrbiting');
  assert.ok(explicitlyOrbiting?.initializer, 'Find live explicit Orbit state in the actual renderer');
  const frame = () => { const live = 'const explicitlyOrbiting = (' + explicitlyOrbiting.initializer.getText(scene) + ');\n';
    return vm.runInContext(compile('{' + live + movementStatements.map(node => node.getText(scene)).join('\n') + '}'), context); };
  return { context, down, up, frame, events, cleanup };
}
await test('Modal summaries/links, editable descendants and prevented keys do not drift', () => {
  for (const target of [new Element('summary', new Element('dialog')), new Element('a', new Element('dialog')),
    new Element('span', new Element('button')), new Element('span', new Element('[contenteditable="true"]'))]) {
    const { context, down, frame } = sceneController();
    down({ key: 'w', target, defaultPrevented: false }); frame();
    assert.equal(context.pressed.size, 0, `${target.tag} must not seed movement`);
    assert.equal(context.camera.position.z, 100);
    assert.equal(context.controls.target.lengthSq(), 0);
  }
  const { context, down, frame } = sceneController();
  down({ key: 'w', target: context.renderer.domElement, defaultPrevented: true }); frame();
  assert.equal(context.pressed.size, 0);
  assert.equal(context.camera.position.z, 100);
});
await test('An open dialog stops held movement; fresh scene input works after closing', () => {
  const { context, down, up, frame } = sceneController();
  const canvas = context.renderer.domElement;
  down({ key: 'w', target: canvas, defaultPrevented: false }); frame();
  assert.ok(context.camera.position.z < 100, 'Ordinary scene movement still works');
  const before = context.camera.position.clone(), targetBefore = context.controls.target.clone();
  context.modal = new Element('dialog');
  frame();
  assert.equal(context.camera.position.distanceTo(before), 0, 'Held key cannot move behind a modal');
  assert.equal(context.controls.target.distanceTo(targetBefore), 0);
  assert.equal(context.pressed.size, 0);
  down({ key: 'w', target: canvas, defaultPrevented: false });
  assert.equal(context.pressed.size, 0, 'Global modal guard also covers events outside the dialog');
  up({ key: 'w' });
  context.modal = null; frame();
  assert.equal(context.camera.position.distanceTo(before), 0, 'Closing the modal must not resume old movement');
  down({ key: 'w', target: canvas, defaultPrevented: false }); frame();
  assert.ok(context.camera.position.distanceTo(before) > 0);
  up({ key: 'w' });
  assert.equal(context.pressed.size, 0);
});

await test('Tracked Ross 128 approach and zoom preserve its orbit anchor through WASD', () => {
  const ross = getStellarObject('ross-128');
  assert.ok(ross, 'Use the actual Ross 128 destination from the live repro');
  const position = toStellarRenderPosition(ross, 2026.81);
  const anchor = new THREE.Vector3(position.x, position.y, position.z);
  const near = (a, b, message) => assert.ok(a.distanceTo(b) < 1e-7, message);
  const arrange = ({ freeLook = false, arriving = false, child = false, close = false } = {}) => {
    const input = sceneController();
    const { context: ctx, down, up, frame } = input;
    ctx.runtime.cosmicScale = arriving ? 'LOCAL_STELLAR' : 'STELLAR_SYSTEM';
    ctx.stellarTravelRunning = arriving; // Travel completed this frame; React has not committed arrival yet.
    ctx.arrivedStellarRef.current = arriving ? null : ross.id;
    ctx.runtime.focusedSystemObjectId = child ? ross.id : null;
    ctx.runtime.focusedExoplanetId = null;
    ctx.camera.position.copy(anchor).add(new THREE.Vector3(0, 0, close ? 0.65 : 110));
    const orbit = new UniverseOrbitControls(ctx.camera, null);
    orbit.freeDolly = true;
    orbit.enableDamping = false;
    orbit.target.copy(anchor);
    orbit.minDistance = close ? 0.45 : 34;
    orbit.update();
    if (!close) {
      orbit.dollyIn(0.62);
      orbit.update();
      assert.ok(orbit.getDistance() < 110, 'Use the installed adapter to zoom after approaching');
    }
    orbit.freeLook = freeLook;
    ctx.controls = orbit;
    const move = key => {
      down({ key, target: ctx.renderer.domElement, defaultPrevented: false });
      frame();
      up({ key });
      orbit.update();
    };
    return { ...input, orbit, move };
  };
  for (const key of ['w', 'a', 's', 'd']) {
    const { orbit, move, cleanup } = arrange();
    const before = orbit.object.position.clone();
    move(key);
    assert.ok(orbit.object.position.distanceTo(before) > 0, key + ' still moves the camera');
    near(orbit.target, anchor, key + ' does not translate the real star pivot');
    const radius = orbit.getDistance(), afterMove = orbit.object.position.clone();
    orbit.rotateLeft(Math.PI / 6);
    orbit.update();
    assert.ok(orbit.object.position.distanceTo(afterMove) > 0, 'Rotation still orbits the star');
    near(orbit.target, anchor, 'Real OrbitControls rotates around the star after movement');
    assert.ok(Math.abs(orbit.getDistance() - radius) < 1e-7);
    cleanup();
  }
  for (const mode of [{ arriving: true }, { child: true }]) {
    const { orbit, move, cleanup } = arrange(mode);
    move('d');
    near(orbit.target, anchor, 'Tracking holds during arrival commit and explicit body inspection');
    cleanup();
  }
  {
    const { context: ctx, orbit, move, cleanup } = arrange({ close: true, child: true });
    ctx.delta = 0.05;
    move('w');
    near(orbit.target, anchor, 'Large inward step keeps a close inspected anchor');
    assert.ok(orbit.object.position.z > anchor.z, 'W cannot cross the locked pivot and flip the view');
    assert.ok(Math.abs(orbit.getDistance() - orbit.minDistance) < 1e-7);
    cleanup();
  }
  {
    const { orbit, move, cleanup } = arrange({ freeLook: true });
    const before = orbit.object.position.clone();
    move('d');
    near(orbit.target.clone().sub(anchor), orbit.object.position.clone().sub(before), 'Free drift still shifts both endpoints');
    const afterMove = orbit.object.position.clone();
    orbit.rotateLeft(Math.PI / 6);
    orbit.update();
    near(orbit.object.position, afterMove, 'Free look turns in place, not around the old star');
    cleanup();
  }
});

const sceneEffects = findAll(scene, node => ts.isCallExpression(node) && node.expression.getText(scene) === 'useEffect');
const initialization = sceneEffects.find(node => node.arguments[0].getText(scene).includes('new THREE.WebGLRenderer'));
function failRenderer(context) {
  const timers = new Map();
  let timerId = 0;
  const sceneElement = findAll(page, node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(page) === 'SolarSystemScene')[0];
  const notification = sceneElement.attributes.properties.find(prop => prop.name?.getText(page) === 'onUnavailable');
  const sceneContext = vm.createContext({
    hostRef: { current: {} }, runtimeRef: { current: null },
    THREE: { WebGLRenderer: class { constructor() { throw new Error('Controlled WebGL initialization failure'); } } },
    setWebglError: value => { sceneContext.webglError = value; },
    onUnavailableRef: { current: notification ? expression(notification.initializer.expression, page, context) : () => {} },
    window: { setTimeout: callback => { timers.set(++timerId, callback); return timerId; }, clearTimeout: id => timers.delete(id) },
  });
  const cleanup = expression(initialization.arguments[0], scene, sceneContext)();
  return { sceneContext, cleanup, flush: () => { for (const callback of timers.values()) callback(); timers.clear(); } };
}
// Formatter-inserted parentheses must not change which production JSX is tested.
function unparenthesized(node) { while (ts.isParenthesizedExpression(node)) node=node.expression; return node; }
const dock = findAll(page, node => ts.isBinaryExpression(node) && ts.isJsxElement(unparenthesized(node.right))
  && unparenthesized(node.right).openingElement.attributes.properties.some(prop => prop.name?.getText(page) === 'className' && prop.initializer && ts.isStringLiteral(prop.initializer) && prop.initializer.text.split(/\s+/).includes('object-dock')))[0];
assert.ok(dock,'Find the actual world control visibility expression, independent of formatting');
const dockVisible = context => Boolean(expression(dock.left, page, context));
await test('Failed renderer recovers world information without fabricating a scene arrival', async t => {
  for (const pending of [false, true]) await t.test(pending ? 'failure after travel request' : 'failure before travel request', () => {
    const { context, renderEffect, flush } = pageController();
    if (pending) context.travelToWorld('earth');
    const failure = failRenderer(context); failure.flush();
    assert.equal(failure.sceneContext.webglError, true);
    assert.equal(failure.sceneContext.runtimeRef.current, null);
    if (!pending) context.travelToWorld('earth');
    console.log('Renderer failure state:', { pending, travelTo: context.travelTo?.id ?? null, focusedId: context.focusedId, detailOpen: context.detailOpen });
    assert.equal(context.travelTo, null, 'No renderer means no pending visual travel');
    assert.equal(context.detailOpen, true, 'Information opens on the selected world');
    assert.equal(context.selectedId, 'earth');
    assert.equal(context.focusedId, null, 'Reading a world is not a scene arrival');
    assert.equal(dockVisible(context), true, 'INFO remains available after closing the drawer');
    context.detailOpen = false; headerClick('INFO', context);
    assert.equal(context.detailOpen, true);
    context.travelToWorld('neptune');
    assert.equal(context.selectedId, 'neptune');
    assert.equal(context.travelTo, null); assert.equal(context.focusedId, null);
    assert.equal(context.detailOpen, true);
    context.educationOpen = true; context.navigateEducation({ kind: 'world', id: 'earth', layerIndex: 2 });
    // Reading information must not satisfy a lesson's scene-interaction gate.
    renderEffect(); flush();
    assert.equal(context.interiorMode, false);
    assert.equal(context.educationTarget, null, 'No renderer means no queued scene target; use the explicit written route');
    context.travelToWorld('earth'); // The separate WORLDS information route remains readable and focusable.
    assert.equal(context.detailOpen,true);
    let focused = false;
    const focusNode = findAll(page, node => ts.isJsxOpeningElement(node)
      && node.attributes.properties.some(prop => prop.name?.getText(page) === 'ref' && prop.initializer?.getText(page) === '{informationHeadingRef}'))[0];
    assert.ok(focusNode);
    const focusTarget = new Element(focusNode.tagName.getText(page));
    context.informationHeadingRef = { current: { focus() { focused = true; } } };
    const focusEffect = findAll(page, node => ts.isCallExpression(node) && node.expression.getText(page) === 'useEffect' && node.arguments[0].getText(page).includes('informationHeadingRef.current?.focus'))[0];
    assert.ok(focusEffect);
    expression(focusEffect.arguments[0], page, context)();
    assert.equal(focused, true, 'Move focus out of the now-inert travel rail into readable information');
    context.HTMLElement = Element;
    const keyboard = expression(variable(page, 'handleKey').initializer, page, context);
    context.experienceMode = 'EXPLORE';
    const escape = { key: 'Escape', target: focusTarget, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; } };
    keyboard(escape);
    assert.equal(escape.defaultPrevented, true, 'The foreground Escape handler consumes the browser key');
    assert.equal(context.detailOpen, false, 'Escape dismisses information from its autofocus target');
    keyboard({ key: 'i', target: focusTarget }); assert.equal(context.detailOpen, true, 'I works from the same focused element');
    context.detailOpen = false;
    keyboard({ key: 'i', target: null }); assert.equal(context.detailOpen, true, 'I reopens fallback information');
    keyboard({ key: 'x', target: null }); assert.equal(context.interiorMode, false, 'X cannot open a missing 3D interior');
    failure.cleanup();
  });
});
await test('Failure notification respects Home and cancellation; ordinary travel still requires arrival', () => {
  const { context } = pageController();
  context.travelToWorld('earth');
  assert.notEqual(context.travelTo, null); assert.equal(context.detailOpen, false); assert.equal(dockVisible(context), false);
  context.handleArrival('earth');
  assert.equal(context.travelTo, null); assert.equal(dockVisible(context), true);
  context.returnToSystem();
  const failure = failRenderer(context); failure.cleanup(); failure.flush();
  assert.equal(context.sceneUnavailable, false, 'Cancelled initialization must not notify the parent');
  const nextFailure = failRenderer(context); nextFailure.flush();
  assert.equal(context.sceneUnavailable, true);
  assert.equal(context.detailOpen, false, 'Home must not open the last selected world');
  assert.equal(dockVisible(context), false);
  nextFailure.cleanup();
});

await test('No renderer: Education, Catalog and stellar actions cannot queue an impossible journey', async t => {
  const entries = [
    ['Education star', c => c.navigateEducation({kind:'stellar',id:'proxima-centauri'})],
    ['Education planet', c => c.navigateEducation({kind:'exoplanet',id:'proxima-centauri-b'})],
    ['Catalog Sirius', c => c.handleCatalogTravel(catalogObjects.find(o=>o.id==='sirius-a'))],
    ['Catalog planet', c => c.handleCatalogTravel(catalogObjects.find(o=>o.id==='proxima-centauri-b'))],
    ['Science system', c => c.travelToStellarObject('proxima-centauri')],
    ['Selected star', c => {c.selectedStellarId='sirius-a';c.beginStellarTravel();}],
  ];
  for(const [name,invoke] of entries)for(const pending of [false,true])await t.test(name+(pending?' failure during travel':' failure before travel'),()=>{
    const {context,renderEffect,flush}=pageController();
    if(pending){invoke(context);assert.equal(context.stellarTravel.status,'traveling');}
    const failure=failRenderer(context);failure.flush();
    if(!pending)invoke(context);
    renderEffect();flush();
    assert.equal(context.stellarTravel,null,'There must be no frozen progress overlay');
    assert.equal(context.stellarTravelRequest.targetId,null);
    assert.equal(context.arrivalSelectionRef.current,null);
    assert.equal(context.educationTarget,null);
    assert.equal(context.arrivedStellarId,null,'Fallback is not a visual arrival');
    context.selectedExoplanetId='proxima-centauri-b';context.approachExoplanet();
    context.selectedSystemObjectId='sirius-b';context.approachSystemObject();
    assert.equal(context.exoplanetFocusRequest.targetId,null);
    assert.equal(context.systemObjectFocusRequest.targetId,null);
    context.handleStellarTravelProgress('sirius-a',1,0);
    context.handleStellarArrival('sirius-a', true);context.handleExoplanetArrival('proxima-centauri-b');
    context.handleSystemObjectArrival('sirius-b');context.handleArrival('earth');
    assert.equal(context.arrivedStellarId,null);assert.equal(context.focusedExoplanetId,null);
    assert.equal(context.focusedSystemObjectId,null);assert.equal(context.focusedId,null);
    assert.equal(context.stellarTravel,null,'Late callbacks cannot invent completion');
    context.navigateEducation({kind:'home'});assert.equal(context.educationTarget,null);
    assert.equal(context.selectedExoplanetId,null);assert.equal(context.selectedStellarId,null);
    context.travelToWorld('saturn');assert.equal(context.detailOpen,true);assert.equal(context.travelTo,null);
    assert.equal(context.selectedId,'saturn','Quick Travel still opens real world information');
    failure.cleanup();
  });
});

await test('Authored stellar retarget and cancellation ignore obsolete arrivals', () => {
  const { context } = pageController();
  context.spatialScale = 'LOCAL_STELLAR';
  context.travelToStellarObject('alpha-centauri-a');
  context.activateSceneStar('alpha-centauri-a');
  assert.equal(context.stellarTravelRequest.sequence, 1, 'Same target is not restarted');
  context.activateSceneStar('barnards-star');
  assert.equal(context.stellarTravelRequest.sequence, 2);
  assert.equal(context.stellarTravel.targetId, 'barnards-star');
  assert.equal(context.handleStellarArrival('alpha-centauri-a', true), false);
  assert.equal(context.arrivedStellarId, null, 'Old arrival must not own the new route');
  assert.equal(context.arrivalSelectionRef.current.id, 'barnards-star');
  context.returnToSystem();
  assert.equal(context.handleStellarArrival('barnards-star', true), false);
  assert.equal(context.arrivedStellarId, null, 'Canceled journey must not publish arrival');
});

await test('One catalog action requests the exact body, only after its host arrives', () => {
  const { context: c } = pageController();
  const row = (kind, id, travelAnchorId) => ({ id, travelAnchorId, arrivalSelection: {kind, id} });
  const b = row('SYSTEM_OBJECT', '70-ophiuchi-b', '70-ophiuchi-a');
  c.arrivedStellarId = b.travelAnchorId;
  c.handleCatalogTravel(b);
  assert.equal(c.systemObjectFocusRequest.targetId, b.id, 'Same-host B must move the camera, not only select its card');
  const sirius = row('SYSTEM_OBJECT', 'sirius-b', 'sirius-a');
  c.handleCatalogTravel(sirius);
  const first = c.stellarTravelRequest;
  assert.equal(first.ownsFlight(),true);
  assert.notEqual(c.systemObjectFocusRequest.targetId,sirius.id,'No member flight against the previous host');
  c.handleCatalogTravel(sirius);
  assert.equal(c.stellarTravelRequest,first,'Repeated CTA must not restart an in-flight host journey');
  const planet = row('EXOPLANET','proxima-centauri-b','proxima-centauri');
  c.handleCatalogTravel(planet);
  c.handleCatalogTravel(sirius);
  assert.equal(first.ownsFlight(),false,'Old frame is invalid immediately, before React delivers the new effect');
  assert.equal(c.handleStellarArrival(sirius.travelAnchorId,true,first.ticket),false,'Obsolete A→other→A arrival cannot consume the newest body request');
  assert.equal(c.handleStellarArrival(sirius.travelAnchorId,true,c.stellarTravelRequest.ticket),true);
  assert.equal(c.systemObjectFocusRequest.targetId,sirius.id,'Cross-host B owns the local approach');
  c.handleCatalogTravel(planet);
  assert.equal(c.handleStellarArrival(planet.travelAnchorId,true,c.stellarTravelRequest.ticket),true);
  assert.equal(c.exoplanetFocusRequest.targetId,planet.id,'Catalog exoplanet resolves its own body');
  c.handleCatalogTravel(row('STELLAR',planet.travelAnchorId,planet.travelAnchorId));
  assert.equal(c.systemObjectFocusRequest.targetId,null,'An explicit primary from a child returns the host overview');
  c.handleCatalogTravel(sirius);
  const canceled = c.stellarTravelRequest;
  c.returnToSystem();
  assert.equal(c.handleStellarArrival(sirius.travelAnchorId,true,canceled.ticket),false,'Home cancels a queued member flight');
});

await test('Repeat approach to an in-flight or settled child keeps its camera, in both domains', () => {
  for (const [req, id, domain, focus, arrive] of [
    ['systemObjectFocusRequest','sirius-b','system-object','focusedSystemObjectId','onSystemObjectArriveRef'],
    ['exoplanetFocusRequest','proxima-centauri-b','exoplanet','focusedExoplanetId','onExoplanetArriveRef'],
  ]) {
    const effect = sceneEffects.find(n => n.arguments[1]?.getText(scene) === '['+req+']');
    const original = { startAt: 17, targetId: id, targetDomain: domain };
    let confirmations = 0;
    const runtime = { controls: {}, transition: original, [focus]: null };
    const ctx = vm.createContext({ runtimeRef: {current: runtime}, [req]: {targetId: id, sequence: 9},
      [arrive]: {current: value => {assert.equal(value,id); confirmations++;}} });
    expression(effect.arguments[0],scene,ctx)();
    assert.equal(runtime.transition,original,'The original start time, direction and endpoint stay owned by the first request');
    assert.equal(confirmations,0,'Not arrived early');
    runtime.transition=null; runtime[focus]=id;
    expression(effect.arguments[0],scene,ctx)();
    assert.equal(runtime.transition,null,'Clicking the already settled body does not animate again');
    assert.equal(confirmations,1,'Restore the settled dock if its card was reselected');
  }
});

await test('A superseded flight cannot write the pose between an input event and the next scene effect', () => {
  const frameParts = render.body.statements.filter(n => ts.isIfStatement(n) &&
    (n.expression.getText(scene) === 'runtime?.stellarTravel' || n.expression.getText(scene).includes('stellarTravel?.ownsFlight')));
  const request = {ownsFlight:()=>false,targetId:'sirius-a',startAt:0,duration:10,
    fromPosition:new THREE.Vector3(),toPosition:new THREE.Vector3(10,0,0)};
  const runtime = { stellarTravel:request, controls:{enabled:false} };
  const camera = { position:{lerpVectors(){assert.fail('Obsolete flight tried to move the camera')}} };
  const ctx = vm.createContext({ runtime,controls:runtime.controls,camera,now:10,easeInOutCubic:t=>t,
    clearedHoverTravelStart:0,hoveredStellarRef:{current:null},setHovered(){},THREE });
  for(const framePart of frameParts) vm.runInContext(compile(framePart.getText(scene)),ctx);
  assert.equal(runtime.stellarTravel,null);
  assert.equal(runtime.controls.enabled,true);
  const effect = sceneEffects.find(n=>n.arguments[1]?.getText(scene)==='[stellarTravelRequest]');
  const stale = vm.createContext({runtimeRef:{current:{stellarGroups:{get(){assert.fail('Superseded effect tried to acquire the camera')}}}},stellarTravelRequest:request});
  expression(effect.arguments[0],scene,stale)();
});

await test('Stellar departure clears local focus through travel and arrival', () => {
  const target = localStellarObjects.find(object => object.id === 'barnards-star');
  const startTravel = sceneEffects.find(node => node.arguments[1]?.getText(scene) === '[stellarTravelRequest]');
  const travelFrame = render.body.statements.find(node => ts.isIfStatement(node) && node.expression.getText(scene) === 'runtime?.stellarTravel');
  const scale = render.body.statements.filter(ts.isVariableStatement)
    .flatMap(node => [...node.declarationList.declarations])
    .find(node => node.name.getText(scene) === 'scale');
  assert.ok(startTravel); assert.ok(travelFrame); assert.ok(scale);
  for (const prior of ['exoplanet', 'system-object']) {
    const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 0, 100);
    let motionClears = 0;
    const controls = { target: new THREE.Vector3(), enabled: true,
      clearMotion() { motionClears++; } };
    const group = new THREE.Group(); group.position.set(500, 0, 0);
    const runtime = { camera, controls, stellarGroups: new Map([[target.id, group]]),
      focusedId: null, focusedExoplanetId: prior === 'exoplanet' ? 'proxima-centauri-b' : null,
      focusedSystemObjectId: prior === 'system-object' ? 'sirius-b' : null,
      transition: { targetId: 'old-target', targetDomain: prior }, stellarTravel: null,
      renderOriginOffset: new THREE.Vector3(), cosmicRoot: new THREE.Group() };
    const context = vm.createContext({ THREE, camera, controls, runtime, runtimeRef: { current: runtime },
      stellarTravelRequest: { targetId: target.id, distanceLightYears: 4 }, localStellarObjects, distanceLightYears,
      resolvedArrivalOffset, epochRef: {current:2026.81}, getDestinationSystemByAnchor, shouldRebaseRenderOrigin, easeInOutCubic: value => value,
      arrivedStellarRef: { current: null }, pauseAnimationsRef: { current: false }, activeFocus: null, distance: 100,
      window: { matchMedia: () => ({ matches: false }) }, performance: { now: () => 0 },
      clearedHoverTravelStart: expression(variable(scene, 'clearedHoverTravelStart').initializer, scene, vm.createContext({})),
      hoveredStellarRef: { current: 'sirius-a' }, hoverClears: 0,
      setHovered(value) { assert.equal(value, null); context.hoverClears++; },
      onStellarTravelProgressRef: { current() {} },
      onStellarArriveRef: { current: (id, authored) => {
        assert.equal(id, target.id);
        assert.equal(authored, true, 'Scripted arrival is distinguished from local drift');
        return true;
      } },
    });
    expression(startTravel.arguments[0], scene, context)();
    assert.equal(motionClears, 1, 'Departure clears stale camera motion');
    assert.equal(runtime.transition, null, 'Departure cancels an old approach');
    assert.equal(expression(scale.initializer, scene, context), 'LOCAL_STELLAR');
    context.now = runtime.stellarTravel.duration / 2;
    vm.runInContext(compile(travelFrame.getText(scene)), context);
    assert.notEqual(runtime.stellarTravel, null);
    assert.equal(context.hoveredStellarRef.current, null);
    assert.equal(context.hoverClears, 1, 'First frame clears departure hover even at timestamp zero');
    vm.runInContext(compile(travelFrame.getText(scene)), context);
    assert.equal(context.hoverClears, 1, 'Repeated frames do not repeatedly clear hover');
    context.now = runtime.stellarTravel.duration;
    vm.runInContext(compile(travelFrame.getText(scene)), context);
    assert.equal(runtime.stellarTravel, null);
    assert.equal(context.arrivedStellarRef.current, target.id);
    console.log('Stellar arrival state:', { prior, focusedExoplanetId: runtime.focusedExoplanetId, focusedSystemObjectId: runtime.focusedSystemObjectId, scale: expression(scale.initializer, scene, context) });
    assert.equal(runtime.focusedExoplanetId, null, 'Departure releases an inspected planet');
    assert.equal(runtime.focusedSystemObjectId, null, 'Departure releases a local system body');
    assert.equal(expression(scale.initializer, scene, context), 'STELLAR_SYSTEM', 'Arrival cannot retain the old planetary scale');
  }
});
await test('Window blur releases every movement key and Shift even when keyup is lost', () => {
  for (const key of ['w', 'a', 's', 'd', 'q', 'e']) {
    const { context, frame, events, cleanup } = sceneController();
    const dispatch = (type, key) => { const event = new Event(type); Object.defineProperty(event, 'key', { value: key }); Object.defineProperty(event,'target',{value:context.renderer.domElement}); events.dispatchEvent(event); };
    dispatch('keydown', key); dispatch('keydown', 'Shift'); frame();
    assert.ok(context.camera.position.distanceTo(new THREE.Vector3(0, 0, 100)) > 0);
    events.dispatchEvent(new Event('blur')); // No keyup: released in another window.
    const position = context.camera.position.clone(), target = context.controls.target.clone();
    frame(); events.dispatchEvent(new Event('focus')); frame();
    console.log('Blur state:', { key, heldKeys: ['w','a','s','d','q','e','shift'].filter(key => context.pressed.has(key)), driftAfterBlur: context.camera.position.distanceTo(position) });
    assert.equal(context.pressed.size, 0, 'Blur clears the lost key and acceleration modifier');
    assert.equal(context.camera.position.distanceTo(position), 0, 'No background/resumed drift');
    assert.equal(context.controls.target.distanceTo(target), 0);
    dispatch('keydown', key); frame();
    assert.ok(context.camera.position.distanceTo(position) > 0, 'Fresh input after focus still moves');
    dispatch('keyup', key); assert.equal(context.pressed.size, 0);
    cleanup(); dispatch('keydown', key);
    assert.equal(context.pressed.size, 0, 'Unmount removes input listeners');
  }
});

await test('Galactic ownership suppresses keys in the preserved stellar renderer', () => {
 for (const loading of [false,true]) { const {context,down,cleanup}=sceneController();context.galaxy={};context.galaxyLoading=loading;down({key:'w',target:context.renderer.domElement,defaultPrevented:false});assert.equal(context.pressed.size,0);assert.equal(context.camera.position.z,100);cleanup(); }
});
await test('Galaxy preparation keeps the still-visible local camera controllable', () => {
 const {context,down,frame,cleanup}=sceneController();
 context.galaxy=null;context.galaxyLoading=true;
 down({key:'w',target:context.renderer.domElement,defaultPrevented:false});frame();
 assert.equal(context.pressed.size,1);
 assert.ok(context.camera.position.z<100,'Local movement continues until the prepared domain takes ownership');
 cleanup();
});

await test('Released solar close-pivot drift continues without enabling approached exoplanet drift', () => {
  for (const destination of [null, 'proxima-centauri']) {
    const {context, down, frame, cleanup} = sceneController();
    context.runtime.cosmicScale = 'PLANETARY';
    context.runtime.focusedExoplanetId = destination ? 'proxima-b' : null;
    context.runtime.focusedSystemObjectId = null;
    context.arrivedStellarRef.current = destination;
    down({key:'s',target:context.renderer.domElement,defaultPrevented:false});
    frame();
    assert.equal(context.camera.position.z > 100, destination === null);
    cleanup();
  }
});

await test('Pointer motion cannot repopulate hover during stellar travel', () => {
  let hits = 0;
  const context = vm.createContext({
    galaxy: null, galaxyLoading: false,
    runtimeRef: { current: { stellarTravel: { startAt: 1 } } },
    hoveredStellarRef: { current: 'old-star' }, hovered: { kind: 'stellar' },
    renderer: { domElement: { style: {} } }, controls: { enabled: true },
    worlds, localStellarObjects, getExoplanet, getStellarObject,
    hitAt() { hits++; return null; },
    setHovered(value) { context.hovered = typeof value === 'function' ? value(context.hovered) : value; },
  });
  const pointerMove = expression(variable(scene, 'onPointerMove').initializer, scene, context);
  pointerMove({}); pointerMove({});
  assert.equal(hits, 0, 'Travel suppresses raycasts against changing/departed frames');
  assert.equal(context.hovered, null);
  assert.equal(context.hoveredStellarRef.current, null);
  assert.equal(context.renderer.domElement.style.cursor, 'wait');
  context.runtimeRef.current.stellarTravel = null;
  pointerMove({});
  assert.equal(hits, 1, 'Hover picking resumes after travel');
  assert.equal(context.renderer.domElement.style.cursor, 'grab');
});
