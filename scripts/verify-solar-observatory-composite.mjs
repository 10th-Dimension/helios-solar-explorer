import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  createHomeSurface,
  createHomeLoops,
  createHomeCorona,
} from '../app/solarObservatory.ts';
import { updateCelestialMaterial } from '../app/celestialMaterials.ts';

const hash = (b) => createHash('sha256').update(b).digest('hex');
const fixture = JSON.parse(
  readFileSync(
    new URL(
      './fixtures/solar-observatory-legacy-contract.json',
      import.meta.url,
    ),
  ),
);
assert.equal(
  fixture.baselineSourceSHA256,
  '230f2ade57c782fd352be6834b588d8e37406d600398c6c4f517941a6749d09b',
);
const dispose = (e) => {
  e.materials.forEach((m) => m.dispose());
  e.geometries.forEach((g) => g.dispose());
};
for (const previous of fixture.receipts) {
  const e = createHomeLoops(previous.radius);
  assert.equal(e.group.name, 'Home ultraviolet magnetic arcades');
  assert.equal(e.group.children.length, 36);
  assert.deepEqual(
    e.materials.map((m) => ({
      // Lifecycle shaders intentionally changed by the later prominence request.
      // Preserve every legacy uniform/palette setting and render state exactly.
      uniforms: hash(
        JSON.stringify(
          Object.fromEntries(
            Object.entries(m.uniforms).filter(
              ([key]) =>
                ![
                  'uStrand',
                  'uLoopLift',
                  'uLoopWobble',
                  'uLoopDispersal',
                  'uLoopAcross',
                ].includes(key),
            ),
          ),
        ),
      ),
      transparent: m.transparent,
      depthWrite: m.depthWrite,
      blending: m.blending,
      side: m.side,
    })),
    previous.materials.map((m) => ({
      uniforms: m.uniforms,
      transparent: m.transparent,
      depthWrite: m.depthWrite,
      blending: m.blending,
      side: m.side,
    })),
    'Default nearby-star legacy uniforms and material states must remain byte-identical',
  );
  for (const m of e.materials) {
    assert(
      m.vertexShader.includes(
        'prominenceLifecycle(uTime,uTimeOffset,uRegion,uStrand)',
      ),
    );
    assert(
      m.fragmentShader.includes(
        'float life=vLoopLife*prominenceDissolve(vUv,uPhase);',
      ),
    );
  }
  assert.deepEqual(
    e.geometries.map((g) => ({
      positions: hash(Buffer.from(g.attributes.position.array.buffer)),
      indices: hash(Buffer.from(g.index.array.buffer)),
      uv: hash(Buffer.from(g.attributes.uv.array.buffer)),
    })),
    previous.geometries,
    'Default nearby-star geometry must remain byte-identical',
  );
  dispose(e);
}

