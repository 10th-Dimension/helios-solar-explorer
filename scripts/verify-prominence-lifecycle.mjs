import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  createHomeSurface,
  createHomeLoops,
  createHomeCorona,
} from '../app/solarObservatory.ts';
import {
  createStellarActivity,
  stellarAppearanceProfile,
} from '../app/stellarAppearance.ts';
import { stellarObjects } from '../app/stellar.ts';
import { updateCelestialMaterial } from '../app/celestialMaterials.ts';
import {
  PROMINENCE_LIFECYCLE as P,
  PROMINENCE_STYLE,
  prominenceLifecycle,
  prominenceLifecycleGLSL,
  prominenceDissolveGLSL,
} from '../app/prominenceLifecycle.ts';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const fixture = JSON.parse(
  readFileSync(
    'scripts/fixtures/prominence-pre-lifecycle-contract.json',
    'utf8',
  ),
);
const materialHashes = (m) => ({
  vertex: hash(m.vertexShader),
  fragment: hash(m.fragmentShader),
  uniforms: hash(JSON.stringify(m.uniforms)),
});
const surface = createHomeSurface(),
  corona = createHomeCorona(1);
assert.deepEqual(
  materialHashes(surface),
  fixture.surface,
  'Red R4 surface shaders and uniforms exactly retained',
);
assert.deepEqual(
  materialHashes(corona),
  fixture.corona,
  'Forward-ray solar corona exactly retained',
);
assert.equal(
  hash(readFileSync('app/stellarAppearance.ts')),
  fixture.stellarAppearanceSource,
  'All stellar gates, palettes, surface and forward-ray halo source exactly retained',
);
surface.dispose();
corona.dispose();
const appearanceStatements = (m) =>
  m.fragmentShader.match(
    /(?:vec3 )?color=[^;]+;|float (?:flow|thread|pulse|limb)=[^;]+;/g,
  );
const dispose = (e) => {
  e.materials.forEach((m) => m.dispose());
  e.geometries.forEach((g) => g.dispose());
};
for (const solar of [false, true])
  for (const radius of [0.03, 1, 5.5, 22]) {
    const effects = createHomeLoops(radius, solar);
    assert.equal(effects.group.children.length, 36);
    assert.equal(effects.materials.length, 36);
    assert.equal(effects.geometries.length, 36);
    const style = solar ? PROMINENCE_STYLE.solar : PROMINENCE_STYLE.stellar;
    for (let i = 0; i < effects.materials.length; i++) {
      const m = effects.materials[i];
      assert.deepEqual(
        appearanceStatements(m),
        fixture[
          solar
            ? 'solarLoopAppearanceStatements'
            : 'defaultLoopAppearanceStatements'
        ],
        'Flow, thread, color palette and limb styling exactly retained',
      );
      assert(m.vertexShader.includes(prominenceLifecycleGLSL));
      assert(m.fragmentShader.includes(prominenceDissolveGLSL));
      assert(
        m.fragmentShader.includes(
          'float life=vLoopLife*prominenceDissolve(vUv,uPhase);',
        ),
      );
      assert(
        !m.fragmentShader.includes('life=(.10+.90*life)'),
        'No visible floor at cycle reset',
      );
      assert(
        !m.fragmentShader.includes('float cycle='),
        'Vertex and fragment share one lifecycle, not drifting copies',
      );
      assert.equal(m.uniforms.uLoopLift.value, style.lift);
      assert.equal(m.uniforms.uLoopWobble.value, style.wobble);
      assert.equal(m.uniforms.uLoopDispersal.value, style.dispersal);
      assert(Math.abs(m.uniforms.uLoopAcross.value.length() - 1) < 1e-12);
      assert.equal(
        m.uniforms.uGlow.value,
        i % 2,
        'Existing thin/glow pair retained, not extra bloom',
      );
      assert.equal(m.transparent, true);
      assert.equal(m.depthWrite, false);
      assert.equal(m.blending, THREE.AdditiveBlending);
      for (const quality of [0, 0.5, 1]) {
        updateCelestialMaterial(m, 57, new THREE.Vector3(), 0.25, quality);
        const before = JSON.stringify(m.uniforms);
        updateCelestialMaterial(m, 57, new THREE.Vector3(), 0.25, quality);
        assert.equal(
          JSON.stringify(m.uniforms),
          before,
          'Pause and repeated clock are deterministic',
        );
      }
      if (solar && radius === 1) {
        const g = effects.geometries[i];
        assert.deepEqual(
          {
            positions: hash(Buffer.from(g.attributes.position.array.buffer)),
            indices: hash(Buffer.from(g.index.array.buffer)),
            uv: hash(Buffer.from(g.attributes.uv.array.buffer)),
          },
          fixture.solarGeometries[i],
        );
      }
    }
    dispose(effects);
  }

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const atPhase = (phase, epoch, region = 0, strand = 0, offset = 0) =>
  prominenceLifecycle(
    (epoch + phase) * P.period -
      region * P.regionOffset -
      strand * P.strandOffset -
      offset,
    region,
    strand,
    offset,
  );
let temporalSamples = 0,
  selectedCycles = 0,
  quietCycles = 0,
  maxOpacityStep = 0;
