import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import { atlasAnnotationBudget } from '../app/galaxyLabelLayout.ts';

const source = readFileSync(
  new URL('../app/ScenePopover.tsx', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
});
const exports = {};
let focused = 0;
let changed = [];
const listeners = new Map();
let cleanup;
class TestNode {}
const rootNode = { contains: (n) => n.inside === true };
const refs = [
  { current: rootNode },
  {
    current: {
      focus() {
        focused++;
      },
    },
  },
];
let cursor = 0;
vm.runInNewContext(compiled.outputText, {
  exports,
  Node: TestNode,
  document: {
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  },
  require(name) {
    if (name === 'react/jsx-runtime') return jsx;
    if (name === 'react')
      return {
        useId: () => ':verified:',
        useRef: () => refs[cursor++],
        useEffect: (fn) => {
          cleanup = fn();
        },
      };
    throw Error(name);
  },
});
for (const open of [false, true]) {
  cursor = 0;
  changed = [];
  const el = exports.ScenePopover({
    label: 'Controls',
    open,
    onOpenChange: (v) => changed.push(v),
    children: 'preserved controls',
  });
  const [button, panel] = el.props.children;
  assert.equal(button.props['aria-expanded'], open);
  assert.equal(button.props['aria-controls'], panel.props.id);
  assert.equal(panel.props.hidden, !open);
  assert.equal(panel.props.children, 'preserved controls');
  button.props.onClick();
  assert.deepEqual(changed, [!open]);
  changed = [];
  let prevented = 0,
    stopped = 0;
  el.props.onKeyDown({
    key: 'Escape',
    preventDefault() {
      prevented++;
    },
    stopPropagation() {
      stopped++;
    },
  });
  assert.equal(prevented, open ? 1 : 0);
  assert.equal(stopped, open ? 1 : 0);
  assert.equal(focused, open ? 1 : 0);
  if (open) {
    assert.deepEqual(changed, [false]);
    changed = [];
    const inside = new TestNode();
    inside.inside = true;
    listeners.get('pointerdown')({ target: inside });
    assert.deepEqual(changed, []);
    listeners.get('pointerdown')({ target: new TestNode() });
    assert.deepEqual(changed, [false]);
    cleanup();
    assert.equal(listeners.size, 0);
  }
}
cursor = 0;
const wideTravel = exports.ScenePopover({
  label: 'Travel',
  open: false,
  inline: true,
  onOpenChange() { assert.fail('Inline routes are not a closable popover'); },
  children: 'six ordinary destination actions',
});
assert.equal(wideTravel.props.children[0].props.hidden, true);
assert.equal(wideTravel.props.children[1].props.hidden, false);
assert.equal(listeners.size, 0);
const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
for (const label of ['Travel'])
  assert.ok(page.includes(`ScenePopover`) && page.includes(`label="${label}"`));
for (const text of [
  'CATALOG',
  'WORLDS',
  'SCIENCE',
  'EDUCATION',
  'HIDE HUD',
  'PAUSE MOTION',
  'Graphics quality',
])
  assert.ok(page.includes(text));
assert.ok(page.includes('compact-object-dock'));
assert.doesNotMatch(page, /UniverseLoader|openObservations|>\s*OBSERVATIONS\s*</);
assert.ok(
  page.split('label="Controls"').length === 2,
  'One shared camera and quality disclosure definition',
);
assert.ok(page.includes('Science and Controls'));
assert.ok(page.includes('Red false-color activity'));
assert.ok(
  page.includes('querySelector<HTMLButtonElement>') &&
    page.includes("':scope > button:not([hidden])'"),
  'Return focus is a visible disclosure trigger, not a hidden route',
);
console.log(
  'PASS Solar/Local disclosures: controlled visibility, preserved content, Escape/focus, outside-click cleanup, route return focus and all tool labels. Browser geometry and real input still required.',
);

for (const [w, h] of [
  [390, 844],
  [844, 390],
  [700, 600],
  [1280, 720],
  [1920, 855],
]) {
  const b = atlasAnnotationBudget(w, h);
  assert.ok(Number.isInteger(b) && b >= 4 && b <= 14);
  assert.equal(b, atlasAnnotationBudget(h, w));
}
assert.equal(atlasAnnotationBudget(700, 600), 4);
assert.equal(atlasAnnotationBudget(1920, 855), 14);
assert.equal(atlasAnnotationBudget(NaN, 0), 4);
