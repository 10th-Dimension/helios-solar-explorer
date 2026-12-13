import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { exoplanets } from '../app/exoplanets.ts';
import { destinationSystems } from '../app/destinationSystems.ts';
import {
  createIllustrativeExoplanetMaterial,
  createVenusCloudMaterial,
  createMappedRockMaterial,
  createJupiterCloudMaterial,
} from '../app/planetAppearance.ts';
import { updateCelestialMaterial } from '../app/celestialMaterials.ts';
import {
  EXOPLANET_DETAIL_LIMITS,
  enhanceIllustrativeExoplanetMaterial,
  exoplanetDetailWeight,
  exoplanetRoughDiffuse,
  exoplanetCloudResponse,
} from '../app/exoplanetMaterialDetail.ts';

const seedFor = (id) =>
  [...id].reduce((v, c) => (Math.imul(v, 31) + c.charCodeAt(0)) >>> 0, 0);
const expectedOffsets = (seed) => [
  ((Math.imul(seed, 1597334677) >>> 0) / 4294967296) * 97,
  ((Math.imul(seed ^ 0x68bc21eb, 3812015801) >>> 0) / 4294967296) * 89,
  ((Math.imul(seed ^ 0x02e5be93, 958282617) >>> 0) / 4294967296) * 83,
];
const catalogBodies = destinationSystems
  .flatMap((s) => s.bodies)
  .filter((b) => b.kind === 'EXOPLANET');
assert.equal(exoplanets.length, 24);
assert.deepEqual(
  catalogBodies.map((b) => b.objectId).sort(),
  exoplanets.map((p) => p.id).sort(),
);
const identityFields = new Set();
let solidCount = 0,
  cloudCount = 0;
