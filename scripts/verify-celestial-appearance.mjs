import assert from 'node:assert/strict';
import * as THREE from 'three';
import { stellarObjects } from '../app/stellar.ts';
import {
  stellarAppearanceProfile,
  createStellarSurface,
  createStellarActivity,
} from '../app/stellarAppearance.ts';
import { createHomeSurface, createHomeLoops } from '../app/solarObservatory.ts';
import {
  createVenusCloudMaterial,
  createMappedRockMaterial,
  createIllustrativeExoplanetMaterial,
  PLANET_MAPS,
} from '../app/planetAppearance.ts';
import fs from 'node:fs';
const materials = [];
for (const object of stellarObjects) {
  const profile = stellarAppearanceProfile(object);
  const m = createStellarSurface(object);
  materials.push(m);
  assert.ok(m.fragmentShader.includes('uTime*.17'));
  assert.equal(m.uniforms.uTint.value.getHex(), profile.tint.getHex());
  assert.equal(m.userData.appearanceKind, profile.kind);
  assert.equal(profile.phase, stellarAppearanceProfile(object).phase);
  if (object.objectClass !== 'STAR') assert.equal(profile.activity, 0);
}
for (const id of ['proxima-centauri', 'sirius-a', 'sirius-b']) {
  const object = stellarObjects.find((o) => o.id === id);
  const effect = createStellarActivity(object, 1);
  if (id === 'proxima-centauri') {
    assert.ok(effect);
    assert.equal(effect.group.children.length, 37);
    for (const m of effect.materials) {
      assert.equal(m.depthWrite, false);
      assert.ok(m.uniforms.uTime);
      m.dispose();
    }
    for (const g of effect.geometries) g.dispose();
  } else {
    assert.equal(
      effect.group.children.length,
      1,
      'Non-convective stars get optical halo only',
    );
    effect.materials.forEach((m) => m.dispose());
    effect.geometries.forEach((g) => g.dispose());
  }
}
const wolf = stellarAppearanceProfile(
  stellarObjects.find((o) => o.id === 'wolf-359'),
);
const proxima = stellarAppearanceProfile(
  stellarObjects.find((o) => o.id === 'proxima-centauri'),
);
assert.equal(
  wolf.tint.getHex(),
  proxima.tint.getHex(),
  'dM prefix must use the M-star hue',
);
assert.equal(wolf.activity, proxima.activity);
const home = createHomeSurface();
assert.ok(home.fragmentShader.includes('activeRegion'));
materials.push(home);
const loops = createHomeLoops(1);
for (const m of loops.materials) {
  assert.ok(m.vertexShader.includes('prominenceLifecycle(uTime,uTimeOffset,uRegion,uStrand)'));
  assert.ok(m.fragmentShader.includes('float life=vLoopLife*prominenceDissolve(vUv,uPhase);'));
  m.dispose();
}
loops.geometries.forEach((g) => g.dispose());
for (const file of Object.values(PLANET_MAPS))
  assert.ok(fs.statSync('public' + file).size > 100000);
const map = new THREE.Texture();
materials.push(
  createMappedRockMaterial(map, 'mars'),
  createVenusCloudMaterial(),
  createIllustrativeExoplanetMaterial('#aaa', '#fff', 42, true),
);
for (const m of materials) {
  for (const key of [
    'uTime',
    'uOpacity',
    'uQuality',
    'uSunPosition',
    'uActivity',
  ])
    assert.ok(m.uniforms[key], `${m.name}: ${key}`);
  m.dispose();
}
map.dispose();
const scene = fs.readFileSync('app/SolarSystemScene.tsx', 'utf8');
assert.ok(scene.includes('disposeStellarActivity(id)'));
assert.ok(scene.includes('activityAttempted'));
console.log(
  `Verified ${stellarObjects.length} spectral appearance profiles, evolving materials, remnant/hot-star limits, bounded activity geometry/lifecycle, pause-compatible uniforms and bundled planetary maps.`,
);
