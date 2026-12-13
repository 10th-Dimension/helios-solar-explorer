import * as THREE from 'three';
import type { StellarObjectRecord } from './stellar';
import { stellarAppearanceProfile } from './stellarAppearance.ts';

/** Presentation only. Labels track the rendered catalog blend, not the
 * semantic scale enum used for navigation and input. Galaxy share is the
 * weight of the already-rendered crossfade, not a different camera. */
export function stellarSurveyLabelOpacity(stellarBlend: number, galaxyShare = 0) {
  return THREE.MathUtils.smoothstep(stellarBlend, 0.12, 0.78) *
    (1 - THREE.MathUtils.clamp(galaxyShare, 0, 1));
}

/** Scripted flights already have an eased distance curve. Chasing it with a
 * second time filter leaves the photosphere too small when arrival snaps to
 * scale 1. Keep the existing damping for the non-scripted release/return. */
export function stellarSystemVisualScale(
  reveal: number, current: number, delta: number, approaching: boolean,
) {
  const target = Math.max(0.001, reveal);
  return approaching ? target : THREE.MathUtils.damp(current, target, 5.5, delta);
}

/** Display markers, not angular diameters, photometry or resolved stellar images. */
export function stellarOverviewStyle(object: StellarObjectRecord) {
  const appearance = stellarAppearanceProfile(object);
  return {
    tint: appearance.radianceTint,
    labelColor: `#${appearance.radianceTint.getHexString()}`,
    minPixels: appearance.brown ? 20 : appearance.remnant ? 22 : 25,
    maxPixels: appearance.brown ? 34 : appearance.remnant ? 38 : 46,
    worldSize: 34 * Math.max(0.65, Math.min(1.5, object.visual.glowScale)),
    thermal: appearance.brown ? 1 : 0,
  };
}

/** Recently approached stars are independent of the Sun's overview band:
 * while backing away or returning, retain a real forward catalog marker even
 * if the camera passes through the Solar view's radial classification.
 * The small distance tail is only for the owned anchor, never the whole catalog. */
export function stellarAnchorMarkerBlend(
  surveyBlend: number,
  ownedAnchor: boolean,
  distance: number,
  fadeStart: number,
) {
  if (!ownedAnchor) return surveyBlend;
  const keepUntil = Math.max(2200, fadeStart * 3);
  const tail = 1 - THREE.MathUtils.smoothstep(distance, keepUntil, keepUntil * 1.65);
  return Math.max(surveyBlend, 0.68 * tail);
}

/** Keep catalog point and close representation overlapping until a real
 * photosphere can carry the visual transition. The travel timeline alone has
 * no information about target distance, viewport, or the rendered mesh scale. */
export function stellarPhotosphereBlend(
  reveal: number,
  radius: number,
  meshScale: number,
  distance: number,
  projectionScale: number,
  height: number,
) {
  if (reveal <= 0 || radius <= 0) return 0;
  const diameterPixels = radius * meshScale * projectionScale * height / Math.max(1, distance);
  return reveal * THREE.MathUtils.smoothstep(diameterPixels, 5, 15);
}

/** All unresolved catalog glows share one draw. Existing hidden picking spheres
 * and close-range sprites stay separate, preserving navigation and inspection. */
