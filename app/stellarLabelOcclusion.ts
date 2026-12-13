type Point3 = { x: number; y: number; z: number };
export type StellarLabelOccluder = {
  id: string;
  center: Point3;
  radius: number;
};

/** Opaque globe silhouettes only, never optical halos or atmospheric shells.
 * Test the finite camera-to-label segment so a nearer marker remains readable. */
export function stellarLabelOccluded(
  camera: Point3,
  anchor: Point3,
  id: string,
  bodies: readonly StellarLabelOccluder[],
) {
  const dx = anchor.x - camera.x,
    dy = anchor.y - camera.y,
    dz = anchor.z - camera.z;
  const length = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(length) || length <= 1e-9) return false;
  const ux = dx / length,
    uy = dy / length,
    uz = dz / length;
  return bodies.some((body) => {
    if (body.id === id || !Number.isFinite(body.radius) || body.radius <= 0)
      return false;
    const x = body.center.x - camera.x,
      y = body.center.y - camera.y,
      z = body.center.z - camera.z;
    const along = x * ux + y * uy + z * uz;
    const perpendicularSq = Math.max(0, x * x + y * y + z * z - along * along);
    const radius = body.radius * (1 - 1e-6);
    const chordSq = radius * radius - perpendicularSq;
    if (chordSq <= 0) return false;
    const halfChord = Math.sqrt(chordSq);
    return along + halfChord > 0 && along - halfChord < length - 1e-6;
  });
}
