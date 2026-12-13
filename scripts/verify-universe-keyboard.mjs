import assert from 'node:assert/strict';
import fs from 'node:fs';
import { queueZoom, wheelPixels, ZOOM_TAP_LOG, ZOOM_HELD_LOG_PER_SECOND, zoomSeconds } from '../app/smoothWheel.ts';
import ts from 'typescript';
import * as THREE from 'three';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import * as journey from '../app/cosmicJourney.ts';
import { atlasPosition, galaxyById } from '../app/galaxies.ts';

// Use the actual event handlers, camera integrator and installed Three adapter.
// No injected production path, WebGL, DOM renderer, or timing assumptions.
const text = fs.readFileSync(
  new URL('../app/GalaxyDomain.ts', import.meta.url),
  'utf8',
);
const ast = ts.createSourceFile(
  'GalaxyDomain.ts',
  text,
  ts.ScriptTarget.Latest,
  true,
);
const domain = ast.statements.find((n) => n.name?.text === 'GalaxyDomain');
const helper =
  ast.statements
    .find((n) => n.name?.text === 'UniverseHeldKeys')
    ?.getText(ast) ?? '';
const names = ['keys', 'keyDown', 'keyUp', 'blur', 'moveCamera', 'wheel', 'finishTravelForInput', 'anchorLocalReverse'];
const members = names
  .map((name) => domain.members.find((n) => n.name?.text === name).getText(ast))
  .join('\n');
