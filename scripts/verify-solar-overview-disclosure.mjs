import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import postcss from 'postcss';

const source = readFileSync(
  new URL('../app/page.tsx', import.meta.url),
  'utf8',
);
const ast = ts.createSourceFile(
  'page.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const home = ast.statements.find(
  (n) => ts.isFunctionDeclaration(n) && n.name?.text === 'Home',
);
const states = home.body.statements
  .filter(ts.isVariableStatement)
  .flatMap((n) => [...n.declarationList.declarations])
  .filter(
    (n) =>
      ts.isCallExpression(n.initializer) &&
      n.initializer.expression.getText(ast) === 'useState',
  )
  .map((n) => n.name.elements[0].name.getText(ast));
const imports = { 'react/jsx-runtime': jsx };
for (const name of [
  'localCameraKeyboard',
  'graphicsQuality',
  'catalog',
  'catalogWindow',
  'galaxies',
  'epochPolicy',
  'destinationSystems',
  'destinationPresentation',
  'exoplanets',
  'stellar',
  'bodyOrientation',
  'worlds',
  'science',
]) {
  imports['./' + name] = await import('../app/' + name + '.ts');
}
for (const name of [
  'ScienceTools',
  'ScenePopover',
  'GalaxyNavigator',
  'AccessibleDialog',
  'SourceInspector',
  'EducationPanel',
]) {
  const marker = () => null;
  imports['./' + name] = { default: marker, [name]: marker };
}
imports['./source-record/StellarSnapshot'] = { StellarSnapshot: () => null };
const cameraModeMarker = () => null;
imports['./CameraModeSwitch'] = { default: cameraModeMarker };
imports['next/dynamic'] = { default: () => () => null };
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
});
const nodes = (value) =>
  !value || typeof value !== 'object'
    ? []
    : Array.isArray(value)
      ? value.flatMap(nodes)
      : [value, ...nodes(value.props?.children)];
const text = (value) =>
  value == null || typeof value === 'boolean'
    ? ''
    : Array.isArray(value)
      ? value.map(text).join(' ')
      : typeof value === 'object'
        ? text(value.props?.children)
        : String(value);
const normalize = (value) => text(value).replace(/\s+/g, ' ').trim();
const byClass = (tree, name) =>
  nodes(tree).find((n) => n.props?.className?.split(' ').includes(name));
const locationName = (tree) => normalize(
  nodes(byClass(tree, 'explore-location')).find((n) => n.type === 'strong'),
);
const button = (tree, label) =>
  nodes(tree).find((n) => n.type === 'button' && normalize(n) === label);
function harness() {
  let cursor = 0,
    refCursor = 0;
  const slots = [],
    refs = [];
  const exports = {};
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots))
        slots[i] = typeof initial === 'function' ? initial() : initial;
      return [
        slots[i],
        (next) => {
          slots[i] = typeof next === 'function' ? next(slots[i]) : next;
        },
      ];
    },
    useRef(initial) {
      return (refs[refCursor++] ??= { current: initial });
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect() {},
    useLayoutEffect() {},
  };
  vm.runInNewContext(compiled.outputText, {
    exports,
    HTMLElement: class {},
    require(name) {
      if (name === 'react') return react;
      assert.ok(name in imports, name);
      return imports[name];
    },
    requestAnimationFrame: (fn) => {
      fn();
      return 0;
    },
    cancelAnimationFrame() {},
    window: {
      matchMedia: () => ({ matches: false }),
      addEventListener() {},
      removeEventListener() {},
    },
    document: { querySelector: () => null, getElementById: () => null },
  });
  const h = {
    set(name, value) {
      const i = states.indexOf(name);
      assert.ok(i >= 0, name);
      slots[i] = value;
    },
    get(name) {
      return slots[states.indexOf(name)];
    },
    render() {
      cursor = 0;
      refCursor = 0;
      return exports.default();
    },
  };
  h.render();
  return h;
}
// The star in the selection card can differ from the system in the scene.
{
  const u = harness();
  const count = new Map();
  for (const planet of imports['./exoplanets'].exoplanets) {
    if (planet.status === 'CONFIRMED')
      count.set(planet.hostStarId, (count.get(planet.hostStarId) ?? 0) + 1);
  }
  function check(selected, arrived) {
    u.set('spatialScale', arrived ? 'STELLAR_SYSTEM' : 'LOCAL_STELLAR');
    u.set('arrivedStellarId', arrived);
    u.set('selectedStellarId', selected);
    const dock = byClass(u.render(), 'anchor-object-dock');
    assert.ok(dock, selected);
    const paragraph = nodes(byClass(dock, 'anchor-science')).find((n) => n.type === 'p');
    const suffix = normalize(paragraph).match(/(\d+) CONFIRMED PLANETS$/)?.[1] ?? null;
    assert.equal(
      suffix, count.has(selected) ? String(count.get(selected)) : null,
      `${selected} selected while at ${arrived ?? 'the neighborhood'}: use the selected star's confirmed-planet count`,
    );
    if (arrived) {
      const { name } = imports['./destinationSystems'].getDestinationSystemByAnchor(arrived);
      assert.equal(
        byClass(dock, 'destination-system-intro').props['aria-label'],
        name + ' destination system',
      );
    }
  }
  const alpha = 'alpha-centauri-a';
  const proxima = 'proxima-centauri';
  check(alpha, proxima);
  check(proxima, alpha);
  let audited = 0;
  for (const star of imports['./stellar'].localStellarObjects) {
    if (star.id === 'sol') continue;
    const differentHost = star.id === proxima ? 'yz-ceti' : proxima;
    for (const arrived of [null, star.id, differentHost]) {
      check(star.id, arrived);
      audited += 1;
    }
  }
  console.log(`PASS selected-star planet subtitle: ${audited} card states plus both Alpha/Proxima directions. No count for an unlisted host; separate destination narrative still belongs to the current arrival.`);
}

