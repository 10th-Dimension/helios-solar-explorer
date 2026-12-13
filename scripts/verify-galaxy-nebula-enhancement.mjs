import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { galaxyCatalog } from '../app/galaxies.ts';
import { galaxyParticles } from '../app/galaxyModel.ts';
import { diskPortrait, portraitAspect } from '../app/galaxyPortrait.ts';
import { usesSharedGalaxyArms } from '../app/galaxyArmField.ts';
import {
  TIDAL_TAIL,
  STARBURST_WIND,
  tidalTailFrame,
  tidalTailFade,
  starburstWindRadius,
  starburstWindFade,
  galaxyMorphologyDetailGLSL,
} from '../app/galaxyMorphologyDetail.ts';
import {
  segmentEmissionFactor,
  volumeTransferGLSL,
} from '../app/volumeTransfer.ts';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const baseline = JSON.parse(
  readFileSync('scripts/fixtures/galaxy-nebula-pre-enhancement.json', 'utf8'),
);
const changedMorphologies = new Set([
  'antennae',
  'm82',
  'ngc-253',
  'cartwheel',
]);
const galaxies = galaxyCatalog.filter((g) => g.kind === 'galaxy');
assert.equal(galaxies.length, 42);
assert.equal(galaxies.filter(usesSharedGalaxyArms).length, 26);
assert.equal(galaxies.filter((g) => !usesSharedGalaxyArms(g)).length, 16);
assert.equal(galaxyCatalog.filter((g) => g.kind === 'nebula').length, 6);
for (const g of galaxies) {
  const particles = galaxyParticles(g, 4000, 'stars');
  const digest = hash(
    Buffer.concat(Object.values(particles).map((a) => Buffer.from(a.buffer))),
  );
  const old = baseline.rows.find((row) => row.id === g.id);
  assert(old, g.id);
  if (
    changedMorphologies.has(g.id) ||
    diskPortrait(g.id) ||
    portraitAspect(g.id)
  )
    assert.notEqual(digest, old.hash, g.id);
  else
    assert.equal(
      digest,
      old.hash,
      g.id + ': retain unaffected particle fields exactly',
    );
  for (const layer of ['stars', 'haze', 'dust']) {
    const small = galaxyParticles(g, 300, layer);
    const large = galaxyParticles(g, 800, layer);
    for (const key of ['positions', 'colors', 'sizes']) {
      assert.deepEqual(small[key], large[key].subarray(0, small[key].length));
      assert([...large[key]].every(Number.isFinite));
    }
  }
}

for (let i = 0; i <= 1000; i++) {
  const t = i / 1000;
  const a = tidalTailFrame(t, 1),
    b = tidalTailFrame(t, -1);
  assert(Math.hypot(a.x + b.x, a.z + b.z) < 1e-14);
  assert(a.radius <= TIDAL_TAIL.endRadius && a.radius >= TIDAL_TAIL.rootRadius);
  const expectedAngle = TIDAL_TAIL.rootAngle + TIDAL_TAIL.turn * t;
  assert(Math.abs(Math.sin(Math.atan2(a.z, a.x) - expectedAngle)) < 1e-14);
  assert(tidalTailFade(t) >= 0 && tidalTailFade(t) <= 1);
  if (i) assert(tidalTailFade(t) <= tidalTailFade((i - 1) / 1000));
  const h = t * STARBURST_WIND.endHeight;
  assert.equal(starburstWindRadius(h), starburstWindRadius(-h));
  assert.equal(starburstWindFade(h), starburstWindFade(-h));
  assert(starburstWindFade(h) >= 0 && starburstWindFade(h) <= 1);
}
const root = tidalTailFrame(0, 1);
assert(
  Math.hypot(root.x - 0.28, root.z - 0.12) < 1e-14,
  'Tails grow from retained nuclei',
);
assert.equal(tidalTailFade(1), 0);
assert.equal(starburstWindFade(0.78), 0);
assert(starburstWindFade(0.779) < 0.00002, 'No finite-brightness end cap');
assert.equal(starburstWindFade(0.32), 1);
for (const id of ['m82']) {
  const g = galaxies.find((g) => g.id === id);
  const p = galaxyParticles(g, 20000, 'stars');
  let wind = 0,
    terminal = 0;
  for (let i = 0; i < p.sizes.length; i++) {
    const h = Math.abs(p.positions[i * 3 + 1] / g.model.radius);
    if (h > 0.24) {
      wind++;
      assert(h < 0.780001, 'Wind bounded inside the volume, not by its box');
      const radius =
        Math.hypot(p.positions[i * 3], p.positions[i * 3 + 2]) / g.model.radius;
      assert(
        Math.abs(radius - starburstWindRadius(h)) < 0.13,
        'Tracers follow the diffuse cone',
      );
    }
    if (h > 0.7) {
      terminal++;
      assert(
        Math.max(...p.colors.subarray(i * 3, i * 3 + 3)) < 0.14,
        'Terminal tracers disperse in brightness',
      );
    }
  }
  assert(
    wind > 200 && terminal > 20,
    'Test actually covers outflow and its soft end',
  );
}

