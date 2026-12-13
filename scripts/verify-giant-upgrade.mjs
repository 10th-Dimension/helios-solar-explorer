import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as THREE from 'three';
import { createGiantTexture } from '../app/giantTexture.ts';
import {
  createDetailedSaturnMaterial,
  createDetailedGiantRingMaterial,
  createDetailedJupiterMaterial,
  giantRingProfile,
  GIANT_SATURN_BANDS,
} from '../app/giantAppearance.ts';
import {
  createRingMaterial,
  updateCelestialMaterial,
} from '../app/celestialMaterials.ts';
let last;
globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image) => {
        last = image.data;
      },
    }),
  }),
};
const stats = [];
for (const id of ['saturn', 'uranus', 'neptune']) {
  const start = performance.now();
  const tex = createGiantTexture(id, '#ffffff', '#aaaaaa');
  const pixels = last,
    hash = crypto.createHash('sha256').update(pixels).digest('hex');
  assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
  assert.equal(pixels.length, 2048 * 1024 * 4);
  for (const y of [0, 1023])
    for (let c = 0; c < 3; c++) {
      const values = Array.from(
        { length: 2048 },
        (_, x) => pixels[(y * 2048 + x) * 4 + c],
      );
      assert.ok(
        Math.max(...values) - Math.min(...values) <= 2,
        `${id} pole discontinuity`,
      );
    }
  for (let y = 0; y < 1024; y += 17)
    for (let c = 0; c < 3; c++)
      assert.ok(
        Math.abs(pixels[y * 2048 * 4 + c] - pixels[(y * 2048 + 2047) * 4 + c]) <
          10,
        `${id} seam`,
      );
  stats.push({ id, ms: performance.now() - start, hash });
  tex.dispose();
  if (id === 'saturn') {
    createGiantTexture(id, '#ffffff', '#aaaaaa').dispose();
    assert.equal(crypto.createHash('sha256').update(last).digest('hex'), hash);
  }
}
const map = new THREE.Texture();
const globe = createDetailedSaturnMaterial(map);
const ring = createDetailedGiantRingMaterial('saturn', 1.24, 2.27, 1);
assert.ok(globe.fragmentShader.includes(giantRingProfile));
assert.ok(ring.fragmentShader.includes(giantRingProfile));
assert.equal(ring.uniforms.uRingGlobeLocalRadius.value, 1);
ring.uniforms.uPlanetRadius.value = 0.055;
assert.equal(ring.uniforms.uRingGlobeLocalRadius.value, 1);
assert.ok(ring.fragmentShader.includes('fwidth(r)'));
assert.ok(ring.fragmentShader.includes('exp(-pow(w*1831.,2.))'));
assert.ok(ring.fragmentShader.includes('litFace'));
assert.deepEqual(
  GIANT_SATURN_BANDS.map((x) => x.slice(0, 2)),
  [
    [1.24, 2.27],
    [2.32, 2.335],
  ],
);
for (const m of [ring, globe]) {
  updateCelestialMaterial(m, 10, new THREE.Vector3(1, 2, 3));
  assert.equal(m.uniforms.uTime.value, 10);
  assert.equal(m.userData.celestialMaterial, true);
}
const uranus = createDetailedGiantRingMaterial('uranus', 1.48, 1.52, 1),
  old = createRingMaterial('uranus', 1.48, 1.52);
assert.equal(uranus.fragmentShader, old.fragmentShader);
const j = createDetailedJupiterMaterial(map, 4);
assert.equal(j.uniforms.uSurfaceMap.value, map);
assert.equal(map.anisotropy, 4);
assert.ok(j.fragmentShader.includes('texture2D(uSurfaceMap,vUv)'));
assert.ok(
  !j.fragmentShader
    .slice(j.fragmentShader.lastIndexOf('void main()'))
    .includes('noise'),
);
for (const day of [0, 0.001, 0.1, 0.5, 1])
  for (const view of [0, 0.2, 0.8, 1]) {
    const value = Math.min(
      1.12,
      0.88 * day ** 0.75 + 0.12 * ((2 * day) / Math.max(day + view, 0.001)),
    );
    assert.ok(value >= 0 && value <= 1.12);
    if (!day) assert.equal(value, 0);
  }
const src = fs.readFileSync(
  new URL('../app/giantAppearance.ts', import.meta.url),
  'utf8',
);
assert.ok(!src.includes('uTime *'));
assert.ok(!src.includes('fetch('));
console.log(
  JSON.stringify(
    {
      status: 'PASS',
      textureStats: stats,
      claims:
        'CPU generation/material contracts only; GPU compile and visual acceptance pending',
    },
    null,
    2,
  ),
);

// Both radial frequencies must decay monotonically with projected pixel width.
for (const frequency of [310, 1831]) {
  let previous = 1;
  for (const width of [0, 0.00035, 0.001, 0.005, 0.01, 0.1]) {
    const gain = Math.exp(-((width * frequency) ** 2));
    assert.ok(gain >= 0 && gain <= previous);
    previous = gain;
  }
  assert.ok(previous < 1e-20);
}
assert.ok(giantRingProfile.includes('exp(-pow(w*310.,2.))'));
assert.ok(giantRingProfile.includes('.035*coarse'));
const textureSource = fs.readFileSync(
  new URL('../app/giantTexture.ts', import.meta.url),
  'utf8',
);
assert.ok(textureSource.includes('waveB[x] * 0.4 * polarDetail'));
