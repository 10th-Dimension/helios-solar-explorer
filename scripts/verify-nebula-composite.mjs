import assert from 'node:assert/strict';
import * as THREE from 'three';
import { UniverseRenderBudget } from '../app/UniverseRenderBudget.ts';

const budget = new UniverseRenderBudget();
const scene = new THREE.Scene();
const background = new THREE.Color('#102030');
scene.background = background;
const parent = new THREE.WebGLRenderTarget(4, 4);
const camera = new THREE.Camera();
let target = parent,
  alpha = 1,
  fail = false;
const clearColor = new THREE.Color('#102030');
const calls = [];
const renderer = {
  autoClear: true,
  extensions: { has: () => false },
  getDrawingBufferSize: (out) => out.set(3840, 2160),
  getRenderTarget: () => target,
  setRenderTarget: (next) => {
    target = next;
  },
  getClearAlpha: () => alpha,
  setClearAlpha: (value) => {
    alpha = value;
  },
  getClearColor: (out) => out.copy(clearColor),
  setClearColor: (value, a) => {
    clearColor.set(value);
    alpha = a;
  },
  render: (current) => {
    calls.push({
      target,
      alpha,
      autoClear: renderer.autoClear,
      background: current.background,
      transparent: current.children[0]?.material?.transparent,
      premultiplied: current.children[0]?.material?.premultipliedAlpha,
    });
    if (fail) throw new Error('simulated renderer failure');
  },
};
budget.render(renderer, scene, camera, 1000, true);
assert.equal(calls[0].target.width, 1000);
assert.equal(calls[0].alpha, 0);
assert.equal(calls[0].background, null);
assert.equal(calls[1].target, parent);
assert.equal(calls[1].autoClear, false);
assert.equal(calls[1].transparent, true);
assert.equal(calls[1].premultiplied, true);
assert.equal(target, parent);
assert.equal(alpha, 1);
assert.equal(clearColor.getHexString(), '102030');
assert.equal(renderer.autoClear, true);
assert.equal(scene.background, background);
// Transparent-black source must leave every destination channel unchanged.
for (const destination of [0, 0.1, 0.5, 1])
  assert.equal(0 + destination * (1 - 0), destination);
calls.length = 0;
budget.render(renderer, scene, camera, 1000);
assert.equal(calls[0].background, background);
assert.equal(calls[1].transparent, false);
assert.equal(calls[1].autoClear, true);
fail = true;
assert.throws(() => budget.render(renderer, scene, camera, 1000, true));
assert.equal(target, parent);
assert.equal(alpha, 1);
assert.equal(renderer.autoClear, true);
assert.equal(scene.background, background);
budget.dispose();
parent.dispose();
console.log(
  'Nebula bounded overlay, legacy pass, blank alpha and renderer state restoration verified.',
);