for (const planet of exoplanets) {
  const giant = /giant|jupiter|neptune/i.test(planet.likelyClass);
  if (giant) cloudCount++;
  else solidCount++;
  const seed = seedFor(planet.id);
  const m = createIllustrativeExoplanetMaterial(
    planet.color,
    '#ffd9b3',
    seed,
    giant,
  );
  const profile = m.userData.exoplanetMaterialDetail;
  assert.deepEqual(
    profile,
    {
      version: 1,
      confidence: 'illustrative',
      family: giant ? 'cloud-illustration' : 'solid-illustration',
    },
    planet.id,
  );
  assert.equal(planet.appearanceConfidence, 'illustrative');
  assert.ok(planet.visualNote.includes('No '));
  assert.deepEqual(
    m.uniforms.uSeedOffset.value.toArray(),
    expectedOffsets(seed),
    'inherited field identity: ' + planet.id,
  );
  identityFields.add(m.uniforms.uSeedOffset.value.toArray().join(','));
  assert.equal(m.uniforms.uSeed.value, (seed % 65521) / 67);
  assert.equal(m.uniforms.uGiant.value, Number(giant));
  assert.deepEqual(
    m.uniforms.uSurfaceColor.value,
    new THREE.Color(planet.color),
  );
  assert.deepEqual(m.uniforms.uHostColor.value, new THREE.Color('#ffd9b3'));
  for (const anchor of [
    'provinces=exoFbm(p+warp*1.9)',
    'relief=exoFbm(q*18.+offset+warp*4.)',
    'jets=exoFbm(flow+offset+warp*2.4)',
    'wisps=exoFbm(vec3(q.x*28.',
    'float drift=uTime*.014',
    'uSunPosition-vWorld',
    'vec3 appearance=albedo*(vec3(.003)+light*diffuse*1.18)',
    'cloudDensity=cloud',
    'exoRoughDiffuse(day,emission,L,V)*1.15',
    'max(abs(det),1.e-12)',
    'smoothstep(0.35,0.7,uQuality)',
    'slantCoverage-coverage',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
  ])
    assert.ok(m.fragmentShader.includes(anchor), planet.id + ': ' + anchor);
  assert.equal((m.fragmentShader.match(/void main\(/g) || []).length, 1);
  assert.equal(
    (m.fragmentShader.match(/noise3\(p\)/g) || []).length,
    2,
    'no new procedural samples',
  );
  assert.ok(!m.fragmentShader.includes('texture2D'));
  assert.equal(m.transparent, false);
  assert.equal(m.depthWrite, true);
  assert.equal(m.side, THREE.FrontSide);
  assert.equal(m.toneMapped, true);
  assert.equal(m.userData.celestialMaterial, true);
  const light = new THREE.Vector3(10, -7, 32);
  for (const quality of [0, 0.35, 0.7, 1]) {
    updateCelestialMaterial(m, 2.5, light, 0, quality);
    assert.equal(m.uniforms.uTime.value, 2.5);
    assert.equal(m.uniforms.uQuality.value, quality);
    assert.deepEqual(m.uniforms.uSunPosition.value, light);
  }
  const previousShader = m.fragmentShader;
  assert.throws(
    () => enhanceIllustrativeExoplanetMaterial(m),
    /already been applied/,
  );
  assert.equal(m.fragmentShader, previousShader);
  let disposed = false;
  m.addEventListener('dispose', () => {
    disposed = true;
  });
  m.dispose();
  assert.ok(disposed);
}
assert.equal(solidCount, 21);
assert.equal(cloudCount, 3);
assert.equal(identityFields.size, 24);

// The wrapper is routed through the existing factory, not an unused new path.
const scene = readFileSync(
  new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
assert.ok(
  scene.includes('const planetMaterial = createIllustrativeExoplanetMaterial('),
);
assert.ok(scene.includes('/giant|jupiter|neptune/i.test(planet.likelyClass)'));
const source = readFileSync(
  new URL('../app/planetAppearance.ts', import.meta.url),
  'utf8',
);
assert.equal(
  (source.match(/return enhanceIllustrativeExoplanetMaterial\(result\)/g) || [])
    .length,
  1,
);

// Solar-system factories must not acquire this behavior or its metadata.
const map = new THREE.Texture();
for (const m of [
  createVenusCloudMaterial(),
  createMappedRockMaterial(map, 'mercury'),
  createMappedRockMaterial(map, 'mars'),
  createJupiterCloudMaterial(map),
]) {
  const shader = m.fragmentShader;
  assert.equal(m.userData.exoplanetMaterialDetail, undefined);
  assert.ok(!shader.includes('exoRoughDiffuse'));
  assert.throws(
    () => enhanceIllustrativeExoplanetMaterial(m),
    /requires the illustrative/,
  );
  assert.equal(m.fragmentShader, shader);
  m.dispose();
}
map.dispose();

// Missing inherited anchors fail without partially changing a shader.
const incompleteShader = 'uniform vec3 uSeedOffset; float mineralHeight=0.;';
const broken = new THREE.ShaderMaterial({
  fragmentShader: incompleteShader,
  uniforms: {
    uSeedOffset: { value: new THREE.Vector3() },
    uGiant: { value: 0 },
  },
});
assert.throws(
  () => enhanceIllustrativeExoplanetMaterial(broken),
  /contract changed/,
);
assert.equal(
  broken.fragmentShader,
  incompleteShader,
  'late anchor failure is atomic',
);
broken.dispose();

let angularSamples = 0;
for (let i = 0; i <= 40; i++)
  for (let j = 0; j <= 40; j++)
    for (let k = 0; k <= 20; k++) {
      const day = i / 40,
        view = j / 40;
      const cosAzimuth = Math.cos((k / 20) * Math.PI);
      const lightViewDot =
        day * view +
        Math.sqrt(1 - day ** 2) * Math.sqrt(1 - view ** 2) * cosAzimuth;
      const rough = exoplanetRoughDiffuse(day, view, lightViewDot);
      assert.ok(Number.isFinite(rough) && rough >= 0 && rough <= 1.15);
      if (day === 0) assert.equal(rough, 0, 'no rough-surface night light');
      for (const density of [0, 0.25, 0.5, 0.75, 1]) {
        const cloud = exoplanetCloudResponse(density, day, view, -lightViewDot);
        assert.ok(cloud.albedoGain >= 0.8 && cloud.albedoGain <= 1.1);
        assert.ok(cloud.diffuse >= 0 && cloud.diffuse <= 1.02);
        assert.ok(cloud.forward >= -1e-15 && cloud.forward <= 0.1);
        assert.ok(Number.isFinite(cloud.diffuse + cloud.forward));
        if (day === 0)
          assert.equal(
            cloud.diffuse + cloud.forward,
            0,
            'no invented night emission',
          );
      }
      angularSamples++;
    }
for (const quality of [0, 0.35, 0.5, 0.7, 1])
  for (const view of [0, 0.03, 0.1, 0.14, 0.5, 1]) {
    let previous = 1;
    for (let footprint = 0; footprint <= 4; footprint += 0.01) {
      const weight = exoplanetDetailWeight(footprint, quality, view);
      assert.ok(weight >= 0 && weight <= 1 && weight <= previous + 1e-12);
      if (quality <= 0.35 || view <= 0.03 || footprint >= 1.15)
        assert.equal(weight, 0);
      previous = weight;
    }
  }
assert.equal(exoplanetDetailWeight(0.1, 0.7, 1), 1);
assert.equal(EXOPLANET_DETAIL_LIMITS.maxNormalSlope, 0.16);
// Mirror the shader's determinant guard and slope cap, including degenerate
// screen-space triangles. The tangent slope can never tilt N by > atan(.16).
for (const det of [-1, -1e-8, -1e-20, 0, 1e-20, 1e-8, 1])
  for (const g of [0, 1e-20, 1e-8, 0.01, 1, 1e5]) {
    const slope = new THREE.Vector3(g, -g * 0.3, 0).multiplyScalar(
      Math.sign(det) / Math.max(Math.abs(det), 1e-12),
    );
    slope.multiplyScalar(Math.min(1, 0.16 / Math.max(slope.length(), 1e-6)));
    assert.ok(
      Number.isFinite(slope.length()) && slope.length() <= 0.16 + 1e-12,
    );
    const normal = new THREE.Vector3(0, 0, 1).sub(slope).normalize();
    assert.ok(normal.z >= 1 / Math.sqrt(1 + 0.16 ** 2) - 1e-12);
    if (det === 0 || g === 0) assert.deepEqual(normal.toArray(), [0, 0, 1]);
  }
// New response is materially different numerically, not merely a renamed field.
const oldDiffuse = 0.76 * 0.5 + (0.24 * 0.5) / (0.5 + 1 + 0.09);
assert.ok(
  Math.abs(exoplanetRoughDiffuse(0.5, 1, 0.5) * 1.15 - oldDiffuse) > 0.03,
);
const thin = exoplanetCloudResponse(0, 1, 1, 0);
const thick = exoplanetCloudResponse(1, 1, 1, 0);
assert.ok(
  thick.albedoGain * thick.diffuse - thin.albedoGain * thin.diffuse > 0.25,
);
console.log(
  `Exoplanet material detail: all 24 active paths (21 solid illustrations, 3 cloud illustrations), inherited identities, opaque single-pass contracts, ${angularSamples} finite angular cases and monotonic detail fade passed. GPU compile/appearance/performance remain separate.`,
);
