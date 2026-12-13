import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import {
  UniverseOrbitControls,
  interpolateCameraFrame,
  cameraFrameQuaternion,
  nebulaHostTransition,
} from '../app/UniverseOrbitControls.ts';

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
});
try {
  const { galaxyCatalog, galaxyById, atlasPosition } =
    await server.ssrLoadModule('/app/galaxies.ts');
  const {
    nebulaRadius,
    nebulaHostAnchor,
    nebulaOrientation,
    nebulaViewDistance,
    nebulaTransitionPosition,
  } = await server.ssrLoadModule('/app/nebulaScale.ts');
  const { atlasToGalactic, localFrameRotation } = await server.ssrLoadModule(
    '/app/ScaleBridge.ts',
  );
  const poses = [];
  const hostPoses = [];
  const camera = new THREE.PerspectiveCamera(42, 1, 1e-7, 2000);
  const controls = new UniverseOrbitControls(camera, null);
  controls.enableDamping = false;
  for (const g of galaxyCatalog.filter((g) => g.kind === 'nebula')) {
    const anchor = nebulaHostAnchor(g, galaxyById(g.parent)),
      radius = nebulaRadius(g, galaxyById(g.parent)),
      orientation = nebulaOrientation(g);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(orientation);
    const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(orientation);
    const position = anchor
      .clone()
      .addScaledVector(direction, nebulaViewDistance(radius, 1.5));
    const pose = { position, target: anchor, up };
    poses.push(pose);
    const host = galaxyById(g.parent);
    const hostCenter =
      host.id === 'milky-way'
        ? new THREE.Vector3()
        : atlasToGalactic(atlasPosition(host));
    const hostOffset = new THREE.Vector3(14, 12, 19);
    if (host.orientation) {
      const ra = (host.raDeg * Math.PI) / 180,
        d = (host.decDeg * Math.PI) / 180,
        pa = (host.orientation.pa * Math.PI) / 180;
      const east = new THREE.Vector3(-Math.sin(ra), 0, -Math.cos(ra)),
        north = new THREE.Vector3(
          -Math.sin(d) * Math.cos(ra),
          Math.cos(d),
          Math.sin(d) * Math.sin(ra),
        );
      const major = north
        .clone()
        .multiplyScalar(Math.cos(pa))
        .addScaledVector(east, Math.sin(pa));
      const minor = east
        .clone()
        .multiplyScalar(Math.cos(pa))
        .addScaledVector(north, -Math.sin(pa))
        .applyAxisAngle(major, (host.orientation.inclination * Math.PI) / 180);
      hostOffset.applyQuaternion(
        localFrameRotation
          .clone()
          .multiply(
            new THREE.Quaternion().setFromRotationMatrix(
              new THREE.Matrix4().makeBasis(
                major,
                new THREE.Vector3().crossVectors(minor, major).normalize(),
                minor,
              ),
            ),
          ),
      );
    }
    hostPoses.push({
      position: hostCenter.clone().add(hostOffset),
      target: hostCenter,
      up: new THREE.Vector3(0, 1, 0),
    });
    camera.position.copy(position);
    camera.up.copy(up);
    controls.target.copy(anchor);
    controls.update();
    // Real installed OrbitControls, changed camera.up after constructor.
    assert(
      camera.up
        .clone()
        .applyQuaternion(controls._quat)
        .distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-10,
    );
    const before = camera.position.clone();
    controls.rotateLeft(Math.PI);
    controls.update();
    const rear = camera.position.clone().sub(anchor).normalize();
    assert(
      rear.dot(direction) < -0.999999999,
      'horizontal orbit reaches the actual opposite hemisphere',
    );
    assert(
      Math.abs(rear.dot(up)) < 1e-10,
      'horizontal orbit stays in nebula equatorial plane',
    );
    assert(
      Math.abs(camera.position.distanceTo(anchor) - before.distanceTo(anchor)) <
        1e-10,
      'orbit never changes physical camera radius',
    );
    controls.rotateLeft(0.6);
    controls.dollyIn(1.4);
    controls.clearMotion();
    const stopped = camera.position.clone();
    controls.update();
    assert(
      camera.position.distanceTo(stopped) < 1e-10,
      'new command discards pending damping and zoom',
    );
    // Snapshot semantics used by Cancel and Back: no aliased up or target.
    const saved = {
      position: camera.position.clone(),
      target: controls.target.clone(),
      up: camera.up.clone(),
    };
    camera.up.set(0, 1, 0);
    camera.position.set(30, 22, 16);
    controls.target.set(0, 0, 0);
    controls.update();
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    camera.up.copy(saved.up);
    controls.clearMotion();
    controls.update();
    assert(camera.position.distanceTo(saved.position) < 1e-10);
    assert(controls.target.distanceTo(saved.target) < 1e-12);
    assert(camera.up.distanceTo(saved.up) < 1e-12);
  }
  poses.push({
    position: new THREE.Vector3(14, 12, 19),
    target: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
  });
  poses.push({
    position: new THREE.Vector3(0, 0, 10),
    target: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
  });
  poses.push({
    position: new THREE.Vector3(0, 0, -10),
    target: new THREE.Vector3(),
    up: new THREE.Vector3(0, -1, 0),
  });
  let pullbackWorst = 0;
  for (const nearBase of poses.slice(0, 6))
    for (const rear of [false, true]) {
      const near = {
        ...nearBase,
        position: rear
          ? nearBase.target.clone().multiplyScalar(2).sub(nearBase.position)
          : nearBase.position.clone(),
      };
      const far = hostPoses[poses.indexOf(nearBase)];
      const startRadius = near.position.distanceTo(near.target),
        endRadius = far.position.distanceTo(near.target);
      let previous = cameraFrameQuaternion(near),
        previousRadius = startRadius;
      for (let i = 0; i <= 200; i++) {
        const p = i / 200,
          e = p * p * (3 - 2 * p);
        const out = nebulaHostTransition(near, far, e);
        const incomingProgress = 1 - p,
          reverseEase =
            incomingProgress * incomingProgress * (3 - 2 * incomingProgress);
        const reverse = nebulaHostTransition(near, far, 1 - reverseEase);
        assert(
          out.position.distanceTo(reverse.position) < 1e-10,
          'approach and pullback are spatial reverses',
        );
        assert(out.target.distanceTo(reverse.target) < 1e-10);
        const radius = out.position.distanceTo(near.target);
        assert(
          radius >= previousRadius - 1e-10,
          'cloud shrinks monotonically on pullback',
        );
        previousRadius = radius;
        assert(
          Math.abs(
            radius -
              Math.exp(
                Math.log(startRadius) * (1 - e) + Math.log(endRadius) * e,
              ),
          ) < 1e-10,
        );
        const q = cameraFrameQuaternion(out);
        if (i > 0) pullbackWorst = Math.max(pullbackWorst, previous.angleTo(q));
        previous = q;
        if (p <= 0.2) {
          const sight = out.target.clone().sub(out.position).normalize(),
            cloud = near.target.clone().sub(out.position).normalize();
          assert(
            sight.dot(cloud) > 0.999999,
            'departing cloud remains centered through first 20% of exit',
          );
        }
        const camera = new THREE.PerspectiveCamera(42, 1.44, 1e-7, 2000);
        camera.position.copy(out.position);
        camera.up.copy(out.up);
        camera.lookAt(out.target);
        camera.updateMatrixWorld();
        const projected = near.target.clone().project(camera);
        assert(
          projected.z < 1 &&
            Math.abs(projected.x) < 0.95 &&
            Math.abs(projected.y) < 0.95,
          'departing cloud stays in the camera field throughout pullback',
        );
        if (i === 0) {
          assert(out.up.distanceTo(near.up) < 1e-12);
          assert(out.target.distanceTo(near.target) < 1e-12);
        }
        if (i === 200) {
          assert(out.up.distanceTo(far.up) < 1e-12);
          assert(out.target.distanceTo(far.target) < 1e-12);
        }
      }
    }
  assert(pullbackWorst < 0.12, `pullback frame discontinuity ${pullbackWorst}`);
  console.log(
    `Reversible host pullbacks passed: all six front/rear routes, cloud centered initially and always in frame, max angular step ${pullbackWorst.toFixed(4)}.`,
  );
  let worst = 0;
  let worstCase = [];
  for (const from of poses)
    for (const to of poses) {
      let previous = cameraFrameQuaternion(from);
      for (let i = 0; i <= 200; i++) {
        const p = i / 200,
          e = p * p * (3 - 2 * p);
        const position = nebulaTransitionPosition(
          from.position,
          to.position,
          to.target,
          e,
        );
        const { target, up } = interpolateCameraFrame(from, to, position, e);
        assert(up.toArray().every(Number.isFinite));
        assert(Math.abs(up.length() - 1) < 1e-10);
        if (i === 0) assert(up.distanceTo(from.up) < 1e-12);
        if (i === 200) assert(up.distanceTo(to.up) < 1e-12);
        if (i > 0 && i < 200)
          assert(
            Math.abs(up.dot(position.clone().sub(target).normalize())) < 1e-9,
            'intermediate frame never has a polar singularity',
          );
        const q = cameraFrameQuaternion({ position, target, up });
        if (i > 0 && previous.angleTo(q) > worst) {
          worst = previous.angleTo(q);
          worstCase = [poses.indexOf(from), poses.indexOf(to), i];
        }
        previous = q;
      }
      // Reduced motion is the exact target frame, with no separate up jump later.
      assert(
        interpolateCameraFrame(from, to, to.position, 1).up.distanceTo(to.up) <
          1e-12,
      );
    }
  assert(worst < 0.35, `frame discontinuity ${worst}, case ${worstCase}`);
  const domain = readFileSync(
    new URL('../app/GalaxyDomain.ts', import.meta.url),
    'utf8',
  ).replace(/\r\n/g, '\n');
  assert(domain.includes('up: this.camera.up.clone()'));
  assert(domain.includes('this.camera.up.copy(t.departure.up)'));
  assert(domain.includes('if (!this.transit) this.controls.update()'));
  assert(
    domain.includes("this.camera.up,\n        (keys.has('ArrowLeft')"),
  );
  console.log(
    `Orbit frame checks passed: six real rear orbits, exact saved pose restoration, 81 frame routes including antipodal, max frame step ${worst.toFixed(4)} radians.`,
  );
} finally {
  await server.close();
}
