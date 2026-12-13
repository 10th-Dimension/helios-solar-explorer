import * as THREE from 'three';
import type { GalaxyRecord } from './galaxies';
import { nebulaReferenceImage } from './nebulaReferenceImages';

/**
 * Image-conditioned appearance, never a measured 3D density. Exact reference
 * footprints stay smaller than the contextual envelope where appropriate.
 */
export function nebulaReferenceField(g: GalaxyRecord) {
  const spans: Record<string, readonly [number, number]> = {
    'orion-nebula': [11.36, 11.36],
    'pillars-of-creation': [6.73, 6.3],
    'cosmic-cliffs': [16, (16 * 927) / 1600],
    'horsehead-nebula': [2.19, 2.28],
    'tarantula-nebula': [340, (340 * 925) / 1600],
    'ngc-604': [1715, 1398],
  };
  const span = spans[g.id] ?? [g.nebula!.extentLy, g.nebula!.extentLy];
  const extent = new THREE.Vector2(span[0], span[1]).divideScalar(
    g.nebula!.extentLy,
  );
  const fallback = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  fallback.needsUpdate = true;
  const uniforms = {
    referenceField: { value: fallback as THREE.Texture },
    referenceReady: { value: 0 },
    referenceExtent: { value: extent },
  };
  let disposed = false;
  let pending: THREE.Texture | undefined;
  const asset = nebulaReferenceImage(g.id);
  if (asset && typeof document !== 'undefined') {
    pending = new THREE.TextureLoader().load(
      asset.path,
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.NoColorSpace;
        texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        uniforms.referenceField.value = texture;
        uniforms.referenceReady.value = 1;
        fallback.dispose();
      },
      undefined,
      () => {
        // A failed source asset leaves the bounded procedural fallback usable.
        pending?.dispose();
        pending = undefined;
      },
    );
  }
  return {
    uniforms,
    dispose() {
      disposed = true;
      fallback.dispose();
      pending?.dispose();
    },
  };
}
