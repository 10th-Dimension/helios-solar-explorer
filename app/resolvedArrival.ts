import * as THREE from 'three';
import type { DestinationSystemRecord } from './destinationSystems';
import { siriusRenderPosition } from './siriusOrbit.ts';

/** Preserve the approach when the catalogued stars already read as distinct
 * disks. For an end-on arrival, change only the overview camera, never the
 * system's geometry, epoch, physical identity or the user's subsequent orbit. */
export function resolvedArrivalOffset(
  destination: DestinationSystemRecord | undefined,
  proposed: THREE.Vector3,
  aspect: number,
  fov: number,
  epoch: number,
): THREE.Vector3 {
  const members =
    destination?.bodies.filter((b) => b.kind !== 'EXOPLANET') ?? [];
  if (!destination || members.length < 2 || proposed.lengthSq() < 1e-8)
    return proposed;
  const orientation = new THREE.Euler(...destination.orientation);
  const bodies = members.map((b) => ({
    p: new THREE.Vector3(
      ...(b.objectId === 'sirius-b'
        ? siriusRenderPosition(epoch)
        : b.render.position),
    ).applyEuler(orientation),
    r: b.render.radius,
    pickRadius:
      b.role === 'COMPANION'
        ? Math.max(3.2, b.render.radius * 3)
        : b.render.radius,
  }));
  const bearing = proposed.clone().normalize(),
    baseDistance = proposed.length();
  const tangent = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const up = new THREE.Vector3(0, 1, 0);
  const score = (dir: THREE.Vector3, distance: number) => {
    const right = new THREE.Vector3().crossVectors(up, dir);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const vertical = new THREE.Vector3().crossVectors(dir, right);
    const projected = bodies.map(({ p, r, pickRadius }) => {
      const z = distance - p.dot(dir),
        d = z * tangent;
      return {
        x: p.dot(right) / d,
        y: p.dot(vertical) / d,
        r: r / Math.max(0.01, z - r) / tangent,
        pick: pickRadius / Math.max(0.01, z - pickRadius) / tangent,
        z,
      };
    });
    // Coordinates are in vertical half-view units, including horizontal spacing.
    let clearance = Infinity;
    for (let i = 0; i < projected.length; i++) {
      const a = projected[i];
      if (a.z <= bodies[i].r) return -Infinity;
      clearance = Math.min(
        clearance,
        // Leave room at arrival for the top toolbar and destination summary.
        0.68 * aspect - Math.abs(a.x) - a.r,
        0.56 - Math.abs(a.y) - a.r,
      );
      for (let j = 0; j < i; j++) {
        const b = projected[j];
        clearance = Math.min(
          clearance,
          // The generous local companion hit target must not blanket a sibling’s disk.
          Math.hypot(a.x - b.x, a.y - b.y) -
            Math.max(a.pick + b.r, a.r + b.pick) -
            0.045,
        );
      }
    }
    return clearance;
  };
  if (score(bearing, baseDistance) >= 0) return proposed;
  let best = proposed,
    bestClearance = -Infinity,
    bestCost = Infinity;
  // Deterministic candidates. Resolve projected eclipses before changing zoom;
  // prefer small camera rotations; retain best physical view on narrow screens.
  for (const factor of [1, 1.18, 1.4, 1.65]) {
    for (let i = -1; i < 64; i++) {
      const y = i < 0 ? bearing.y : 1 - (2 * (i + 0.5)) / 64,
        xz = Math.sqrt(Math.max(0, 1 - y * y)),
        phi = i * 2.399963229728653;
      const dir =
        i < 0
          ? bearing
          : new THREE.Vector3(xz * Math.cos(phi), y, xz * Math.sin(phi));
      const distance = baseDistance * factor,
        clearance = score(dir, distance),
        cost = 1 - bearing.dot(dir) + 0.55 * (factor - 1);
      if (
        (clearance >= 0 && cost < bestCost) ||
        (bestCost === Infinity && clearance > bestClearance)
      ) {
        best = dir.clone().multiplyScalar(distance);
        bestClearance = clearance;
        if (clearance >= 0) bestCost = cost;
      }
    }
  }
  return best;
}