for (let region = 0; region < 6; region++)
  for (let strand = 0; strand < 3; strand++)
    for (let epoch = 0; epoch < 8; epoch++) {
      const mid = atPhase(0.75, epoch, region, strand);
      if (mid.selected) selectedCycles++;
      else quietCycles++;
      assert(mid.life > 0.4, 'Dispersal remains visible during the long decay');
      assert(
        mid.selected ? mid.dispersal > 0.5 : mid.dispersal === 0,
        'Only selected cycles disperse',
      );
      for (const phase of [0, 0.02, 0.04, 0.94, 0.96, 1 - 1e-8])
        assert(
          atPhase(phase, epoch, region, strand).life < 1e-20,
          'Invisible guard interval around cycle reset',
        );
      for (const phase of [0.04, 0.2, 0.56, 0.94]) {
        const before = atPhase(phase - 1e-6, epoch, region, strand).life;
        const after = atPhase(phase + 1e-6, epoch, region, strand).life;
        assert(
          Math.abs(after - before) < 1e-8,
          'Birth/end and hold joins have zero-slope opacity',
        );
      }
      let previous = atPhase(0, epoch, region, strand);
      for (let step = 1; step <= P.period * 60; step++) {
        const phase = step / (P.period * 60);
        const state = atPhase(phase, epoch, region, strand);
        for (const key of ['life', 'rise', 'release', 'dispersal'])
          assert(
            Number.isFinite(state[key]) && state[key] >= 0 && state[key] <= 1,
          );
        maxOpacityStep = Math.max(
          maxOpacityStep,
          Math.abs(state.life - previous.life),
        );
        for (const [solar, style] of [
          [true, PROMINENCE_STYLE.solar],
          [false, PROMINENCE_STYLE.stellar],
        ]) {
          const time = (epoch + phase) * P.period;
          for (const uv of [0, 0.25, 0.5, 0.75, 1]) {
            const arch = Math.pow(Math.max(0, Math.sin(uv * 3.141593)), 0.8);
            const lift =
              arch *
                (state.rise *
                  (1 - 0.18 * (state.release - state.dispersal)) *
                  style.lift +
                  style.wobble *
                    Math.sin(
                      time * 2.8 + uv * 15 + region * 1.93 + strand * 0.065,
                    )) +
              state.dispersal * style.dispersal * (0.18 + 0.82 * arch);
            const lateral = (strand - 1) * 0.012 * state.dispersal * arch;
            const roots =
              1 -
              state.dispersal +
              state.dispersal *
                smooth(0.02, 0.3, Math.max(0, Math.sin(uv * 3.141593)));
            const wisps =
              1 -
              state.dispersal *
                0.72 *
                (0.5 +
                  0.5 *
                    Math.sin(uv * 19 + (region * 1.93 + strand * 0.065) * 4));
            assert(roots >= 0 && roots <= 1 && wisps >= 0 && wisps <= 1);
            assert(
              lift >= -0.014001 && lift <= (solar ? 0.116 : 0.235),
              'Restrained radial displacement',
            );
            assert(Math.abs(lateral) <= 0.012001);
            assert(
              1.23 * (Math.abs(lift) + Math.abs(lateral)) < 0.95,
              'Existing expanded bounds cover the deformation',
            );
          }
        }
        previous = state;
        temporalSamples++;
      }
    }
assert.equal(
  selectedCycles / (selectedCycles + quietCycles),
  0.25,
  'Illustrative minority of cycles, not every prominence ejects',
);
assert(maxOpacityStep < 0.007, 'No abrupt 60-Hz opacity step');
assert.deepEqual(
  prominenceLifecycle(42, 2, 1, 3.4),
  prominenceLifecycle(45.4, 2, 1, 0),
  'Existing seeded stellar offset retained',
);

let eligible = 0,
  excluded = 0;
for (const object of stellarObjects) {
  const profile = stellarAppearanceProfile(object),
    effects = createStellarActivity(object, 1);
  assert.equal(
    effects.materials.length,
    profile.activity ? 37 : 1,
    'Class gate still controls whether any arcades exist',
  );
  if (profile.activity) {
    eligible++;
    for (const m of effects.materials.slice(0, 36)) {
      assert.equal(m.uniforms.uFalseColor.value, 0);
      assert.equal(m.uniforms.uActivityStrength.value, profile.activity);
      assert.equal(m.uniforms.uTimeOffset.value, profile.phase);
      assert.equal(m.uniforms.uTint.value.getHex(), profile.tint.getHex());
    }
  } else excluded++;
  assert(
    effects.materials
      .at(-1)
      .fragmentShader.includes(
        'float closestT=max(-dot(vLocalCamera,ray),0.);',
      ),
  );
  dispose(effects);
}
console.log(
  `PASS prominence lifecycle: ${temporalSamples} temporal states, max 60-Hz opacity step ${maxOpacityStep.toFixed(6)}; invisible wraps, smooth birth/decay, minority outward dispersal, retained 36-mesh budget and geometry; exact red R4 surface, corona, stellar source and loop appearance statements; ${eligible} eligible and ${excluded} excluded stellar gates. GPU compile/appearance/performance remain unverified.`,
);
