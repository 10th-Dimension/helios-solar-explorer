import * as THREE from 'three';
import {
  galaxyPosition,
  atlasPosition,
  KPC_TO_LY,
  type GalaxyRecord,
} from './galaxies.ts';
import { atlasToGalactic, localFrameRotation } from './ScaleBridge.ts';
import { SUN_ANCHOR } from './cosmicJourney.ts';
import { hostPhysicalRadiusKpc } from './nebulaHostScale.ts';

/** One sourced host calibration controls cloud extent, sky offsets and camera units. */
export function nebulaRadius(record: GalaxyRecord, host: GalaxyRecord) {
  return (
    (record.nebula!.extentLy / KPC_TO_LY / hostPhysicalRadiusKpc(host)) * 3
  );
}
export function nebulaHostAnchor(record: GalaxyRecord, host: GalaxyRecord) {
  if (host.id === 'milky-way')
    return new THREE.Vector3()
      .fromArray(galaxyPosition(record))
      .applyQuaternion(localFrameRotation)
      .multiplyScalar(6 / hostPhysicalRadiusKpc(host))
      .add(new THREE.Vector3().fromArray(SUN_ANCHOR));
  // Use the SAME host distance for both sky positions. Rounded source distances
  // cannot supply a measured nebula line-of-sight displacement inside its host.
  const position = new THREE.Vector3().fromArray(
    galaxyPosition({ ...record, distanceKpc: host.distanceKpc }),
  );
  const center = new THREE.Vector3().fromArray(galaxyPosition(host));
  const sightline = center.clone().normalize();
  position.sub(center).addScaledVector(sightline, -position.dot(sightline));
  return position
    .applyQuaternion(localFrameRotation)
    .multiplyScalar(6 / hostPhysicalRadiusKpc(host))
    .add(atlasToGalactic(atlasPosition(host)));
}
/** Local +Z faces Earth, +Y north. Hidden depths remain an original reconstruction. */
export function nebulaOrientation(record: GalaxyRecord) {
  const ra = (record.raDeg * Math.PI) / 180,
    dec = (record.decDeg * Math.PI) / 180;
  const north = new THREE.Vector3(
    -Math.sin(dec) * Math.cos(ra),
    Math.cos(dec),
    Math.sin(dec) * Math.sin(ra),
  );
  const toward = new THREE.Vector3(
    -Math.cos(dec) * Math.cos(ra),
    -Math.sin(dec),
    Math.cos(dec) * Math.sin(ra),
  );
  const right = new THREE.Vector3().crossVectors(north, toward).normalize();
  return localFrameRotation
    .clone()
    .multiply(
      new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(right, north, toward),
      ),
    );
}
export function nebulaViewDistance(radius: number, aspect: number) {
  return radius * Math.max(3.4, 2.8 / Math.max(0.35, aspect));
}
export function nebulaCameraLy(radius: number, host: GalaxyRecord) {
  return ((radius * hostPhysicalRadiusKpc(host)) / 6) * KPC_TO_LY;
}

/** Geometric zoom, with a defined antipodal arc rather than a zero-length lerp. */
export function nebulaTransitionPosition(
  from: THREE.Vector3,
  to: THREE.Vector3,
  anchor: THREE.Vector3,
  fraction: number,
) {
  const a = from.clone().sub(anchor),
    b = to.clone().sub(anchor);
  const ra = Math.max(1e-9, a.length()),
    rb = Math.max(1e-9, b.length());
  if (a.lengthSq() < 1e-18) a.set(0, 0, 1);
  else a.normalize();
  if (b.lengthSq() < 1e-18) b.copy(a);
  else b.normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(a, b);
  const arc = new THREE.Quaternion().slerp(rotation, fraction);
  return anchor
    .clone()
    .add(
      a
        .applyQuaternion(arc)
        .multiplyScalar(
          Math.exp(Math.log(ra) * (1 - fraction) + Math.log(rb) * fraction),
        ),
    );
}
