import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { journeyHome, journeyReducer, distanceRulerPosition, universeDestinations } from '../app/universe.ts';
let state = journeyReducer(journeyHome, { type: 'start', target: 'm31' });
state = journeyReducer(state, { type: 'tick', progress: .6 });
assert.equal(journeyReducer(state, { type: 'tick', progress: .2 }).progress, .6);
assert.deepEqual(journeyReducer(state, { type: 'tick', progress: NaN }), state);
state = journeyReducer(state, { type: 'start', target: 'm33' });
assert.equal(state.progress, 0);
assert.equal(state.target, 'm33');
state = journeyReducer(state, { type: 'home' });
assert.deepEqual(journeyReducer(state, { type: 'tick', progress: 1 }), journeyHome);
for (let i = 0; i < 20; i++) {
 state = journeyReducer(state, { type: 'start', target: i % 2 ? 'm31' : 'm33' });
 state = journeyReducer(state, { type: 'tick', progress: 2 });
 assert.equal(state.phase, 'observing');
 assert.equal(state.progress, 1);
 state = journeyReducer(state, { type: 'home' });
}
assert.equal(distanceRulerPosition(0), 0);
assert.equal(distanceRulerPosition(3e6), 1);
assert.ok(distanceRulerPosition(1e3) < distanceRulerPosition(1e5));
const manifest = JSON.parse(readFileSync(new URL('../data/universe-observations.json', import.meta.url)));
for (const item of universeDestinations) {
 const asset = manifest.assets.find(asset => asset.id === item.id);
 assert.ok(asset);
 assert.ok(item.distanceLy > 0);
 assert.ok(item.distanceSource.startsWith('https://science.nasa.gov/'));
 assert.ok(item.credit.length > 20);
 assert.equal(createHash('sha256').update(readFileSync(new URL(`../public${item.image}`, import.meta.url))).digest('hex'), asset.sha256);
 assert.ok(asset.bytes < 400_000, 'Preview must remain bounded');
}
console.log('Universe: cancellation, replacement, repeated arrival, monotonic finite progress, ruler and asset provenance pass.');
await import('./verify-observation-images.mjs');
