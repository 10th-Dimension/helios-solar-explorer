import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as THREE from 'three';
import { smoothWheelStep, ZOOM_LOG_PER_PIXEL } from '../app/smoothWheel.ts';
import {
  localStellarObjects,
  toStellarRenderPosition,
} from '../app/stellar.ts';
import {
  destinationSystems,
  getDestinationSystemByAnchor,
} from '../app/destinationSystems.ts';
import { destinationSystemNavigation } from '../app/destinationNavigation.ts';
import { destinationOrbitGuidesVisible } from '../app/destinationOrbitGuides.ts';
import {
  stellarAnchorMarkerBlend,
  stellarPhotosphereBlend,
  stellarSystemVisualScale,
} from '../app/stellarOverview.ts';

// Exercise the actual rendering pass (not a second implementation of its ownership rule).
// An optional baseline source is useful for showing that this test fails before the patch.
const source = readFileSync(
  process.argv[2] ?? new URL('../app/SolarSystemScene.tsx', import.meta.url),
  'utf8',
);
const start = source.indexOf('let carriedStellarMarker = false;');
const end = source.indexOf('stellarOverview.update(', start);
assert.ok(start >= 0 && end > start);
const compile = (text) =>
  ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
const stellarGroups = new Map(),
  marker = new Map();
