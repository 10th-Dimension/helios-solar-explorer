// Standalone Node test: exercise the real navigator callbacks and Three camera.
// Time, browser APIs and React hooks are controlled here; this is not a paint test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as React from 'react';

// Load app modules in this test process only, including extensionless TS imports.
const hooks = {
  ...React,
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: current => ({ current }),
  useEffect() {}, useLayoutEffect() {}, useCallback: fn => fn,
};
const loadApp = createRequire(import.meta.url);
loadApp.extensions['.css'] = () => {};
loadApp.extensions['.ts'] = loadApp.extensions['.tsx'] = (mod, fileName) => {
  const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  });
  const load = mod.require.bind(mod);
  mod.require = id => id === 'react' ? hooks : load(id);
  mod._compile(outputText, fileName);
};

const Navigator = loadApp('../app/GalaxyNavigator.tsx').default;
let now = 100;
Object.defineProperty(globalThis, 'performance', { value: { now: () => now } });
globalThis.window = new EventTarget();
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = Object.assign(new EventTarget(), {
  querySelector: () => null, elementFromPoint: () => null,
  createElementNS: () => new EventTarget(),
});
const { GalaxyDomain } = loadApp('../app/GalaxyDomain.ts');
function elements(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(elements);
  return [tree, ...elements(tree.props?.children)];
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const phone = width === 390;
  const canvas = Object.assign(new EventTarget(), {
    style: {}, dataset: {}, ownerDocument: document, clientWidth: width, clientHeight: height,
    getAttribute: () => null, setAttribute() {}, removeAttribute() {},
    getBoundingClientRect: () => ({ x: 0, y: 0, top: 0, left: 0, width, height, right: width, bottom: height }),
  });
  let state, labels;
  const exits = [];
  const domain = new GalaxyDomain(canvas, phone, (next, marks) => {
    state = next;
    labels = marks;
  }, inward => exits.push(inward));
  const command = (action, id) => domain.command({ action, id });
  const tick = ms => { now += ms; domain.update(now, false, width, height); };
  const single = match => {
    const found = elements(Navigator({
      state, labels, command, scienceControlsOpen: !phone,
      phoneActions: phone ? 'Phone' : undefined,
    })).filter(node => match(node.props));
    assert.equal(found.length, 1, match.toString());
    return found[0].props;
  };
  const status = expected => {
    const live = single(p => p.className === 'galaxy-status');
    assert.equal(live.role, 'status');
    assert.equal(live['aria-live'], 'polite');
    assert.equal(live.children, expected);
  };
  const approach = () => single(p => p['aria-label'] === 'Approach Sun / local neighborhood').onClick();
  const cancel = () => single(p => p.children === 'Cancel travel').onClick();
  const local = 'Traveling to Local Neighborhood';
  domain.activate();
  try {
    command('visit', 'milky-way');
    status('Traveling to Milky Way');
    tick(6000);
    status('Exploring Milky Way');
    const before = domain.camera.position.clone();
    approach();
    status(local);
    tick(150);
    command('quality');
    status(local);
    cancel();
    status('Exploring Milky Way');
    assert.ok(domain.camera.position.distanceTo(before) < 1e-6);
    // A real Milky Way recenter also has target === view; it is not a Sun handoff.
    command('reset');
    status('Traveling to Milky Way');
    cancel();
    single(p => p['data-galaxy-route'] === 'sun').onClick({ detail: 0 });
    status(local);
    command('visit', 'atlas');
    status('Traveling to intergalactic atlas');
    cancel();
    status('Exploring Milky Way');
    approach();
    tick(479);
    status(local);
    assert.deepEqual(exits, []);
    tick(1);
    assert.deepEqual(exits, [true]);
  } finally {
    domain.dispose();
  }
}
console.log('Sun handoff: desktop and phone button + marker, quality, cancel, retarget, arrival and normal Milky Way labels passed.');