// Sculptor uses compact asymmetric GAS, not M82's high-altitude projected tracers.
const sculptor = galaxies.find((g) => g.id === 'ngc-253');
const sculptorStars = galaxyParticles(sculptor, 20000, 'stars');
for (let i = 0; i < sculptorStars.sizes.length; i++)
  assert(Math.abs(sculptorStars.positions[i * 3 + 1] / sculptor.model.radius) < 0.31,
    'Sculptor must not receive M82 high-latitude wind tracers');
// Constant-density radiative transfer is exactly independent of subdivision.
for (const opticalDepth of [0, 1e-10, 0.0001, 0.001, 0.01, 0.1, 1, 4, 20, 60]) {
  const factor = segmentEmissionFactor(opticalDepth);
  assert(factor > 0 && factor <= 1);
  const exact =
    opticalDepth === 0 ? 1 : -Math.expm1(-opticalDepth) / opticalDepth;
  assert(Math.abs(factor - exact) < 1e-10);
  for (const samples of [28, 44, 56, 88, 112]) {
    let light = 0,
      trans = 1;
    const tau = opticalDepth / samples,
      absorb = Math.exp(-tau);
    for (let i = 0; i < samples; i++) {
      light += (trans * segmentEmissionFactor(tau)) / samples;
      trans *= absorb;
    }
    assert(
      Math.abs(light - exact) < 5e-11,
      'Constant slabs must not brighten at lower quality',
    );
    assert(Math.abs(trans - Math.exp(-opticalDepth)) < 1e-12);
  }
}
assert.throws(() => segmentEmissionFactor(-1), RangeError);
assert.throws(() => segmentEmissionFactor(NaN), RangeError);
const galaxy = readFileSync('app/GalaxyVolume.ts', 'utf8');
const nebula = readFileSync('app/NebulaVolume.ts', 'utf8');
assert(galaxy.includes('${galaxyMorphologyDetailGLSL}'));
assert(galaxy.includes('${volumeTransferGLSL}'));
assert(
  galaxy.includes('tidalTailDensity(p)') &&
    galaxy.includes('starburstWindDensity(unscaled)'),
);
assert(galaxyMorphologyDetailGLSL.includes(String(TIDAL_TAIL.rootRadius)));
assert(galaxyMorphologyDetailGLSL.includes(String(STARBURST_WIND.endHeight)));
assert(
  !volumeTransferGLSL.includes('exp('),
  'Reuse existing attenuation, no additional exponential',
);
assert(nebula.includes('volumeTransferGLSL +'));
for (const source of [galaxy, nebula])
  assert(source.includes('segmentEmissionFactor(opticalDepth,absorb)'));
assert(galaxy.includes('samples: { value: compact ? 28 : 44 }'));
assert(nebula.includes('samples: { value: compact ? 56 : 88 }'));
assert.equal(
  hash(readFileSync('app/nebulaDensityField.ts')),
  baseline.nebulaDensityFieldSha256,
  'All six density, silhouette, depth and reference-color branches unchanged',
);
// Include intrinsic-shape and exact-source regressions in the standard npm test chain.
await import('./verify-galaxy-portraits-v39.mjs');
console.log(
  'Galaxy/nebula enhancement: all 42 seeded-prefix contracts; retained particle fields byte-matched and intended morphology changes distinguished from frozen fixtures; shared tail alignment, tapered bipolar wind, unchanged 6 nebula density fields, exact bounded transfer and unchanged sample budgets pass. GPU appearance/performance not certified by this CPU test.',
);
