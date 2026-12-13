import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { galaxyCatalog } from '../app/galaxies.ts';
import { galaxyParticles } from '../app/galaxyModel.ts';
import {
  diskPortrait,
  portraitAspect,
  portraitPhase,
  portraitRidge,
  portraitArmWeight,
  portraitInnerRing,
} from '../app/galaxyPortrait.ts';
const legacy = new Set(['milky-way', 'm31', 'm33', 'lmc', 'm87', 'm104']);
const singles = new Set(['ngc-5128', 'ngc-1600', 'cartwheel', 'antennae']);
const galaxies = galaxyCatalog.filter((g) => g.kind === 'galaxy');
const refs = JSON.parse(
  readFileSync(
    new URL('../data/galaxy-portrait-references.json', import.meta.url),
  ),
);
const frozen = JSON.parse(
  readFileSync(
    new URL('./fixtures/galaxy-nebula-pre-enhancement.json', import.meta.url),
  ),
);
const checkHash = (p) =>
  createHash('sha256')
    .update(Buffer.concat(Object.values(p).map((a) => Buffer.from(a.buffer))))
    .digest('hex');
assert.equal(refs.rows.length, 36);
assert.equal(galaxies.length, 42);
const seen = new Set();
for (const g of galaxies) {
  const d = diskPortrait(g.id),
    a = portraitAspect(g.id),
    link = refs.rows.filter((r) => r.id === g.id);
  assert.equal(link.length, legacy.has(g.id) ? 0 : 1, g.id);
  if (link.length) {
    assert(/^https:\/\//.test(link[0].url));
    assert(link[0].shape.length > 50);
  }
  if (!d && !a && !singles.has(g.id)) assert(legacy.has(g.id));
  if (legacy.has(g.id)) {
    assert.equal(
      checkHash(galaxyParticles(g, 4000, 'stars')),
      frozen.rows.find((r) => r.id === g.id).hash,
      'frozen: ' + g.id,
    );
    continue;
  }
  // Remove ALL identity/seed/orientation information from uniqueness test.
  const shape = JSON.stringify([g.model.form, d, a]);
  assert(!seen.has(shape), g.id + ' duplicate intrinsic profile');
  seen.add(shape);
  if (d) {
    assert(
      d.winding > 0 &&
        d.coherence > 0 &&
        d.coherence <= 1 &&
        d.uneven >= 0 &&
        d.uneven < 1,
    );
    if (d.barStart)
      assert(
        Math.abs(portraitRidge(d.barStart, d.winding, portraitPhase(d, 1.23))) <
          1e-12,
        g.id + ' arm roots lie on bar tips',
      );
    assert.equal(g.model.arms, d.arms);
  }
}
for (const id of ['__proto__', 'not-a-target', 'sgr-a', 'orion-nebula']) {
  assert.equal(diskPortrait(id), null);
  assert.equal(portraitAspect(id), null);
  assert.equal(portraitInnerRing(id), 0);
}
assert.deepEqual(
  refs.rows.map((r) => r.id).sort(),
  galaxies
    .filter((g) => !legacy.has(g.id))
    .map((g) => g.id)
    .sort(),
);
const long = diskPortrait('ngc-1300'),
  wide = diskPortrait('ngc-1365'),
  patch = diskPortrait('ngc-1385');
assert(
  long.barStart > wide.barStart &&
    long.barWidth * 2 < wide.barWidth &&
    long.coherence > patch.coherence * 2,
);
assert(portraitArmWeight(Math.PI, 0, patch.uneven) < 0.15);
assert(portraitArmWeight(Math.PI, 0, long.uneven) > 0.85);
assert.equal(portraitInnerRing('circinus'), 0);
assert.equal(
  diskPortrait('m106').arms,
  2,
  'Gas-only anomalous arms cannot count as stellar arms.',
);
assert.equal(singles.size, 4);
assert.equal(seen.size, 36);
console.log(
  'PASS: all 36 nonlegacy objects have distinct intrinsic structures excluding seed, orientation, and identity; 36 matched primary image/study records; all 6 original particle fields byte-identical at 4,000 stars; arm roots, long vs wide bar and weak asymmetric 1385, negative controls passed.',
);
