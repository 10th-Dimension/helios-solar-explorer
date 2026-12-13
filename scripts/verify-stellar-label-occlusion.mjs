import assert from 'node:assert/strict';
import { stellarLabelOccluded } from '../app/stellarLabelOcclusion.ts';
const origin = { x: 0, y: 0, z: 0 };
const blocker = { id: 'star', center: { x: 0, y: 0, z: 10 }, radius: 2 };
const test = (point, bodies = [blocker], id = 'marker') =>
  stellarLabelOccluded(origin, point, id, bodies);
assert.equal(
  test({ x: 0, y: 0, z: 20 }),
  true,
  'Background marker is hidden by opaque body',
);
assert.equal(
  test({ x: 0, y: 0, z: 5 }),
  false,
  'Foreground marker remains visible',
);
assert.equal(
  test({ x: 8, y: 0, z: 20 }),
  false,
  'Off-limb marker remains visible',
);
assert.equal(
  test({ x: 0, y: 0, z: -20 }),
  false,
  'Body behind camera cannot occlude',
);
assert.equal(
  test({ x: 0, y: 0, z: 10 }, [blocker], 'star'),
  false,
  'Body never hides its own marker',
);
assert.equal(test({ x: 0, y: 0, z: 20 }, [{ ...blocker, radius: 0 }]), false);
assert.equal(test(origin), false, 'Degenerate ray remains safe');
assert.equal(
  test({ x: 0, y: 0, z: 20 }, [{ ...blocker, center: { x: 2, y: 0, z: 10 } }]),
  false,
  'Exactly tangent ray stays visible',
);
assert.equal(
  test({ x: 0, y: 0, z: 20 }, [
    { ...blocker, center: { x: 1.99, y: 0, z: 10 } },
  ]),
  true,
  'Just inside limb occludes',
);
assert.equal(
  test({ x: 0, y: 0, z: 20 }, [
    { ...blocker, center: { x: 2.01, y: 0, z: 10 } },
  ]),
  false,
  'Just outside limb remains visible',
);
assert.equal(
  test({ x: 0, y: 0, z: 20 }, [
    { ...blocker, center: { x: 3, y: 0, z: 10 }, radius: 4 },
  ]),
  true,
  'Transformed radius controls silhouette',
);
assert.equal(
  test({ x: 0, y: 0, z: 20 }, [{ ...blocker, center: { x: 0, y: 0, z: 0 } }]),
  true,
  'Inside opaque body is occluded',
);
console.log('12 stellar label finite-ray silhouette cases passed.');
