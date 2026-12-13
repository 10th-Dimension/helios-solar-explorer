import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { galaxyCatalog } from '../app/galaxies.ts';
import { galaxyParticles } from '../app/galaxyModel.ts';
import {
  layoutAtlasIdentityLabels,
  declutterAtlasLabels,
} from '../app/galaxyLabelLayout.ts';
const galaxies = galaxyCatalog.filter((g) => g.kind === 'galaxy');
for (const value of [
  (g) => g.id,
  (g) => g.raDeg + ',' + g.decDeg,
  (g) => g.model.seed,
])
  assert.equal(new Set(galaxies.map(value)).size, 42);
const hashes = galaxies.map((g) =>
  createHash('sha256')
    .update(Buffer.from(galaxyParticles(g, 4000, 'stars').positions.buffer))
    .digest('hex'),
);
assert.equal(new Set(hashes).size, 42, 'No identical galaxy particle buffers');
for (const [id, alias] of [
  ['m31', 'NGC 224'],
  ['m33', 'NGC 598'],
  ['m87', 'NGC 4486'],
  ['m104', 'NGC 4594'],
])
  assert(galaxies.find((g) => g.id === id).alias.includes(alias));
const pairs = [
  {
    id: 'lmc',
    name: 'Large Magellanic Cloud',
    x: (768 / 1536) * 100,
    y: (368 / 735) * 100,
  },
  {
    id: 'smc',
    name: 'Small Magellanic Cloud',
    x: (693 / 1536) * 100,
    y: (399 / 735) * 100,
  },
  {
    id: 'ngc-1433',
    name: 'NGC 1433',
    x: (984 / 1536) * 100,
    y: (322 / 735) * 100,
  },
  {
    id: 'ngc-1512',
    name: 'NGC 1512',
    x: (1049 / 1536) * 100,
    y: (322 / 735) * 100,
  },
];
const before = JSON.stringify(pairs);
assert.equal(
  declutterAtlasLabels(pairs, 1536, 735).length,
  2,
  'Reproduce missing SMC and NGC 1512 names',
);
const laid = layoutAtlasIdentityLabels(pairs, 1536, 735);
assert.equal(laid.length, 4);
assert(
  laid.every((l) => !l.compact),
  'Both apparent duplicate pairs retain full names',
);
assert.equal(
  JSON.stringify(pairs),
  before,
  'Scientific projected anchors must never move',
);
for (const l of laid) {
  const raw = pairs.find((p) => p.id === l.id);
  assert.equal(l.x, raw.x);
  assert.equal(l.y, raw.y);
  assert.equal(l.lineX, Math.max(l.offsetX, Math.min(0, l.offsetX + l.width)));
}
for (const [width, height] of [
  [1536, 735],
  [1440, 1000],
  [390, 844],
  [320, 568],
  [844, 390],
]) {
  const list = layoutAtlasIdentityLabels(pairs, width, height);
  assert.equal(new Set(list.map((l) => l.id)).size, list.length);
  for (const l of list)
    assert(
      [l.offsetX, l.offsetY, l.width, l.lineX, l.lineY].every(Number.isFinite),
    );
}
assert.equal(
  layoutAtlasIdentityLabels(pairs, 1536, 735, [
    { left: 0, top: 0, right: 1536, bottom: 735 },
  ]).length,
  0,
  'Never cover controls',
);
const crowded = Array.from({ length: 20 }, (_, i) => ({
  id: String(i),
  name: 'Named galaxy ' + i,
  x: 50 + i * 0.2,
  y: 50 + i * 0.2,
}));
const crowdedLayout = layoutAtlasIdentityLabels(crowded, 390, 844);
assert.equal(
  crowdedLayout.length,
  crowded.length,
  'Crowding cannot erase unblocked identity targets',
);
assert(crowdedLayout.some((l) => l.compact));
console.log(
  'Galaxy identities: 42 unique IDs, sky anchors, seeds and particle buffers; both screenshot pairs identified; stable anchors, narrow layouts, fallback markers and blocked controls pass.',
);

const rectangles = crowdedLayout.map((l) => ({
  left: (l.x * 390) / 100 + l.offsetX,
  top: (l.y * 844) / 100 + l.offsetY,
  right: (l.x * 390) / 100 + l.offsetX + l.width,
  bottom: (l.y * 844) / 100 + l.offsetY + (l.compact ? 28 : 44),
}));
for (let i = 0; i < rectangles.length; i++)
  for (let j = i + 1; j < rectangles.length; j++) {
    const a = rectangles[i],
      b = rectangles[j];
    assert(
      !(
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
      ),
      'Identity click targets must not overlap',
    );
  }
for (const l of crowdedLayout.filter((l) => l.compact)) {
  const left = (l.x * 390) / 100 + l.offsetX + l.tooltipX;
  assert(
    left >= 8 && left + 260 <= 382,
    'Marker tooltip must remain within viewport',
  );
}
console.log(
  'Crowded identities: non-overlapping clickable targets and viewport-bounded names pass.',
);
