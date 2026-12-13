import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import {
  GALAXY_STAR_PREFIX,
  galaxyStarTailOpacity,
  galaxyStarDrawCount,
  galaxyStarPixelScale,
} from '../app/galaxyStarSampling.ts';
import { galaxyCatalog } from '../app/galaxies.ts';
import { galaxyParticles } from '../app/galaxyModel.ts';

assert.equal(GALAXY_STAR_PREFIX, 8000);
for (const count of [0, 2000, 2400, 4000, 8000, 48000, 125000]) {
  const tail = new Uint8Array(count).fill(1, GALAXY_STAR_PREFIX);
  assert.equal(tail.byteLength, count);
  assert.equal(
    tail.reduce((a, b) => a + b, 0),
    Math.max(0, count - 8000),
  );
  let last = 1;
  for (let distance = 0; distance <= 100; distance += 0.125) {
    const opacity = galaxyStarTailOpacity(distance);
    assert(opacity >= 0 && opacity <= 1 && opacity <= last);
    last = opacity;
    const draw = galaxyStarDrawCount(count, distance);
    assert(draw <= count && draw >= Math.min(count, 8000));
    if (draw < count)
      assert.equal(opacity, 0, 'A star may be culled only when invisible');
    if (distance <= 48) assert.equal(opacity, 1);
    if (distance >= 60) assert.equal(opacity, 0);
  }
  assert.equal(galaxyStarDrawCount(count, 60), Math.min(count, 8000));
}
assert.equal(galaxyStarTailOpacity(54), 0.5);
assert(galaxyStarTailOpacity(48) - galaxyStarTailOpacity(48.001) < 1e-7);
assert(galaxyStarTailOpacity(59.999) - galaxyStarTailOpacity(60) < 1e-7);
for (const fov of [30, 42, 45, 70])
  for (const zoom of [1, 1.5]) {
    const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.005, 2000);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    for (const height of [640, 1000])
      for (const ratio of [1, 1.25, 1.6, 1.75, 2]) {
        const expected =
          (height * ratio * zoom) / (2 * Math.tan((fov * Math.PI) / 360));
        assert(
          Math.abs(
            galaxyStarPixelScale(
              height * ratio,
              camera.projectionMatrix.elements[5],
            ) - expected,
          ) < 1e-9,
        );
      }
  }
for (const id of ['milky-way', 'm31', 'm87', 'm82']) {
  const g = galaxyCatalog.find((g) => g.id === id);
  assert(g, id);
  const prefix = galaxyParticles(g, 8000, 'stars'),
    detail = galaxyParticles(g, 125000, 'stars');
  for (const [attribute, width] of [
    ['positions', 3],
    ['colors', 3],
    ['sizes', 1],
  ])
    assert.deepEqual(
      detail[attribute].subarray(0, 8000 * width),
      prefix[attribute],
    );
}
const source = readFileSync('app/GalaxyDomain.ts', 'utf8');
assert(source.includes('renderer.getCurrentViewport(viewport)'));
assert(source.includes('camera.projectionMatrix.elements[5]'));
assert(!source.includes('this.pixels'));
assert(!source.includes('Math.min(devicePixelRatio, 2)'));
assert(source.includes('vDetailOpacity=mix(1.,detailOpacity,detailTail)'));
assert(source.includes('max(0.00001,-p.z),.65,3.4)'));
const digest = (text) =>
  createHash('sha256').update(text.replace(/\s+/g, '')).digest('hex');
// Reviewed v11 compositor guard: preserve native host stars before the bounded nebula overlay.
const native = source.slice(
  source.indexOf('// Dust/emission can use'),
  source.indexOf('if (blackHole && this.lens)'),
);
const topology = source.slice(
  source.indexOf('function galaxyMesh('),
  source.indexOf('export type GalaxyLabel'),
);
const expected = {
  native: '2ae1a80527987be486a6e416e1f1bdbde2bc75da99587cce010d33b7da2df73d',
  topology: 'bdcb785a2c76ed3659d66d49a284bd1bc412185995c55eda4997a36c4f0d9546',
};
// The galaxy model topology stays at v10; overlay state/alpha behavior has its own test.
assert(native.includes('nebulaVolumes.forEach((o) => (o.visible = false))'));
assert(
  native.includes('points.forEach((o) => (o.visible = !nebulaPoints.has(o)))'),
);
assert(
  native.indexOf('renderer.render(this.scene, this.camera)') <
    native.lastIndexOf('if (nebulaCompositing)'),
);
assert(native.includes('finally {'));
assert.equal(digest(native), expected.native);
assert.equal(digest(topology), expected.topology);
console.log(
  'Galaxy star polish: actual viewport/FOV projection, stable 8000-star prefixes, continuous bounded tail fade, fixed draw budgets and reviewed native-star/nebula overlay and unchanged galaxy model topology pass.',
);