const h = harness();
let tree = h.render();
const modeWidget = (view) => nodes(view).find((n) => n.type === cameraModeMarker);
assert.equal(modeWidget(tree).props.mode, undefined, 'Never infer a renderer camera mode before readiness');
assert.equal(modeWidget(tree).props.unavailable, true, 'Camera mode is unavailable before the renderer reports');
h.set('localCameraMode', { mode: 'free-roam', available: true });
const readyMode = modeWidget(h.render());
assert.equal(readyMode.props.mode, 'free-roam');
assert.equal(readyMode.props.unavailable, false);
h.set('localCameraMode', { mode: 'orbit', available: false });
const busyMode = modeWidget(h.render());
assert.equal(busyMode.props.mode, 'orbit');
assert.equal(busyMode.props.unavailable, true, 'Do not replace the reported mode during transit');
h.set('localCameraMode', undefined);
tree = h.render();
let panel = byClass(tree, 'scene-science-controls');
assert.equal(panel.type, 'details');
assert.equal(panel.props.open, false);
assert.equal(panel.props.hidden, false);
assert.equal(
  panel.props.onClick,
  undefined,
  'Native summary click/keyboard activation stays intact',
);
const summary = nodes(panel).find((n) => n.type === 'summary');
assert.equal(
  locationName(tree),
  'Home [Our Sun]',
  'The destination title remains prominent and unchanged',
);
assert.equal(
  normalize(byClass(summary, 'destination-disclosure-action')),
  'Show Info',
);
assert.equal(
  summary.props['aria-label'],
  'Show Info: Home [Our Sun]',
);
assert.equal(
  nodes(panel).filter((n) => n.type === 'summary').length,
  1,
  'Only one disclosure, never nested Science menus',
);
assert.equal(
  nodes(summary).filter((n) => n.type === 'button' || n.type === 'a').length,
  0,
);
const body = nodes(panel).find(
  (n) => n.props?.id === summary.props['aria-controls'],
);
assert.ok(body);
assert.equal(
  normalize(byClass(body, 'scene-disclosure-title')),
  'Science and Controls',
);
assert.equal(
  normalize(byClass(body, 'scene-context-qualifier')),
  'Scale compressed',
);
for (const phrase of [
  'YOU ARE HERE',
  'HOME [OUR SUN]',
  'A navigable model',
  'of our home system.',
  'Drag to look around. Scroll to move through space. Select a world directly to travel.',
  'Visual scale: compressed.',
  'Inner orbit ratios follow AU; outer spacing is compressed. Bodies are enlarged. Phases are illustrative, not live positions.',
]) {
  assert.ok(normalize(body).includes(phrase), phrase);
}
const stats = byClass(panel, 'solar-overview-stats');
assert.deepEqual(
  nodes(stats)
    .filter((n) => n.type === 'dt')
    .map(normalize),
  ['Planets', 'Star', 'To Neptune'],
);
assert.deepEqual(
  nodes(stats)
    .filter((n) => n.type === 'dd')
    .map(normalize),
  ['8', '1', '30.1 AU'],
);
const commonLabels = [
  'EDUCATION',
  'WORLDS',
  'SCIENCE',
  'PAUSE MOTION',
];
function assertCommon(root, solarWorlds = true) {
  for (const label of commonLabels) {
    if (label === 'WORLDS' && !solarWorlds) {
      assert.equal(button(root, label), undefined, 'No Solar Worlds shortcut away from home');
    } else assert.ok(button(root, label), label + ' remains reachable');
  }
  assert.equal(nodes(root).some(n => n.type === 'select' && n.props['aria-label'] === 'Graphics quality'), false, 'Science has no duplicate quality picker');
  assert.equal(byClass(root, 'scene-movement-help'), undefined);

}
assertCommon(panel);
const guide = nodes(tree).find(n => n.props?.label === 'Controls');
assert.equal(guide.props.open, false);
assert.match(normalize(byClass(guide, 'scene-movement-help')), /two-finger drag.*middle-drag.*pinch.*arrow keys.*W A S D.*Q E.*Shift/);
assert.equal(nodes(guide).filter(n => n.type === 'option').length, 0);
assert.deepEqual(
  nodes(byClass(tree, 'toolbar-quality')).filter(n => n.type === 'option').map(n => n.props.value),
  ['AUTO', 'ULTRA', 'HIGH', 'BALANCED'],
);

