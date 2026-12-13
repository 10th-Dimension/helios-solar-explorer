import assert from 'node:assert/strict';
import * as THREE from 'three';
import { worlds } from '../app/worlds.ts';
import {
  PLANET_INTERIOR_RADII,
  createSectionFace,
  createPlanetInterior,
  isPlanetSectionVisible,
} from '../app/PlanetInterior.ts';

// CPU construction and transition checks. These do not compile a shader or
// establish visual quality; run planet-interiors.spec.ts for real-WebGL evidence.
const planetIds = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
];
assert.deepEqual(
  Object.keys(PLANET_INTERIOR_RADII).sort(),
  [...planetIds].sort(),
);
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} must be near ${expected}`,
  );

function verifyGeometry(geometry) {
  const positions = geometry.getAttribute('position');
  assert.ok(positions.count > 0);
  for (const key of ['position', 'normal', 'uv']) {
    const attribute = geometry.getAttribute(key);
    assert.equal(attribute.count, positions.count);
    assert.ok(
      [...attribute.array].every(Number.isFinite),
      `${key} contains finite coordinates`,
    );
  }
  const indices = geometry.getIndex();
  assert.ok(indices && indices.count > 0 && indices.count % 3 === 0);
  assert.ok(
    [...indices.array].every((index) => index >= 0 && index < positions.count),
  );
}

for (const inner of [0, 0.2, 0.94]) {
  for (const side of [0, 1]) {
    const outer = 1;
    const geometry = createSectionFace(inner, outer, side);
    verifyGeometry(geometry);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(position, i);
      near(side === 0 ? point.z : point.x, 0);
      assert.ok(
        (side === 0 ? point.x : point.z) <= 1e-6,
        'Meridian stays on the removed wedge boundary, not a full disk',
      );
      near(point.length(), i % 2 === 0 ? inner : outer);
    }
    geometry.dispose();
  }
}

for (const id of planetIds) {
  const world = worlds.find((item) => item.id === id);
  const radii = PLANET_INTERIOR_RADII[id];
  assert.equal(radii.length, world.layers.length);
  assert.equal(radii.at(-1), 1);
  assert.ok(
    radii.every(
      (value, index) =>
        Number.isFinite(value) && value > 0 && value > (radii[index - 1] ?? 0),
    ),
  );
  for (const radius of [0.48, 2.3]) {
    const texture = new THREE.Texture();
    const controller = createPlanetInterior(world, radius, texture);
    const { group, resources } = controller;
    assert.equal(group.name, `planet-interior-${id}`);
    assert.equal(group.userData.planetCutaway, true);
    assert.equal(group.children.length, world.layers.length * 4);
    assert.equal(
      new Set(resources).size,
      resources.length,
      'Each owned resource is disposed once',
    );
    assert.equal(
      resources.length,
      world.layers.length * 5,
      'Two materials plus three geometries per region',
    );
    assert.ok(
      !resources.includes(texture),
      'The shared exterior map is borrowed, not disposed by the interior',
    );
    const layerMaterials = [];
    for (let index = 0; index < world.layers.length; index++) {
      const objects = group.children.filter(
        (child) => child.userData.layerIndex === index,
      );
      const meshes = objects.filter((child) => child instanceof THREE.Mesh);
      assert.equal(meshes.length, 3);
      const [shell, face0, face1] = meshes;
      assert.ok(shell.geometry instanceof THREE.SphereGeometry);
      near(shell.geometry.parameters.radius, radius * radii[index]);
      near(shell.geometry.parameters.phiLength, Math.PI * 1.5);
      near(shell.geometry.parameters.thetaLength, Math.PI);
      const shellUv = shell.geometry.getAttribute('uv');
      const longitude = [];
      const poleAllowance =
        0.75 / (2 * shell.geometry.parameters.widthSegments);
      for (let vertex = 0; vertex < shellUv.count; vertex++) {
        const u = shellUv.getX(vertex),
          v = shellUv.getY(vertex);
        assert.ok(
          u >= -poleAllowance - 1e-6 && u <= 0.75 + poleAllowance + 1e-6,
        );
        if (v > 0 && v < 1) longitude.push(u);
      }
      near(Math.min(...longitude), 0);
      near(Math.max(...longitude), 0.75);
      assert.equal(
        face0.material,
        face1.material,
        'The section faces share one regional material',
      );
      assert.notEqual(
        shell.material,
        face0.material,
        'Exterior mapping must not leak onto a section face',
      );
      const anchor = objects.find((child) => child.userData.layerCalloutAnchor);
      assert.ok(anchor && !(anchor instanceof THREE.Mesh));
      const anchorRadius = anchor.position.length() / radius;
      assert.ok(
        anchorRadius > (radii[index - 1] ?? 0) && anchorRadius < radii[index],
      );
      for (const mesh of meshes) {
        verifyGeometry(mesh.geometry);
        assert.equal(
          mesh.material.transparent,
          false,
          'Opaque regions avoid nested transparency sorting artifacts',
        );
        assert.equal(mesh.material.depthWrite, true);
        assert.equal(mesh.material.depthTest, true);
        assert.equal(mesh.material.side, THREE.DoubleSide);
        const u = mesh.material.uniforms;
        near(u.uRadius.value, radius);
        near(u.uInner.value, radii[index - 1] ?? 0);
        near(u.uOuter.value, radii[index]);
        assert.equal(u.uMap.value, texture);
        assert.equal(
          u.uMapEnabled.value,
          mesh === shell && index === radii.length - 1 ? 1 : 0,
        );
        assert.equal(
          mesh.material.defines.EARTH_CUTAWAY_OCEAN === 1,
          id === 'earth' && mesh === shell && index === radii.length - 1,
          'Only the mapped, curved Earth surface receives the ocean lift',
        );
        assert.equal(u.uFace.value, mesh === shell ? 0 : 1);
        assert.equal(
          u.uFluid.value,
          ['jupiter', 'saturn', 'uranus', 'neptune'].includes(id) ||
            /liquid|molten/i.test(world.layers[index].note)
            ? 1
            : 0,
        );
      }
      layerMaterials.push([shell.material, face0.material]);
    }
    // Selection changes only highlight uniforms: no topology rebuild, screen-
    // facing billboarding, group transform changes or body-wide scale jump.
    group.position.set(4, -2, 8);
    group.rotation.set(0.27, -0.42, 0.13);
    group.scale.setScalar(0.94);
    group.updateMatrix();
    const matrix = group.matrix.clone();
    const identities = group.children.map((child) => child.uuid);
    const weights = () =>
      layerMaterials.map(([material]) => material.uniforms.uActive.value);
    const assertWeight = (selected) =>
      weights().forEach((weight, index) =>
        near(weight, index === selected ? 1 : 0, 0.001),
      );
    for (let selected = 0; selected < radii.length; selected++) {
      controller.setLayer(selected);
      controller.update(1 / 60, 12, true);
      assertWeight(selected);
      assert.ok(
        layerMaterials
          .flat()
          .every((material) => material.uniforms.uTime.value === 12),
      );
    }
    controller.setLayer(0);
    controller.update(0, 13, true);
    controller.setLayer(radii.length - 1);
    controller.update(0, 13);
    assertWeight(0);
    controller.update(1 / 60, 13);
    assert.ok(
      weights()[0] > 0 && weights()[0] < 1,
      'Ordinary motion eases rather than snapping',
    );
    assert.ok(weights().at(-1) > 0 && weights().at(-1) < 1);
    near(
      weights().reduce((sum, weight) => sum + weight, 0),
      1,
    );
    for (let frame = 0; frame < 180; frame++) {
      if (frame < 40) controller.setLayer(frame % radii.length);
      else controller.setLayer(1);
      controller.update(1 / 60, 13);
      assert.ok(
        weights().every(
          (weight) => Number.isFinite(weight) && weight >= 0 && weight <= 1,
        ),
      );
      layerMaterials.forEach(([shell, face]) =>
        near(shell.uniforms.uActive.value, face.uniforms.uActive.value),
      );
    }
    assertWeight(1);
    controller.setLayer(-10);
    controller.update(0, 13, true);
    assertWeight(0);
    controller.setLayer(100);
    controller.update(0, 13, true);
    assertWeight(radii.length - 1);
    group.updateMatrix();
    assert.deepEqual(group.matrix.elements, matrix.elements);
    assert.deepEqual(
      group.children.map((child) => child.uuid),
      identities,
    );
    let disposed = 0;
    for (const resource of resources) {
      resource.addEventListener('dispose', () => disposed++);
      resource.dispose();
    }
    assert.equal(disposed, resources.length);
    texture.dispose();
  }
  const untextured = createPlanetInterior(world, 1, null);
  untextured.group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      assert.equal(object.material.uniforms.uMapEnabled.value, 0);
      assert.equal(object.material.defines.EARTH_CUTAWAY_OCEAN, undefined);
    }
  });
  untextured.resources.forEach((resource) => resource.dispose());
}
assert.throws(
  () =>
    createPlanetInterior(
      worlds.find(({ id }) => id === 'sun'),
      1,
      null,
    ),
  /Missing interior layout/,
);
assert.throws(
  () => createPlanetInterior({ ...worlds[1], layers: [] }, 1, null),
  /Missing interior layout/,
);
console.log(
  'Verified all eight planet layouts, volumetric quarter-cut topology, finite geometry, per-layer anchors/materials, texture ownership, eased/immediate/rapid selection, stable transforms and disposal. GPU rendering remains a separate browser check.',
);

// The leader must not label a core through an opaque rear/side shell. These
// rays enter either the open quarter or retained sphere in the model's frame.
for (const scale of [0.48, 1, 2.3]) {
  const anchor = new THREE.Vector3(-0.5, 0.3, -0.004).multiplyScalar(scale);
  for (const [camera, visible] of [
    [[-3, 1, -3], true],
    [[3, 1, 3], false],
    [[-3, 0, 3], false],
    [[3, 0, -3], false],
  ]) {
    assert.equal(
      isPlanetSectionVisible(
        new THREE.Vector3(...camera).multiplyScalar(scale),
        anchor,
        scale,
      ),
      visible,
    );
  }
}
console.log(
  'Verified cutaway callouts are visible through the removed quarter and hidden behind retained side/rear shells at multiple body scales.',
);