const arrivedStellarRef = { current: null };
const camera = new THREE.PerspectiveCamera(36, 1.5, 0.1, 18000);
const runtime = {
  stellarGroups,
  stellarBlend: 1,
  stellarTravel: null,
  releasedDestinationId: null,
};
const env = {
  THREE,
  stellarGroups,
  arrivedStellarRef,
  runtime,
  camera,
  getDestinationSystemByAnchor,
  destinationSystemNavigation,
  destinationOrbitGuidesVisible,
  stellarAnchorMarkerBlend,
  stellarPhotosphereBlend,
  stellarSystemVisualScale,
  stellarOverview: {
    set(index, _pos, opacity) {
      marker.set(index, opacity);
    },
  },
  SHOW_SELECTION_RINGS: false,
  selectedStellarRef: { current: null },
  host: { clientHeight: 800 },
  delta: 1 / 60,
  elapsed: 0,
};
const frame = Function(
  ...Object.keys(env),
  'now',
  compile(source.slice(start, end)),
);
const draw = (now = 0) => frame(...Object.values(env), now);
const tsx = ts.createSourceFile(
  'SolarSystemScene.tsx',
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let capture;
function visit(node) {
  if (
    ts.isPropertyAssignment(node) &&
    node.name.getText(tsx) === 'startReveals'
  ) {
    assert.equal(capture, undefined);
    capture = Function(
      'runtime',
      compile('return ' + node.initializer.getText(tsx) + ';'),
    );
  }
  ts.forEachChild(node, visit);
}
visit(tsx);
for (const [i, object] of localStellarObjects.entries()) {
  const g = new THREE.Group();
  const p = toStellarRenderPosition(object);
  g.position.set(p.x, p.y, p.z);
  const core = new THREE.Object3D(),
    glow = new THREE.Object3D(),
    systemGroup = new THREE.Group();
  systemGroup.userData.orbitGuides = new THREE.Group();
  systemGroup.add(systemGroup.userData.orbitGuides);
  const system = getDestinationSystemByAnchor(object.id);
  for (const body of system?.bodies ?? []) {
    const member = new THREE.Object3D();
    member.name = body.objectId;
    systemGroup.add(member);
  }
  if (system) g.add(systemGroup);
  Object.assign(g.userData, {
    stellarObject: object,
    overviewIndex: i,
    core,
    glow,
    selection: new THREE.Object3D(),
    glowMaterial: { userData: { baseOpacity: 0.5 }, opacity: 0 },
    coreMaterial: { userData: { baseOpacity: 1 }, opacity: 0 },
    stellarAppearance: { glowOpacity: 1 },
    systemGroup: system ? systemGroup : undefined,
  });
  stellarGroups.set(object.id, g);
}
const a = 'alpha-centauri-a',
  p = 'proxima-centauri';
const visible = (id) =>
  Boolean(
    stellarGroups.get(id).visible &&
    stellarGroups.get(id).userData.systemGroup?.visible,
  );
const members = (id) => {
  const out = [];
  if (visible(id))
    stellarGroups.get(id).userData.systemGroup.traverseVisible((n) => {
      if (n.name) out.push(n.name);
    });
  return out;
};
const scale = (id) => stellarGroups.get(id).userData.systemGroup.scale.x;
const place = (id) =>
  camera.position
    .copy(stellarGroups.get(id).position)
    .add(
      new THREE.Vector3(0, 0, getDestinationSystemByAnchor(id).arrivalStandOff),
    );
const settle = (id) => {
  runtime.stellarTravel = null;
  runtime.releasedDestinationId = null;
  arrivedStellarRef.current = id;
  place(id);
  draw();
};
const fly = (id, duration = 8400) => {
  runtime.stellarTravel = {
    targetId: id,
    startAt: 0,
    duration,
    startReveals: capture?.(runtime),
  };
  arrivedStellarRef.current = null;
};
settle(a);
assert.deepEqual(members(a), [a, 'alpha-centauri-b']);
const alphaMarker = stellarGroups.get(a).userData.overviewIndex;
fly(p);
place(p);
draw(8400);
settle(p);
assert.equal(
  visible(a),
  false,
  'Old Alpha A/B still resolved after committed Proxima arrival',
);
assert.deepEqual(members(p), [p, p + '-d', p + '-b']);
assert.ok(
  marker.get(alphaMarker) > 0.9,
  'Departed host retained as a survey point',
);
fly(a);
place(a);
draw(8400);
settle(a);
assert.equal(
  visible(p),
  false,
  'Old Proxima rings and planets must stop drawing on return',
);
assert.deepEqual(members(a), [a, 'alpha-centauri-b']);
assert.ok(capture, 'Test uses the actual flight-start snapshot');

for (const duration of [120, 8400]) {
  settle(a);
  // This case starts from a steady host, not the preceding cancellation.
  for (let k = 0; k < 240; k++) draw();
  fly(p, duration);
  draw();
  assert.ok(
    visible(a) && !visible(p),
    'An overlapping target cannot instantly inflate',
  );
  draw(duration / 2);
  assert.ok(
    Math.abs(scale(a) - 0.5) < 1e-8 && Math.abs(scale(p) - 0.5) < 1e-8,
    'At midpoint both systems are partially resolved',
  );
  const before = [scale(a), scale(p)];
  fly(a, duration);
  draw();
  assert.deepEqual(
    [scale(a), scale(p)],
    before,
    'Retarget from the pose already drawn',
  );
  draw(duration / 4);
  const partial = [scale(a), scale(p)];
  runtime.stellarTravel = null;
  draw();
  assert.ok(
    scale(a) <= partial[0] + 1e-8 && scale(p) <= partial[1] + 1e-8,
    'Nonstellar cancellation must not brighten the old detail',
  );
}
settle(p);
runtime.releasedDestinationId = p;
arrivedStellarRef.current = null;
const nav = destinationSystemNavigation(getDestinationSystemByAnchor(p), 0);
camera.position.copy(stellarGroups.get(p).position).z +=
  (nav.fadeStart + nav.exitDistance) / 2;
draw();
assert.ok(visible(p));
camera.position.copy(stellarGroups.get(p).position).z += nav.exitDistance + 5;
draw();
assert.ok(!visible(p));
place(p);
draw();
assert.ok(visible(p), 'Manual reverse zoom restores its retained host');
// A new route may start before normal wheel easing reaches the distance-based
// scale. Preserve the geometry that was drawn, not just the opacity target.
for (const [radius, wheel] of [
  [180, 100],
  [279, -100],
]) {
  settle(a);
  camera.position.copy(stellarGroups.get(a).position).z += radius;
  for (let k = 0; k < 175; k++) draw();
  let distance = radius,
    pending = wheel;
  for (let k = 0; k < 6; k++) {
    const step = smoothWheelStep(pending, 1 / 60);
    pending = step.pending;
    distance *= Math.exp(step.applied * ZOOM_LOG_PER_PIXEL);
    camera.position.copy(stellarGroups.get(a).position).z += distance;
    draw();
  }
  const shown = scale(a),
    desired = destinationSystemNavigation(
      getDestinationSystemByAnchor(a),
      distance,
    ).reveal;
  assert.ok(
    Math.abs(shown - desired) > 0.2,
    'Wheel created a meaningful pending scale difference',
  );
  fly(p);
  draw();
  assert.ok(
    Math.abs(scale(a) - shown) < 1e-9,
    'Zoom-to-travel must preserve the visible scale on the first frame: ' +
      shown +
      ' vs ' +
      scale(a),
  );
  draw(2100);
  const partial = scale(a);
  fly(a);
  draw();
  assert.ok(
    Math.abs(scale(a) - partial) < 1e-9,
    'Retarget also preserves that same fractional geometry',
  );
  draw(150);
  const lastShown = scale(a);
  runtime.stellarTravel = null;
  for (let k = 0; k < 18; k++) {
    draw();
    assert.ok(
      scale(a) <= lastShown + 1e-9,
      'Canceling a partially damped and retargeted system must not make its geometry grow: ' +
        lastShown +
        ' vs ' +
        scale(a),
    );
  }
  fly(a);
  place(a);
  draw(8400);
  settle(a);
  assert.ok(visible(a) && !visible(p));
}
// Deliberately force all 64 destination frames into overlapping reveal bands (worst case).
// Sol is a survey marker with its own solar scene; never pretend it is a 65th local frame.
for (const g of stellarGroups.values()) g.position.set(0, 0, 0);
let pairs = 0;
for (const s of destinationSystems)
  for (const t of destinationSystems) {
    if (t === s) continue;
    settle(s.anchorObjectId);
    fly(t.anchorObjectId, 120);
    draw(120);
    settle(t.anchorObjectId);
    assert.deepEqual([...stellarGroups.keys()].filter(visible), [
      t.anchorObjectId,
    ]);
    assert.deepEqual(
      members(t.anchorObjectId),
      t.bodies.map((b) => b.objectId),
    );
    assert.ok(
      marker.get(stellarGroups.get(s.anchorObjectId).userData.overviewIndex) >
        0.9,
    );
    pairs++;
  }
console.log(
  'PASS: actual scene render-pass, ' +
    pairs +
    ' directed host pairs across ' +
    destinationSystems.length +
    ' local frames, ' +
    localStellarObjects.length +
    ' survey anchors; Alpha A/B and Proxima members, return, interrupted/reduced-motion flight and manual re-entry. CPU scene assertions; browser QA separate.',
);
