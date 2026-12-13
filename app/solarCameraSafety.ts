import * as THREE from 'three';

export type SolarCameraObstacle = {
  id: string;
  center: THREE.Vector3;
  radius: number;
};

export function solarCameraClearance(
  id: string,
  radius: number,
  includeRings = false,
) {
  const extent = includeRings
    ? radius * (id === 'saturn' ? 2.335 : id === 'uranus' ? 1.98 : 1)
    : radius;
  // Includes the near clipping plane, without excluding Earth's aurora view.
  return id === 'earth' ? extent * 1.005 + 0.035 : extent * 1.025 + 0.045;
}

/** Only repair nearly unlit catalog arrivals, not manual views or nightsides.
 * A 55-degree phase gives a three-quarter view using the real Sun direction. */
export function solarArrivalDirection(
  inherited: THREE.Vector3,
  bodyCenter: THREE.Vector3,
  sunCenter: THREE.Vector3,
  id: string,
) {
  const direction = inherited.clone().normalize();
  if (direction.lengthSq() < 1e-8 || Math.abs(direction.y) > 0.82)
    direction.set(0.45, 0.3, 0.84).normalize();
  if (id === 'sun') return direction;
  const sunward = sunCenter.clone().sub(bodyCenter).normalize();
  // Illuminated disk fraction is (1 + cos(phase)) / 2.
  if (sunward.lengthSq() < 1e-8 || direction.dot(sunward) >= -0.25)
    return direction;
  const tangent = direction
    .clone()
    .addScaledVector(sunward, -direction.dot(sunward));
  if (tangent.lengthSq() < 1e-8) {
    tangent.set(0, 1, 0).addScaledVector(sunward, -sunward.y);
    if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0);
  }
  return sunward
    .multiplyScalar(Math.cos((55 * Math.PI) / 180))
    .addScaledVector(tangent.normalize(), Math.sin((55 * Math.PI) / 180))
    .normalize();
}

export function solarSegmentClear(
  start: THREE.Vector3,
  end: THREE.Vector3,
  obstacles: readonly SolarCameraObstacle[],
) {
  const delta = end.clone().sub(start);
  const lengthSq = delta.lengthSq();
  return obstacles.every(({ center, radius }) => {
    const t =
      lengthSq > 1e-16
        ? THREE.MathUtils.clamp(
            center.clone().sub(start).dot(delta) / lengthSq,
            0,
            1,
          )
        : 0;
    return (
      start.clone().addScaledVector(delta, t).distanceToSquared(center) >=
      radius * radius - 1e-8
    );
  });
}

export function solarOutsideBodies(
  point: THREE.Vector3,
  obstacles: readonly SolarCameraObstacle[],
) {
  const result = point.clone();
  for (let pass = 0; pass < obstacles.length + 1; pass++) {
    let changed = false;
    for (const { center, radius } of obstacles) {
      const offset = result.clone().sub(center);
      if (offset.lengthSq() >= radius * radius) continue;
      if (offset.lengthSq() < 1e-16) offset.set(0, 1, 0);
      result.copy(center).addScaledVector(offset.normalize(), radius + 1e-5);
      changed = true;
    }
    if (!changed) break;
  }
  return result;
}

/** Visibility-graph detours. Every returned segment is checked analytically,
 * not just at sample times. Bounds corners keep detours outside ring envelopes.
 * Unobstructed travel remains the original direct flight. */
export function planSolarCameraPath(
  start: THREE.Vector3,
  end: THREE.Vector3,
  obstacles: readonly SolarCameraObstacle[],
) {
  const from = solarOutsideBodies(start, obstacles);
  const to = solarOutsideBodies(end, obstacles);
  if (solarSegmentClear(from, to, obstacles))
    return { points: [from, to], clear: true };
  const nodes = [from, to];
  for (const obstacle of obstacles) {
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [-1, 1]) {
          const node = obstacle.center
            .clone()
            .add(
              new THREE.Vector3(x, y, z).multiplyScalar(obstacle.radius * 1.08),
            );
          if (solarSegmentClear(node, node, obstacles)) nodes.push(node);
        }
  }
  const distances = nodes.map(() => Infinity);
  const previous = nodes.map(() => -1);
  const visited = nodes.map(() => false);
  distances[0] = 0;
  for (let pass = 0; pass < nodes.length; pass++) {
    let index = -1;
    for (let i = 0; i < nodes.length; i++)
      if (!visited[i] && (index < 0 || distances[i] < distances[index]))
        index = i;
    if (index < 0 || !Number.isFinite(distances[index]) || index === 1) break;
    visited[index] = true;
    for (let j = 0; j < nodes.length; j++) {
      if (visited[j]) continue;
      const distance = distances[index] + nodes[index].distanceTo(nodes[j]);
      if (
        distance < distances[j] &&
        solarSegmentClear(nodes[index], nodes[j], obstacles)
      ) {
        distances[j] = distance;
        previous[j] = index;
      }
    }
  }
  if (!Number.isFinite(distances[1])) return { points: [from], clear: false };
  const points = [to];
  for (let i = previous[1]; i >= 0; i = previous[i]) points.unshift(nodes[i]);
  return { points, clear: true };
}

export function sampleSolarCameraPath(
  points: readonly THREE.Vector3[],
  t: number,
  result: THREE.Vector3,
) {
  const lengths = points
    .slice(1)
    .map((point, i) => point.distanceTo(points[i]));
  let remaining =
    lengths.reduce((sum, length) => sum + length, 0) *
    THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1)
      return result.lerpVectors(
        points[i],
        points[i + 1],
        lengths[i] > 1e-12 ? remaining / lengths[i] : 1,
      );
    remaining -= lengths[i];
  }
  return result.copy(points[0]);
}

/** Swept manual-motion guard, including high-speed WASD/large wheel steps.
 * Stops at first contact rather than teleporting to the far side of a body. */
export function constrainSolarCameraStep(
  start: THREE.Vector3,
  proposed: THREE.Vector3,
  obstacles: readonly SolarCameraObstacle[],
  orbitCenterId?: string,
) {
  const safeStart = solarOutsideBodies(start, obstacles);
  const delta = proposed.clone().sub(safeStart);
  const a = delta.lengthSq();
  if (a < 1e-16) return safeStart;
  let first = 1;
  for (const { id, center, radius } of obstacles) {
    // OrbitControls moves around its locked pivot, not along the chord through
    // that globe. Its radial minDistance plus the final exterior check remain.
    if (id === orbitCenterId) continue;
    const offset = safeStart.clone().sub(center);
    const b = 2 * offset.dot(delta);
    const c = offset.lengthSq() - radius * radius;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) continue;
    const t = (-b - Math.sqrt(discriminant)) / (2 * a);
    if (t >= -1e-8 && t < first) first = Math.max(0, t - 1e-5 / Math.sqrt(a));
  }
  return solarOutsideBodies(safeStart.addScaledVector(delta, first), obstacles);
}
