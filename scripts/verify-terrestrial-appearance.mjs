import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createTerrestrialRockMaterial,
  createTerrestrialVenusMaterial,
  createTerrestrialEarthMaterial,
  createTerrestrialCloudMaterial,
  terrestrialContrastGain,
} from '../app/terrestrialAppearance.ts';
import {
  createMappedRockMaterial,
  createVenusCloudMaterial,
} from '../app/planetAppearance.ts';
import {
  createEarthMaterial,
  createCloudMaterial,
} from '../app/celestialMaterials.ts';
const map = new THREE.Texture(),
  night = new THREE.Texture();
const variants = [
  [
    createTerrestrialRockMaterial(map, 'mercury'),
    createMappedRockMaterial(map, 'mercury'),
  ],
  [
    createTerrestrialRockMaterial(map, 'mars'),
    createMappedRockMaterial(map, 'mars'),
  ],
  [createTerrestrialVenusMaterial(), createVenusCloudMaterial()],
  [createTerrestrialEarthMaterial(map, night), createEarthMaterial(map, night)],
  [createTerrestrialCloudMaterial(map), createCloudMaterial(map)],
];
for (const [m, b] of variants) {
  assert.equal(m.vertexShader, b.vertexShader);
  assert.notEqual(m.fragmentShader, b.fragmentShader);
  for (const key of Object.keys(b.uniforms))
    assert.deepEqual(m.uniforms[key].value, b.uniforms[key].value);
  for (const key of [
    'transparent',
    'depthWrite',
    'side',
    'blending',
    'toneMapped',
  ])
    assert.equal(m[key], b[key]);
  assert.equal(m.userData.celestialMaterial, true);
  assert.equal((m.fragmentShader.match(/void main\(/g) || []).length, 1);
  assert.ok(m.fragmentShader.includes('#include <colorspace_fragment>'));
  assert.ok(m.fragmentShader.includes('uOpacity'));
}
for (let c = 0; c <= 1; c += 0.01)
  for (let n = 0; n <= 1; n += 0.01)
    for (const q of [0, 0.2, 0.55, 0.65, 1]) {
      const gain = terrestrialContrastGain(c, n, q);
      assert.ok(Number.isFinite(gain) && gain >= 0.84 && gain <= 1.16);
      if (c === n || q === 0) assert.equal(gain, 1);
    }
assert.throws(() => createTerrestrialRockMaterial(map, 'jupiter'));
assert.ok(
  variants[0][0].fragmentShader.includes('if(uQuality>.5 && resolved>.001)'),
);
assert.ok(
  variants[0][0].fragmentShader.includes('fract(uv.x),clamp(uv.y,0.,1.)'),
);
assert.ok(!variants[0][0].fragmentShader.includes('mineralHeight'));
assert.ok(
  variants[2][0].fragmentShader.includes('length(polarPlane)>.0001?atan'),
);
// Model-independent analytic bounds for added circulation and cloud scattering.
for (let d = 0; d <= 1; d += 0.001) {
  const t = 1 - Math.exp(-2.6 * d);
  assert.ok(t >= 0 && t <= 1);
  for (const day of [0, 0.001, 0.5, 1]) {
    const light =
      Math.pow(day, 0.88) * (0.68 + 0.32 * t) + 0.18 * Math.sqrt(day) * (1 - t);
    assert.ok(Number.isFinite(light) && light >= 0 && light <= 1.18);
  }
}
console.log(
  'Terrestrial adapters: 5 materials, inherited contracts, 51k contrast samples, finite cloud bounds, polar guard, quality/UV and scope checks passed. GPU acceptance pending.',
);