panel.props.onToggle({ currentTarget: { open: true } });
assert.equal(h.get('scienceControlsOpen'), true);
const openedSummary = nodes(byClass(h.render(), 'scene-science-controls')).find(
  (n) => n.type === 'summary',
);
assert.equal(
  normalize(byClass(openedSummary, 'destination-disclosure-action')),
  'Hide Info',
);
assert.equal(
  openedSummary.props['aria-label'],
  'Hide Info: Home [Our Sun]',
);
// A real scene star activation must reveal a persistent, actionable panel even
// when Science and Controls was collapsed. Test the Home -> Scene interface,
// the rendered controls, and the focus request; hover/raycast geometry is
// separately exercised by the browser suite.
{
  let checked = 0;
  for (const system of imports['./destinationSystems'].destinationSystems) {
    const u = harness();
    u.set('arrivedStellarId', system.anchorObjectId);
    u.set('spatialScale', 'STELLAR_SYSTEM');
    const scene = () => nodes(u.render()).find(n => n.props?.onStellarArrive).props;
    const tools = () => byClass(u.render(), 'scene-science-controls');
    for (const member of system.bodies.filter(b => b.kind !== 'EXOPLANET' && b.selectable)) {
      const id = member.objectId;
      u.set('scienceControlsOpen', false);
      scene().onSelectSystemObject(id, 'reentry');
      assert.equal(tools().props.open, false, 'Passive camera reentry should not reopen a dismissed panel');
      scene().onSelectSystemObject(id);
      const panel = tools();
      assert.equal(panel.props.open, true, id + ' opens on actual selection, not hover');
      assert.equal(u.get('selectedSystemObjectId'), id);
      const dock = byClass(panel, 'system-member-dock');
      assert.ok(dock);
      assert.ok(nodes(panel).indexOf(dock) < nodes(panel).indexOf(byClass(panel, 'scene-common-controls')));
      button(dock, 'APPROACH').props.onClick();
      assert.equal(u.get('systemObjectFocusRequest').targetId, id);
      scene().onSystemObjectArrive(id);
      assert.equal(tools().props.open, true, 'Approach does not dismiss its own controls');
      panel.props.onToggle({currentTarget: {open:false}});
      assert.equal(tools().props.open, false, 'An explicit dismissal survives a rerender');
      checked++;
    }
    u.set('scienceControlsOpen', false);
    scene().onSelectStellar(system.anchorObjectId);
    assert.equal(tools().props.open, true, 'Direct arrived-anchor selection');
    assert.ok(byClass(tools(), 'anchor-object-dock'));
  }
  const u = harness();
  const scene = () => nodes(u.render()).find(n => n.props?.onStellarArrive).props;
  scene().onSelect('earth');
  assert.equal(u.get('scienceControlsOpen'), false, 'Ordinary planet travel did not gain an auto-open');
  scene().onSelect('sun');
  scene().onArrive('sun');
  assert.equal(u.get('scienceControlsOpen'), true);
  assert.ok(button(byClass(u.render(), 'object-dock'), 'INFO I'));
  console.log('PASS actual page star-selection and inspection controls: ' + checked + ' selectable members plus all destination anchors and the Sun; explicit dismissal and passive reentry checked.');
}
// Scene arrivals and passive context changes preserve the disclosure preference.
for (const world of imports['./worlds'].worlds) {
  h.set('selectedId', world.id);
  h.set('focusedId', world.id);
  tree = h.render();
  panel = byClass(tree, 'scene-science-controls');
  assert.equal(panel.props.open, true);
  assert.equal(panel.props.hidden, false);
  assert.equal(locationName(tree), world.name);
  assert.equal(nodes(panel).find((n) => n.type === 'summary').props['aria-label'],
    'Hide Info: ' + world.name);
  assert.ok(button(panel, 'INFO I'));
  assert.ok(button(panel, 'INTERIOR X'));
  assert.ok(button(panel, 'RELEASE'));
  assertCommon(panel);
  nodes(tree)
    .find((n) => n.props?.onArrive && 'solarInspectionId' in n.props)
    .props.onArrive(null);
  tree = h.render();
  panel = byClass(tree, 'scene-science-controls');
  assert.equal(
    panel.props.open,
    true,
    world.name + ' zoom/release preserves disclosure',
  );
  assert.equal(panel.props.hidden, false);
  assertCommon(panel);
}
for (const state of [
  { spatialScale: 'LOCAL_STELLAR', selectedStellarId: null },
  { spatialScale: 'LOCAL_STELLAR', selectedStellarId: 'sirius-a' },
  {
    spatialScale: 'STELLAR_SYSTEM',
    arrivedStellarId: 'proxima-centauri',
    selectedStellarId: 'proxima-centauri',
  },
  {
    spatialScale: 'STELLAR_SYSTEM',
    arrivedStellarId: 'proxima-centauri',
    selectedStellarId: null,
    selectedExoplanetId: 'proxima-b',
  },
]) {
  for (const [name, value] of Object.entries(state)) h.set(name, value);
  tree = h.render();
  panel = byClass(tree, 'scene-science-controls');
  assert.equal(panel.props.open, true);
  assert.equal(panel.props.hidden, false);
  assertCommon(panel, false);
  const solarRail = byClass(tree, 'quick-rail');
  assert.equal(solarRail.props.hidden, true);
  assert.equal(solarRail.props.inert, true);
  assert.equal(nodes(panel).filter((n) => n.type === 'summary').length, 1);
}
// Opening/closing the Catalog is browsing, not a departure. Only a committed
// journey must release the solar interior and expose the new destination dock.
for (const id of ['sirius-a', 'sirius-b', 'proxima-centauri-b']) {
  const u = harness();
  const scene = () => nodes(u.render()).find((n) => n.props?.onStellarArrive);
  const tools = () => byClass(u.render(), 'scene-science-controls');
  const catalog = () => {
    const entry = nodes(u.render()).find((n) => n.type?.name === 'CatalogPanel');
    return entry.type(entry.props);
  };
  const object = imports['./catalog'].catalogObjects.find((o) => o.id === id);
  scene().props.onSelect('sun');
  scene().props.onArrive('sun');
  tools().props.onToggle({ currentTarget: { open: true } });
  button(tools(), 'INTERIOR X').props.onClick();
  assert.equal(scene().props.interiorMode, true);
  button(u.render(), 'CATALOG').props.onClick();
  const closeCatalog = nodes(byClass(catalog(), 'catalog-heading')).find(
    (n) => n.type === 'button' && /^close catalog(?: [x\u00d7])?$/i.test(n.props['aria-label'] ?? normalize(n)),
  );
  assert.ok(closeCatalog, 'Catalog heading has an identifiable close action');
  closeCatalog.props.onClick();
  assert.equal(scene().props.interiorMode, true, 'Cancel preserves the Sun interior');
  button(u.render(), 'CATALOG').props.onClick();
  const row = nodes(byClass(catalog(), 'catalog-results')).find(
    (n) => n.type === 'button' && nodes(n).some((c) => c.type === 'strong' && normalize(c) === object.name),
  );
  assert.ok(row, object.name);
  row.props.onClick();
  assert.equal(byClass(catalog(), 'catalog-detail').props['aria-label'], object.name + ' catalog detail');
  const card = nodes(byClass(catalog(), 'catalog-results')).find((n) => n.props?.['data-catalog-target'] === object.id);
  const go = byClass(card, 'catalog-travel');
  assert.equal(go.props.disabled, false);
  go.props.onClick();
  assert.equal(catalog().props.inert, true, 'Catalog dismissed on travel');
  assert.equal(scene().props.stellarTravelRequest.targetId, object.travelAnchorId);
  scene().props.onScaleChange('STELLAR_SYSTEM');
  assert.equal(scene().props.onStellarArrive(object.travelAnchorId), false, 'Natural arrival cannot consume a pending authored trip');
  assert.equal(scene().props.onStellarArrive(object.travelAnchorId, true, scene().props.stellarTravelRequest.ticket), true, 'The actual completed authored route consumes its matching destination');
  const dock = tools();
  assert.equal(dock.props.hidden, false, id + ': destination disclosure hidden after Sun interior');
  assert.equal(dock.props.inert, false);
  assert.equal(dock.props['aria-hidden'], false);
  const destinationTrigger = nodes(dock).find((n) => n.type === 'summary');
  assert.equal(locationName(u.render()), object.name);
  assert.equal(destinationTrigger.props['aria-label'],
    (dock.props.open ? 'Hide Info: ' : 'Show Info: ') + object.name);
  assert.equal(
    normalize(byClass(destinationTrigger, 'destination-disclosure-action')),
    dock.props.open ? 'Hide Info' : 'Show Info',
  );
  dock.props.onToggle({ currentTarget: { open: true } });
  assert.equal(tools().props.open, true);
  assert.ok(button(tools(), id === 'sirius-a' ? 'LEAVE SYSTEM' : 'BACK TO SYSTEM'));
  assert.equal(scene().props.interiorMode, false);
}
console.log('PASS Sun interior -> Catalog cancel/reopen -> star, companion, or planet; selection and travel pass and matching destination controls are exposed after the scene arrival callback.');