const script = ts.transpileModule(
  helper + '\nclass Slice {' + members + '\n}',
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;
let dialog = false;
let wheelLabel = 'sgr-a';
const Slice = new Function('THREE', 'document', 'SUN_ANCHOR', 'queueZoom', 'wheelPixels', 'ZOOM_TAP_LOG', 'ZOOM_HELD_LOG_PER_SECOND', 'zoomSeconds', script + ';return Slice;')(
  THREE,
  {
    querySelector: (q) => (q === 'dialog[open]' && dialog ? {} : null),
    elementFromPoint: () => ({ closest: () => ({ getAttribute: () => wheelLabel }) }),
  },
  journey.SUN_ANCHOR, queueZoom, wheelPixels, ZOOM_TAP_LOG, ZOOM_HELD_LOG_PER_SECOND, zoomSeconds,
);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
function create(drift = false, distance = 10) {
  dialog = false;
  const x = new Slice();
  x.active = true;
  x.state = { view: 'atlas' };
  x.models = new Map();
  x.camera = new THREE.PerspectiveCamera(55, 1, 0.000001, 10000);
  x.camera.position.set(0, 0, distance);
  x.camera.lookAt(0, 0, 0);
  x.camera.updateMatrixWorld();
  x.controls = new UniverseOrbitControls(x.camera, null);
  x.controls.minDistance = 0.00001;
  x.controls.maxDistance = 700;
  x.controls.freeLook = drift;
  x.controls.freeDolly = true;
  x.controls.freeDollyMinimumDistance = 0.000001;
  x.transit = null;
  x.interrupt = () => {};
  x.publish = () => {};
  x.manualDistanceLimit = () => x.controls.maxDistance;
  x.pickGesture = { cancel() {} };
  const event = (key, code, flags = {}) => ({
    key,
    code,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
    stopImmediatePropagation() {},
    target: {
      closest() {
        return null;
      },
    },
    ...flags,
  });
  x.down = (key, code, flags) => {
    const e = event(key, code, flags);
    x.keyDown(e);
    return e.prevented;
  };
  x.up = (key, code, flags) => x.keyUp(event(key, code, flags));
  return x;
}
const start = (x) => x.camera.position.clone();
const cases = [];
function check(name, run) {
  try {
    run();
    cases.push([name, true]);
  } catch (e) {
    cases.push([name, false, e.message]);
  }
}
check('held M87* pitch reaches overhead without half-turn camera roll', () => {
  for (const fps of [20, 60, 144]) {
    const x = create(false, 30);
    x.state.view = 'm87-bh';
    x.controls.minDistance = 14;
    x.camera.position.set(16, 4.5, 24); // Actual authored M87* arrival offset.
    x.controls.update();
    const radius = x.controls.getDistance();
    let last = x.camera.quaternion.clone();
    x.down('ArrowDown', 'ArrowDown');
    for (let i = 0; i < fps * 3; i++) {
      const roll = x.camera.quaternion.angleTo(last);
      assert.ok(roll < 0.051, `M87* frame ${i} at ${fps}fps rolled ${THREE.MathUtils.radToDeg(roll)} degrees`);
      last = x.camera.quaternion.clone();
      if (i % 3 === 0) x.down('ArrowDown', 'ArrowDown', { repeat: true });
      x.moveCamera(1 / fps);
      x.controls.update();
    }
    assert.ok(x.camera.position.angleTo(x.camera.up) < 2e-5, 'Can still reach nearly overhead');
    near(x.controls.getDistance(), radius);
  }
});
check('both poles hold steady and the opposite key backs away immediately', () => {
  for (const [view, freeLook, up] of [
    ['m87-bh', false, new THREE.Vector3(0, 1, 0)],
    ['sgr-a', false, new THREE.Vector3(0, 1, 0)],
    ['m31', false, new THREE.Vector3(0, 1, 0)],
    ['atlas', true, new THREE.Vector3(0, 1, 0)],
    ['orion-nebula', false, new THREE.Vector3(0.3, 0.86, 0.4).normalize()],
  ]) for (const north of [true, false]) {
    const x = create(freeLook, 30);
    x.state.view = view;
    x.camera.up.copy(up);
    const pivot = new THREE.Vector3(5, -8, 11);
    x.controls.target.copy(pivot);
    const basis = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    x.camera.position.copy(new THREE.Vector3()
      .setFromSphericalCoords(30, north ? 0.007 : Math.PI - 0.007, 0.7)
      .applyQuaternion(basis).add(pivot));
    x.controls.update();
    const before = x.camera.quaternion.clone(), eye = x.camera.position.clone();
    const toward = north ? 'ArrowDown' : 'ArrowUp', away = north ? 'ArrowUp' : 'ArrowDown';
    x.down(toward, toward);
    assert.ok(x.camera.quaternion.angleTo(before) < 0.02, `${view} ${toward} tap flips`);
    const atPole = x.camera.quaternion.clone();
    for (let i = 0; i < 60; i++) {
      x.moveCamera(1 / 60);
      x.controls.update();
      assert.ok(x.camera.quaternion.angleTo(atPole) < 1e-5, `${view} ${toward} hold flips`);
    }
    const polar = () => x.camera.position.clone().sub(x.controls.target).angleTo(up);
    assert.ok(Math.abs(polar() - (north ? 0 : Math.PI)) < 2e-5, `${view} cannot reach requested pole`);
    x.up(toward, toward);
    const stopped = polar();
    x.down(away, away);
    assert.ok(Math.abs(Math.abs(polar() - stopped) - 1 / 60) < 1e-7, `${view} reverse cannot leave the pole on its first tap`);
    near(x.controls.getDistance(), 30);
    assert.ok(freeLook ? x.camera.position.distanceTo(eye) < 1e-6 : x.controls.target.equals(pivot),
      `${view} changed its orbit anchor or free-look eye`);
  }
});
check('away from the poles the vertical tap and a held horizontal key stay responsive', () => {
  const x = create(false, 20);
  x.state.view = 'm31';
  x.down('ArrowDown', 'ArrowDown');
  assert.ok(Math.abs(x.camera.position.angleTo(x.camera.up) - (Math.PI / 2 - 1 / 60)) < 1e-9);
  x.down('ArrowLeft', 'ArrowLeft');
  const previousX = x.camera.position.x, before = x.camera.position.angleTo(x.camera.up);
  x.moveCamera(1 / 60);
  x.controls.update();
  assert.ok(Math.abs(x.camera.position.angleTo(x.camera.up) - (before - 1 / 60)) < 1e-9);
  assert.ok(Math.abs(x.camera.position.x - previousX) > 0.3);
  near(x.controls.getDistance(), 20);
  assert.ok(x.controls.target.lengthSq() === 0);
});
check('release Shift before main +', () => {
  const x = create();
  x.down('+', 'Equal', { shiftKey: true });
  x.up('Shift', 'ShiftLeft');
  x.up('=', 'Equal');
  assert.equal(x.keys.has('+'), false);
});
check('modifier shortcut never taken', () => {
  for (const field of ['ctrlKey', 'metaKey', 'altKey', 'isComposing']) {
    const x = create();
    assert.equal(x.down('+', 'Equal', { [field]: true }), false);
    assert.equal(x.down('w', 'KeyW', { [field]: true }), false);
  }
});
check('scene, interactive controls and modal ownership', () => {
  const x = create();
  for (const key of ['w', '=', '-', 'ArrowUp'])
    assert.equal(x.down(key, key, { target: { closest: () => ({}) } }), false);
  const escape = { target: { closest: (selector) =>
    selector.includes('.toolbar-quality select') ? {} : null,
  } };
  const actions = [];
  x.command = (command) => actions.push(command.action);
  assert.equal(x.down('Escape', 'Escape', escape), false, 'Native quality Escape is not canceled');
  assert.deepEqual(actions, [], 'Native quality Escape does not navigate');
  assert.equal(x.down('Escape', 'Escape'), true, 'Canvas Escape remains owned by Universe');
  assert.deepEqual(actions, ['back']);
  dialog = true;
  assert.equal(x.down('w', 'KeyW'), false);
  dialog = false;
  x.active = false;
  assert.equal(x.down('w', 'KeyW'), false);
});
check('upper case and shifted release for all 6 movement keys', () => {
  for (const c of 'wasdqe') {
    const x = create();
    assert.equal(
      x.down(c.toUpperCase(), 'Key' + c.toUpperCase(), { shiftKey: true }),
      true,
    );
    assert.ok(x.keys.has(c));
    x.up(c, 'Key' + c.toUpperCase());
    assert.equal(x.keys.has(c), false);
  }
});
check('keyboard zoom aliases and release under changed modifiers', () => {
  for (const [key, code, up] of [
    ['+', 'Equal', '='],
    ['=', 'Equal', '+'],
    ['+', 'NumpadAdd', '+'],
    ['-', 'Minus', '_'],
    ['-', 'NumpadSubtract', '-'],
  ]) {
    const x = create();
    assert.ok(x.down(key, code));
    x.up(up, code);
    assert.equal(x.keys.has(key === '=' ? '+' : key), false);
  }
});
check(
  'repeats and secondary aliases do not add extra impulse or drop a still-held key',
  () => {
    const x = create();
    x.down('=', 'Equal');
    const once = start(x);
    x.down('+', 'Equal', { repeat: true });
    x.down('+', 'NumpadAdd');
    near(start(x).distanceTo(once), 0);
    x.up('=', 'Equal');
    assert.ok(x.keys.has('+'));
    x.up('+', 'NumpadAdd');
    assert.equal(x.keys.has('+'), false);
  },
);
check('blur clears all physical identities', () => {
  const x = create();
  x.down('+', 'Equal');
  x.blur();
  const last = x.controls.getDistance();
  assert.ok(x.down('=', 'Equal'));
  assert.ok(x.controls.getDistance() < last);
});
check(
  'tap: reciprocal of 1.45 outward; held rate consistent at 5/10/20/30/60/144 FPS',
  () => {
    for (const fps of [5, 10, 20, 30, 60, 144]) {
      const x = create();
      x.down('=', 'Equal');
      near(x.controls.getDistance(), 10 / 1.45);
      for (let i = 0; i < fps; i++) x.moveCamera(1 / fps);
      near(x.controls.getDistance(), (10 / 1.45) * Math.exp(-2.6));
      x.up('=', 'Equal');
      const end = x.controls.getDistance();
      x.down('-', 'Minus');
      near(x.controls.getDistance(), end * 1.45);
    }
  },
);
check('focus minimum / maximum active bounds including black-hole lock', () => {
  for (const [z, min, max, k, code, expect] of [
    [14.1, 14, 700, '=', 'Equal', 14],
    [699, 0.00001, 700, '-', 'Minus', 700],
    [0.0000101, 0.00001, 700, '+', 'NumpadAdd', 0.00001],
  ]) {
    const x = create(false, z);
    x.controls.minDistance = min;
    x.controls.maxDistance = max;
    x.down(k, code);
    near(x.controls.getDistance(), expect);
    x.moveCamera(0.05);
    near(x.controls.getDistance(), expect);
  }
});
check(
  'free-look tap translates both endpoints, release stops; no orbit recenter',
  () => {
    const x = create(true);
    const before = start(x),
      pivot = x.controls.target.clone();
    x.down('=', 'Equal');
    const dx = start(x).sub(before);
    assert.ok(dx.z < 0);
    near(dx.distanceTo(x.controls.target.clone().sub(pivot)), 0);
    near(x.controls.getDistance(), 10);
    x.up('=', 'Equal');
    const end = start(x);
    x.moveCamera(0.05);
    near(end.distanceTo(x.camera.position), 0);
  },
);
check('new tap advances its own key only; repeat causes no added nudge', () => {
  const x = create();
  x.down('a', 'KeyA');
  const px = x.camera.position.x;
  near(px, -10 * 0.7 / 60);
  x.down('w', 'KeyW');
  near(x.camera.position.x, px);
  near(x.camera.position.z, 10 - 10 * 0.7 / 60);
  const before = start(x);
  x.down('w', 'KeyW', { repeat: true });
  near(before.distanceTo(x.camera.position), 0);
  x.down('=', 'Equal');
  near(x.camera.position.x, px);
});
check(
  'diagonal held speed normalized, reduced Free Roam rate and precision near minimum',
  () => {
    for (const r of [0.00001, 0.001, 1, 100]) {
      const x = create(false, r);
      x.down('w', 'KeyW');
      x.down('a', 'KeyA');
      const before = start(x);
      x.moveCamera(0.05);
      near(
        before.distanceTo(x.camera.position),
        Math.max(0.0001, r) * 0.5 * 0.05 * 0.7,
      );
    }
  },
);
const frameExports = {};
new Function('require', 'exports', ts.transpileModule(
  fs.readFileSync(new URL('../app/ScaleBridge.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText)((name) => {
  assert.ok(name === 'three' || name === './cosmicJourney');
  return name === 'three' ? THREE : journey;
}, frameExports);
const namedCenter = (view) => {
  const record = galaxyById(view);
  assert.ok(record);
  const parent = record.parent ? galaxyById(record.parent) : record;
  return frameExports.atlasToGalactic(atlasPosition(parent));
};
const constructor = domain.members.find(ts.isConstructorDeclaration);
const touchPolicy = constructor.body.statements.find(
  (statement) => statement.getText(ast).startsWith('this.controls.keepTouchOrbitPivot ='),
);
const setTouchPolicy = touchPolicy
  ? new Function(touchPolicy.getText(ast))
  : () => {}; // The red run exercises the old, unguarded native path.
function atNamedOrbit(view, distance = 22.86) {
  const x = create(false, distance);
  const center = namedCenter(view);
  x.state.view = view;
  x.controls.target.copy(center);
  x.camera.position.add(center);
  x.controls.minDistance = view === 'm87-bh' ? 14 : 0.00001;
  x.controls.update();
  return { x, center };
}
for (const view of ['m87', 'm87-bh', 'm31']) {
  check(view + ' WASD keeps authored orbit pivot after zoom', () => {
    for (const key of ['w','a','s','d']) {
      const {x, center} = atNamedOrbit(view);
      x.controls.dollyIn(0.9);
      x.controls.update();
      const before = start(x);
      x.down(key, 'Key' + key.toUpperCase());
      assert.ok(before.distanceTo(start(x)) > 0, 'Camera still translates');
      near(x.controls.target.distanceTo(center), 0);
      const moved = start(x);
      x.down('ArrowLeft', 'ArrowLeft');
      assert.ok(moved.distanceTo(start(x)) > 0, 'Normal orbit still rotates');
      near(x.controls.target.distanceTo(center), 0);
    }
  });
}
check('M87* inward key does not cross the authored minimum radius', () => {
  const {x, center} = atNamedOrbit('m87-bh', 14.01);
  x.moveCamera(0.1, new Set(['w']));
  near(x.controls.target.distanceTo(center), 0);
  near(x.camera.position.distanceTo(center), 14);
  assert.ok(x.camera.position.z > center.z);
});
check('named free roam and untracked Atlas still translate both endpoints', () => {
  for (const drift of [true, false]) {
    const {x} = atNamedOrbit('m87');
    x.state.view = drift ? 'm87' : 'atlas';
    x.controls.freeLook = drift;
    const p = start(x), t = x.controls.target.clone();
    x.down('d', 'KeyD');
    near(start(x).sub(p).distanceTo(x.controls.target.clone().sub(t)), 0);
    assert.ok(x.controls.target.distanceTo(t) > 0);
  }
});
class TouchCanvas extends EventTarget {
  style = {};
  clientWidth = 900;
  clientHeight = 600;
  ownerDocument = new EventTarget();
  captures = new Set();
  setPointerCapture(id) { this.captures.add(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 900, height: 600 }; }
}
const pointer = (type, id, x, y, kind = 'touch', button = 0) =>
  Object.assign(new Event(type), {
    pointerId: id, pointerType: kind, pageX: x, pageY: y,
    clientX: x, clientY: y, button, isPrimary: id === 1,
    ctrlKey: false, shiftKey: false, metaKey: false,
  });
function nativeOrbit(view) {
  const {x, center} = atNamedOrbit(view);
  const el = new TouchCanvas();
  const controls = new UniverseOrbitControls(x.camera, el);
  controls.target.copy(center);
  controls.enablePan = true;
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.minDistance = view === 'm87-bh' ? 14 : 0.00001;
  controls.freeDolly = true;
  controls.freeDollyMinimumDistance = 0.000001;
  controls.update();
  x.controls = controls;
  setTouchPolicy.call(x);
  const emit = (type, id, x, y, kind, button) =>
    (type === 'pointerdown' || type === 'pointercancel' ? el : el.ownerDocument)
      .dispatchEvent(pointer(type,id,x,y,kind,button));
  const seeds = () => {
    emit('pointerdown',1,200,250);
    emit('pointerdown',2,400,250);
  };
  return {x, el, controls, emit, seeds, center};
}
for (const view of ['m87', 'm87-bh', 'm31']) {
  check(view + ' asymmetric native pinch maintains center, then one finger orbits same center', () => {
    const {x,el,controls:c,emit,seeds,center} = nativeOrbit(view);
    seeds();
    const distance = c.getDistance();
    emit('pointermove',2,482,280);
    assert.ok(c.getDistance() < distance, 'Native spread actually zooms in');
    for (let i = 0; i < 8; i++) c.update();
    near(c.target.distanceTo(center), 0);
    emit('pointerup',2,482,280);
    const before = start(x);
    emit('pointermove',1,214,253);
    assert.ok(before.distanceTo(start(x)) > 0, 'Surviving contact rotates after pinch');
    near(c.target.distanceTo(center), 0);
    emit('pointercancel',1,214,253);
    assert.equal(el.captures.size,0);
    c.dispose();
  });
}
check('lock release mid-pinch rebases midpoint; cancelled contacts cannot replay', () => {
  const {x,el,controls:c,emit,seeds,center} = nativeOrbit('m87');
  seeds();
  emit('pointermove',2,520,310);
  near(c.target.distanceTo(center), 0);
  c.clearMotion();
  c.freeLook = true;
  const before = start(x);
  emit('pointermove',2,520,310);
  near(before.distanceTo(start(x)), 0);
  near(c.target.distanceTo(center), 0);
  emit('pointermove',2,521,310);
  assert.ok(c.target.distanceTo(center) > 0, 'Free drift still pans and dollies');
  assert.ok(c.target.distanceTo(center) < 0.5, 'First released move is not stale midpoint replay');
  c.cancelPointerGesture();
  const afterCancel = start(x), target = c.target.clone();
  emit('pointermove',2,760,460);
  near(afterCancel.distanceTo(start(x)), 0);
  near(c.target.distanceTo(target), 0);
  assert.equal(el.captures.size,0);
  c.dispose();
});
check('three→two touch handoff reseeds pinch without camera jump', () => {
  const {x,el,controls:c,emit,seeds,center} = nativeOrbit('m87-bh');
  c.pinchOrbitCenter = () => center;
  seeds();
  emit('pointermove',2,424,256);
  assert.ok(c.getDistance() < 22.86);
  emit('pointerdown',3,600,420);
  emit('pointermove',2,448,268);
  const atLift = start(x), radiusAtLift = c.getDistance();
  emit('pointerup',3,600,420);
  near(atLift.distanceTo(start(x)), 0);
  emit('pointermove',2,448,268);
  near(atLift.distanceTo(start(x)), 0);
  emit('pointermove',2,470,278);
  assert.ok(c.getDistance() < radiusAtLift - 0.1, 'Surviving pair resumes real pinch zoom');
  near(c.target.distanceTo(center), 0);
  emit('pointerup',2,470,278);
  emit('pointercancel',1,200,250);
  assert.equal(el.captures.size, 0);
  c.dispose();
});
check('lost captured touch stops stale dolly and survivor orbits at constant radius', () => {
  const {x,el,controls:c,emit,seeds,center} = nativeOrbit('m87-bh');
  c.pinchOrbitCenter = () => center;
  seeds();
  emit('pointermove',2,424,256);
  const before = start(x), radius = c.getDistance();
  assert.ok(el.hasPointerCapture(1));
  el.releasePointerCapture(1);
  el.dispatchEvent(pointer('lostpointercapture',1,200,250));
  near(before.distanceTo(start(x)), 0);
  emit('pointermove',2,446,270);
  assert.ok(before.distanceTo(start(x)) > 0.1, 'Remaining finger is still usable');
  near(c.getDistance(), radius);
  near(c.target.distanceTo(center), 0);
  const afterOrbit = start(x);
  emit('pointermove',1,700,480);
  near(afterOrbit.distanceTo(start(x)), 0);
  emit('pointerup',1,700,480);
  emit('pointerup',2,446,270);
  const afterEnd = start(x);
  emit('pointermove',2,490,320);
  near(afterEnd.distanceTo(start(x)), 0);
  assert.equal(el.captures.size, 0);
  seeds();
  const freshRadius = c.getDistance();
  emit('pointermove',2,429,268);
  assert.ok(c.getDistance() < freshRadius - 0.1, 'Fresh pinch still acquires control');
  near(c.target.distanceTo(center), 0);
  c.cancelPointerGesture();
  assert.equal(el.captures.size, 0);
  c.dispose();
});
check('last touch capture loss handles inactive pointer and permits next gesture', () => {
  const {x,el,controls:c,emit} = nativeOrbit('m87');
  emit('pointerdown',1,200,250);
  el.releasePointerCapture(1);
  const normalRelease = el.releasePointerCapture.bind(el);
  el.releasePointerCapture = (id) => {
    if (id === 1) throw new DOMException('Pointer is not active', 'NotFoundError');
    normalRelease(id);
  };
  el.dispatchEvent(pointer('lostpointercapture',1,200,250));
  el.releasePointerCapture = normalRelease;
  const before = start(x);
  emit('pointermove',1,430,290);
  near(before.distanceTo(start(x)), 0);
  emit('pointerdown',9,400,250);
  emit('pointermove',9,436,278);
  assert.ok(before.distanceTo(start(x)) > 0.1, 'Fresh contact works after the previous capture is lost');
  emit('pointerup',9,436,278);
  assert.equal(el.captures.size, 0);
  c.dispose();
});

check('right mouse pans deliberately; left mouse and Ctrl-wheel preserve the orbit pivot', () => {
  const {x,controls:c,emit,center} = nativeOrbit('m87');
  const before = start(x);
  emit('pointerdown',1,350,250,'mouse',0);
  emit('pointermove',1,382,275,'mouse',0);
  emit('pointerup',1,382,275,'mouse',0);
  assert.ok(before.distanceTo(start(x)) > 0);
  near(c.target.distanceTo(center), 0);
  c.clearMotion();
  const radius = c.getDistance();
  c._handleMouseWheel({deltaY:-20,clientX:380,clientY:250,ctrlKey:true});
  assert.ok(c.getDistance() < radius);
  near(c.target.distanceTo(center), 0);
  emit('pointerdown',1,350,250,'mouse',2);
  emit('pointermove',1,388,280,'mouse',2);
  emit('pointerup',1,388,280,'mouse',2);
  assert.ok(c.target.distanceTo(center) > 0, 'Right-pan remains deliberate');
  c.dispose();
});
check('Milky Way inward wheel routes only in Orbit, never steals a free-drift pivot', () => {
  for (const label of ['sun', 'sgr-a']) for (const freeLook of [true, false]) {
    wheelLabel = label;
    const x = create(freeLook);
    x.state.view = 'milky-way';
    x.canvas = new TouchCanvas();
    x.pendingWheel = 0;
    x.controls.target.set(3, 2, 1);
    x.controls.update();
    const target = x.controls.target.clone();
    x.wheel({
      deltaY: -120, deltaMode: 0, clientX: 450, clientY: 300,
      preventDefault() {}, stopImmediatePropagation() {},
    });
    assert.equal(x.pendingWheel, -120);
    near(x.controls.target.distanceTo(freeLook ? target : new THREE.Vector3().fromArray(
      label === 'sun' ? journey.SUN_ANCHOR : [0,0,0],
    )), 0);
  }
});
const failures = cases.filter((c) => !c[1]);
console.log(JSON.stringify(cases, null, 2));
assert.equal(failures.length, 0, `${failures.length} failed`);
check('both vertical keys change sightline in requested direction on tap and hold', () => {
  for (const free of [false, true]) for (const key of ['ArrowUp','ArrowDown']) {
    const x = create(free, 30);
    const sign = key === 'ArrowUp' ? 1 : -1;
    const pitch = () => x.camera.getWorldDirection(new THREE.Vector3()).dot(x.camera.up);
    const before = pitch();
    x.down(key,key);
    const after = pitch();
    assert.ok((after-before)*sign > 0);
    for (let i=0;i<20;i++) { x.moveCamera(1/60); x.controls.update(); }
    assert.ok((pitch()-after)*sign > 0);
  }
});
assert.ok(cases.at(-1)[1], cases.at(-1)[2]);
console.log('Vertical sightline: both arrows tap/hold in Orbit and Free Roam.');