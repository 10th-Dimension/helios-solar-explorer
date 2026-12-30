import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const require = createRequire(path.join(root, 'package.json'));
const ts = require('typescript');
const page = readFileSync(path.join(root, 'app', 'page.tsx'), 'utf8');
const anchor = page.indexOf('const hud = hudRef.current;');
assert.notEqual(anchor, -1, 'Missing real HUD measurement hook');
const start = page.lastIndexOf('useLayoutEffect(() => {', anchor);
const end = page.indexOf('}, []);', anchor);
assert(
  start > 0 && end > anchor,
  'Cannot find complete HUD measurement effect',
);
const hook = ts.transpileModule(page.slice(start, end + '}, []);'.length), {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
}).outputText;

let bottom = 75.5,
  cleanup,
  onResize,
  callback,
  observed,
  disconnected = false,
  nextId = 0;
const header = { getBoundingClientRect: () => ({ bottom }) };
const rafs = new Map(),
  cancelled = [],
  hud = [],
  local = [];
let duringDelivery = false;
const record = (array, value) => {
  assert(
    !duringDelivery,
    'A clearance state write occurred inside the native ResizeObserver delivery',
  );
  array.push(value);
};
const window = {
  requestAnimationFrame(fn) {
    const id = ++nextId;
    rafs.set(id, fn);
    return id;
  },
  cancelAnimationFrame(id) {
    cancelled.push(id);
    rafs.delete(id);
  },
  addEventListener(name, fn) {
    assert.equal(name, 'resize');
    assert(!onResize);
    onResize = fn;
  },
  removeEventListener(name, fn) {
    assert.equal(name, 'resize');
    assert.equal(onResize, fn);
    onResize = undefined;
  },
};
const ResizeObserver = class {
  constructor(fn) {
    callback = fn;
  }
  observe(element) {
    observed = element;
  }
  disconnect() {
    disconnected = true;
  }
};
vm.runInNewContext(hook, {
  useLayoutEffect(fn) {
    cleanup = fn();
  },
  hudRef: { current: header },
  window,
  ResizeObserver,
  setHudClearance: (v) => record(hud, v),
  setLocalContextClearance: (v) => record(local, v),
});
assert.equal(observed, header);
assert.equal(hud.at(-1), 86);
assert.equal(local.at(-1), 84);
assert.equal(rafs.size, 0, 'Initial HUD clearance is measured synchronously');
function deliver() {
  duringDelivery = true;
  try {
    callback([], {});
  } finally {
    duringDelivery = false;
  }
}
function frame() {
  const events = [...rafs];
  rafs.clear();
  for (const [, fn] of events) fn();
}
bottom = 81.25;
deliver();
bottom = 82;
deliver();
assert.equal(hud.length, 1);
assert.equal(local.length, 1);
assert.equal(rafs.size, 1, 'Repeated callbacks before paint coalesce');
frame();
assert.equal(hud.at(-1), 92);
assert.equal(local.at(-1), 90);
assert.equal(hud.length, 2);
bottom = 120.125;
onResize();
assert.equal(hud.at(-1), 131);
assert.equal(local.at(-1), 129);
bottom = 128;
deliver();
const [pending] = rafs.keys();
cleanup();
assert.equal(disconnected, true);
assert.equal(onResize, undefined);
assert.deepEqual(cancelled, [pending]);
assert.equal(rafs.size, 0);
frame();
assert.equal(hud.length, 3);
assert.equal(local.length, 3);
console.log(
  'Verified the actual HUD effect: immediate initial/resize geometry, coalesced latest clearance at +10/+8 outside native observer delivery, and cancellation on unmount.',
);
