import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import * as galaxies from '../app/galaxies.ts';
import * as journey from '../app/cosmicJourney.ts';
import { AtlasPickGesture } from '../app/atlasNavigationIntent.ts';
import { nebulaNavigationRoutes } from '../app/nebulaNavigation.ts';
import * as hostScale from '../app/nebulaHostScale.ts';

// Run production JSX/state with the real catalog. Native keyboard/focus and
// responsive geometry still need the separately operated browser acceptance.
const portraitSources = JSON.parse(
  readFileSync(
    new URL('../data/galaxy-portrait-references.json', import.meta.url),
    'utf8',
  ),
);
const cameraSwitchSource = readFileSync(new URL('../app/CameraModeSwitch.tsx', import.meta.url), 'utf8');
const switchExports = {};
vm.runInNewContext(ts.transpileModule(cameraSwitchSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: switchExports, require: (name) => {
  assert.equal(name, 'react/jsx-runtime'); return jsx;
} });
const SharedCameraMode = switchExports.default;

const source = readFileSync(
  new URL('../app/GalaxyNavigator.tsx', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
  reportDiagnostics: true,
});
const ast = ts.createSourceFile(
  'GalaxyNavigator.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const component = ast.statements.find(
  (n) => ts.isFunctionDeclaration(n) && n.name?.text === 'GalaxyNavigator',
);
const stateNames = component.body.statements
  .filter(ts.isVariableStatement)
  .flatMap((n) => [...n.declarationList.declarations])
  .filter(
    (d) =>
      ts.isCallExpression(d.initializer) &&
      d.initializer.expression.getText(ast) === 'useState',
  )
  .map((d) => d.name.elements[0].name.getText(ast));
const refNames = component.body.statements
  .filter(ts.isVariableStatement)
  .flatMap((n) => [...n.declarationList.declarations])
  .filter(
    (d) =>
      ts.isCallExpression(d.initializer) &&
      d.initializer.expression.getText(ast) === 'useRef',
  )
  .map((d) => d.name.getText(ast));
