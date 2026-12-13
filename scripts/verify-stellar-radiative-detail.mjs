import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { destinationSystems } from '../app/destinationSystems.ts';
import { getStellarObject, stellarObjects } from '../app/stellar.ts';
import {
  createStellarSurface,
  stellarAppearanceProfile,
} from '../app/stellarAppearance.ts';
import { updateCelestialMaterial } from '../app/celestialMaterials.ts';
import {
  STELLAR_DETAIL_LIMITS,
  STELLAR_RADIATIVE_GLSL,
  stellarDetailResolution,
  stellarQualityContrast,
  stellarLimbResponse,
  stellarWindowTransmission,
  stellarFaculaResponse,
} from '../app/stellarRadiativeDetail.ts';

const ids = new Set(
  destinationSystems.flatMap((system) =>
    system.bodies
      .filter((body) => body.kind !== 'EXOPLANET')
      .map((body) => body.objectId),
  ),
);
assert.equal(ids.size, 82);
assert.ok(!ids.has('sol'));
assert.deepEqual(
  [...ids].sort(),
  stellarObjects
    .filter((o) => o.id !== 'sol')
    .map((o) => o.id)
    .sort(),
);
const counts = { STAR: 0, BROWN_DWARF: 0, WHITE_DWARF: 0 };
const kinds = new Set();
let angularCases = 0;
for (const id of ids) {
  const object = getStellarObject(id);
  const profile = stellarAppearanceProfile(object);
  const p = profile.radiative;
  const material = createStellarSurface(object);
  counts[object.objectClass]++;
  kinds.add(profile.kind);
  assert.deepEqual(profile, stellarAppearanceProfile(object));
  assert.equal(material.uniforms.uTint.value.getHex(), profile.tint.getHex());
  assert.equal(material.userData.appearanceKind, profile.kind);
  assert.equal(material.userData.stellarRadiativeDetail, 'class-aware-limb-v1');
  assert.deepEqual(material.uniforms.uLimbCoefficients.value.toArray(), [
    p.limbLinear,
    p.limbQuadratic,
    p.limbChroma,
  ]);
  for (const [uniform, value] of Object.entries({
    uDetailContrast: p.detailContrast,
    uFaculaLimbGain: p.faculaLimbGain,
    uEvolutionRate: p.evolutionRate,
    uWindowDepth: p.windowDepth,
  }))
    assert.equal(material.uniforms[uniform].value, value);
  assert.ok(Object.values(p).every(Number.isFinite));
  assert.ok(p.limbLinear + p.limbQuadratic <= 0.61);
  assert.ok(p.detailContrast >= 0.34 && p.detailContrast <= 1);
  assert.ok(p.evolutionRate >= 0.18 && p.evolutionRate <= 1);
  assert.ok(p.limbChroma >= 0 && p.limbChroma <= 0.065);
  assert.equal(p.faculaLimbGain > 0, profile.activity > 0);
  assert.equal(p.windowDepth > 0, profile.brown);
  if (profile.remnant) {
    assert.ok(p.detailContrast < 0.4 && p.evolutionRate < 0.2);
    assert.equal(profile.activity, 0);
  }
  if (!profile.known && !profile.brown && !profile.remnant) {
    assert.equal(p.limbChroma, 0, 'unknown spectra gain no inferred hue shift');
    assert.equal(profile.tint.getHexString(), 'f1eee8');
    assert.equal(profile.activity, 0);
  }

  let previousLimb = [0, 0, 0];
  let previousWindow = 0;
  for (let angle = 0; angle <= 100; angle++) {
    const mu = angle / 100;
    const limb = stellarLimbResponse(p, mu);
    const transmission = stellarWindowTransmission(p, mu);
    const facula = stellarFaculaResponse(p, mu);
    assert.ok(limb.every((v) => Number.isFinite(v) && v >= 0.36 && v <= 1));
    assert.ok(limb.every((v, i) => v >= previousLimb[i]));
    assert.ok(transmission >= STELLAR_DETAIL_LIMITS.minimumWindowTransmission);
    assert.ok(transmission <= 1 && transmission >= previousWindow);
    assert.ok(facula >= 0 && facula <= 1.33);
    const rgb = [profile.tint.r, profile.tint.g, profile.tint.b].map(
      (v, i) => v * limb[i],
    );
    if (profile.hot)
      assert.ok(
        rgb[2] > rgb[1] && rgb[1] > rgb[0],
        'blue-white stays blue-white',
      );
    if (profile.known && !profile.hot)
      assert.ok(
        rgb[0] >= rgb[1] && rgb[1] >= rgb[2],
        'spectral warmth is preserved',
      );
    previousLimb = limb;
    previousWindow = transmission;
    angularCases++;
  }
  assert.deepEqual(stellarLimbResponse(p, 1), [1, 1, 1]);
  assert.equal(stellarWindowTransmission(p, 1), 1);
  if (profile.brown) assert.ok(stellarWindowTransmission(p, 0) < 0.5);
  if (profile.activity > 0)
    assert.ok(stellarFaculaResponse(p, 0.1) > stellarFaculaResponse(p, 0.9));
  else assert.equal(stellarFaculaResponse(p, 0.1), 0);

  // Runtime integration retains the existing shared-clock and quality contract.
  // Identical time produces identical shader inputs. GPU pause pixels are separate.
  for (const quality of [0.35, 0.7, 1]) {
    updateCelestialMaterial(
      material,
      17.25,
      new THREE.Vector3(1, 2, 3),
      0,
      quality,
    );
    const pausedUniforms = JSON.stringify(material.uniforms);
    for (let frame = 0; frame < 30; frame++)
      updateCelestialMaterial(
        material,
        17.25,
        new THREE.Vector3(1, 2, 3),
        0,
        quality,
      );
    assert.equal(JSON.stringify(material.uniforms), pausedUniforms);
    updateCelestialMaterial(
      material,
      17.5,
      new THREE.Vector3(1, 2, 3),
      0,
      quality,
    );
    assert.equal(material.uniforms.uTime.value, 17.5);
    assert.equal(material.uniforms.uQuality.value, quality);
    assert.notEqual(JSON.stringify(material.uniforms), pausedUniforms);
  }
  assert.ok(material.fragmentShader.includes(STELLAR_RADIATIVE_GLSL));
  assert.ok(
    material.fragmentShader.includes('uTime*.17*uEvolutionRate+uPhase'),
  );
  assert.ok(material.fragmentShader.includes('windows*stellarWindow(mu)'));
  assert.ok(material.fragmentShader.includes('cellContrast+(fine-.5)*.13'));
  assert.ok(
    material.fragmentShader.includes('stellarFacula(mu)*magneticStrength'),
  );
  assert.ok(material.fragmentShader.includes('*.55*magneticStrength'));
  assert.equal(material.transparent, false);
  assert.equal(material.depthWrite, true);
  assert.ok(
    !/sampler2D|samplerCube|texture2D|texture\(/.test(material.fragmentShader),
  );
  assert.ok(
    !/Date|performance|requestAnimationFrame/.test(STELLAR_RADIATIVE_GLSL),
  );
  let disposed = false;
  material.addEventListener('dispose', () => {
    disposed = true;
  });
  material.dispose();
  assert.ok(disposed);
}
assert.deepEqual(counts, { STAR: 66, BROWN_DWARF: 11, WHITE_DWARF: 5 });
assert.equal(kinds.size, 5);

for (const quality of [-1, 0, 0.35, 0.7, 1, 2]) {
  assert.ok(stellarQualityContrast(quality) >= 0.55);
  assert.ok(stellarQualityContrast(quality) <= 1);
  let previous = 1;
  for (let step = 0; step <= 500; step++) {
    const footprint = step / 100;
    const resolution = stellarDetailResolution(footprint);
    const contrast = resolution * stellarQualityContrast(quality);
    assert.ok(resolution >= 0 && resolution <= previous);
    assert.ok(contrast >= 0 && contrast <= 1);
    if (footprint >= STELLAR_DETAIL_LIMITS.unresolvedFootprint)
      assert.equal(contrast, 0);
    previous = resolution;
  }
}
assert.equal(stellarDetailResolution(0.1), 1);
assert.equal(stellarQualityContrast(1), 1);

// The change is numeric/rendering behavior, not a new name for inherited fields.
const proxima = stellarAppearanceProfile(getStellarObject('proxima-centauri'));
const sirius = stellarAppearanceProfile(getStellarObject('sirius-a'));
const remnant = stellarAppearanceProfile(getStellarObject('sirius-b'));
assert.ok(
  Math.abs(
    stellarLimbResponse(proxima.radiative, 0.3)[0] -
      (0.48 + 0.52 * 0.3 ** 0.43),
  ) > 0.15,
);
assert.ok(
  stellarLimbResponse(remnant.radiative, 0.3)[0] >
    stellarLimbResponse(sirius.radiative, 0.3)[0],
);
assert.ok(
  sirius.radiative.detailContrast > remnant.radiative.detailContrast * 2,
);

const source = fs.readFileSync('app/stellarAppearance.ts', 'utf8');
const scene = fs.readFileSync('app/SolarSystemScene.tsx', 'utf8');
assert.ok(source.includes('closestT=max(-dot(vLocalCamera,ray),0.)'));
assert.ok(
  source.includes('uTime*.018+.12*sin'),
  'bounded brown differential flow retained',
);
assert.ok(
  !source.includes('vec3(t*.45,0,-t*.31)'),
  'independent texture slide removed',
);
assert.ok(
  scene.includes('createHomeSurface()'),
  'Home keeps its separate material',
);
assert.ok(
  scene.includes('pauseAnimationsRef.current || motionPreference.matches'),
);
assert.ok(
  scene.includes(
    'if (!motionPaused && !document.hidden) visualSeconds += delta;',
  ),
);
assert.ok(scene.includes('const elapsed = visualSeconds;'));
assert.ok(scene.includes('disposeStellarActivity(id)'));
console.log(
  `Stellar radiative detail: all 82 nonhome bodies (66 stars, 11 brown dwarfs, 5 white dwarfs), five display families, ${angularCases} finite angular cases, monotonic scale filtering, spectral/unknown preservation, shared-clock inputs and resource contracts passed. GPU appearance and pause pixels remain separate.`,
);
