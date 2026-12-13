import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AtlasPickGesture,
  atlasApproachIntent,
  projectedCoreScore,
} from '../app/atlasNavigationIntent.ts';
const e = (extra = {}) => ({
  pointerId: 1,
  isPrimary: true,
  button: 0,
  clientX: 100,
  clientY: 100,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
});
const g = new AtlasPickGesture();
g.start(e());
assert.equal(g.finish(e()), true);
for (const extra of [
  { button: 1 },
  { button: 2 },
  { ctrlKey: true },
  { shiftKey: true },
  { altKey: true },
  { metaKey: true },
  { isPrimary: false },
]) {
  g.start(e(extra));
  assert.equal(g.finish(e(extra)), false);
}
// Old <=6px predicate falsely treated this small orbit as a click.
g.start(e());
g.move(e({ clientX: 105 }));
assert.equal(g.finish(e({ clientX: 105 })), false);
// Whole path, not just endpoint: out and back is never a click.
g.start(e());
g.move(e({ clientX: 150 }));
assert.equal(g.finish(e()), false);
g.start(e());
g.start(e({ pointerId: 2, isPrimary: false }));
assert.equal(g.finish(e()), false);
g.start(e());
g.cancel();
assert.equal(g.finish(e()), false);
g.start(e());
assert.equal(g.finish(e({ pointerId: 2 })), false);
// Pure orbit approaches off-axis neighbor but retains pivot radius.
const previousCamera = [0, 0, 20],
  camera = [2, 0, Math.sqrt(396)],
  neighbor = [5, 0, 0];
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
assert.ok(dist(camera, neighbor) < dist(previousCamera, neighbor));
assert.equal(atlasApproachIntent(20, 20, false, false), false);
assert.equal(atlasApproachIntent(20, 20 + 1e-12, false, false), false);
assert.equal(atlasApproachIntent(20, 19, false, false), true); // wheel/pinch/middle
assert.equal(atlasApproachIntent(20, 21, false, false), false); // retreat
assert.equal(atlasApproachIntent(20, 20, true, false), true); // W
assert.equal(atlasApproachIntent(20, 20, false, true), true); // +
assert.equal(atlasApproachIntent(null, 20, false, false), false);
assert.ok(
  projectedCoreScore({ x: 0, y: 0, z: 0 }, 500, 400, 1000, 800) <
    projectedCoreScore({ x: 0.1, y: 0, z: 0 }, 500, 400, 1000, 800),
);
for (const core of [
  { x: 0, y: 0, z: 2 },
  { x: 2, y: 0, z: 0 },
  { x: NaN, y: 0, z: 0 },
])
  assert.equal(projectedCoreScore(core, 500, 400, 1000, 800), Infinity);
const source = readFileSync(
  new URL('../app/GalaxyDomain.ts', import.meta.url),
  'utf8',
);
assert.match(source, /atlasApproachIntent\(\s*this\.previousAtlasRadius/);
assert.match(source, /projectedCoreScore\(\s*core/);
for (const name of ['pointermove', 'pointercancel', 'lostpointercapture']) {
  assert.ok(source.includes(`addEventListener('${name}'`));
  assert.ok(source.includes(`removeEventListener('${name}'`));
}
console.log(
  'Atlas gesture, projected-core selection and approach intent regressions passed (CPU/source only).',
);