assert.equal(
  compiled.diagnostics?.filter(
    (d) => d.category === ts.DiagnosticCategory.Error,
  ).length,
  0,
);
function harness() {
  let cursor = 0;
  let refCursor = 0;
  const slots = [];
  const refs = [];
  const effects = [];
  const layoutEffects = [];
  const media = {
    matches: false,
    listener: null,
    addEventListener(_event, listener) {
      this.listener = listener;
    },
    removeEventListener() {},
  };
  const calls = [];
  let scienceControlsOpen = false;
  let info = false;
  const placeholder = () => null;
  const imports = {
    react: {
      ...React,
      useCallback: (callback) => callback,
      useEffect(effect) {
        effects.push(effect);
      },
      useLayoutEffect(effect) {
        layoutEffects.push(effect);
      },
      useRef(initial) {
        const index = refCursor++;
        return (refs[index] ??= { current: initial });
      },
      useState(initial) {
        const index = cursor++;
        if (!(index in slots))
          slots[index] = typeof initial === 'function' ? initial() : initial;
        return [
          slots[index],
          (next) => {
            slots[index] =
              typeof next === 'function' ? next(slots[index]) : next;
          },
        ];
      },
    },
    'react/jsx-runtime': jsx,
    './galaxies': galaxies,
    './cosmicJourney': journey,
    './atlasNavigationIntent': { AtlasPickGesture },
    './nebulaNavigation': { nebulaNavigationRoutes },
    './nebulaHostScale': hostScale,
    './AccessibleDialog': { AccessibleDialog: placeholder },
    './CameraModeSwitch': { __esModule: true, default: SharedCameraMode },
    './NebulaInformation': { NebulaInformation: placeholder },
    './GalaxyLibraryEvidence': { GalaxyLibraryEvidence: placeholder },
    '../data/galaxy-portrait-references.json': {
      __esModule: true,
      default: portraitSources,
    },
  };
  const exports = {};
  vm.runInNewContext(compiled.outputText, {
    exports,
    window: {
      matchMedia: () => media,
      innerHeight: 844,
      addEventListener() {},
      removeEventListener() {},
    },
    document: { activeElement: null },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    require(name) {
      assert.ok(name in imports);
      return imports[name];
    },
  });
  return {
    calls,
    setState(name, value) {
      const index = stateNames.indexOf(name);
      assert.ok(index >= 0, name);
      slots[index] = value;
    },
    setRef(name, value) {
      const index = refNames.indexOf(name);
      assert.ok(index >= 0, name);
      refs[index].current = value;
    },
    flushHudLayout() {
      const layout = layoutEffects.at(-1);
      assert.ok(layout, 'HUD measurement is a before-paint layout effect');
      const cleanup = layout();
      cleanup?.();
    },
    mountLayout(compact) {
      media.matches = compact;
      const layout = effects.find((effect) =>
        effect.toString().includes('max-width: 1100px'),
      );
      assert.ok(layout);
      layout();
    },
    resize(compact) {
      media.matches = compact;
      media.listener();
    },
    render(view, state = {}, phoneCollapsed) {
      cursor = 0;
      refCursor = 0;
      return exports.default({
        state: { ...galaxies.galaxyHome, active: true, view, ...state },
        labels: [],
        phoneCollapsed,
        phoneActions: phoneCollapsed === undefined ? undefined : jsx.jsx('button', { children: 'Phone controls' }),
        info,
        setInfo: (open) => { info = open; },
        minimalUi: state.minimalUi ?? false,
        scienceControlsOpen,
        onScienceControlsOpenChange: (open) => {
          scienceControlsOpen = open;
        },
        cameraControls: jsx.jsx('section', { className: 'active-guide-test' }),
        commonControls: jsx.jsx('section', {
          className: 'common-controls-test',
          children: 'Common tools',
        }),
        onCatalog: () => calls.push(['catalog']),
        command: (...args) => calls.push(args),
        onHome: () => calls.push(['solar-system']),
        onEarth: () => calls.push(['earth']),
        onSun: () => calls.push(['sun-scale']),
        onNeighborhood: () => calls.push(['neighborhood']),
        onReferences: () => calls.push(['references']),
        sceneUnavailable: state.sceneUnavailable ?? false,
        pauseMotion: false,
        onPause: () => calls.push(['pause']),
      });
    },
  };
}
function nodes(element) {
  if (!element || typeof element !== 'object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  if (element.type === SharedCameraMode) return nodes(SharedCameraMode(element.props));
  return [element, ...nodes(element.props?.children)];
}
const byClass = (tree, name) =>
  nodes(tree).find((node) => node.props?.className?.split(' ').includes(name));
const plain = (element) => {
  if (element == null || typeof element === 'boolean') return '';
  if (Array.isArray(element)) return element.map(plain).join('');
  return typeof element === 'object'
    ? plain(element.props?.children)
    : String(element);
};
const button = (tree, label) =>
  nodes(tree).find(
    (node) =>
      node.type === 'button' &&
      (plain(node) === label ||
        (label === 'Science and Controls' &&
          node.props['aria-controls'] === 'galaxy-context-details')),
  );
function disclosure(tree, name, target) {
  const toggle = button(tree, name);
  assert.ok(toggle, name);
  assert.equal(
    toggle.props.type,
    'button',
    'Native Enter/Space semantics, no custom key simulation',
  );
  assert.equal(toggle.props['aria-controls'], target.props.id);
  assert.equal(toggle.props['aria-expanded'], !target.props.hidden);
  if (name === 'Science and Controls') {
    const caption = byClass(toggle, 'destination-disclosure-action');
    const hint = target.props.hidden
      ? 'Show info & controls'
      : 'Hide info & controls';
    assert.equal(plain(caption).replace(/\s+/g, ' ').trim(), hint);
    assert.ok(toggle.props['aria-label'].endsWith(': ' + hint));
  }
  const chevron = byClass(toggle, 'galaxy-disclosure-chevron');
  assert.equal(chevron.props['aria-hidden'], 'true');
  assert.equal(chevron.props.focusable, 'false');
  return toggle;
}

const cameraTest = harness();
cameraTest.render('atlas', { freeRoam: true });
for (const compact of [false, true]) {
  cameraTest.mountLayout(compact);
  for (const view of ['atlas', 'm87', 'm87-bh', 'sgr-a-bh', 'm42']) {
    for (const freeRoam of [false, true]) {
      const tree = cameraTest.render(view, { freeRoam });
      const header = byClass(tree, 'galaxy-header');
      const guide = byClass(header, 'galaxy-guide-slot');
      const toggle = byClass(guide, 'galaxy-camera-mode');
      assert.ok(toggle, 'The camera mode is a visible toolbar control');
      assert.equal(toggle.type, 'button');
      assert.equal(toggle.props.type, 'button');
      assert.equal(toggle.props.disabled, false, view);
      assert.equal(toggle.props['aria-label'], 'Camera mode: Orbit / Free Roam');
      assert.equal(toggle.props['aria-pressed'], freeRoam);
      assert.equal(byClass(toggle, 'galaxy-camera-mode-options').props['data-mode'], freeRoam ? 'free-roam' : 'orbit');
      const description = nodes(guide).find((node) => node.props?.id === toggle.props['aria-describedby']);
      assert.ok(plain(description).includes(freeRoam ? 'Current mode: Free Roam.' : 'Current mode: Orbit.'));
      const selected = nodes(toggle).filter((node) => node.props?.['data-current'] === true);
      assert.equal(selected.length, 1);
      assert.ok(plain(selected[0]).includes(freeRoam ? 'Free Roam' : 'Orbit'));
      assert.ok(nodes(selected[0]).some((node) => node.type === 'b'), 'Selection is not represented by color alone');
      assert.ok(plain(toggle).includes('Orbit') && plain(toggle).includes('Free Roam'));
      let lookup = 0;
      let focused = 0;
      const target = { ownerDocument: { querySelector(selector) {
        lookup++;
        assert.equal(selector, 'canvas[role="application"][aria-label^="3D Universe navigation"]');
        return { focus(options) {
          focused++;
          assert.equal(options.preventScroll, true);
          assert.deepEqual(cameraTest.calls.at(-1), ['toggle-orbit'], 'Send mode command before any focus handoff');
        } };
      } } };
      toggle.props.onClick({ detail: 0, currentTarget: target });
      assert.equal(lookup, 0, 'Native keyboard or AT activation retains focus on the switch');
      assert.equal(focused, 0);
      assert.deepEqual(cameraTest.calls.pop(), ['toggle-orbit']);
      toggle.props.onClick({ detail: 1, currentTarget: target });
      assert.equal(lookup, 1);
      assert.equal(focused, 1, 'Pointer activation returns focus to the Universe canvas once');
      assert.deepEqual(cameraTest.calls.pop(), ['toggle-orbit']);
      assert.equal(toggle.props['aria-pressed'], freeRoam, 'No speculative local camera state');
    }
  }
}
const wheelHandoff = cameraTest.render('milky-way', { freeRoam: false, target: null, entryReturn: true });
const handoffToggle = byClass(wheelHandoff, 'galaxy-camera-mode');
assert.equal(handoffToggle.props.disabled, false, 'A settled Local wheel arrival still lets the explorer change modes');
assert.ok(plain(byClass(wheelHandoff, 'galaxy-travel')).includes('CANCEL RETURNS TO ENTRY'));
const wheelCancel = button(wheelHandoff, 'Cancel travel');
assert.ok(wheelCancel, 'Retained handoff Cancel route still renders');
handoffToggle.props.onClick({ detail: 0 });
assert.deepEqual(cameraTest.calls.pop(), ['toggle-orbit']);
wheelCancel.props.onClick();
assert.deepEqual(cameraTest.calls.pop(), ['cancel']);
for (const state of [{ loading: true }, { target: 'm87-bh' }, { entryReturn: true, target: 'milky-way' },
  { error: 'WebGL failure' }, { sceneUnavailable: true }, { active: false }, { freeRoam: undefined }]) {
  const tree = cameraTest.render('m87', { freeRoam: false, ...state });
  const toggle = byClass(tree, 'galaxy-camera-mode');
  assert.equal(toggle.props.disabled, true);
  toggle.props.onClick({ detail: 1, currentTarget: { ownerDocument: { querySelector() { assert.fail('A disabled switch cannot move focus'); } } } });
  assert.deepEqual(cameraTest.calls, []);
  if ('freeRoam' in state) {
    assert.equal(toggle.props['aria-pressed'], undefined);
    assert.equal(byClass(toggle, 'galaxy-camera-mode-options').props['data-mode'], undefined);
    assert.equal(nodes(toggle).filter((node) => node.props?.['data-current'] === true).length, 0);
  }
}

let destinations = 0;
for (const view of ['atlas', ...galaxies.galaxyCatalog.map((g) => g.id)]) {
  const h = harness();
  const record = galaxies.galaxyById(view);
  let tree = h.render(view);
  let details = byClass(tree, 'galaxy-context-details');
  const summary = byClass(tree, 'galaxy-context-summary');
  assert.equal(details.props.hidden, true, view + ' defaults collapsed');
  assert.ok(plain(summary).includes(record?.name ?? 'Islands of light'));
  if (record)
    assert.ok(
      plain(details).includes(galaxies.destinationDistanceLabel(record)),
    );
  assert.equal(nodes(summary).filter((n) => n.type === 'button').length, 1);
  const nameTrigger = byClass(summary, 'destination-name-trigger');
  assert.equal(
    plain(byClass(nameTrigger, 'destination-name')),
    record?.name ?? 'Islands of light',
    'The actual destination remains the primary heading',
  );
  assert.equal(
    nameTrigger.props['aria-label'],
    `${record?.name ?? 'Islands of light'}: Show info & controls`,
  );
  assert.equal(
    byClass(summary, 'galaxy-distance'),
    undefined,
    'Qualifiers remain inside the full dropdown',
  );
  assert.match(plain(details), /Science and Controls/);
  const description = byClass(details, 'galaxy-description');
  assert.equal(
    plain(description),
    record?.description ??
      'Orbit a sourced atlas of real galaxy systems. Select a label or search Destinations, then fly toward a dimensional reconstruction. Back preserves your previous view.',
  );
  assert.ok(byClass(details, 'galaxy-eyebrow'));
  assert.ok(byClass(details, 'galaxy-camera-scale'));
  if (record?.kind === 'black-hole')
    assert.match(
      plain(details),
      /Illustrative non-spinning model.*not an EHT image/s,
    );
  if (record?.nebula)
    assert.match(plain(details), /light-years across the modeled footprint/);
  if (view === 'milky-way') assert.match(plain(details), /Aim at the center/);
  if (view === 'atlas')
    assert.match(plain(details), /Names point to distinct cataloged galaxies/);
  const actions = byClass(details, 'galaxy-context-actions');
  // Learning and exact-object references are discoverable before camera or prose.
  const direct = Array.isArray(details.props.children)
    ? details.props.children.filter(Boolean)
    : [details.props.children];
  const references = byClass(details, 'galaxy-panel-references');
  const camera = byClass(details, 'galaxy-panel-camera');
  assert.ok(references && camera, 'Separate source and camera groups');
  const order = nodes(details);
  assert.ok(
    order.indexOf(byClass(details, 'common-controls-test')) <
      order.indexOf(references),
  );
  assert.ok(order.indexOf(references) < order.indexOf(camera));
  assert.ok(order.indexOf(camera) < order.indexOf(description));
  assert.ok(direct.includes(actions));
  const anchors = nodes(references).filter((n) => n.type === 'a');
  if (record?.reference) {
    assert.equal(anchors.length, 1);
    const portrait =
      record.kind === 'galaxy' &&
      portraitSources.rows.find((r) => r.id === view);
    assert.equal(
      anchors[0].props.href,
      portrait ? portrait.url : record.reference,
    );
    if (record.sourceGroup === 'PHANGS-JWST') {
      assert.notEqual(
        anchors[0].props.href,
        record.reference,
        'Preferred link goes to exact object, not survey',
      );
      assert.match(plain(anchors[0]), /Observatory imagery/);
    }
    if (view === 'ngc-4151') assert.match(plain(anchors[0]), /Research study/);
    assert.equal(anchors[0].props.target, '_blank');
    assert.equal(anchors[0].props.rel, 'noreferrer');
  } else assert.equal(anchors.length, 0, 'No object reference for the atlas');
  assert.ok(
    button(actions, 'Science & sources'),
    'Source dialog stays reachable inside Science',
  );
  if (record?.parent) {
    button(actions, 'Host galaxy').props.onClick();
    assert.deepEqual(h.calls.pop(), ['visit', record.parent]);
  }
  if (record?.orientation || record?.kind === 'nebula') {
    button(actions, 'Earth direction').props.onClick();
    assert.deepEqual(h.calls.pop(), ['earth-view']);
  }
  if (view === 'milky-way') {
    button(actions, 'Approach Sun').props.onClick();
    assert.deepEqual(h.calls.pop(), ['sun']);
  }
  if (view === 'm31' || view === 'm33') {
    assert.match(plain(anchors[0]), /ESA\/Hubble image/);
    assert.equal(button(actions, 'Hubble references'), undefined);
  }
  const centralHole = galaxies.galaxyCatalog.find(
    (g) => g.kind === 'black-hole' && g.parent === view,
  );
  if (record?.kind === 'galaxy' && centralHole) {
    button(actions, 'Explore ' + centralHole.name).props.onClick();
    assert.deepEqual(h.calls.pop(), ['visit', centralHole.id]);
  }
  for (const nebula of galaxies.galaxyCatalog.filter(
    (g) => g.kind === 'nebula' && g.parent === view,
  )) {
    button(details, 'Visit ' + nebula.name).props.onClick();
    assert.deepEqual(h.calls.pop(), ['visit', nebula.id]);
  }
  for (let cycle = 0; cycle < 3; cycle++) {
    disclosure(tree, 'Science and Controls', details).props.onClick();
    tree = h.render(view);
    details = byClass(tree, 'galaxy-context-details');
    assert.equal(details.props.hidden, false);
    disclosure(tree, 'Science and Controls', details).props.onClick();
    tree = h.render(view);
    details = byClass(tree, 'galaxy-context-details');
    assert.equal(details.props.hidden, true);
  }
  disclosure(tree, 'Science and Controls', details).props.onClick();
  tree = h.render(view);
  button(tree, 'Science & sources').props.onClick();
  tree = h.render(view);
  const dialog = nodes(tree).find(
    (n) => n.props?.label === 'Universe science and sources',
  );
  assert.ok(dialog);
  assert.match(plain(dialog), /Coordinates & scale/);
  assert.match(plain(dialog), /110 × log10\(1 \+ d \/ 20\)/);
  assert.match(
    plain(dialog),
    /uniform 2× expansion of compressed atlas positions, not physical distances or galaxy sizes/,
  );
  assert.match(
    plain(dialog),
    /Do not measure physical separations from the screen/,
  );
  assert.match(plain(dialog), /Snapshot & rights/);
  button(dialog, 'Close sources').props.onClick();
  assert.equal(
    nodes(h.render(view)).some(
      (n) => n.props?.label === 'Universe science and sources',
    ),
    false,
  );
  destinations++;
}
// The shared, mode-specific guide is supplied by Home. GalaxyNavigator must
// place it by Travel/Universe and never duplicate it in science or the footer.
{
  const tree = harness().render('milky-way');
  const guide = byClass(tree, 'active-guide-test');
  assert.ok(guide);
  assert.ok(nodes(byClass(tree, 'galaxy-travel-picker')).includes(guide));
  assert.equal(
    nodes(byClass(tree, 'galaxy-context-details')).includes(guide),
    false,
  );
  assert.equal(nodes(tree).filter((n) => n === guide).length, 1);
}
for (const initiallyCompact of [false, true]) {
  const h = harness();
  h.render('milky-way');
  h.mountLayout(initiallyCompact);
  let tree = h.render('milky-way');
  assert.equal(byClass(tree, 'galaxy-context-details').props.hidden, true);
  assert.equal(byClass(tree, 'galaxy-controls-panel').props.hidden, true);
  assert.equal(
    byClass(tree, 'scale-route-controls').props.hidden,
    initiallyCompact,
  );
  assert.equal(button(tree, 'Travel').props.hidden, !initiallyCompact);
  assert.equal(
    button(tree, 'Controls'),
    undefined,
    'No second hard-coded Controls disclosure alongside the injected shared control',
  );
  button(tree, 'Science and Controls').props.onClick();
  for (const [compact, view] of [
    [!initiallyCompact, 'atlas'],
    [initiallyCompact, 'sgr-a'],
    [initiallyCompact, 'milky-way'],
  ]) {
    h.resize(compact);
    tree = h.render(view);
    assert.equal(
      byClass(tree, 'galaxy-context-details').props.hidden,
      false,
      'Preference persists across resize and destination',
    );
    assert.equal(byClass(tree, 'galaxy-controls-panel').props.hidden, false);
    assert.ok(
      nodes(byClass(tree, 'galaxy-context-details')).includes(
        byClass(tree, 'galaxy-controls-panel'),
      ),
    );
    assert.ok(byClass(tree, 'common-controls-test'));
  }
  button(tree, 'Catalog').props.onClick();
  assert.deepEqual(h.calls.pop(), ['catalog']);
}
for (const [label, expected] of [
  ['Earth', ['earth']],
  ['Sun', ['sun-scale']],
  ['Solar System', ['solar-system']],
  ['Local Neighborhood', ['neighborhood']],
  ['Milky Way', ['visit', 'milky-way']],
  ['Universe', ['visit', 'atlas']],
  ['Return to saved view', ['exit']],
]) {
  const h = harness();
  h.render('milky-way');
  h.mountLayout(true);
  let tree = h.render('milky-way');
  let routes = byClass(tree, 'scale-route-controls');
  assert.equal(routes.props.hidden, true);
  disclosure(tree, 'Travel', routes).props.onClick();
  tree = h.render('milky-way');
  routes = byClass(tree, 'scale-route-controls');
  assert.equal(routes.props.hidden, false);
  button(
    label === 'Return to saved view'
      ? byClass(tree, 'galaxy-view-actions')
      : routes,
    label,
  ).props.onClick();
  assert.deepEqual(h.calls.pop(), expected);
  tree = h.render('milky-way');
  routes = byClass(tree, 'scale-route-controls');
  assert.equal(
    routes.props.hidden,
    true,
    label + ': selected route closes Travel',
  );
  disclosure(tree, 'Travel', routes).props.onClick();
  tree = h.render('milky-way');
  let prevented = false,
    stopped = false;
  tree.props.onKeyDownCapture({
    key: 'Escape',
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  });
  assert.ok(
    prevented && stopped,
    'Escape is consumed instead of reaching 3D navigation',
  );
  assert.equal(
    byClass(h.render('milky-way'), 'scale-route-controls').props.hidden,
    true,
  );
}
// Escape inside a disclosure must never reach the scene's Back/travel handler.
for (const name of ['Science and Controls']) {
  const h = harness();
  h.render('atlas');
  h.mountLayout(true);
  let tree = h.render('atlas');
  const inside = {},
    outside = {};
  let focusReturns = 0;
  h.setRef(name === 'Science and Controls' ? 'contextRef' : 'disclosureRef', {
    contains: (target) => target === inside,
  });
  h.setRef(
    name === 'Science and Controls' ? 'scienceButtonRef' : 'controlsButtonRef',
    {
      focus() {
        focusReturns++;
      },
    },
  );
  button(tree, name).props.onClick();
  tree = h.render('atlas');
  let prevented = false,
    stopped = false;
  const escape = (target) => ({
    key: 'Escape',
    target,
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  });
  tree.props.onKeyDownCapture(escape(outside));
  assert.equal(
    prevented || stopped,
    false,
    name + ': the canvas keeps its own Escape navigation',
  );
  tree.props.onKeyDownCapture(escape(inside));
  assert.ok(
    prevented && stopped,
    name + ': local Escape cannot initiate Galactic travel',
  );
  assert.equal(focusReturns, 1);
  assert.deepEqual(
    h.calls,
    [],
    'Dismissing a disclosure never submits a navigation command',
  );
  tree = h.render('atlas');
  assert.equal(button(tree, name).props['aria-expanded'], false);
  assert.equal(tree.props['data-view'], 'atlas');
}
// The scene listens at window capture, before React's disclosure handlers.
// Execute that actual handler to verify it yields only to the intended UI.
{
  const domainText = readFileSync(
    new URL('../app/GalaxyDomain.ts', import.meta.url),
    'utf8',
  );
  const domainAst = ts.createSourceFile(
    'GalaxyDomain.ts',
    domainText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const domainClass = domainAst.statements.find(
    (node) => ts.isClassDeclaration(node) && node.name?.text === 'GalaxyDomain',
  );
  const keyDown = domainClass.members.find(
    (node) =>
      ts.isPropertyDeclaration(node) &&
      node.name.getText(domainAst) === 'keyDown',
  ).initializer;
  assert.ok(ts.isArrowFunction(keyDown));
  const handlerSource = ts.transpileModule(
    `(function(e: KeyboardEvent) ${keyDown.body.getText(domainAst)})`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  for (const transit of [false, true]) {
    for (const state of [
      { target: 'scene' },
      { target: 'science', science: true },
      { target: 'controls', controls: true },
      { target: 'scene', science: true },
      { target: 'scene', controls: true },
      { target: 'science' },
      { target: 'controls' },
      { target: 'scene', travel: true },
      { target: 'scene', menu: true },
      { target: 'science', modal: true },
      { target: 'scene', catalog: true },
      { target: 'education' },
      { target: 'scene', phoneHub: true },
      { target: 'scene', phoneHub: true, hidden: true },
    ]) {
      const commands = [];
      const expectedDeferral = Boolean(
        state.modal ||
        state.catalog ||
        state.target === 'education' ||
        (state.phoneHub && !state.hidden) ||
        state.menu ||
        state.travel ||
        (state.science && state.target === 'science') ||
        (state.controls && state.target === 'controls'),
      );
      const handler = vm.runInNewContext(handlerSource, {
        document: {
          querySelector(selector) {
            if (selector === 'dialog[open]') return state.modal ? {} : null;
            if (selector === '.app-shell.mode-catalog') return state.catalog ? {} : null;
            if (selector.includes('.phone-hub-toggle')) {
              assert.ok(selector.includes('.phone-info-toggle'));
              return state.phoneHub ? { getClientRects: () => state.hidden ? [] : [{}] } : null;
            }
            if (selector === '.app-shell.minimal-ui') return null; // Visible-HUD disclosure matrix.
            assert.ok(selector.includes('.galaxy-menu'));
            assert.ok(
              selector.includes('.galaxy-travel-toggle[aria-expanded="true"]'),
            );
            return state.menu || state.travel ? {} : null;
          },
        },
      });
      let prevented = false,
        stopped = false;
      handler.call(
        {
          active: true,
          transit,
          command: (value) => commands.push(value.action),
        },
        {
          key: 'Escape',
          target: {
            closest(selector) {
              if (selector === '.education-panel') return state.target === 'education' ? {} : null;
              assert.ok(
                selector.includes('.galaxy-context[data-expanded="true"]'),
              );
              assert.ok(
                selector.includes('.galaxy-disclosure[data-expanded="true"]'),
              );
              return (state.science && state.target === 'science') ||
                (state.controls && state.target === 'controls')
                ? {}
                : null;
            },
          },
          preventDefault() {
            prevented = true;
          },
          stopImmediatePropagation() {
            stopped = true;
          },
        },
      );
      assert.deepEqual(
        commands,
        expectedDeferral ? [] : [transit ? 'cancel' : 'back'],
      );
      assert.equal(prevented, !expectedDeferral);
      assert.equal(stopped, !expectedDeferral);
    }
  }
}
// The footer is now a provenance tag, never a second expanding menu.
{
  const h = harness();
  h.render('atlas');
  h.mountLayout(true);
  h.setRef('headerRef', { getBoundingClientRect: () => ({ bottom: 64 }) });
  h.setRef('breadcrumbRef', { getBoundingClientRect: () => ({ bottom: 0 }) });
  h.setRef('navigationRef', { getBoundingClientRect: () => ({ height: 44 }) });
  h.setRef('statusRef', { getBoundingClientRect: () => ({ bottom: 118 }) });
  h.setRef('transitionRef', { getBoundingClientRect: () => ({ bottom: 190 }) });
  h.setRef('disclosureRef', { getBoundingClientRect: () => ({ top: 810 }) });
  h.flushHudLayout();
  let tree = h.render('atlas');
  assert.equal(
    h.render('atlas').props.style['--galaxy-footer-clearance'],
    '46px',
  );
  assert.equal(
    nodes(byClass(tree, 'galaxy-disclosure')).filter((n) => n.type === 'button')
      .length,
    0,
  );
  assert.match(
    plain(byClass(tree, 'galaxy-disclosure')),
    /Procedural 3D reconstruction/,
  );
  button(tree, 'Science and Controls').props.onClick();
  h.render('atlas');
  h.flushHudLayout();
  tree = h.render('atlas');
  assert.equal(tree.props.style['--galaxy-footer-clearance'], '46px');
  assert.equal(tree.props.style['--galaxy-navigation-height'], '44px');
  assert.equal(tree.props.style['--galaxy-hud-clearance'], '76px');
  assert.equal(
    tree.props.style['--galaxy-context-clearance'],
    '202px',
    'Dropdown clears both status and active travel/error UI',
  );
}
for (const view of ['atlas', 'milky-way', 'sgr-a']) {
  const h = harness();
  let tree = h.render(view);
  // Only the context-specific camera action remains; zoom uses direct inputs.
  // On phones it belongs in All Controls, not over the scene.
  const label = view === 'atlas' ? 'Wider View' : 'Recenter';
  for (const phoneCollapsed of [undefined, true, false]) {
    const rendered = h.render(view, {}, phoneCollapsed);
    const navigation = byClass(rendered, 'galaxy-navigation');
    const tools = byClass(rendered, 'galaxy-toolbar');
    assert.equal(nodes(rendered).filter((n) => n.props?.className === 'galaxy-navigation').length, 1);
    assert.deepEqual(nodes(navigation).filter((n) => n.type === 'button').map(plain), [label]);
    assert.equal(nodes(tools).includes(navigation), phoneCollapsed !== undefined);
    assert.equal(Boolean(tools.props.hidden), Boolean(phoneCollapsed));
    if (!phoneCollapsed) {
      const remaining = button(navigation, label);
      assert.equal(Boolean(remaining.props.disabled), false);
      remaining.props.onClick();
      assert.deepEqual(h.calls.pop(), [view === 'atlas' ? 'wider' : 'reset']);
    }
  }
  const settings = byClass(tree, 'galaxy-controls-settings');
  assert.equal(
    Boolean(button(settings, 'Wider view ↗').props.disabled),
    view === 'atlas',
  );
  for (const [label, expected] of [
    ['Wider view ↗', ['wider']],
    ['Pause motion', ['pause']],
  ]) {
    button(settings, label).props.onClick();
    assert.deepEqual(h.calls.pop(), expected);
  }
  if (view === 'sgr-a') {
    button(settings, 'Simple disk (no lensing)').props.onClick();
    assert.deepEqual(h.calls.pop(), ['lensing']);
  }
  const modelNotes = byClass(tree, 'galaxy-model-notes');
  assert.ok(
    nodes(byClass(tree, 'galaxy-context-details')).includes(modelNotes),
  );
  assert.match(plain(modelNotes), /RECONSTRUCTION|LENSING APPROXIMATION/);
  assert.match(plain(modelNotes), /compressed|generated|tracers/);
}
// Countdown is a separate, quiet, modeled HUD on actual transit metadata.
{
  const h = harness();
  for (const g of galaxies.galaxyCatalog) {
    const reference = galaxies.catalogFlightReference('atlas', g.id);
    assert.equal(reference.distanceKpc, g.distanceKpc);
    assert.equal(reference.originLabel, 'Earth-reference model');
    for (const progress of [0, .43, .92]) {
      const tree = h.render('atlas', { target: g.id, progress, flightReadout: reference });
      const transit = byClass(tree, 'galaxy-travel');
      const readout = byClass(tree, 'galaxy-flight-readout');
      assert.equal(byClass(transit, 'galaxy-flight-readout'), undefined);
      assert.equal(readout.props['aria-live'], 'off');
      assert.equal(plain(byClass(readout,'galaxy-flight-distance')),
        galaxies.modeledFlightDistanceLabel(reference.distanceKpc,progress));
      assert.match(plain(readout), /Earth-reference model/);
      assert.equal(nodes(transit).filter((n) => n.type === 'progress').length, 0);
      assert.match(plain(transit), /NOT PHYSICAL FLIGHT/);
    }
  }
  const pair=galaxies.catalogFlightReference('m31','m33');
  assert.equal(pair.originLabel,'Catalog model from Andromeda');
  assert.notEqual(pair.distanceKpc,galaxies.galaxyById('m33').distanceKpc);
  for(const [from,to] of [['atlas','atlas'],['m31','atlas'],['m31','m31'],['m87','m87-bh']])
    assert.equal(galaxies.catalogFlightReference(from,to),undefined);
  assert.equal(byClass(h.render('m31',{ target:'m33', progress:.4 }), 'galaxy-flight-readout'),undefined);
  assert.equal(byClass(h.render('m31',{ entryReturn:true, progress:.4 }), 'galaxy-flight-readout'),undefined);
  assert.equal(byClass(h.render('m31',{ target:'m33', error:'Try again', flightReadout:pair }), 'galaxy-flight-readout'),undefined);
  assert.equal(byClass(h.render('m33',{ target:null, progress:1 }), 'galaxy-flight-readout'),undefined);
  assert.equal(plain(byClass(h.render('m33',{ target:null, progress:1, flightReadout:pair }), 'galaxy-flight-distance')),'≈ 0 light-years');
  const active=h.render('m31',{ target:'m33', progress:.43, flightReadout:pair });
  button(byClass(active, 'galaxy-travel'), 'Cancel travel').props.onClick();
  assert.deepEqual(h.calls.pop(), ['cancel']);
  console.log('Top-right modeled distance: 183 catalog flight states; named separation, reference fallback, end zero, error and Cancel pass.');
}
const css = readFileSync(
  new URL('../app/interfacePolish.css', import.meta.url),
  'utf8',
);
const nameCss = readFileSync(
  new URL('../app/sceneFirst.css', import.meta.url),
  'utf8',
);
assert.match(nameCss, /width: min\(320px, calc\(100vw - 40px\)\)/);
assert.match(css, /\.galaxy-context-details\[hidden\]\s*\{\s*display: none/);
assert.match(
  nameCss,
  /\.galaxy-context-toggle\.destination-name-trigger\[aria-expanded='true'\]\s*\.destination-name-chevron\s*\{\s*transform: rotate\(180deg\)/,
);
assert.match(nameCss, /top: var\(--galaxy-context-clearance, 198px\)/);
assert.ok(source.includes('observer.observe(statusRef.current)'));
assert.ok(source.includes('observer.observe(transitionRef.current)'));
assert.ok(source.includes('observer.observe(disclosureRef.current)'));
assert.ok(source.includes('observer.observe(navigationRef.current)'));
console.log(
  `PASS: ${destinations} destination/atlas branches default compact, preserve descriptions/qualifiers/routes/actions/sources, and survive repeated Science disclosure cycles. Shared guide slot is adjacent to travel, occurs once, and remains outside the science card. Browser geometry, actual keyboard focus and scrolling require separate acceptance.`,
);