// LEAVE SYSTEM from a nearby host must land in its local neighborhood, not
// the Solar overview. Drive the actual page button, scene route effect,
// completion branch and scale classifier with real Three vectors/catalog.
{
  const THREE = await import('three');
  const { solarNavigationEnvelope } = await import('../app/solarDisplayScale.ts');
  const { STELLAR_EPOCH_POLICY, localStellarObjects, toStellarRenderPosition } =
    imports['./stellar'];
  const sceneText = readFileSync(
    new URL('../app/SolarSystemScene.tsx', import.meta.url),
    'utf8',
  );
  const effectEnd = sceneText.indexOf('  }, [neighborhoodRequest]);');
  assert.ok(effectEnd > 0);
  const effectStart = sceneText.lastIndexOf('  useEffect(() => {', effectEnd);
  const routeEffect = sceneText.slice(effectStart, effectEnd + '  }, [neighborhoodRequest]);'.length);
  const finishStart = sceneText.indexOf("          if (transition.targetDomain === 'neighborhood') {");
  const finishEnd = sceneText.indexOf(" else if (transition.targetDomain === 'exoplanet')", finishStart);
  assert.ok(finishStart > 0 && finishEnd > finishStart);
  const routeFinish = sceneText.slice(finishStart, finishEnd);
  const guardPosition = sceneText.indexOf('      solarGuardPreviousPosition = camera.position');
  const classifyStart = sceneText.indexOf('      const distance = camera.position.distanceTo(controls.target);', guardPosition);
  const classifyEnd = sceneText.indexOf('      if (runtime) runtime.cosmicScale = scale;', classifyStart);
  assert.ok(guardPosition > 0 && classifyStart > guardPosition && classifyEnd > classifyStart);
  const classify = sceneText.slice(classifyStart, classifyEnd) + 'scale;';
  const code = (text) => ts.transpile(text, { target: ts.ScriptTarget.ES2022 });
  const renderPosition = (star) => {
    const p = toStellarRenderPosition(star, STELLAR_EPOCH_POLICY.displayEpoch);
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  const solarNeighborhood = (hostId, pivot, heading, offset, aspect, pause, pageProps) => {
    const camera = new THREE.PerspectiveCamera(36, aspect, 0.03, 65_000);
    const origin = offset.clone();
    const pivotLocal = pivot.clone().sub(origin);
    camera.position.copy(pivotLocal).addScaledVector(heading, 105);
    const controls = {
      enabled: true,
      enableDamping: true,
      freeLook: true,
      target: pivotLocal.clone(),
      update() {},
      domElement: { focus() { focused += 1; } },
    };
    const groupRoot = new THREE.Group();
    groupRoot.position.copy(origin).negate();
    const host = new THREE.Group();
    host.position.copy(pivot);
    groupRoot.add(host);
    const runtime = {
      camera, controls, transition: null, renderOriginOffset: origin,
      stellarGroups: hostId ? new Map([[hostId, host]]) : new Map(),
      focusedId: 'original-focus-sentinel', focusedExoplanetId: 'planet',
      focusedSystemObjectId: 'member', releasedDestinationId: 'stale',
      releasedInspection: {}, stellarTravel: {},
    };
    const solarEnvelope = solarNavigationEnvelope(aspect);
    let exits = 0, focused = 0, completed = 0;
    const context = {
      THREE, camera, controls, runtime, solarNavigationEnvelope, solarEnvelope,
      // A button-triggered route must classify by position, not a held key.
      keyboardNeighborhood: false,
      activeFocus: null, runtimeRef: { current: runtime },
      arrivedStellarRef: { current: hostId },
      neighborhoodRequest: pageProps?.neighborhoodRequest ?? 1,
      useEffect(effect) { effect(); },
      pauseAnimationsRef: { current: pause },
      window: { matchMedia: () => ({ matches: false }) },
      galaxyHandlerRef: { current(cmd) { assert.equal(cmd.action, 'exit'); exits += 1; } },
      neighborhoodReturnRef: { current() { completed += 1; pageProps?.onNeighborhoodReturn(); } },
      performance: { now: () => 200 },
    };
    vm.runInNewContext(code(routeEffect), context);
    const transition = runtime.transition;
    assert.equal(exits, 1);
    assert.equal(focused, 1);
    assert.equal(controls.enabled, false);
    assert.equal(transition.targetDomain, 'neighborhood');
    assert.equal(transition.targetId, null);
    assert.equal(transition.toFov, 42);
    assert.equal(transition.duration, pause ? 80 : 480);
    vm.runInNewContext(code(routeEffect), context);
    assert.equal(runtime.transition, transition, 'Repeating Leave System cannot postpone the original deadline');
    assert.equal(focused, 1, 'Do not steal focus again for an in-flight return');
    assert.ok(transition.toTarget.distanceTo(pivotLocal) < 1e-8, 'Retain the destination host pivot');
    const absoluteLanding = transition.toPosition.clone().add(origin);
    const nominal = pivot.clone().addScaledVector(heading, 1500);
    assert.ok(absoluteLanding.length() >= solarEnvelope.neighborhoodDistance - 1e-8,
      (hostId ?? 'local entrance') + ' landed inside the required neighborhood radius: ' + absoluteLanding.length());
    assert.ok(absoluteLanding.length() < 12_000, 'Do not immediately auto-enter the Milky Way');
    if (hostId && nominal.length() >= solarEnvelope.neighborhoodDistance)
      assert.ok(nominal.distanceTo(absoluteLanding) < 1e-8, 'Already safe stand-off is unchanged');
    else
      assert.ok(Math.abs(absoluteLanding.length() - solarEnvelope.neighborhoodDistance) < 1e-8, 'Only extend to the requested neighborhood radius');
    const resultDirection = transition.toPosition.clone().sub(transition.toTarget).normalize();
    assert.ok(resultDirection.distanceTo(heading) < 1e-8, 'Preserve heading on exit');
    camera.position.copy(transition.toPosition);
    controls.target.copy(transition.toTarget);
    runtime.transition = null;
    controls.enabled = true;
    context.transition = transition;
    vm.runInNewContext(code(routeFinish), context);
    assert.equal(completed, 1);
    assert.equal(runtime.releasedDestinationId, hostId);
    assert.equal(context.arrivedStellarRef.current, null);
    assert.ok(controls.freeLook, 'Release to local free drift without refocusing Home');
    const scale = vm.runInNewContext(code(classify), context);
    assert.equal(scale, 'LOCAL_STELLAR');
    pageProps?.onScaleChange(scale);
  };
  for (const [id, pause, rebase] of [
    ['proxima-centauri', true, false],
    ['sirius-a', false, true],
  ]) {
    const u = harness();
    const scene = () => nodes(u.render()).find((n) => n.props?.onStellarArrive);
    const card = () => byClass(u.render(), 'scene-science-controls');
    const prev = scene().props.focusRequest.sequence;
    scene().props.onScaleChange('LOCAL_STELLAR');
    const travelBefore = scene().props.stellarTravelRequest;
    assert.equal(card().props.open, false, 'Star travel requires no disclosure interaction');
    assert.equal(travelBefore.targetId, null, 'The destination has not been queued');
    scene().props.onSelectStellar(id);
    const directTravel = scene().props.stellarTravelRequest;
    assert.equal(directTravel.targetId, id, 'One marker activation queues the requested star');
    assert.equal(directTravel.sequence, travelBefore.sequence + 1, 'No intermediate selection/second travel action');
    assert.equal(card().props.open, false, 'Travel does not pop open Science & controls');
    assert.equal(scene().props.onStellarArrive(id, true, directTravel.ticket), true, 'Direct star travel resolves the authored route');
    scene().props.onScaleChange('STELLAR_SYSTEM');
    card().props.onToggle({ currentTarget: { open: true } });
    assert.equal(scene().props.neighborhoodRequest, 0);
    button(card(), 'LEAVE SYSTEM').props.onClick();
    assert.equal(scene().props.neighborhoodRequest, 1);
    assert.equal(scene().props.focusRequest.sequence, prev, 'Do not issue a Home focus request');
    const pivot = renderPosition(localStellarObjects.find((star) => star.id === id));
    const heading = pivot.clone().normalize().negate();
    const origin = rebase ? pivot.clone() : new THREE.Vector3();
    solarNeighborhood(id, pivot, heading, origin, 1920 / 855, pause, scene().props);
    assert.equal(u.get('spatialScale'), 'LOCAL_STELLAR');
    assert.equal(scene().props.arrivedStellarId, null);
    assert.equal(button(card(), 'LEAVE SYSTEM'), undefined);
    assert.ok(byClass(card(), 'local-stellar-intro'));
    assert.equal(byClass(u.render(), 'space-stage').props['data-solar-overview'], false);
  }
  let routeCases = 0;
  for (const aspect of [1920 / 855, 1366 / 768, 390 / 844, 0.2]) {
    const dir = new THREE.Vector3(0.6, 0.35, 0.8).normalize();
    solarNeighborhood(null, new THREE.Vector3(), dir, new THREE.Vector3(1800, 50, -200), aspect, true);
    routeCases += 1;
    for (const star of localStellarObjects.filter((star) => star.astrometry)) {
      const pivot = renderPosition(star), outward = pivot.clone().normalize();
      const tangent = new THREE.Vector3().crossVectors(outward, new THREE.Vector3(0, 1, 0)).normalize();
      for (const [i, heading] of [outward, outward.clone().negate(), tangent].entries()) {
        const origin = i === 0 ? new THREE.Vector3() : pivot.clone();
        solarNeighborhood(star.id, pivot, heading, origin, aspect, i === 1);
        routeCases += 1;
      }
    }
  }
  console.log('PASS Leave System: two actual stellar-marker controls with arrival/click/completion and ' + routeCases +
    ' production neighborhood route cases retain host position and reach LOCAL_STELLAR without a Home or Milky Way handoff. CPU/renderer-state only.');
}

// A real route click, not merely opening a disclosure, removes the Solar drawer
// before the renderer reports the new domain. Exercise the real Home handlers.
{
  const failures = [];
  const check = (name, callback) => {
    try { callback(); }
    catch (error) { failures.push(name + ': ' + error.message); }
  };
  const home = () => {
    const u = harness();
    u.set('scienceControlsOpen', true);
    const scene = () => nodes(u.render()).find(n => n.props?.onStellarArrive);
    const navigator = () => nodes(u.render()).find(
      n => n.type === imports['./GalaxyNavigator'].default);
    const galaxyHome = imports['./galaxies'].galaxyHome;
    const route = (label) => button(u.render(), label).props.onClick({
      currentTarget: { closest: () => null },
    });
    const worldsControl = () => button(u.render(), 'WORLDS');
    const rail = () => byClass(u.render(), 'quick-rail').props;
    const unavailable = () => {
      assert.equal(Boolean(worldsControl()), false, 'No Worlds button on departure');
      assert.equal(rail().hidden, true);
      assert.equal(rail().inert, true);
    };
    const closed = () => {
      assert.equal(worldsControl().props['aria-expanded'], false);
      assert.equal(rail().hidden, false);
      assert.equal(rail().inert, true);
    };
    return {
      u, scene, navigator, galaxyHome, route, worldsControl, rail, unavailable, closed,
    };
  };

  check('Solar to Local before scale', () => {
    const t = home();
    t.worldsControl().props.onClick();
    assert.equal(t.rail().inert, false);
    t.route('LOCAL NEIGHBORHOOD');
    assert.equal(t.scene().props.neighborhoodRequest, 1);
    assert.equal(t.u.get('spatialScale'), 'SYSTEM');
    t.unavailable();
    t.scene().props.onScaleChange('LOCAL_STELLAR');
    t.scene().props.onNeighborhoodReturn();
    t.unavailable();
    // A completed request number never acts as a persistent blocker, even if
    // the user later reaches Solar again by free zoom rather than the Home button.
    t.scene().props.onScaleChange('SYSTEM');
    t.closed();
  });

  check('Milky Way to Local while camera scale is still Solar', () => {
    const t = home();
    t.scene().props.onGalaxyState({ ...t.galaxyHome, active: true, view: 'milky-way' }, []);
    t.navigator().props.onNeighborhood();
    t.scene().props.onGalaxyState(t.galaxyHome, []);
    assert.equal(t.u.get('spatialScale'), 'SYSTEM');
    t.unavailable();
    t.scene().props.onScaleChange('LOCAL_STELLAR');
    t.scene().props.onNeighborhoodReturn();
    t.unavailable();
    t.route('SOLAR SYSTEM');
    t.scene().props.onScaleChange('SYSTEM');
    t.closed();
  });

  check('Cold Universe visit and scene-owned return', () => {
    const t = home();
    const travelMenu = nodes(t.u.render()).find(n => n.props?.label === 'Travel');
    travelMenu.props.onOpenChange(true);
    assert.ok(t.worldsControl(), 'opening Travel is not a visit');
    button(t.u.render(), 'CATALOG').props.onClick();
    assert.equal(t.rail().hidden, false, 'opening Catalog is not a visit');
    t.u.set('experienceMode', 'EXPLORE');
    assert.equal(button(t.u.render(), 'OBSERVATIONS'), undefined, 'No incomplete photo journey entry');
    t.route('UNIVERSE');
    assert.equal(t.u.get('galaxyState').active, false, 'renderer has not acknowledged yet');
    assert.equal(t.u.get('galaxyRequest').action, 'visit');
    assert.equal(t.u.get('galaxyRequest').id, 'atlas');
    t.unavailable();
    t.scene().props.onGalaxyState({ ...t.galaxyHome, active: true, loading: true, target: 'atlas' }, []);
    t.unavailable();
    t.scene().props.onGalaxyState(t.galaxyHome, []);
    t.closed();
  });

  check('Home cancels both unacknowledged departures; Solar flights retain Worlds', () => {
    const t = home();
    t.route('LOCAL NEIGHBORHOOD');
    t.route('SOLAR SYSTEM');
    t.closed();
    t.route('UNIVERSE');
    t.route('SOLAR SYSTEM');
    assert.equal(t.u.get('galaxyRequest').action, 'exit');
    t.closed();
    t.route('EARTH');
    assert.equal(t.u.get('travelTo').id, 'earth');
    t.closed();
  });
  assert.deepEqual(failures, [], failures.join('\n'));
}

// Switching into Universe carries exactly the same preference and common tools.
h.set('galaxyState', {
  ...imports['./galaxies'].galaxyHome,
  active: true,
  view: 'atlas',
});
tree = h.render();
panel = byClass(tree, 'scene-science-controls');
const galaxy = nodes(tree).find(
  (n) => n.type === imports['./GalaxyNavigator'].default,
);
assert.equal(panel.props.hidden, true);
assert.equal(panel.props.inert, true);
assert.equal(
  byClass(panel, 'scene-common-controls'),
  undefined,
  'No duplicate global utility contents in hidden local view',
);
assert.equal(galaxy.props.scienceControlsOpen, true);
for (const label of ['EDUCATION', 'Science library'])
  assert.ok(button(galaxy.props.commonControls, label));
assert.equal(button(galaxy.props.commonControls, 'WORLDS'), undefined);
assert.equal(byClass(tree, 'quick-rail').props.hidden, true);
assert.equal(button(galaxy.props.commonControls, 'HIDE HUD'), undefined);
assert.ok(button(galaxy.props.hideHudControl, 'HIDE HUD'));
assert.equal(
  button(galaxy.props.commonControls, 'PAUSE MOTION'),
  undefined,
  'Universe owns its motion/quality controls once',
);
const activeGuide = galaxy.props.cameraControls;
assert.equal(activeGuide.props.label, 'Controls');
assert.equal(
  nodes(tree).filter((n) => n.props?.label === 'Controls').length,
  0,
  'Local header has no second guide while Universe is active',
);
const graphicsPicker = (root) => nodes(root).find(
  (n) => n.type === 'select' && n.props['aria-label'] === 'Graphics quality',
);
const canonical = ['AUTO', 'ULTRA', 'HIGH', 'BALANCED'];
const options = (root) => nodes(root)
  .filter((n) => n.type === 'option')
  .map((n) => n.props.value);
assert.equal(graphicsPicker(activeGuide), undefined, 'Graphics is not buried in movement help');
assert.deepEqual(options(galaxy.props.qualityControl), canonical);
assert.equal(graphicsPicker(tree), undefined, 'Local picker is not mounted in Universe');
assert.equal(graphicsPicker(galaxy.props.commonControls), undefined);
const qualityPicker = graphicsPicker(galaxy.props.qualityControl);
const previousRequest = h.get('galaxyRequest');
for (const q of canonical) {
  qualityPicker.props.onChange({ currentTarget: { value: q } });
  assert.equal(h.get('graphicsQuality'), q);
  assert.equal(h.get('galaxyRequest'), previousRequest, 'Quality never issues navigation');
}
qualityPicker.props.onChange({ currentTarget: { value: 'DETAIL' } });
assert.equal(h.get('graphicsQuality'), 'BALANCED', 'Legacy rendering code is not a user tier');
h.set('galaxyState', imports['./galaxies'].galaxyHome);
assert.equal(graphicsPicker(h.render()).props.value, 'BALANCED', 'Same choice after returning local');
assert.deepEqual(options(byClass(h.render(), 'toolbar-quality')), canonical);
h.set('sceneUnavailable', true);
assert.equal(graphicsPicker(h.render()), undefined, 'Fallback has no misleading control');
h.set('sceneUnavailable', false);
for (const freeRoam of [true, false]) {
  h.set('galaxyState', {
    ...imports['./galaxies'].galaxyHome,
    active: true,
    view: 'atlas',
    freeRoam,
  });
  const text = normalize(
    nodes(h.render()).find(
      (n) => n.type === imports['./GalaxyNavigator'].default,
    ).props.cameraControls,
  );
  for (const expected of [
    'Click empty space in the 3D view or Tab to it.',
    'A moves left, D right, Q down, E up.',
    freeRoam ? 'turn in place' : 'circle the center of the view',
    'Right-drag or slide two fingers to pan.',
    'Press or hold = or + to zoom in',
    'to zoom out.',
    'hold the wheel and drag up or down.',
    'cancels a trip or goes back.',
  ])
    assert.ok(text.includes(expected), expected + ' not in: ' + text);
}
galaxy.props.onScienceControlsOpenChange(false);
h.set('galaxyState', imports['./galaxies'].galaxyHome);
assert.equal(
  byClass(h.render(), 'scene-science-controls').props.open,
  false,
  'Universe close persists on return',
);
for (const [name, value] of [
  ['minimalUi', true],
  ['educationOpen', true],
  ['experienceMode', 'CATALOG'],
]) {
  h.set(name, value);
  panel = byClass(h.render(), 'scene-science-controls');
  assert.equal(panel.props.hidden, true);
  assert.equal(panel.props.inert, true);
  h.set(name, name === 'experienceMode' ? 'EXPLORE' : false);
}
for (const initialOpen of [false, true]) {
  for (const key of ['Enter', ' ', 'Escape', 'Tab', 'w', 'ArrowDown']) {
    h.set('scienceControlsOpen', initialOpen);
    panel = byClass(h.render(), 'scene-science-controls');
    let prevented = 0,
      stopped = 0,
      focused = 0;
    const trigger = nodes(panel).find((n) => n.type === 'summary');
    trigger.props.ref.current = { focus() { focused++; } };
    panel.props.onKeyDown({
      key,
      currentTarget: { open: initialOpen },
      preventDefault() {
        prevented++;
      },
      stopPropagation() {
        stopped++;
      },
    });
    const dismiss = key === 'Escape' && initialOpen;
    assert.equal(prevented, dismiss ? 1 : 0);
    assert.equal(focused, dismiss ? 1 : 0);
    assert.equal(h.get('scienceControlsOpen'), dismiss ? false : initialOpen);
    assert.equal(stopped, key === 'Escape' && !initialOpen ? 0 : 1);
  }
}
for (const name of ['onPointerDown', 'onWheel']) {
  let stopped = 0;
  panel.props[name]({
    stopPropagation() {
      stopped++;
    },
    preventDefault() {
      assert.fail('Keep native scroll/click');
    },
  });
  assert.equal(stopped, 1);
}

// Exercise actual moved utility callbacks, not only their labels.
for (const universe of [false, true]) {
  const u = harness();
  u.set('scienceControlsOpen', true);
  u.set('galaxyState', {
    ...imports['./galaxies'].galaxyHome,
    active: universe,
    view: 'sgr-a',
  });
  const current = () => u.render();
  const scene = () =>
    nodes(current()).find(
      (n) => n.props?.onArrive && 'solarInspectionId' in n.props,
    );
  const navigator = () =>
    nodes(current()).find(
      (n) => n.type === imports['./GalaxyNavigator'].default,
    );
  const tools = () =>
    universe
      ? navigator().props.commonControls
      : byClass(current(), 'scene-common-controls');
  assert.equal(button(tools(), 'OBSERVATIONS'), undefined, 'Only full explorer and evidence remain public');
  assert.equal(u.get('galaxyState').active, universe);
  button(tools(), universe ? 'Science library' : 'SCIENCE').props.onClick();
  assert.equal(u.get('dataOpen'), true);
  nodes(current())
    .find(
      (n) => n.props?.label === 'Scientific evidence and visualization limits',
    )
    .props.onClose();
  assert.equal(u.get('dataOpen'), false);
  const request = u.get('galaxyRequest');
  assert.equal(button(tools(), 'HIDE HUD'), undefined, 'HUD action appears only in toolbar');
  button(universe ? navigator().props.hideHudControl : byClass(current(), 'explore-hud'), 'HIDE HUD').props.onClick();
  assert.equal(u.get('minimalUi'), true);
  assert.equal(
    u.get('galaxyState').active,
    universe,
    'Hide HUD never changes the reference frame',
  );
  assert.equal(u.get('galaxyRequest'), request, 'Hide HUD never queues exit');
  if (universe) {
    assert.equal(navigator().props.minimalUi, true);
  }
  byClass(current(), 'restore-ui').props.onClick();
  assert.equal(u.get('minimalUi'), false);
  assert.equal(u.get('scienceControlsOpen'), true);
  assert.equal(u.get('galaxyState').active, universe);
  if (universe) {
    navigator().props.onPause();
    assert.equal(u.get('pauseAnimations'), true);
    assert.equal(navigator().props.pauseMotion, true);
    navigator().props.onPause();
  } else {
    button(tools(), 'PAUSE MOTION').props.onClick();
    assert.equal(u.get('pauseAnimations'), true);
    button(tools(), 'RESUME MOTION').props.onClick();
    graphicsPicker(current())
      .props.onChange({ currentTarget: { value: 'ULTRA' } });
    assert.equal(u.get('graphicsQuality'), 'ULTRA');
  }
  if (universe) {
    assert.equal(button(tools(), 'WORLDS'), undefined);
    assert.equal(byClass(current(), 'quick-rail').props.inert, true);
    scene().props.onGalaxyState(imports['./galaxies'].galaxyHome, []);
  }
  const homeTools = byClass(current(), 'scene-common-controls');
  assert.equal(button(homeTools, 'WORLDS').props['aria-expanded'], false);
  button(homeTools, 'WORLDS').props.onClick();
  assert.equal(u.get('quickTravelOpen'), true);
  assert.equal(byClass(current(), 'quick-rail').props.inert, false);
  assert.equal(byClass(current(), 'quick-rail').props.hidden, false);
}
for (const label of ['EDUCATION', 'Catalog']) {
  const u = harness();
  u.set('scienceControlsOpen', true);
  u.set('galaxyState', {
    ...imports['./galaxies'].galaxyHome,
    active: true,
    view: 'atlas',
  });
  let tree = u.render();
  const galaxy = nodes(tree).find(
    (n) => n.type === imports['./GalaxyNavigator'].default,
  );
  // Opening either reading surface is not an implicit trip to a saved local
  // view. Only an explicit navigation action should queue an exit.
  assert.doesNotMatch(
    normalize(galaxy.props.commonControls),
    /Education opens in your saved Solar or local view/,
  );
  const priorGalaxy = u.get('galaxyState');
  const priorRequest = u.get('galaxyRequest');
  if (label === 'Catalog') galaxy.props.onCatalog();
  else button(galaxy.props.commonControls, label).props.onClick();
  assert.equal(u.get('galaxyRequest'), priorRequest);
  assert.equal(u.get('galaxyState'), priorGalaxy);
  tree = u.render();
  if (label === 'EDUCATION') {
    const education = nodes(tree).find(
      (n) => n.type === imports['./EducationPanel'].EducationPanel,
    );
    assert.ok(education);
    education.props.onClose();
    assert.equal(u.get('educationOpen'), false);
  } else {
    assert.equal(u.get('experienceMode'), 'CATALOG');
    const panel = nodes(tree).find((n) => n.type?.name === 'CatalogPanel');
    assert.equal(panel.props.open, true);
    panel.props.onClose();
    assert.equal(u.get('experienceMode'), 'EXPLORE');
  }
  assert.equal(u.get('galaxyRequest'), priorRequest);
  assert.equal(u.get('galaxyState'), priorGalaxy);
  assert.equal(u.get('scienceControlsOpen'), true);

  // The opposite path must still leave the Universe on deliberate local travel.
  if (label === 'Catalog') {
    galaxy.props.onCatalog();
    const planet = imports['./catalog'].catalogObjects.find((o) => o.id === 'proxima-centauri-b');
    const panel = nodes(u.render()).find((n) => n.type?.name === 'CatalogPanel');
    panel.props.onTravel(planet);
    assert.equal(u.get('stellarTravelRequest').targetId, planet.travelAnchorId);
    assert.equal(u.get('experienceMode'), 'EXPLORE');
  } else {
    button(galaxy.props.commonControls, label).props.onClick();
    const lesson = nodes(u.render()).find((n) => n.type === imports['./EducationPanel'].EducationPanel);
    const destination = { kind: 'world', id: 'earth' };
    lesson.props.onNavigate(destination);
    assert.equal(u.get('pendingReadingDestination'), destination);
  }
  assert.equal(u.get('galaxyRequest').action, 'exit');
}

// Library travel actions must leave Universe even when a same-host selection
// would otherwise skip the stellar-travel effect entirely.
for (const [action, id, sameHost] of [
  ['onWorld', 'earth', false],
  ['onStar', 'proxima-centauri', false],
  ['onStar', 'proxima-centauri', true],
]) {
  const u = harness();
  u.set('scienceControlsOpen', true);
  u.set('dataOpen', true);
  u.set('galaxyState', {
    ...imports['./galaxies'].galaxyHome,
    active: true,
    view: 'atlas',
  });
  if (sameHost) u.set('arrivedStellarId', id);
  const science = nodes(u.render()).find(
    (n) => n.type === imports['./ScienceTools'].ScienceTools,
  );
  assert.ok(science);
  science.props[action](id);
  assert.equal(
    u.get('galaxyRequest').action,
    'exit',
    action + ': explicit Universe exit',
  );
  assert.equal(u.get('dataOpen'), false);
  assert.equal(u.get('scienceControlsOpen'), true);
  if (action === 'onWorld') assert.equal(u.get('focusRequest').targetId, id);
  else if (sameHost) assert.equal(u.get('selectedStellarId'), id);
  else assert.equal(u.get('stellarTravelRequest').targetId, id);
}

// The duplicate shortcut strip was removed. The actual before-paint observer
// tracks the single HUD, including responsive height changes and window resize.
{
  const layout = home.body.statements.find(
    (n) =>
      ts.isExpressionStatement(n) &&
      ts.isCallExpression(n.expression) &&
      n.expression.expression.getText(ast) === 'useLayoutEffect' &&
      n.expression.arguments[0]?.getText(ast).includes('hud.getBoundingClientRect()'),
  ).expression.arguments[0];
  let bottom = 99.25, measuredHud, measuredContext;
  let resized, windowResize, disconnected = 0, nextFrame = 0;
  const pendingFrames = new Map();
  const observed = new Set();
  const hud = { getBoundingClientRect: () => ({ bottom }) };
  const code = ts.transpileModule('(' + layout.getText(ast) + ')', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const effect = vm.runInNewContext(code, {
    hudRef: { current: hud },
    setHudClearance: (value) => { measuredHud = value; },
    setLocalContextClearance: (value) => { measuredContext = value; },
    ResizeObserver: class {
      constructor(callback) { resized = callback; }
      observe(node) { observed.add(node); }
      disconnect() { disconnected++; }
    },
    window: {
      requestAnimationFrame(callback) {
        const id = ++nextFrame;
        pendingFrames.set(id, callback);
        return id;
      },
      cancelAnimationFrame(id) {
        assert.ok(pendingFrames.delete(id), 'Cleanup cancels the pending measurement');
      },
      addEventListener(event, callback) {
        assert.equal(event, 'resize');
        windowResize = callback;
      },
      removeEventListener(event, callback) {
        assert.equal(event, 'resize');
        assert.equal(callback, windowResize);
        windowResize = null;
      },
    },
  });
  const cleanup = effect();
  assert.ok(observed.has(hud));
  assert.equal(measuredHud, 110);
  assert.equal(measuredContext, 108);
  bottom = 160;
  resized();
  bottom = 190;
  resized();
  assert.equal(measuredHud, 110, 'Observer delivery does not synchronously reflow the HUD');
  assert.equal(pendingFrames.size, 1, 'Responsive observer deliveries coalesce');
  const callbacks = [...pendingFrames.values()];
  pendingFrames.clear();
  callbacks.forEach((fn) => fn());
  assert.equal(measuredHud, 200);
  assert.equal(measuredContext, 198, 'Wrapped HUD clears the disclosure');
  bottom = 79.05;
  windowResize();
  assert.equal(measuredHud, 90);
  assert.equal(measuredContext, 88, 'Narrowed HUD does not reserve the old gap');
  resized();
  assert.equal(pendingFrames.size, 1);
  cleanup();
  assert.equal(pendingFrames.size, 0, 'Unmounted HUD cannot receive a deferred measurement');
  assert.equal(disconnected, 1);
  assert.equal(windowResize, null);
}
const css = postcss.parse(
  readFileSync(new URL('../app/sceneFirst.css', import.meta.url), 'utf8'),
);
const declarations = (selector, property) => {
  let value;
  css.walkRules((n) => {
    if (n.selector.replace(/\s+/g, ' ').trim() === selector)
      n.walkDecls(property, (d) => {
        value = d.value;
      });
  });
  return value;
};
assert.equal(
  declarations('.solar-overview-science[hidden]', 'display'),
  'none',
);
assert.equal(declarations('.solar-overview-toggle', 'min-height'), '44px');
assert.equal(
  declarations('.system-intro > .solar-overview-details', 'overflow'),
  'auto',
);
assert.match(
  declarations('.system-intro > .solar-overview-details', 'max-height'),
  /--hud-clearance/,
);
assert.equal(
  declarations('.solar-overview-stats', 'grid-template-columns'),
  'repeat(3, minmax(0, 1fr))',
);
assert.equal(
  declarations(
    ".space-stage[data-solar-overview='true'] > .solar-scene .scene-scale:not(.stellar)",
    'display',
  ),
  'none',
);
assert.equal(
  declarations(
    '.scene-common-controls button, .scene-common-controls select',
    'min-height',
  ),
  '44px',
);
assert.equal(
  declarations('.system-intro.scene-science-controls', 'top'),
  'var(--scene-context-clearance, 144px)',
);
assert.equal(
  declarations('.system-intro.scene-science-controls', 'bottom'),
  'auto',
);
assert.equal(
  declarations('.system-intro.scene-science-controls', 'background'),
  'none',
);
assert.match(
  declarations('.destination-name', 'text-shadow'),
  /0 0 8px.*0 0 20px.*0 0 34px/s,
);
assert.equal(
  declarations(
    '.destination-name-trigger .destination-name-chevron',
    'transition',
  ),
  'none',
);
console.log(
  'PASS persistent Science and Controls: actual Home render and Scene release callbacks, all 9 worlds, Solar/local/destination contexts, all overview science and utilities, shared Universe preference and unique utilities, native disclosure/keyboard isolation, hidden HUD/catalog/education inertness, and responsive scroll/touch rules. Browser geometry and native input remain separate QA.',
);

await import('./verify-hidden-hud-restore.mjs');
await import('./verify-interior-exclusivity.mjs');

await import('./verify-local-camera-keyboard.mjs');

await import('./verify-canonical-overview-resize.mjs');
