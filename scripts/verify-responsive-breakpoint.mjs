import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const path = new URL('../app/page.tsx', import.meta.url);
const text = readFileSync(path, 'utf8');
const source = ts.createSourceFile('page.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback;
const visit = node => {
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'useLayoutEffect') {
    const cb = node.arguments[0];
    if (cb && cb.getText(source).includes("window.matchMedia('(max-width: 550px)')")) {
      assert.equal(callback, undefined, 'Only one component owns responsive mode');
      callback = cb;
    }
  }
  ts.forEachChild(node, visit);
};
visit(source);
assert.ok(callback, 'The test exercises the actual component breakpoint subscription');

function events() {
  const listeners = new Map();
  return {
    addEventListener(n, h) { if (!listeners.has(n)) listeners.set(n, new Set()); listeners.get(n).add(h); },
    removeEventListener(n, h) { listeners.get(n)?.delete(h); },
    emit(n) { for (const f of listeners.get(n) || []) f(); },
    count(n) { return listeners.get(n)?.size || 0; },
  };
}
for (const [initialCoarse, screenWidth, screenHeight, touchPhone] of [
  [false, 1440, 900, false],
  [true, 768, 1024, false],
  [true, 390, 844, true],
]) {
  const narrow = { ...events(), matches: false };
  const touch = { ...events(), matches: initialCoarse };
  const win = { ...events(), screen: { width: screenWidth, height: screenHeight }, matchMedia(query) {
    if (query === '(pointer: coarse)') return touch;
    if (query === '(max-width: 550px)') return narrow;
    throw new Error('Unexpected media query ' + query);
  }};
  let phone, hubOpen = true;
  const register = runInNewContext('(' + callback.getText(source) + ')', {
    window: win, setPhone: value => {phone = value;}, setHubOpen: value => {hubOpen = value;},
  });
  const cleanup = register();
  assert.equal(phone, touchPhone, 'Wide initial layout reflects physical touch phone only');
  // Simulate a real browser delivering resize BEFORE its media queries reflect the new size.
  win.emit('resize'); narrow.matches = true; narrow.emit('change');
  assert.equal(phone, true, 'A single late media change activates compact controls without another resize');
  hubOpen = true;
  win.emit('resize'); narrow.matches = false; narrow.emit('change');
  assert.equal(phone, touchPhone, 'A single reverse crossing does not leave stale compact ownership');
  if (!touchPhone) assert.equal(hubOpen, false, 'Returning to desktop closes the compact hub');
  touch.matches = false; touch.emit('change'); assert.equal(phone, false);
  assert.deepEqual([touch.count('change'), narrow.count('change'), win.count('resize')], [1,1,1]);
  cleanup();
  assert.deepEqual([touch.count('change'), narrow.count('change'), win.count('resize')], [0,0,0], 'Unmount removes all three subscriptions');
  narrow.matches = true; narrow.emit('change'); win.emit('resize'); assert.equal(phone, false);
}
console.log('Actual responsive subscription passes delayed media updates, reverse crossings, touch/tablet/phone detection and listener cleanup.');