const source = readFileSync(
  new URL('../app/solarObservatory.ts', import.meta.url),
  'utf8',
);
assert.ok(
  !/Date\.|performance\.|requestAnimationFrame|TextureLoader|fetch\(/.test(
    source,
  ),
);
const surface = createHomeSurface();
assert.equal(surface.transparent, false);
assert.equal(surface.depthWrite, true);
assert.equal(surface.side, THREE.FrontSide);
assert.equal(surface.blending, THREE.NormalBlending);
// Source guards bind the scalar mirror below to this red, advected surface.
// This is not a GLSL compiler, framebuffer comparison, or GPU timing test.
for (const contract of [
  'float t=(uTime+uTimeOffset)*.34;',
  'vec3 p=n*110.+warp*5.+vec3(t*.63,-t*.91,t*.47);',
  'float detail=(1.-smoothstep(.55,1.8,footprint))*clamp(uQuality,0.,1.);',
  'vec3 fieldDomain=n*36.+warp*5.+vec3(-t*.23,t*.31,t*.13);',
  'float resolved=1.-smoothstep(.45,1.4,fieldFootprint);',
  'network=mix(.64,network,resolved);',
  'strands=mix(.47,strands,resolved);',
  'float emission=.07+.46*network+.15*granules+activeRegion*(.11+.28*strands);',
  'emission*=1.-filaments*.44;',
  'vec3 color=mix(vec3(.13,.002,.001),vec3(2.1,.16,.009),emission);',
  'color+=vec3(.72,.21,.016)*activeRegion*strands*(.8+.2*clamp(uActivity,0.,1.));',
  'color*=.60+.40*mu;',
])
  assert.ok(surface.fragmentShader.includes(contract), contract);
assert.match(surface.fragmentShader, /dFdx\(p\)/);
assert.match(surface.fragmentShader, /dFdy\(fieldDomain\)/);
assert.ok(
  !/for\s*\(|while\s*\(|texture2D|solarGranules|distanceSquared/.test(
    surface.fragmentShader,
  ),
);
assert.ok(!surface.fragmentShader.includes('vec3(1.,.97,.93)'));
assert.match(surface.name, /animated false-color/);

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fract = (n) => n - Math.floor(n);
const hash3 = (p) => {
  p = p.map((x) => fract(x * 0.1031));
  const d =
    p[0] * (p[1] + 33.33) + p[1] * (p[2] + 33.33) + p[2] * (p[0] + 33.33);
  p = p.map((x) => x + d);
  return fract((p[0] + p[1]) * p[2]);
};
const noise3 = (p) => {
  const i = p.map(Math.floor);
  const f = p.map((v) => {
    const x = fract(v);
    return x * x * (3 - 2 * x);
  });
  const h = (x, y, z) => hash3([i[0] + x, i[1] + y, i[2] + z]);
  return mix(
    mix(
      mix(h(0, 0, 0), h(1, 0, 0), f[0]),
      mix(h(0, 1, 0), h(1, 1, 0), f[0]),
      f[1],
    ),
    mix(
      mix(h(0, 0, 1), h(1, 0, 1), f[0]),
      mix(h(0, 1, 1), h(1, 1, 1), f[0]),
      f[1],
    ),
    f[2],
  );
};
const fbm = (p) =>
  noise3(p) * 0.55 +
  noise3(p.map((v) => v * 2.03 + 13)) * 0.28 +
  noise3(p.map((v) => v * 4.1 - 7)) * 0.17;
const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (a, b) => a.map((v) => v * b);
const offset = (a, b) => a.map((v) => v + b);
const ridge = (v, power) => clamp(1 - Math.abs(2 * v - 1)) ** power;
// Scalar mirror of fragment math, with supplied footprint values. It cannot
// emulate GPU derivatives, floating-point precision, tone mapping, or display.
const sampleSurface = (
  n,
  seconds,
  quality = 1,
  footprint = 0,
  fieldFootprint = 0,
  activity = 0,
  mu = 1,
  timeOffset = 0,
) => {
  const t = (seconds + timeOffset) * 0.34;
  const warp = [
    fbm(add(scale(n, 7), [t * 0.72, 0, -t * 0.18])),
    fbm(add(offset(scale(n, 7), 21), [-t * 0.12, -t * 0.61, 0])),
    fbm(add(offset(scale(n, 7), -17), [0, t * 0.17, t * 0.79])),
  ].map((v) => v - 0.5);
  const p = add(add(scale(n, 110), scale(warp, 5)), [
    t * 0.63,
    -t * 0.91,
    t * 0.47,
  ]);
  const detail = (1 - smooth(0.55, 1.8, footprint)) * clamp(quality);
  const granules = mix(0.5, noise3(p), detail);
  const field = fbm(
    add(add(scale(n, 36), scale(warp, 5)), [-t * 0.23, t * 0.31, t * 0.13]),
  );
  const resolved = 1 - smooth(0.45, 1.4, fieldFootprint);
  const network = mix(0.64, ridge(field, 3), resolved);
  const filaments = smooth(
    0.52,
    0.72,
    fbm(add(add(scale(n, 15), scale(warp, 3)), [t * 0.09, 0, -t * 0.11])),
  );
  const activeRegion = smooth(
    0.57,
    0.76,
    fbm(add(scale(n, 5), [0.1, t * 0.08, 0.4])),
  );
  const strandField = fbm(
    add(add(scale(n, 34), scale(warp, 6)), [0, -t * 0.2, t * 0.16]),
  );
  const strands = mix(0.47, ridge(strandField, 6), resolved);
  const emission = clamp(
    (0.07 +
      0.46 * network +
      0.15 * granules +
      activeRegion * (0.11 + 0.28 * strands)) *
      (1 - filaments * 0.44),
  );
  const base = [0.13, 0.002, 0.001],
    hot = [2.1, 0.16, 0.009],
    highlight = [0.72, 0.21, 0.016];
  const color = base.map(
    (v, i) =>
      (mix(v, hot[i], emission) +
        highlight[i] * activeRegion * strands * (0.8 + 0.2 * clamp(activity))) *
      (0.6 + 0.4 * clamp(mu)),
  );
  return { color, emission, granules, detail, network, strands, resolved };
};
const directions = Array.from({ length: 768 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 768;
  const r = Math.sqrt(1 - y * y),
    angle = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(angle), y, r * Math.sin(angle)];
});
const motion = [];
let samples = 0;
for (const quality of [0, 0.5, 1]) {
  const baseline = directions.map((n) => sampleSurface(n, 0, quality));
  for (const seconds of [0.25, 1, 3, 9, 42, 3600]) {
    let delta = 0,
      changed = 0;
    directions.forEach((n, i) => {
      const result = sampleSurface(n, seconds, quality);
      const difference = Math.abs(result.emission - baseline[i].emission);
      delta += difference / directions.length;
      if (difference > 0.01) changed++;
      assert.ok(result.emission >= 0 && result.emission <= 1);
      for (const [channel, maximum] of [2.82, 0.37, 0.025].entries())
        assert.ok(
          Number.isFinite(result.color[channel]) &&
            result.color[channel] >= 0 &&
            result.color[channel] <= maximum + 1e-12,
        );
      assert.ok(
        result.color[0] > result.color[1] * 3 &&
          result.color[1] > result.color[2],
        'Red-dominant linear emission, not a white photosphere',
      );
      if (quality === 0) assert.equal(result.granules, 0.5);
      samples++;
    });
    if (seconds === 1 || seconds === 3) {
      assert.ok(
        delta > 0.01 && changed / directions.length > 0.4,
        'Resolved surface must materially evolve, including at low quality',
      );
      motion.push({
        quality,
        seconds,
        meanEmissionChange: Number(delta.toFixed(5)),
        changedFraction: Number((changed / directions.length).toFixed(3)),
      });
    }
  }
}
for (const n of directions.slice(0, 128)) {
  const paused = sampleSurface(n, 42);
  assert.deepEqual(
    sampleSurface(n, 42),
    paused,
    'Identical shared clock gives identical surface',
  );
  assert.deepEqual(
    sampleSurface(n, 40, 1, 0, 0, 0, 1, 2),
    paused,
    'Time offset follows the same clock',
  );
  const before = sampleSurface(n, 42 - 1e-5);
  const after = sampleSurface(n, 42 + 1e-5);
  assert.ok(
    Math.abs(before.emission - after.emission) < 0.001,
    'Continuous advection, not frame-random noise',
  );
  const center = sampleSurface(n, 42, 1, 0, 0, 1, 1);
  const limb = sampleSurface(n, 42, 1, 0, 0, 1, 0);
  center.color.forEach((v, i) =>
    assert.ok(Math.abs(limb.color[i] - v * 0.6) < 1e-12),
  );
}
const variance = (values) => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
};
let previousVariances = [Infinity, Infinity, Infinity];
for (const footprint of [0, 0.4, 0.7, 1, 1.4, 1.8, 10]) {
  const filtered = directions.map((n) =>
    sampleSurface(n, 9, 1, footprint, footprint),
  );
  for (const [i, key] of ['granules', 'network', 'strands'].entries()) {
    const value = variance(filtered.map((v) => v[key]));
    assert.ok(
      value <= previousVariances[i] + 1e-12,
      key + ' variance must fall as unresolved',
    );
    previousVariances[i] = value;
  }
  if (footprint >= 1.8)
    for (const v of filtered) {
      assert.equal(v.granules, 0.5);
      assert.equal(v.network, 0.64);
      assert.equal(v.strands, 0.47);
    }
}
for (let i = 0; i <= 10000; i++) {
  const footprint = i / 1000;
  let previous = -1;
  for (const quality of [-1, 0, 0.35, 0.7, 1, 2]) {
    const detail = (1 - smooth(0.55, 1.8, footprint)) * clamp(quality);
    assert.ok(detail >= 0 && detail <= clamp(quality) && detail >= previous);
    previous = detail;
  }
}
console.log(
  'Scalar temporal receipts (not framebuffer measurements):',
  JSON.stringify(motion),
);

for (const radius of [0.1, 1, 5.5, 20]) {
  const e = createHomeLoops(radius, true);
  assert.equal(e.materials.length, 36);
  assert.equal(e.geometries.length, 36);
  assert.equal(e.group.children.length, 36);
  for (const g of e.geometries) {
    const p = g.attributes.position;
    assert.equal(p.count, 65 * 7);
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) / radius;
      assert.ok(Number.isFinite(r) && r > 0.985 && r < 1.16);
    }
  }
  for (const m of e.materials) {
    assert.equal(m.transparent, true);
    assert.equal(m.depthWrite, false);
    assert.equal(m.blending, THREE.AdditiveBlending);
    assert.equal(m.uniforms.uLoopLift.value, 0.065);
    assert.match(m.vertexShader, /state\.y\*quietRelax\*uLoopLift/);
    assert.match(
      m.fragmentShader,
      /vec3 radial=normalize\(vWorld-uSunPosition\)/,
    );
    assert.match(
      m.vertexShader,
      /prominenceLifecycle\(uTime,uTimeOffset,uRegion,uStrand\)/,
    );
    assert.match(m.vertexShader, /time\+offset\+region\*3\.37\+strand\*0\.12/);
    assert.match(m.fragmentShader, /uActivityStrength\*uUvView\*uOpacity/);
    assert.ok(!m.fragmentShader.includes('vec3(3.2,.6,.025)'));
  }
  const corona = createHomeCorona(radius);
  assert.equal(corona.uniforms.uRadius.value, radius);
  assert.equal(corona.uniforms.uShellScale.value, 1.24);
  assert.equal(corona.side, THREE.BackSide);
  assert.equal(corona.transparent, true);
  assert.equal(corona.depthWrite, false);
  assert.equal(corona.blending, THREE.AdditiveBlending);
  assert.match(
    corona.fragmentShader,
    /float closestT=max\(-dot\(vLocalCamera,ray\),0\.\)/,
  );
  assert.match(corona.fragmentShader, /uShellScale-\.085,uShellScale-\.005/);
  assert.ok(!/for\(|texture2D/.test(corona.fragmentShader));
  const materials = [surface, corona, ...e.materials];
  for (const m of materials) {
    assert.equal(m.toneMapped, true);
    assert.match(m.fragmentShader, /#include <tonemapping_fragment>/);
    assert.match(m.fragmentShader, /#include <colorspace_fragment>/);
    for (const quality of [0, 0.5, 1]) {
      updateCelestialMaterial(
        m,
        42,
        new THREE.Vector3(5, 2, -1),
        0.75,
        quality,
      );
      const paused = JSON.stringify(m.uniforms);
      updateCelestialMaterial(
        m,
        42,
        new THREE.Vector3(5, 2, -1),
        0.75,
        quality,
      );
      assert.equal(
        JSON.stringify(m.uniforms),
        paused,
        'Identical paused clock leaves all material uniforms unchanged',
      );
      assert.equal(m.uniforms.uTime.value, 42);
      assert.equal(m.uniforms.uQuality.value, quality);
      m.opacity = 0.3;
      updateCelestialMaterial(m, 42, new THREE.Vector3(5, 2, -1), 0, quality);
      assert.equal(m.uniforms.uOpacity.value, 0.3);
    }
  }
  dispose(e);
  corona.dispose();
}
for (const radius of [0, -1, NaN, Infinity])
  assert.throws(() => createHomeCorona(radius), RangeError);

// Scalar forward-ray/corona support checks, including cameras inside the shell.
for (const cameraRadius of [0.999, 1.001, 1.1, 1.239, 1.24, 2, 10, 1000]) {
  for (let i = 0; i <= 720; i++) {
    const angle = (i * Math.PI) / 360,
      ray = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
    const camera = new THREE.Vector3(cameraRadius, 0, 0);
    const along = Math.max(-camera.dot(ray), 0);
    const projected = camera.clone().addScaledVector(ray, along).length();
    assert.ok(Number.isFinite(projected));
    if (ray.x >= 0)
      assert.ok(
        Math.abs(projected - cameraRadius) < 1e-10,
        'Away-facing ray must not invent a reverse limb',
      );
    const outer = 1 - smooth(1.24 - 0.085, 1.24 - 0.005, projected);
    assert.ok(outer >= 0 && outer <= 1);
    if (cameraRadius >= 1.24 && ray.x >= 0) assert.equal(outer, 0);
  }
}
surface.dispose();
console.log(
  `PASS Sun composite contracts: legacy uniform/render states and geometry preserved at 2 radii; intentional shared prominence lifecycle separately verified; 4 Sun radii with unchanged 36-mesh budget; ${samples} finite red-surface scalar samples; continuous temporal evolution at all quality tiers; nonlinear-emission filtering and forward-ray bounds; shared pause/activity/opacity/quality contracts. GPU compile, visual quality and RTX3060 timing are NOT established by this test.`,
);
