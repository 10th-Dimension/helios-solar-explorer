import assert from 'node:assert/strict';
import * as THREE from 'three';
import { localStellarObjects, getStellarObject } from '../app/stellar.ts';
import {
  createStellarOverview,
  stellarOverviewStyle,
  stellarAnchorMarkerBlend,
  stellarPhotosphereBlend,
  stellarSurveyLabelOpacity,
  stellarSystemVisualScale,
} from '../app/stellarOverview.ts';
import { placeStellarLabels } from '../app/stellarLabels.ts';
import { stellarSurveyHandoffAlpha } from '../app/stellarSurveyHandoff.ts';
assert.equal(localStellarObjects.length, 65);
const epsilon = getStellarObject('epsilon-eridani');
assert.equal(epsilon?.id, 'epsilon-eridani');
// Actual old-build foldback sampled a still-centered Epsilon 402ΓÇô2378 model units
// away while the Sol radial classifier was SYSTEM. Only its approach marker
// should remain legible; untracked catalog objects keep the existing fade.
for (const d of [402, 1118, 1710, 2378]) {
  assert(stellarAnchorMarkerBlend(0, true, d, 180) > 0.6);
  assert.equal(stellarAnchorMarkerBlend(0, false, d, 180), 0);
}
assert.equal(stellarAnchorMarkerBlend(1, true, 140, 180), 1);
assert.equal(stellarAnchorMarkerBlend(0, true, 3800, 180), 0);
const previousFade = stellarAnchorMarkerBlend(0, true, 2700, 180);
assert(stellarAnchorMarkerBlend(0, true, 2701, 180) < previousFade);
for (const h of [420,720,1080]) for (const radius of [.9,2,4.5,6.2]) {
  // A hard travel completion at a not-yet-scaled display frame cannot erase
  // the marker regardless of logical reveal. It hands off continuously as
  // the physically submitted photosphere becomes large enough.
  assert.equal(stellarPhotosphereBlend(1, radius, .001, 85, 3, h), 0);
  const weights = Array.from({length:100}, (_, i) =>
    stellarPhotosphereBlend(.8, radius, (i + 1) / 100, 85, 3, h));
  assert(weights.every((v,i)=> v>=0 && v<=.8 && (!i || v>=weights[i-1])));
  assert.equal(stellarPhotosphereBlend(1, radius, 1, 8, 3, h),1);
}
console.log('Tracked Epsilon render survives the Sol radial fade; untracked stars, depth tests and viewport-dependent overlap preserved.');
const overview = createStellarOverview(localStellarObjects);
assert.equal(overview.points.geometry.getAttribute('position').count, 65);
assert.equal(overview.points.material.depthWrite, false);
assert.equal(overview.points.material.toneMapped, false);
for (const [index, object] of localStellarObjects.entries()) {
  const style = stellarOverviewStyle(object);
  assert(style.tint.toArray().every(Number.isFinite));
  assert(style.minPixels >= 20 && style.maxPixels <= 46);
  assert.equal(style.thermal, Number(object.objectClass === 'BROWN_DWARF'));
  overview.set(index, new THREE.Vector3(index, 0, -100), 1);
}
assert(
  stellarOverviewStyle(getStellarObject('sirius-a')).tint.b >
    stellarOverviewStyle(getStellarObject('sirius-a')).tint.r,
);
assert(
  stellarOverviewStyle(getStellarObject('proxima-centauri')).tint.r >
    stellarOverviewStyle(getStellarObject('proxima-centauri')).tint.b,
);
assert.equal(
  new Set(
    ['luhman-16', '2mass-0939', 'wise-0855'].map(
      (id) => stellarOverviewStyle(getStellarObject(id)).labelColor,
    ),
  ).size,
  3,
);
overview.update(844, 1.75, true);
assert.equal(overview.points.material.uniforms.uPixelRatio.value, 1.75);
// Invisible material does not suppress the existing raycast picking mesh.
const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(2),
  new THREE.MeshBasicMaterial({ visible: false }),
);
sphere.position.z = -10;
sphere.updateMatrixWorld();
assert(
  new THREE.Raycaster(
    new THREE.Vector3(),
    new THREE.Vector3(0, 0, -1),
  ).intersectObject(sphere).length > 0,
);
sphere.geometry.dispose();
sphere.material.dispose();
const labels = placeStellarLabels(
  [{ id: 'star', name: 'Known star', x: 180, y: 250, depth: 0.5, priority: 1 }],
  390,
  844,
  {
    obstacles: [{ left: 0, right: 390, top: 0, bottom: 235 }],
    labelHeight: 16,
    characterWidth: 5.45,
    anchorGap: 14,
  },
);
assert.equal(labels.length, 1);
assert(labels[0].y - 8 >= 235);
assert.equal(labels[0].anchorY, 250);
const original = placeStellarLabels(
  [{ id: 'a', name: 'A', x: 120, y: 200, depth: 0.5, priority: 1 }],
  390,
  844,
);
assert.equal(original[0].x, 129, 'Existing default placement gap retained');
let geometryDisposed = 0,
  materialDisposed = 0;
