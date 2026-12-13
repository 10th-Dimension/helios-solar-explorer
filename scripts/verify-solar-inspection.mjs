import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { solarInspectionNavigation } from '../app/solarInspection.ts';
import { solarSystem } from '../app/spatial.ts';
import { solarNavigationEnvelope } from '../app/solarDisplayScale.ts';

for (const entity of solarSystem.entities) {
  const radius = entity.renderRadius;
  const fadeStart = Math.max(20, radius * 8);
  const threshold = solarInspectionNavigation(radius, 0).exitDistance;
  assert.equal(threshold, Math.max(48, radius * 15), entity.id);
  const approachDistance = Math.hypot(
    Math.max(8.5, radius * 4.3),
    radius * 0.55,
  );
  assert(
    approachDistance < fadeStart,
    entity.id + ': approach is inside inspection',
  );
  assert.deepEqual(solarInspectionNavigation(radius, approachDistance), {
    exitDistance: threshold,
    blend: 1,
    released: false,
  });
  assert.equal(solarInspectionNavigation(radius, fadeStart).blend, 1);
  assert(
    Math.abs(
      solarInspectionNavigation(radius, (fadeStart + threshold) / 2).blend -
        0.5,
    ) < 1e-12,
  );
  assert.equal(
    solarInspectionNavigation(radius, threshold - 1e-6).released,
    false,
  );
  assert.deepEqual(solarInspectionNavigation(radius, threshold), {
    exitDistance: threshold,
    blend: 0,
    released: true,
  });
  assert.equal(solarInspectionNavigation(radius, 18000).blend, 0);
  assert.equal(solarInspectionNavigation(radius, 18000).released, true);
  assert(
    entity.renderOrbit + threshold < solarNavigationEnvelope(1920 / 855).stellarStart,
    entity.id +
      ': release precedes the stellar-scale collapse in every orbit direction',
  );
  let previous = 1;
  for (let step = 0; step <= 1000; step++) {
    const distance = (threshold * 1.2 * step) / 1000;
    const result = solarInspectionNavigation(radius, distance);
    assert(Number.isFinite(result.blend));
    assert(result.blend >= 0 && result.blend <= 1);
    assert(
      result.blend <= previous + 1e-12,
      entity.id + ': outward fade is monotonic',
    );
    assert(
      previous - result.blend < 0.01,
      entity.id + ': no fade discontinuity',
    );
    assert.equal(result.released, distance >= threshold);
    previous = result.blend;
  }
  // The helper is distance-based, not tied to wheel history: touch and reverse
  // motion recover the same intermediate fade without a latched release flag.
  for (const fraction of [0.9, 0.5, 0.1]) {
    const distance = fadeStart + fraction * (threshold - fadeStart);
    assert.equal(solarInspectionNavigation(radius, distance).released, false);
    assert(
      Math.abs(
        solarInspectionNavigation(radius, distance).blend -
          (1 - fraction * fraction * (3 - 2 * fraction)),
      ) < 1e-12,
    );
  }
  assert(
    Math.abs(solarInspectionNavigation(radius, fadeStart + 1e-4).blend - 1) <
      1e-8,
  );
  assert(solarInspectionNavigation(radius, threshold - 1e-4).blend < 1e-8);
}

// Execute the real arrival callback, not a duplicate implementation. This
// checks the state boundary but cannot establish WebGL or input correctness.
const pageSource = readFileSync(
  new URL('../app/page.tsx', import.meta.url),
  'utf8',
);
const page = ts.createSourceFile(
  'page.tsx',
  pageSource,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let arrival;
function visit(node) {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(page) === 'handleArrival'
  ) {
    arrival = node.initializer.arguments[0].getText(page);
  }
  ts.forEachChild(node, visit);
}
visit(page);
assert(arrival, 'The page owns an arrival callback');
function controller(unavailable = false, educationOwner = null) {
  const state = {
    travelTo: { id: 'earth' },
    focusedId: 'earth',
    interiorMode: true,
    auroraPreview: true,
    detailOpen: true,
    compareOpen: true,
    following: false,
    selectedId: 'earth',
    focusRequest: { targetId: 'earth', sequence: 17 },
  };
  const context = { sceneUnavailable: unavailable, educationNavigationRef: { current: educationOwner } };
  for (const key of Object.keys(state)) {
    context['set' + key[0].toUpperCase() + key.slice(1)] = (value) => {
      state[key] = value;
    };
  }
  const compiled = ts.transpileModule('(' + arrival + ')', {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  return { state, arrive: vm.runInNewContext(compiled, context) };
}
{
  const { state, arrive } = controller();
  const request = state.focusRequest;
  arrive(null);
  assert.equal(state.travelTo, null);
  assert.equal(state.focusedId, null);
  for (const key of [
    'interiorMode',
    'auroraPreview',
    'detailOpen',
    'compareOpen',
  ])
    assert.equal(state[key], false, key);
  assert.equal(state.following, true);
  assert.equal(
    state.selectedId,
    'earth',
    'Departure preserves the selected world',
  );
  assert.equal(
    state.focusRequest,
    request,
    'Departure does not issue a Home camera flight',
  );
}
{
  const { state, arrive } = controller();
  arrive('mars');
  assert.equal(state.focusedId, 'mars');
  assert.equal(state.travelTo, null);
  assert.equal(
    state.interiorMode,
    true,
    'Ordinary arrival does not execute departure cleanup',
  );
}
{
  const { state, arrive } = controller(true);
  const original = structuredClone(state);
  arrive(null);
  assert.deepEqual(
    state,
    original,
    'A stale scene callback cannot mutate the no-WebGL path',
  );
}
console.log(
  'Verified all 9 solar inspection thresholds, smooth/reversible fades, release boundary, and real arrival cleanup without selection or camera-request reset.',
);

// The exact matching Home/Solar callback settles only the owner it actually reaches.
for (const [unavailable, arrivedId, settled] of [
  [false, 'earth', true],
  [false, 'mars', false],
  [false, null, false],
  [true, 'earth', false],
]) {
  const owner = { kind: 'world', id: 'earth', presentation: true, pendingSolarFocus: true };
  const { arrive } = controller(unavailable, owner);
  arrive(arrivedId);
  assert.equal(owner.pendingSolarFocus, !settled, 'Only a matching available owned arrival settles the pending flight');
}
