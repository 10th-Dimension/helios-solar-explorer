import * as THREE from 'three';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
import { nebulaTracers } from '../app/nebulaGeometry.ts';
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
});
try {
  const {
    nebulaRadius,
    nebulaHostAnchor,
    nebulaOrientation,
    nebulaViewDistance,
    nebulaCameraLy,
    nebulaTransitionPosition,
  } = await server.ssrLoadModule('/app/nebulaScale.ts');
  const { hostPhysicalRadiusKpc, hostDiameterLy } = await server.ssrLoadModule(
    '/app/nebulaHostScale.ts',
  );
  const { SUN_ANCHOR } = await server.ssrLoadModule('/app/cosmicJourney.ts');
  const { galaxyById, galaxyCatalog } =
    await server.ssrLoadModule('/app/galaxies.ts');
  const { nebulaVolume } = await server.ssrLoadModule('/app/NebulaVolume.ts');
  const { galaxyNoise } = await server.ssrLoadModule('/app/GalaxyVolume.ts');
  const noise = galaxyNoise();
  const a = new THREE.Vector3(10, 0, 0),
    b = new THREE.Vector3(-0.001, 0, 0),
    origin = new THREE.Vector3();
  for (let i = 0; i <= 100; i++) {
    const t = i / 100,
      p = nebulaTransitionPosition(a, b, origin, t);
    assert(p.toArray().every(Number.isFinite));
    assert(
      Math.abs(
        p.length() - Math.exp(Math.log(10) * (1 - t) + Math.log(0.001) * t),
      ) < 1e-10,
    );
  }
  assert(nebulaTransitionPosition(a, b, origin, 0).distanceTo(a) < 1e-12);
  assert(nebulaTransitionPosition(a, b, origin, 1).distanceTo(b) < 1e-12);
  const nebulae = galaxyCatalog.filter((g) => g.kind === 'nebula');
  assert.equal(nebulae.length, 6);
  const hashes = new Set();
  const kinds = new Set();
  const poses = [];
  for (const g of nebulae) {
    const host = galaxyById(g.parent),
      radius = nebulaRadius(g, host),
      anchor = nebulaHostAnchor(g, host);
    assert(radius > 0 && radius < 1, g.id + ' physical host-scale radius');
    assert(
      Math.abs(radius / 6 - g.nebula.extentLy / hostDiameterLy(host)) < 1e-14,
    );
    assert(
      Math.abs(nebulaCameraLy(radius * 2, host) - g.nebula.extentLy) < 1e-8,
    );
    assert(anchor.toArray().every(Number.isFinite));
    const artisticChange = {
      ...host,
      model: { ...host.model, radius: host.model.radius * 2 },
    };
    assert.equal(
      nebulaRadius(g, artisticChange),
      radius,
      'artistic morphology radius must not define physical scale',
    );
    assert(nebulaHostAnchor(g, artisticChange).distanceTo(anchor) < 1e-12);
    if (g.parent === 'milky-way') {
      const zero = nebulaHostAnchor({ ...g, distanceKpc: 0 }, host);
      assert(
        zero.distanceTo(new THREE.Vector3().fromArray(SUN_ANCHOR)) < 1e-12,
        'zero-distance local origin is the exact marked Sun',
      );
      const expected = (g.distanceKpc * 6) / hostPhysicalRadiusKpc(host);
      assert(
        Math.abs(anchor.distanceTo(zero) - expected) < 1e-12,
        'local positions and cloud extent use the same kpc conversion',
      );
    }
    assert(Math.abs(nebulaOrientation(g).length() - 1) < 1e-12);
    for (const aspect of [0.4, 1, 1.8, 3])
      assert(nebulaViewDistance(radius, aspect) > radius * 3);
    if (g.parent !== 'milky-way') {
      const altered = nebulaHostAnchor(
        { ...g, distanceKpc: g.distanceKpc + 100 },
        host,
      );
      assert(
        altered.distanceTo(anchor) < 1e-12,
        'rounded external distance cannot generate host depth',
      );
    }
    const a = nebulaTracers(g.model.seed, 350),
      b = nebulaTracers(g.model.seed, 650),
      again = nebulaTracers(g.model.seed, 350);
    for (const key of ['positions', 'colors', 'sizes']) {
      assert.deepEqual(a[key], again[key]);
      assert.deepEqual(a[key], b[key].slice(0, a[key].length));
      assert([...b[key]].every(Number.isFinite));
    }
    hashes.add(createHash('sha256').update(a.positions).digest('hex'));
    const volume = nebulaVolume(g, false, noise);
    assert.equal(volume.children.length, 2);
    const shader = volume.children[0].material;
    assert.equal(
      shader.uniforms.referenceReady.value,
      0,
      'SSR retains procedural fallback',
    );
    assert(
      shader.uniforms.referenceExtent.value
        .toArray()
        .every((v) => v > 0 && Number.isFinite(v)),
    );
    assert(
      shader.fragmentShader.includes('referenceAppearance'),
      'Reference changes appearance only',
    );
    assert(
      !shader.fragmentShader.includes('observedVolume'),
      'No image-derived density extrusion',
    );
    kinds.add(shader.uniforms.kind.value);
    for (const branch of [
      'if(kind<.5)',
      'if(kind>.5&&kind<1.5)',
      'if(kind>1.5&&kind<2.5)',
      'if(kind>2.5&&kind<3.5)',
      'if(kind>3.5&&kind<4.5)',
      'else if(kind>4.5)',
    ])
      assert(
        shader.fragmentShader.includes(branch),
        `Distinct morphology branch missing: ${branch}`,
      );
    for (const feature of [
      'float bay=',
      'float body=0.,skin=0.',
      'float ridge=',
      'float horse=',
      'float web=',
      'float shell=0.,interior=0.',
    ])
      assert(
        shader.fragmentShader.includes(feature),
        `Distinct morphology field missing: ${feature}`,
      );
    const position = anchor
      .clone()
      .add(
        new THREE.Vector3(
          0,
          0,
          nebulaViewDistance(radius, 1.5),
        ).applyQuaternion(nebulaOrientation(g)),
      );
    poses.push({ anchor, position });
    assert.equal(volume.scale.z, g.nebula.depthLy / g.nebula.extentLy);
    assert.equal(volume.children[0].material.uniforms.samples.value, 88);
    assert(
      volume.children[0].material.fragmentShader.includes('trans*=absorb'),
    );
    volume.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
  assert.equal(
    hashes.size,
    6,
    'each nebula uses a stable independent tracer population',
  );
  assert.equal(
    hostPhysicalRadiusKpc(galaxyById('milky-way')),
    16,
    'Milky Way retains the exact v10 local/Sun metric',
  );
  assert.equal(hostDiameterLy(galaxyById('lmc')), 14000);
  assert.equal(hostDiameterLy(galaxyById('m33')), 60000);
  assert(
    Math.abs(
      nebulaRadius(galaxyById('tarantula-nebula'), galaxyById('lmc')) / 6 -
        1000 / 14000,
    ) < 1e-14,
  );
  assert.equal(kinds.size, 6, 'six different shader selectors');
  // Same-parent and cross-host paths: exact endpoints, finite continuous log radius.
  for (const from of poses)
    for (const to of poses) {
      assert(
        nebulaTransitionPosition(
          from.position,
          to.position,
          to.anchor,
          0,
        ).distanceTo(from.position) < 1e-10,
      );
      assert(
        nebulaTransitionPosition(
          from.position,
          to.position,
          to.anchor,
          1,
        ).distanceTo(to.position) < 1e-10,
      );
      const r0 = from.position.distanceTo(to.anchor),
        r1 = to.position.distanceTo(to.anchor);
      let previous = nebulaTransitionPosition(
        from.position,
        to.position,
        to.anchor,
        0,
      );
      for (let i = 1; i <= 100; i++) {
        const t = i / 100,
          p = nebulaTransitionPosition(
            from.position,
            to.position,
            to.anchor,
            t,
          );
        assert(p.toArray().every(Number.isFinite));
        assert(
          Math.abs(
            p.distanceTo(to.anchor) -
              Math.exp(Math.log(r0) * (1 - t) + Math.log(r1) * t),
          ) < 1e-9,
        );
        assert(
          p.distanceTo(previous) < Math.max(r0, r1) * 0.35 + 1e-9,
          'no intermediate angular jump',
        );
        previous = p;
      }
    }
  noise.dispose();
  console.log(
    'Nebula core: six physical scales, finite host anchors, distance isolation, seeded prefixes, bounded volume resources passed.',
  );
} finally {
  await server.close();
}