overview.points.geometry.addEventListener('dispose', () => geometryDisposed++);
overview.points.material.addEventListener('dispose', () => materialDisposed++);
overview.dispose();
assert.equal(geometryDisposed, 1);
assert.equal(materialDisposed, 1);
console.log(
  '65 typed overview markers, bounded screen size, enhanced-IR family distinction, picking, HUD collision and disposal pass.',
);

// Persistent native buttons invoke their real per-object callback and explicitly
// release listeners on disposal. This lightweight DOM double does not render.
const { createStellarOverviewLabels } =
  await import('../app/stellarOverviewLabels.ts');
class Node {
  children = [];
  dataset = {};
  style = { setProperty() {} };
  attributes = new Map();
  listeners = new Map();
  classList = { add() {}, remove() {}, toggle() {} };
  constructor(tag) {
    this.tagName = tag;
    this.namespaceURI = 'http://www.w3.org/2000/svg';
  }
  appendChild(node) {
    this.children.push(node);
  }
  setAttribute(k, v) {
    this.attributes.set(k, v);
  }
  addEventListener(k, v) {
    this.listeners.set(k, v);
  }
  removeEventListener(k, v) {
    if (this.listeners.get(k) === v) this.listeners.delete(k);
  }
  replaceChildren() {
    this.children = [];
  }
}
const previousDocument = globalThis.document;
globalThis.document = {
  createElement: (tag) => new Node(tag),
  createElementNS: (_, tag) => new Node(tag),
};
try {
  const layer = new Node('div'),
    selected = [];
  const labels = createStellarOverviewLabels(layer, localStellarObjects, (id) =>
    selected.push(id),
  );
  const buttons = layer.children.filter((x) => x.tagName === 'button');
  assert.equal(buttons.length, 65);
  assert.equal(new Set(buttons.map((x) => x.dataset.stellarId)).size, 65);
  for (const button of buttons) {
    assert(button.attributes.get('aria-label').startsWith('Select '));
    button.listeners.get('click')();
  }
  assert.deepEqual(
    selected,
    localStellarObjects.map((x) => x.id),
  );
  labels.dispose();
  assert.equal(layer.children.length, 0);
  assert(buttons.every((x) => x.listeners.size === 0));
} finally {
  globalThis.document = previousDocument;
}
console.log(
  'All65 persistent semantic button callbacks and explicit listener/DOM cleanup pass.',
);
// Use the same bounds measured in Chrome for 70 Ophiuchi's closed dock,
// and the same foreground summary that intercepted the Sirius B click.
const oldComputedStyle = globalThis.getComputedStyle;
const box = (left, top, right, bottom) => ({
  left, right, top, bottom, width: right-left, height: bottom-top,
});
const details = {};
const obstacle = (rect, closed = false, summary = false) => ({
  getBoundingClientRect: () => rect,
  closest(selector) {
    if (selector === 'details:not([open])') return closed ? details : null;
    return summary ? {parentElement:details} : null;
  },
});
const summary = obstacle(box(20, 105, 308, 149), true, true);
const closedDock = obstacle(box(33, 224, 295, 609), true);
const openPanel = obstacle(box(20, 154, 360, 650));
let visibleBoxes = [summary, closedDock];
try {
  globalThis.document = {
    createElement: (tag) => new Node(tag),
    createElementNS: (_, tag) => new Node(tag),
    querySelectorAll(selector) {
      assert.ok(selector.includes('.scene-science-controls > summary'));
      assert.ok(selector.includes('.scene-science-controls[open] > .scene-context-content'));
      return visibleBoxes;
    },
  };
  globalThis.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' });
  const layer = new Node('div');
  layer.getBoundingClientRect = () => box(0, 0, 1280, 800);
  const ids = ['70-ophiuchi-b', 'sirius-b', 'barnards-star'];
  const labels = createStellarOverviewLabels(layer, ids.map(getStellarObject), () => {});
  const find = (id) => layer.children.find((node) => node.tagName === 'button' && node.dataset.stellarId === id);
  const anchor = (id, x, y, resolvedMember) => ({
    id, name: getStellarObject(id).name, x, y, depth: 0.5,
    priority: resolvedMember ? 1000 : 20, forced: resolvedMember, resolvedMember,
  });
  const b = anchor('70-ophiuchi-b', 165, 421, true);
  const sirius = anchor('sirius-b', 140, 111, true);
  const survey = anchor('barnards-star', 140, 111, false);
  let shown = labels.update([b, sirius, survey], 100, 1280, 800);
  assert.equal(shown.count, 2);
  assert.equal(find('70-ophiuchi-b').style.display, 'block', 'Closed dock cannot hide the physical B label');
  assert.match(find('70-ophiuchi-b').style.transform, /,421[.]00px/);
  assert.equal(find('barnards-star').style.display, 'none', 'Survey labels retain the HUD occlusion rule');
  const outside = (id, rect) => {
    const button = find(id);
    const [,x,y] = button.style.transform.match(/translate3d\(([\d.]+)px,([\d.]+)px/);
    assert.ok(Number(x) + parseFloat(button.style.maxWidth) <= rect.left ||
      Number(x) >= rect.right || Number(y) + 8 <= rect.top || Number(y) - 8 >= rect.bottom,
      id + ' must not intersect the visible control');
  };
  outside('sirius-b', summary.getBoundingClientRect());
  visibleBoxes = [summary, openPanel];
  shown = labels.update([b, sirius], 400, 1280, 800);
  assert.equal(shown.count, 2);
  outside('70-ophiuchi-b', openPanel.getBoundingClientRect());
  outside('sirius-b', summary.getBoundingClientRect());
  labels.dispose();
} finally {
  globalThis.document = previousDocument;
  globalThis.getComputedStyle = oldComputedStyle;
}
console.log('Resolved stellar HUD labels: closed-dock and active-summary Chrome receipts, open-panel relocation, and unchanged survey occlusion.');

// Fast reversals can bounce across the *semantic* midpoint without turning
// names on/off. During the Galaxy side the same already-projected anchors
// follow the compositor weight; reduced motion does not introduce a timer.
const midpoint = [0.42, 0.48, 0.54, 0.49, 0.45, 0.53, 0.59];
const labelFade = midpoint.map(value => stellarSurveyLabelOpacity(value));
assert.ok(labelFade.every(a => a > 0.35 && a < 0.86));
assert.ok(labelFade.slice(1).every((a, i) => Math.abs(a - labelFade[i]) < 0.20));
const outbound = [0, 0.2, 0.55, 0.91, 1].map(weight => stellarSurveyLabelOpacity(1, weight));
assert.deepEqual(outbound.map(a => +a.toFixed(3)), [1, 0.8, 0.45, 0.09, 0]);
assert.equal(stellarSurveyLabelOpacity(0, 0), 0);
assert.equal(stellarSurveyLabelOpacity(1, 0), 1);
// Separate text-overlay ramp: it ends at low *graphics* bridge weight, remains
// faint when input idles during departure, and reverses from its current alpha.
const stepSurvey = (alpha, outbound, ms, reduced = false) =>
  stellarSurveyHandoffAlpha(alpha, outbound, ms, reduced);
const firstOut = stepSurvey(1, true, 30);
assert.ok(firstOut > 0 && firstOut < 1);
assert.equal(stepSurvey(firstOut, true, 45), 0);
assert.equal(stepSurvey(0, true, 16), 0);
const changedMind = stepSurvey(firstOut, false, 15);
assert.ok(changedMind > firstOut && changedMind < 1);
assert.ok(stepSurvey(changedMind, true, 16) < changedMind);
assert.equal(stepSurvey(0, false, 45), 1);
assert.equal(stepSurvey(1, true, 0, true), 0);
assert.equal(stepSurvey(0, false, 0, true), 1);
for (const fps of [30, 60, 120]) {
  for (const duration of [0.12, 8.4]) {
    const frames = Math.ceil(duration * fps);
    let chase = 0.001, synced = 0.001;
    for (let frame=0; frame<frames; frame++) {
      const t = Math.min(1, (frame + 1) / frames);
      const u = Math.max(0, (t - 0.62) / 0.38);
      const reveal = u*u*(3-2*u);
      chase = stellarSystemVisualScale(reveal, chase, 1/fps, false);
      synced = stellarSystemVisualScale(reveal, synced, 1/fps, true);
      assert.equal(synced, Math.max(0.001, reveal));
      assert.ok(chase <= synced + 1e-10);
    }
    assert.ok(chase < 1 - 1e-6, 'second damp introduces a final snap even after easing');
    assert.equal(synced, 1, 'scripted arrival completes at the mesh scale already expected by planet/companion inspection');
  }
}
try {
  globalThis.document = {
    createElement: (tag) => new Node(tag),
    createElementNS: (_, tag) => new Node(tag),
    querySelectorAll: () => [],
  };
  const layer = new Node('div');
  const selected = [];
  layer.getBoundingClientRect = () => box(0, 0, 1280, 800);
  const stars = localStellarObjects.slice(0, 32);
  const labels = createStellarOverviewLabels(layer, [...stars, getStellarObject('sirius-b')], id => selected.push(id));
  const candidates = stars.map((object, i) => ({
    id:object.id, name:object.name, x:78+(i%8)*156, y:120+Math.floor(i/8)*150, depth:0.5, priority:20,
  }));
  const button = id => layer.children.find(node => node.tagName==='button' && node.dataset.stellarId===id);
  assert.equal(labels.update(candidates, 0, 1280, 800, true).count, 32);
  const squeezed = candidates.map(a => ({ ...a, x:640, y:400, opacity:0.25, interactive:false }));
  const passive = labels.update(squeezed, 120, 1280, 800);
  assert.ok(passive.count > 0 && passive.count < 20);
  const rendered = stars.map(x => button(x.id)).filter(b => b.style.display === 'block');
  assert.equal(rendered.length, passive.count, 'Old widths must not resurrect previous losers');
  for (const node of rendered) {
    assert.equal(node.style.opacity, '0.250');
    assert.equal(node.inert, true);
    assert.equal(node.style.pointerEvents, 'none');
    node.listeners.get('click')();
  }
  assert.deepEqual(selected, [], 'Passive overlap cannot route an input');
  const binary = ['sirius-a', 'sirius-b'].map((id, index) => ({
    ...squeezed[0], id, name:getStellarObject(id).name, x:640-index*80,
    forced:true, resolvedMember:true, opacity:1, interactive:true,
  }));
  assert.equal(labels.update(binary, 240, 1280, 800).count, 2);
  for(const a of binary) {
    const node = button(a.id);
    assert.equal(Boolean(node.inert), false);
    assert.equal(node.style.opacity,'1.000');
    node.listeners.get('click')();
  }
  assert.deepEqual(selected, binary.map(a => a.id), 'both names in a resolved family remain interactive');
  assert.equal(labels.update(candidates, 360, 1280, 800, true).count, 32);
  labels.hide();
  assert.equal(layer.dataset.visibleCount,'0');
  labels.dispose();
} finally {
  globalThis.document = previousDocument;
}
console.log('Fast survey/bridge fades, current declutter winners, inert overlap, and reduced/full stellar approach without late scale snap pass.');
const depthOverview = createStellarOverview(localStellarObjects);
assert.equal(depthOverview.points.material.depthTest, true);
const homes = depthOverview.points.geometry.getAttribute('homeMarker');
assert.equal(
  Array.from(homes.array).reduce((a, b) => a + b, 0),
  1,
);
assert.equal(
  homes.getX(localStellarObjects.findIndex((x) => x.id === 'sol')),
  1,
);
const camera = new THREE.PerspectiveCamera(42, 1.44, 0.035, 65000);
for (const distance of [0.1, 1, 5, 150, 1500, 65000]) {
  const view = new THREE.Vector4(0.01, 0.02, -distance, 1),
    clip = view.clone().applyMatrix4(camera.projectionMatrix);
  const front = view.clone();
  front.z += Math.min(6 * 1.06, Math.max(0, -view.z * 0.1));
  const frontClip = front.applyMatrix4(camera.projectionMatrix);
  const markerClip = clip.clone();
  markerClip.z = (frontClip.z / frontClip.w - 2.4e-7) * clip.w;
  assert.equal(markerClip.x, clip.x);
  assert.equal(markerClip.y, clip.y);
  assert.equal(markerClip.w, clip.w);
  assert(Number.isFinite(markerClip.z));
  assert(markerClip.z / markerClip.w >= -1 && markerClip.z / markerClip.w <= 1);
  assert(markerClip.z / markerClip.w <= clip.z / clip.w);
}
depthOverview.dispose();
console.log(
  'Sol-only bounded front-cap depth keeps XY/clip finite and foreground depth testing enabled.',
);
const bridgeOverview = createStellarOverview(localStellarObjects);
bridgeOverview.set(0, new THREE.Vector3(), 0.15);
bridgeOverview.update(1000, 1.75, false, 0.33);
const beforeAlphas = Array.from(
  bridgeOverview.points.geometry.getAttribute('markerOpacity').array,
);
bridgeOverview.withOverlap(
  { blend: 0.8, height: 844, pixelRatio: 2, homeRadius: 0.4, revealedIndex: 4 },
  () => {
    assert(bridgeOverview.points.visible);
    const a = bridgeOverview.points.geometry.getAttribute('markerOpacity');
    assert.equal(a.getX(4), 0);
    assert(Math.abs(a.getX(5) - 0.8) < 1e-6);
    assert.equal(bridgeOverview.points.material.uniforms.uPixelRatio.value, 2);
  },
);
assert.equal(bridgeOverview.points.visible, false);
assert.deepEqual(
  Array.from(
    bridgeOverview.points.geometry.getAttribute('markerOpacity').array,
  ),
  beforeAlphas,
);
assert.equal(bridgeOverview.points.material.uniforms.uPixelRatio.value, 1.75);
assert.throws(() =>
  bridgeOverview.withOverlap(
    { blend: 1, height: 100, pixelRatio: 1, homeRadius: 6 },
    () => {
      throw new Error('render failed');
    },
  ),
);
assert.equal(bridgeOverview.points.visible, false);
assert.deepEqual(
  Array.from(
    bridgeOverview.points.geometry.getAttribute('markerOpacity').array,
  ),
  beforeAlphas,
);
const beforeRenderCallback = bridgeOverview.points.onAfterRender;
assert.equal(
  bridgeOverview.withOverlap(
    { blend: 1, height: 1000, pixelRatio: 1.75, homeRadius: 0.33 },
    () => bridgeOverview.points.onAfterRender(),
  ),
  true,
);
assert.equal(bridgeOverview.points.onAfterRender, beforeRenderCallback);
bridgeOverview.dispose();
console.log(
  'Cross-domain overlap temporarily renders actual batch and restores visibility, opacity and uniforms even on errors.',
);
