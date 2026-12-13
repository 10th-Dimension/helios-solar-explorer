import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Vector3 } from 'three';
import { resolveSolarOrbitAnchor } from '../app/solarCameraMode.ts';
const read = (file) => readFileSync(new URL('../app/' + file, import.meta.url), 'utf8');
const page = read('page.tsx');
const scene = read('SolarSystemScene.tsx');
assert.doesNotMatch(page, /setAuroraPreview|aria-label="Strong aurora preview"|SHOW STRONG EARTH AURORA/);
assert.doesNotMatch(scene, /auroraPreview|frameAurora|auroraReturnView/);
assert.match(scene, /astronomicalEvent\(\s*'AURORAL_OVAL',\s*elapsed,\s*64,\s*true,/);
const earth = new Group(), mars = new Group();
earth.userData.entity = { renderRadius: 2 };
mars.userData.entity = { renderRadius: 2 };
for (const [id, group] of [['earth', earth], ['mars', mars]]) {
  const candidate = resolveSolarOrbitAnchor(new Vector3(6, 0, 0), new Map([[id, group]]), id, null);
  assert.equal(candidate.bodyId, id); assert.equal(candidate.minDistance, 2 * 1.14);
}
console.log('Earth and Mars use the same camera distance policy; illustrative aurora remains on without a toggle.');