export function createStellarOverview(objects: readonly StellarObjectRecord[]) {
  const count = objects.length;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count * 3);
  const thermals = new Float32Array(count);
  const homeMarkers = new Float32Array(count);
  const opacities = new Float32Array(count);
  objects.forEach((object, index) => {
    const style = stellarOverviewStyle(object);
    style.tint.toArray(colors, index * 3);
    sizes.set([style.worldSize, style.minPixels, style.maxPixels], index * 3);
    thermals[index] = style.thermal;
    homeMarkers[index] = Number(object.id === 'sol');
  });
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const opacityAttribute = new THREE.BufferAttribute(opacities, 1).setUsage(
    THREE.DynamicDrawUsage,
  );
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('markerSize', new THREE.BufferAttribute(sizes, 3));
  geometry.setAttribute('thermal', new THREE.BufferAttribute(thermals, 1));
  geometry.setAttribute(
    'homeMarker',
    new THREE.BufferAttribute(homeMarkers, 1),
  );
  geometry.setAttribute('markerOpacity', opacityAttribute);
  const material = new THREE.ShaderMaterial({
    name: 'Catalog class-colored unresolved radiance',
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec3 markerSize;
      attribute float markerOpacity;
      attribute float thermal;
      attribute float homeMarker;
      uniform float uHomeRadius;
      uniform float uHeight;
      uniform float uPixelRatio;
      varying vec3 vTint;
      varying float vOpacity;
      varying float vThermal;
      void main() {
        vec4 viewPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*viewPosition;
        // Sol alone shares its anchor with the still-rendered home photosphere.
        // Put its unresolved marker at that globe's front cap in depth only:
        // exact astrometric XY and all ordinary foreground depth tests remain.
        if(homeMarker>.5) {
          vec4 frontPosition=viewPosition;
          frontPosition.z+=min(uHomeRadius*1.06,max(0.,-viewPosition.z*.1));
          vec4 frontClip=projectionMatrix*frontPosition;
          // Two 24-bit depth-buffer units avoid self-z-fighting at the
          // compressed 1,500-unit overview distance without removing depth tests.
          gl_Position.z=(frontClip.z/frontClip.w-2.4e-7)*gl_Position.w;
        }
        float projected=markerSize.x*uHeight*.5*projectionMatrix[1][1]/max(1.,-viewPosition.z);
        // The legibility floor belongs to neighborhood scale, not a giant
        // cluster of screen-sized lights during the Galactic overlap.
        float minimum=mix(markerSize.y,1.,smoothstep(12000.,65000.,-viewPosition.z));
        gl_PointSize=clamp(projected,minimum,markerSize.z)*uPixelRatio;
        vTint=color; vOpacity=markerOpacity; vThermal=thermal;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vTint;
      varying float vOpacity;
      varying float vThermal;
      void main() {
        vec2 p=(gl_PointCoord-.5)*2.;
        float r2=dot(p,p);
        if(r2>1.||vOpacity<.001) discard;
        float core=exp(-r2*180.);
        float inner=exp(-r2*21.);
        float halo=exp(-r2*4.8);
        // A small colored center and broad colored optical/thermal display halo.
        // No white SVG dot, nuclear activity or physical visible luminosity is implied.
        float light=core*.63+inner*.38+halo*.24;
        light*=mix(1.,.84,vThermal);
        gl_FragColor=vec4(vTint*light,vOpacity*(1.-smoothstep(.70,1.,r2)));
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uHeight: { value: 1000 },
      uPixelRatio: { value: 1 },
      uHomeRadius: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Batched catalog overview radiance';
  // Catalog positions can change with the controlled astrometric epoch.
  points.frustumCulled = false;
  points.visible = false;
  let dirtyPositions = false;
  let dirtyOpacity = false;
  return {
    points,
    set(index: number, position: THREE.Vector3, opacity: number) {
      const at = index * 3;
      if (
        positions[at] !== Math.fround(position.x) ||
        positions[at + 1] !== Math.fround(position.y) ||
        positions[at + 2] !== Math.fround(position.z)
      ) {
        positions[at] = position.x;
        positions[at + 1] = position.y;
        positions[at + 2] = position.z;
        dirtyPositions = true;
      }
      const alpha = Math.fround(THREE.MathUtils.clamp(opacity, 0, 1));
      if (opacities[index] !== alpha) {
        opacities[index] = alpha;
        dirtyOpacity = true;
      }
    },
    update(
      height: number,
      pixelRatio: number,
      visible: boolean,
      homeRadius = 0,
    ) {
      material.uniforms.uHomeRadius.value = homeRadius;
      material.uniforms.uHeight.value = height;
      material.uniforms.uPixelRatio.value = pixelRatio;
      points.visible = visible;
      if (dirtyPositions) positionAttribute.needsUpdate = true;
      if (dirtyOpacity) opacityAttribute.needsUpdate = true;
      dirtyPositions = false;
      dirtyOpacity = false;
    },
    withOverlap(
      state: {
        blend: number;
        height: number;
        pixelRatio: number;
        homeRadius: number;
        revealedIndex?: number;
      },
      draw: () => void,
    ) {
      const previousOpacity = opacities.slice();
      const previousVisible = points.visible;
      const previousAfterRender = points.onAfterRender;
      let submitted = false;
      // Bridge-only confirmation of a real renderer submission, not logical count.
      points.onAfterRender = (...args) => {
        submitted = true;
        previousAfterRender.apply(points, args);
      };
      const previousUniforms = [
        material.uniforms.uHeight.value,
        material.uniforms.uPixelRatio.value,
        material.uniforms.uHomeRadius.value,
      ];
      opacities.fill(THREE.MathUtils.clamp(state.blend, 0, 1));
      // A resolved destination retains its approved closeup sprite in the bridge.
      if (state.revealedIndex !== undefined) opacities[state.revealedIndex] = 0;
      opacityAttribute.needsUpdate = true;
      points.visible = state.blend > 0.01;
      material.uniforms.uHeight.value = state.height;
      material.uniforms.uPixelRatio.value = state.pixelRatio;
      material.uniforms.uHomeRadius.value = state.homeRadius;
      try {
        draw();
        return submitted;
      } finally {
        points.onAfterRender = previousAfterRender;
        opacities.set(previousOpacity);
        opacityAttribute.needsUpdate = true;
        points.visible = previousVisible;
        [
          material.uniforms.uHeight.value,
          material.uniforms.uPixelRatio.value,
          material.uniforms.uHomeRadius.value,
        ] = previousUniforms;
      }
    },
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
