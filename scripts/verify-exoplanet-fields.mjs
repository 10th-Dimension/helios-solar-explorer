import assert from 'node:assert/strict';
import { exoplanets } from '../app/exoplanets.ts';
import { createIllustrativeExoplanetMaterial } from '../app/planetAppearance.ts';
const seeds = new Set();
for (const planet of exoplanets) {
  const seed = [...planet.id].reduce(
    (v, c) => (Math.imul(v, 31) + c.charCodeAt(0)) >>> 0,
    0,
  );
  const material = createIllustrativeExoplanetMaterial(
    planet.color,
    '#ffdaad',
    seed,
    /giant|jupiter|neptune/i.test(planet.likelyClass),
  );
  const offset = material.uniforms.uSeedOffset.value.toArray();
  const key = offset.join(',');
  assert.ok(!seeds.has(key), 'duplicate surface field: ' + planet.id);
  seeds.add(key);
  assert.ok(offset.every((x) => Number.isFinite(x) && x >= 0 && x < 100));
  assert.ok(
    material.uniforms.uSeed.value >= 0 && material.uniforms.uSeed.value < 1000,
  );
  assert.equal(material.uniforms.uTime.value, 0);
  assert.ok(material.fragmentShader.includes('uTime*.014'));
  assert.ok(material.fragmentShader.includes('dFdx'));
  material.dispose();
}
console.log(
  `Verified ${seeds.size} distinct precision-safe exoplanet fields and shared-clock flow contracts. GPU appearance remains separately required.`,
);
