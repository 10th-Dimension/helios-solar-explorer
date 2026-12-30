import assert from 'node:assert/strict';
import { unmodifiedNavigationTap } from '../app/atlasNavigationIntent.ts';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import { exoplanets } from '../app/exoplanets.ts';
import {
  stellarObjects,
  localStellarObjects,
  getStellarObject,
  getStellarSystem,
  separationLightYears,
} from '../app/stellar.ts';
import { worlds } from '../app/worlds.ts';
import { galaxyHome } from '../app/galaxies.ts';

const source = readFileSync(
  new URL('../app/page.tsx', import.meta.url),
  'utf8',
);
const file = ts.createSourceFile(
  'page.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
function find(node, predicate, out = []) {
  if (predicate(node)) out.push(node);
  ts.forEachChild(node, (c) => {
    find(c, predicate, out);
  });
  return out;
}
function compile(text) {
  return ts.transpileModule(text, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
}
const context = vm.createContext({
  galaxyHome,
  educationOpen: false,
  educationNavigationRef: { current: null },
  educationNavigationRevision: { current: 0 },
  sceneUnavailable: false,
  localCameraMode: { mode: 'orbit', available: true },
  minimalUi: false,
  experienceMode: 'EXPLORE',
  exports: {},
  require: (name) => {
    assert.equal(name, 'react/jsx-runtime');
    return jsx;
  },
  ConfidenceMark: () => null,
  SourceInspector: () => null,
});
function expression(node) {
  assert.ok(node);
  return vm.runInContext(`{${compile(`(${node.getText(file)})`)}}`, context);
}
const informationState = find(
  file,
  (n) =>
    ts.isVariableDeclaration(n) &&
    ts.isArrayBindingPattern(n.name) &&
    n.name.elements[0]?.name?.getText(file) === 'scienceControlsOpen',
)[0];
assert.equal(
  expression(informationState.initializer.arguments[0]),
  false,
  'Destination information starts collapsed so the scene remains primary',
);
for (const name of find(
  file,
  (n) => ts.isIdentifier(n) && /^set[A-Z]/.test(n.text),
).map((n) => n.text)) {
  const key = name[3].toLowerCase() + name.slice(4);
  context[name] = (value) => {
    context[key] = typeof value === 'function' ? value(context[key]) : value;
  };
}
Object.defineProperty(context, 'destinationInfoOpen', {
  get: () => context.scienceControlsOpen,
  set: (value) => {
    context.scienceControlsOpen = value;
  },
});
const disclosureTrigger = {
  isConnected: true,
  blockedAncestor: false,
  ariaDisabled: false,
  hasClientRect: true,
  visibility: 'visible',
  closest() { return this.blockedAncestor ? {} : null; },
  getAttribute(name) {
    assert.equal(name, 'aria-disabled');
    return this.ariaDisabled ? 'true' : null;
  },
  getClientRects() { return this.hasClientRect ? [{}] : []; },
  focus(options) {
    context.focusRestored = true;
    context.focusPreventsScroll = options?.preventScroll ?? false;
    context.selectionWhenFocusRestored = [
      context.selectedExoplanetId,
      context.selectedSystemObjectId,
    ];
  },
};
context.destinationInfoToggleRef = { current: disclosureTrigger };
const worldInfoTrigger = {
  isConnected: true,
  disabled: false,
  visibility: 'visible',
  closest() { return null; },
  getClientRects() { return [{}]; },
  focus(options) {
    context.worldFocusRestored = true;
    context.worldFocusPreventsScroll = options?.preventScroll ?? false;
    context.drawerOpenAtFocus = context.detailOpen;
  },
};
context.window = {
  getComputedStyle(element) {
    assert.ok(element === disclosureTrigger || element === worldInfoTrigger);
    return { visibility: element.visibility };
  },
};
context.worldInfoButtonRef = { current: worldInfoTrigger };
for (const name of [
  'closeDestinationInformation',
  'closeWorldInformation',
  'returnToDestinationSystem',
  'returnToDestinationSystemFromControl',
  'returnToOrdinaryHome',
  'handleDestinationKeyDown',
  'selectExoplanet',
  'selectSystemObject',
  'applyArrivalSelection',
  'approachExoplanet',
  'approachSystemObject',
  'handleExoplanetArrival',
  'handleSystemObjectArrival',
]) {
  const variable = find(
    file,
    (n) => ts.isVariableDeclaration(n) && n.name.getText(file) === name,
  )[0];
  context[name] = expression(variable.initializer.arguments[0]);
}
const sections = find(
  file,
  (n) =>
    ts.isJsxElement(n) && n.openingElement.tagName.getText(file) === 'section',
);
function section(className) {
  return sections.find((n) =>
    n.openingElement.attributes.properties.some(
      (p) =>
        p.name?.getText(file) === 'className' &&
        p.initializer?.text?.includes(className),
    ),
  );
}
function nodes(n, predicate, out = []) {
  if (!n || typeof n !== 'object') return out;
  if (Array.isArray(n)) {
    for (const c of n) nodes(c, predicate, out);
    return out;
  }
  if (predicate(n)) out.push(n);
  nodes(n.props?.children, predicate, out);
  return out;
}
function text(n) {
  return n == null || typeof n === 'boolean'
    ? ''
    : Array.isArray(n)
      ? n.map(text).join('')
      : typeof n === 'object'
        ? text(n.props?.children)
        : String(n);
}
const render = (type) => expression(section(type));
const button = (tree, label) =>
  nodes(tree, (n) => n.type === 'button' && text(n) === label)[0];
const info = (tree) =>
  nodes(tree, (n) => n.props?.className === 'destination-information')[0];
const sharedDisclosure = find(
  file,
  (n) =>
    ts.isJsxElement(n) &&
    n.openingElement.attributes.properties.some(
      (p) =>
        p.name?.getText(file) === 'className' &&
        p.initializer?.text?.includes('scene-science-controls'),
    ),
)[0];
assert.ok(
  sharedDisclosure,
  'All destination facts belong to the same persistent disclosure',
);
const toggleAttribute =
  sharedDisclosure.openingElement.attributes.properties.find(
    (p) => p.name?.getText(file) === 'onToggle',
  );
const informationToggle = (_tree, _name, expanded) => ({
  props: {
    onClick() {
      if (expanded) context.closeDestinationInformation();
      else
        expression(toggleAttribute.initializer.expression)({
          currentTarget: { open: true },
        });
    },
  },
});
let cases = 0;
for (const [type, objects] of [
  ['exoplanet-object-dock', exoplanets],
  ['system-member-dock', stellarObjects.filter((o) => o.id !== 'sol')],
])
  for (const object of objects) {
    const planet = type === 'exoplanet-object-dock';
    const anchor = planet
      ? object.hostStarId
      : (getStellarSystem(object.systemId)?.primaryId ?? object.id);
    Object.assign(context, {
      selectedExoplanet: planet ? object : null,
      selectedSystemObject: planet ? null : object,
      selectedExoplanetId: planet ? object.id : null,
      selectedSystemObjectId: planet ? null : object.id,
      focusedExoplanetId: planet ? object.id : null,
      focusedSystemObjectId: planet ? null : object.id,
      arrivedStellarId: anchor,
      destinationSystem: { name: 'Test system' },
      selectedDestinationOrbit: null,
      destinationInfoOpen: false,
      exoplanetFocusRequest: {
        targetId: planet ? object.id : null,
        sequence: 5,
      },
      systemObjectFocusRequest: {
        targetId: planet ? null : object.id,
        sequence: 7,
      },
      focusRestored: false,
      returnToSystem() {
        context.homeCalled = true;
      },
      homeCalled: false,
    });
    assert.equal(info(render(type)), undefined);
    informationToggle(render(type), object.name, false).props.onClick();
    const fullInformation = text(info(render(type)));
    assert.ok(
      fullInformation.length > 0,
      'Collapsed information remains available',
    );
    const preserved = () =>
      JSON.stringify({
        selectedExoplanetId: context.selectedExoplanetId,
        selectedSystemObjectId: context.selectedSystemObjectId,
        focusedExoplanetId: context.focusedExoplanetId,
        focusedSystemObjectId: context.focusedSystemObjectId,
        arrivedStellarId: context.arrivedStellarId,
        exoplanetFocusRequest: context.exoplanetFocusRequest,
        systemObjectFocusRequest: context.systemObjectFocusRequest,
      });
    for (let cycle = 0; cycle < 3; cycle++) {
      let tree = render(type);
      assert.ok(info(tree));
      const before = preserved();
      const close = informationToggle(tree, object.name, true);
      context.focusRestored = false;
      close.props.onClick();
      tree = render(type);
      assert.equal(info(tree), undefined);
      assert.equal(
        preserved(),
        before,
        'Closing info must not change selection, focus, host or camera request',
      );
      assert.equal(context.focusRestored, true);
      const open = informationToggle(tree, object.name, false);
      open.props.onClick();
      assert.ok(info(render(type)));
      assert.equal(text(info(render(type))), fullInformation);
      assert.equal(
        preserved(),
        before,
        'Reopening information must not move the camera',
      );
    }
    // Escape inside expanded evidence closes info first, then a second Escape
    // deliberately returns to the host system (distinct from closing info).
    let stopped = false,
      prevented = false;
    const before = preserved();
    context.focusRestored = false;
    context.handleDestinationKeyDown({
      key: 'Escape',
      stopPropagation() {
        stopped = true;
      },
      preventDefault() {
        prevented = true;
      },
    });
    assert.ok(stopped && prevented);
    assert.equal(context.destinationInfoOpen, false);
    assert.equal(preserved(), before);
    assert.equal(
      context.focusRestored,
      true,
      'Escape returns focus to Science',
    );
    context.focusRestored = false;
    context.handleDestinationKeyDown({
      key: 'Escape',
      stopPropagation() {},
      preventDefault() {},
    });
    assert.equal(context.focusRestored, false, 'Generic Escape return must not run explicit dock focus restoration');
    assert.equal(context.selectedExoplanetId, null);
    assert.equal(context.selectedSystemObjectId, null);
    assert.equal(context.arrivedStellarId, anchor);
    assert.equal(context.exoplanetFocusRequest.targetId, null);
    assert.equal(context.systemObjectFocusRequest.targetId, null);
    context.destinationInfoOpen = true;
    (planet ? context.selectExoplanet : context.selectSystemObject)(object.id);
    assert.equal(
      context.destinationInfoOpen,
      true,
      'Selecting an object preserves the shared disclosure preference',
    );
    assert.equal(
      planet ? context.selectedExoplanetId : context.selectedSystemObjectId,
      object.id,
    );
    assert.ok(info(render(type)));
    context.destinationInfoOpen = true;
    context.applyArrivalSelection({
      kind: planet ? 'EXOPLANET' : 'SYSTEM_OBJECT',
      id: object.id,
    });
    assert.equal(
      context.destinationInfoOpen,
      true,
      'A newly arrived object preserves the shared disclosure preference',
    );
    assert.ok(info(render(type)));
    context.destinationInfoOpen = false;
    button(render(type), 'APPROACH').props.onClick();
    assert.equal(
      (planet
        ? context.exoplanetFocusRequest
        : context.systemObjectFocusRequest
      ).targetId,
      object.id,
    );
    (planet
      ? context.handleExoplanetArrival
      : context.handleSystemObjectArrival)(object.id);
    assert.equal(
      context.destinationInfoOpen,
      false,
      'Approach arrival does not force Science open',
    );
    assert.equal(
      button(render(type), 'APPROACH'),
      undefined,
      'An arrived object must not offer another approach',
    );
    const backToSystem = button(render(type), 'BACK TO SYSTEM');
    assert.equal(backToSystem.props.onClick, context.returnToDestinationSystemFromControl,
      'The explicit Back to System button invokes the distinct production callback');
    assert.notEqual(backToSystem.props.onClick, context.returnToDestinationSystem);
    context.focusRestored = false;
    context.focusPreventsScroll = false;
    backToSystem.props.onClick();
    assert.equal(context.exoplanetFocusRequest.clearSelectionOnly, true, 'The planet reset cannot schedule a second camera flight');
    assert.equal(context.systemObjectFocusRequest.targetId, null, 'One host route owns Back to System');
    assert.equal(context.focusRestored, true, 'Explicit dock return restores focus');
    assert.equal(context.focusPreventsScroll, true, 'Restored disclosure focus must not scroll');
    assert.deepEqual(context.selectionWhenFocusRestored, [null, null],
      'Focus moves only after the return has cleared both dock selections');
    assert.equal(context.selectedExoplanetId, null);
    assert.equal(context.selectedSystemObjectId, null);
    assert.equal(context.arrivedStellarId, anchor);
    context.applyArrivalSelection({
      kind: planet ? 'EXOPLANET' : 'SYSTEM_OBJECT',
      id: object.id,
    });
    button(render(type), 'HOME').props.onClick();
    assert.equal(context.homeCalled, true);
    cases++;
  }
for (const [property, unavailable] of [
  ['isConnected', false],
  ['blockedAncestor', true],
  ['ariaDisabled', true],
  ['hasClientRect', false],
  ['visibility', 'hidden'],
]) {
  const saved = disclosureTrigger[property];
  disclosureTrigger[property] = unavailable;
  context.selectedExoplanetId = 'test-selection';
  context.selectedSystemObjectId = 'test-selection';
  context.focusRestored = false;
  context.returnToDestinationSystemFromControl();
  assert.equal(context.selectedExoplanetId, null, property + ': still returns to host');
  assert.equal(context.selectedSystemObjectId, null, property + ': still clears member');
  assert.equal(context.focusRestored, false, property + ': does not focus an unusable trigger');
  disclosureTrigger[property] = saved;
}
const inspectAnchor = find(
  section('anchor-object-dock'),
  (n) =>
    ts.isJsxAttribute(n) &&
    n.name.getText(file) === 'onClick' &&
    n.initializer?.expression
      ?.getText(file)
      .includes('setSelectedSystemObjectId(selectedStellarObject.id)'),
)[0];
assert.ok(
  inspectAnchor,
  'The anchor Inspect action controls destination information',
);
for (const anchor of localStellarObjects.filter((o) => o.id !== 'sol')) {
  Object.assign(context, {
    selectedStellarObject: anchor,
    selectedStellarId: anchor.id,
    destinationInfoOpen: true,
    systemObjectFocusRequest: { targetId: null, sequence: 7 },
  });
  expression(inspectAnchor.initializer.expression)();
  assert.equal(
    context.destinationInfoOpen,
    true,
    'Inspect preserves the shared disclosure preference',
  );
  assert.equal(context.selectedSystemObjectId, anchor.id);
  assert.equal(context.selectedStellarId, null);
  assert.equal(context.systemObjectFocusRequest.targetId, anchor.id);
  assert.equal(context.systemObjectFocusRequest.sequence, 8);
  context.destinationInfoOpen = true;
  context.applyArrivalSelection({ kind: 'STELLAR', id: anchor.id });
  assert.equal(
    context.destinationInfoOpen,
    true,
    'Stellar arrival preserves open information',
  );
  assert.equal(context.selectedStellarId, anchor.id);
}
for (const world of worlds) {
  Object.assign(context, {
    focusedId: world.id,
    selectedId: world.id,
    detailOpen: true,
    interiorMode: true,
  });
  for (const className of ['drawer-back', 'exit-interior']) {
    const element = find(
      file,
      (n) =>
        ts.isJsxElement(n) &&
        n.openingElement.tagName.getText(file) === 'button' &&
        n.openingElement.attributes.properties.some(
          (p) =>
            p.name?.getText(file) === 'className' &&
            p.initializer?.text === className,
        ),
    )[0];
    const onClick = element.openingElement.attributes.properties.find(
      (p) => p.name?.getText(file) === 'onClick',
    );
    const close = expression(onClick.initializer.expression);
    context.worldFocusRestored = false;
    context.worldFocusPreventsScroll = false;
    if (className === 'drawer-back') assert.equal(close, context.closeWorldInformation);
    close();
    assert.equal(context.worldFocusRestored, className === 'drawer-back',
      'Only the explicit INFO drawer Close restores the INFO opener focus');
    if (className === 'drawer-back') {
      assert.equal(context.worldFocusPreventsScroll, true);
      assert.equal(context.drawerOpenAtFocus, false);
    }
    assert.equal(context.focusedId, world.id);
    assert.equal(context.selectedId, world.id);
  }
  assert.equal(context.detailOpen, false);
  assert.equal(context.interiorMode, false);
}
console.log(
  `Approach controls: ${cases} catalog planet/star/member records × 3 close/reopen cycles preserve the current approach; scoped Escape, return-to-system and Home wiring pass. Solar information and interior close preserve all ${worlds.length} worlds. These production-handler tests do not replace rendered browser QA.`,
);
const css = readFileSync(
  new URL('../app/globals.css', import.meta.url),
  'utf8',
);
assert.match(
  css,
  /\.space-stage\s*\{\s*height:100dvh;\s*overflow:clip;/,
  'Non-scrolling scene must not be a hidden scroll container; expanded evidence scrolls only its own panels',
);
Object.assign(context, {
  worlds,
  getStellarObject,
  separationLightYears,
  stellarEpoch: 2026.81,
  sceneUnavailable: false,
  arrivalSelectionRef: { current: null },
  authoredStellarIntent: { current: null },
  focusRequest: { targetId: null, sequence: 0 },
  stellarTravelRequest: { targetId: null, sequence: 0 },
  exoplanetFocusRequest: { targetId: null, sequence: 0 },
  systemObjectFocusRequest: { targetId: null, sequence: 0 },
});
for (const name of [
  'returnToSystem',
  'selectStellarObject',
  'travelToStellarObject',
  'beginStellarTravel',
  'activateSceneStar',
  'leaveDestinationSystem',
  'refocusWorld',
]) {
  const v = find(
    file,
    (n) => ts.isVariableDeclaration(n) && n.name.getText(file) === name,
  )[0];
  context[name] = expression(v.initializer.arguments[0]);
}
const sceneSource = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const sceneFile = ts.createSourceFile(
  'SolarSystemScene.tsx',
  sceneSource,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const labelFactory = find(
  sceneFile,
  (n) =>
    ts.isCallExpression(n) &&
    n.expression.getText(sceneFile) === 'createStellarOverviewLabels',
)[0];
assert.ok(
  labelFactory,
  'Persistent semantic label layer must be wired to the scene',
);
const sceneHandler = (node) =>
  vm.runInContext(`{${compile(`(${node.getText(sceneFile)})`)}}`, context);
const scenePressHandler = (name) => {
  const declaration = find(
    sceneFile,
    (node) =>
      ts.isVariableDeclaration(node) && node.name.getText(sceneFile) === name,
  )[0];
  assert.ok(declaration, name);
  return sceneHandler(declaration.initializer);
};
class LocalStarButton {
  constructor(id) { this.id = id; }
  closest(selector) {
    return selector === '.stellar-label-layer button[data-stellar-id]' ? this : null;
  }
}
Object.assign(context, {
  Element: LocalStarButton,
  unmodifiedNavigationTap,
  systemObjectGroups: new Map(),
  arrivedStellarRef: { current: null },
  onSelectSystemObjectRef: { current(id) { context.selectedSystemObjectId = id; } },
  clickTarget: null,
  clickStellarId: null,
  pointerStart: null,
  controls: { enabled: true },
  runtimeRef: { current: {} },
  renderer: { domElement: {} },
  galaxy: null,
  galaxyLoading: false,
  document: { querySelector: () => null },
  trackPressMovement: scenePressHandler('trackPressMovement'),
  localTapAllowed: scenePressHandler('localTapAllowed'),
  acceptStellarTap: scenePressHandler('acceptStellarTap'),
});
const startLabelPress = scenePressHandler('onPointerDown');
const completeLabelPress = scenePressHandler('completePress');
const labelAction = sceneHandler(labelFactory.arguments[2]);
context.onSelectStellarRef = { current: context.activateSceneStar };
function clickLabel(id, modifiers = {}) {
  const button = new LocalStarButton(id);
  const press = {
    target: button,
    currentTarget: button,
    isPrimary: true,
    button: 0,
    pointerId: 1,
    clientX: 31,
    clientY: 22,
    ...modifiers,
  };
  startLabelPress(press);
  completeLabelPress(press);
  labelAction(id, { ...press, detail: 1 });
}
for (const target of localStellarObjects.filter((o) => o.id !== 'sol')) {
  Object.assign(context, {
    label: target,
    selectedStellarObject: target,
    arrivedStellarId: null,
    selectedExoplanetId: 'old-planet',
    selectedSystemObjectId: 'old-member',
    spatialScale: 'LOCAL_STELLAR',
    stellarTravel: null,
  });
  clickLabel(target.id);
  assert.equal(context.selectedStellarId, target.id);
  assert.equal(context.selectedExoplanetId, null);
  assert.equal(context.selectedSystemObjectId, null);
  assert.equal(context.stellarTravelRequest.targetId, target.id,
    'A primary name click starts the same travel directly from the neighborhood');
  assert.ok(context.stellarTravel.totalLightYears > 0);
  assert.equal(context.stellarTravel.status, 'traveling');
  context.returnToSystem();
  context.selectStellarObject(target.id);
  context.beginStellarTravel();
  assert.equal(context.stellarTravelRequest.targetId, target.id,
    'The explicit travel control is still available');
  context.arrivedStellarId = target.id;
  context.spatialScale = 'STELLAR_SYSTEM';
  context.stellarTravel = null;
  context.arrivedStellarRef.current = target.id;
  context.systemObjectGroups.set(target.id, {userData:{destinationAnchorId:target.id}});
  const requestBeforeSelection = context.stellarTravelRequest;
  clickLabel(target.id);
  assert.equal(context.selectedStellarId, target.id);
  assert.equal(context.stellarTravelRequest, requestBeforeSelection,
    'Inside a destination system the label still selects without travel');
  assert.equal(context.selectedSystemObjectId, target.id,
    'An arrived host label selects the physical star');
  context.arrivedStellarRef.current = null;
  context.neighborhoodRequest = 0;
  context.leaveDestinationSystem();
  assert.equal(context.neighborhoodRequest, 1);
  assert.equal(
    context.arrivedStellarId,
    target.id,
    'Resolved scene stays available until the animated neighborhood handoff completes',
  );
  context.returnToSystem();
  assert.equal(context.selectedStellarId, null);
  assert.equal(context.stellarTravelRequest.targetId, null);
  assert.equal(context.exoplanetFocusRequest.targetId, null);
}

for(const modifier of ['ctrlKey','metaKey','altKey','shiftKey']) {
  context.returnToSystem();
  Object.assign(context,{spatialScale:'LOCAL_STELLAR',arrivedStellarId:null,selectedStellarObject:getStellarObject('alpha-centauri-a'),stellarTravel:null});
  const before=context.stellarTravelRequest;
  clickLabel('alpha-centauri-a',{[modifier]:true});
  assert.equal(context.stellarTravelRequest,before,'Modified native label tap must not travel: '+modifier);
}
context.arrivedStellarRef.current = '70-ophiuchi-a';
context.systemObjectGroups.set('70-ophiuchi-b', {userData:{destinationAnchorId:'70-ophiuchi-a'}});
clickLabel('70-ophiuchi-b');
assert.equal(context.selectedSystemObjectId, '70-ophiuchi-b', 'Companion label selects the actual B member');
context.arrivedStellarRef.current = null;
context.spatialScale = 'LOCAL_STELLAR';
context.stellarTravel = null;
clickLabel('alpha-centauri-a');
context.controls.enabled = false;
context.runtimeRef.current.stellarTravel = { targetId: 'alpha-centauri-a' };
const activeSequence = context.stellarTravelRequest.sequence;
clickLabel('alpha-centauri-a');
assert.equal(context.stellarTravelRequest.sequence, activeSequence,
  'The same focused star is not restarted while traveling');
clickLabel('barnards-star');
assert.equal(context.stellarTravelRequest.targetId, 'barnards-star',
  'A genuine scene label can retarget an active local stellar flight');
context.returnToSystem();
context.controls.enabled = true;
context.runtimeRef.current.stellarTravel = null;

const worldSection = sections.find((n) =>
  n.openingElement.attributes.properties.some(
    (p) =>
      p.name?.getText(file) === 'className' &&
      typeof p.initializer?.text === 'string' &&
      p.initializer.text.split(/\s+/).includes('object-dock'),
  ),
);
for (const world of worlds) {
  Object.assign(context, {
    world,
    selectedId: world.id,
    focusedId: world.id,
    following: true,
    interiorMode: false,
    detailOpen: false,
    dataOpen: false,
    canReadWorld: true,
  });
  let t = expression(worldSection);
  const infoButton = nodes(
    t,
    (n) => n.type === 'button' && text(n).startsWith('INFO'),
  )[0];
  assert.equal(infoButton.props.ref, context.worldInfoButtonRef, 'The INFO control owns the world drawer opener ref');
  infoButton.props.onClick();
  assert.equal(context.detailOpen, true);
  assert.equal(context.interiorMode, false);
  nodes(
    t,
    (n) => n.type === 'button' && text(n).startsWith('INTERIOR'),
  )[0].props.onClick();
  assert.equal(context.detailOpen, false);
  assert.equal(context.interiorMode, true);
  assert.equal(context.activeLayer, world.layers.length - 1);
  button(t, 'RELEASE').props.onClick();
  assert.equal(context.following, false);
  t = expression(worldSection);
  button(t, 'REFOCUS').props.onClick();
  assert.equal(context.following, true);
  assert.equal(context.focusRequest.targetId, world.id);
  // Locate the real shared action by its label, not its JSX storage form.
  const explorerSections = find(file, (n) =>
    ts.isJsxElement(n) && n.openingElement.tagName.getText(file) === 'section' &&
    n.openingElement.attributes.properties.some((p) =>
      p.name?.getText(file) === 'className' &&
      p.initializer?.text === 'scene-common-controls'));
  assert.equal(explorerSections.length, 1, 'One shared Explorer tools section');
  const scienceActions = find(explorerSections[0], (n) =>
    ts.isJsxElement(n) && n.openingElement.tagName.getText(file) === 'button' &&
    n.children.some((child) => ts.isJsxText(child) ? child.text.trim() === 'SCIENCE' :
      ts.isJsxExpression(child) && child.expression &&
      find(child.expression, (node) => ts.isStringLiteral(node) && node.text === 'SCIENCE').length > 0));
  assert.equal(scienceActions.length, 1, 'One shared scientific library action');
  const priorGalaxy = context.galaxyState;
  try {
    for (const [active, label] of [[false, 'SCIENCE'], [true, 'Science library']]) {
      context.galaxyState = { ...priorGalaxy, active };
      context.dataOpen = false;
      const action = expression(scienceActions[0]);
      assert.equal(text(action).trim(), label);
      action.props.onClick();
      assert.equal(context.dataOpen, true, label + ' opens the shared scientific library in one click');
    }
  } finally {
    if (priorGalaxy === undefined) delete context.galaxyState;
    else context.galaxyState = priorGalaxy;
  }
  assert.equal(nodes(t, (n) =>
    n.type === 'button' && n.props['aria-label'] === 'Strong aurora preview',
  ).length, 0, 'Illustrative aurora needs no camera-changing toggle');
  button(t, 'SYSTEM').props.onClick();
  assert.equal(context.focusedId, null);
  assert.equal(context.focusRequest.targetId, null);
}
console.log(
  'Production label select/travel/leave/home contracts pass for all64 distant anchors; all9 world INFO/interior/release/refocus/science/system controls preserve intended state without an aurora camera toggle. Rendered coverage remains separately recorded.',
);
