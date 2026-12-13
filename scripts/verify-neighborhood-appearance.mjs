import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
import { destinationSystems } from '../app/destinationSystems.ts';
import { stellarObjects, getStellarObject } from '../app/stellar.ts';
import {
  stellarAppearanceProfile,
  createStellarActivity,
  createStellarSurface,
} from '../app/stellarAppearance.ts';
const bodies = destinationSystems.flatMap((s) => s.bodies);
assert.equal(destinationSystems.length, 64);
assert.equal(bodies.length, 106);
assert.equal(new Set(bodies.map((b) => b.objectId)).size, 106);
const ids = new Set(
  bodies.filter((b) => b.kind !== 'EXOPLANET').map((b) => b.objectId),
);
assert.equal(ids.size, 82);
for (const o of stellarObjects.filter((o) => o.id !== 'sol'))
  assert.ok(ids.has(o.id), o.id);
for (const id of ids) {
  const object = getStellarObject(id),
    p = stellarAppearanceProfile(object),
    e = createStellarActivity(object, 1);
  assert.ok(p.glowStrength > 0 && p.glowStrength <= 0.3);
  assert.ok(p.granuleScale >= 100 && p.granuleScale <= 160);
  assert.ok(p.haloExtent >= 1.4 && p.haloExtent <= 2.4);
  const halo = e.materials.at(-1);
  assert.equal(halo.uniforms.uConvective.value, p.activity > 0 ? 1 : 0);
  assert.equal(halo.uniforms.uBrown.value, Number(p.brown));
  assert.equal(halo.uniforms.uExtent.value, p.haloExtent);
  assert.equal(halo.side, THREE.BackSide);
  assert.ok(
    halo.fragmentShader.includes('closestT=max(-dot(vLocalCamera,ray),0.)') &&
      halo.fragmentShader.includes('closest=vLocalCamera+ray*closestT'),
  );
  const positions = e.geometries.at(-1).getAttribute('position');
  for (let i = 0; i < positions.count; i++)
    assert.ok(
      Number.isFinite(
        positions.getX(i) + positions.getY(i) + positions.getZ(i),
      ),
    );
  let disposedMaterials = 0,
    disposedGeometries = 0;
  e.materials.forEach((m) =>
    m.addEventListener('dispose', () => disposedMaterials++),
  );
  e.geometries.forEach((g) =>
    g.addEventListener('dispose', () => disposedGeometries++),
  );
  assert.equal(e.group.children.length, p.activity ? 37 : 1);
  assert.equal(e.materials.length, e.group.children.length);
  for (const m of e.materials) {
    assert.ok(m.transparent);
    assert.equal(m.depthWrite, false);
    assert.ok(m.uniforms.uTime);
    m.dispose();
  }
  e.geometries.forEach((g) => g.dispose());
  assert.equal(disposedMaterials, e.materials.length);
  assert.equal(disposedGeometries, e.geometries.length);
}
for (const id of ['wolf-424-a', 'wolf-424-b']) {
  const p = stellarAppearanceProfile(getStellarObject(id));
  assert.equal(p.kind, 'UNKNOWN_PHOTOSPHERE');
  assert.equal(p.activity, 0);
  assert.equal(p.tint.getHexString(), 'f1eee8');
}
// Brown-dwarf families remain separate thermal interpretations, never a Sun.
const brownProfiles = ['luhman-16', '2mass-0939', 'wise-0855'].map((id) =>
  stellarAppearanceProfile(getStellarObject(id)),
);
assert.deepEqual(
  brownProfiles.map((p) => p.brownBand),
  [0, 1, 2],
);
assert.equal(new Set(brownProfiles.map((p) => p.tint.getHex())).size, 3);
assert.ok(
  brownProfiles.every((p) => p.activity === 0 && p.glowStrength < 0.26),
);
assert.ok(brownProfiles.every((p) => p.haloExtent < 2.0));
assert.ok(brownProfiles.every((p) => p.radianceTint.r > p.tint.r));
const sirius = stellarAppearanceProfile(getStellarObject('sirius-a'));
assert.equal(sirius.kind, 'HOT_PHOTOSPHERE');
assert.equal(sirius.activity, 0);
assert.ok(sirius.tint.b > sirius.tint.g && sirius.tint.g > sirius.tint.r);
assert.ok(
  sirius.tint.b - sirius.tint.r > 0.4,
  'A-type blue-white survives display exposure',
);
assert.ok(
  sirius.contrast >= 0.5,
  'A-type surface retains resolved illustrative detail',
);
for (const id of [
  'sirius-a',
  'sirius-b',
  '2mass-0939',
  'wolf-424-a',
  'wolf-424-b',
]) {
  const surface = createStellarSurface(getStellarObject(id));
  assert.ok(
    surface.fragmentShader.includes('magneticStrength=uConvectiveSurface'),
  );
  assert.equal(surface.uniforms.uConvectiveSurface.value, 0, id);
  assert.ok(surface.fragmentShader.includes('uTime*.018+.12*sin'));
  assert.ok(!surface.fragmentShader.includes('t*.055*(.4+1.6*n.y*n.y)'));
  surface.dispose();
}
// The catalog contains no hypergiant. Radiance must not fabricate a new class.
assert.equal(
  stellarObjects.filter((o) => /hypergiant/i.test(o.stellarType)).length,
  0,
);
// For any ray crossing the shell, the closest-ray distance is the projected
// stellar radius at every viewing distance, including inside the outer shell.
for (const distance of [1.1, 1.7, 2.5, 4, 20, 100]) {
  for (const impact of [0.2, 0.98, 1, 1.02, Math.min(distance * 0.95, 1.4)]) {
    const eye = new THREE.Vector3(0, 0, distance);
    const ray = new THREE.Vector3(
      impact / distance,
      0,
      -Math.sqrt(1 - (impact / distance) ** 2),
    );
    const closest = eye.clone().addScaledVector(ray, -eye.dot(ray));
    assert.ok(Math.abs(closest.length() - impact) < 1e-10);
  }
}
const sceneSource = fs.readFileSync('app/SolarSystemScene.tsx', 'utf8');
assert.ok(
  sceneSource.includes('createHomeSurface()'),
  'Home keeps its independent observatory material',
);
console.log(
  'All 64 destinations and 106 bodies covered, with 82 bounded class-aware radiance profiles and honest unknown-spectrum handling. Native browser receipt is separate.',
);
