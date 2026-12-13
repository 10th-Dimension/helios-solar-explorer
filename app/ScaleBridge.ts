import * as THREE from 'three';
import {
  LOCAL_TO_GALAXY,
  SUN_ANCHOR,
  SUN_HEIGHT_KPC,
  SUN_RADIUS_KPC,
} from './cosmicJourney';
// Equatorial Y-up -> Galactic disk Y-up. Adopted Sgr A* direction and IAU north pole.
const direction = (ra: number, dec: number) =>
  new THREE.Vector3(
    Math.cos((dec * Math.PI) / 180) * Math.cos((ra * Math.PI) / 180),
    Math.sin((dec * Math.PI) / 180),
    -Math.cos((dec * Math.PI) / 180) * Math.sin((ra * Math.PI) / 180),
  );
const radial = direction(266.416816625, -29.0078249722).negate();
const north = direction(192.85948, 27.12825);
const polar = north.addScaledVector(radial, -north.dot(radial)).normalize();
const tilt = Math.asin(SUN_HEIGHT_KPC / SUN_RADIUS_KPC);
const x = radial
  .clone()
  .multiplyScalar(Math.cos(tilt))
  .addScaledVector(polar, -Math.sin(tilt));
const y = radial
  .clone()
  .multiplyScalar(Math.sin(tilt))
  .addScaledVector(polar, Math.cos(tilt));
const z = new THREE.Vector3().crossVectors(x, y).normalize();
export const localFrameRotation = new THREE.Quaternion()
  .setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  .invert();
/** Carry local screen-up across the interface, then gently align with Galactic north. */
export function galaxyFrameUp(weight: number) {
  return new THREE.Vector3(0, 1, 0)
    .applyQuaternion(localFrameRotation)
    .lerp(new THREE.Vector3(0, 1, 0), weight)
    .normalize();
}
/** Rotate the compressed heliocentric atlas vector, keeping its origin at the Sun. */
export function atlasToGalactic(point: [number, number, number]) {
  return new THREE.Vector3()
    .fromArray(point)
    .applyQuaternion(localFrameRotation)
    .add(new THREE.Vector3().fromArray(SUN_ANCHOR));
}
export function toGalaxyFrame(point: THREE.Vector3) {
  return point
    .clone()
    .applyQuaternion(localFrameRotation)
    .multiplyScalar(LOCAL_TO_GALAXY)
    .add(new THREE.Vector3().fromArray(SUN_ANCHOR));
}
export function fromGalaxyFrame(point: THREE.Vector3) {
  return point
    .clone()
    .sub(new THREE.Vector3().fromArray(SUN_ANCHOR))
    .multiplyScalar(1 / LOCAL_TO_GALAXY)
    .applyQuaternion(localFrameRotation.clone().invert());
}
/** Two reusable targets exist only while the bounded Universe domain is open. Both layers
 * use corresponding camera poses throughout the overlap. There is still one canvas and RAF. */
export class ScaleBridge {
  private configured = false;
  private local = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  private galaxy = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private material = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      local: { value: this.local.texture },
      galaxy: { value: this.galaxy.texture },
      weight: { value: 0 },
      toneMapLocal: { value: 0 },
    },
    vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0,1);}`,
    fragmentShader: `varying vec2 p;uniform sampler2D local,galaxy;uniform float weight,toneMapLocal;void main(){vec4 a=texture2D(local,p);
      #ifdef TONE_MAPPING
      if(toneMapLocal>.5)a.rgb=toneMapping(a.rgb);
      #endif
      gl_FragColor=mix(a,texture2D(galaxy,p),weight);\n#include <colorspace_fragment>\n}`,
  });
  constructor(toneMapLocal = false) {
    this.material.uniforms.toneMapLocal.value = toneMapLocal ? 1 : 0;
    this.scene.add(
      new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material),
    );
  }
  render(
    renderer: THREE.WebGLRenderer,
    local: () => void,
    galaxy: () => void,
    weight: number,
  ) {
    if (weight >= 1) {
      galaxy();
      return;
    }
    if (weight <= 0) {
      local();
      return;
    }
    if (!this.configured) {
      this.local.texture.type = this.galaxy.texture.type =
        renderer.extensions.has('EXT_color_buffer_float')
          ? THREE.HalfFloatType
          : THREE.UnsignedByteType;
      this.configured = true;
    }
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (size.x !== this.local.width || size.y !== this.local.height) {
      this.local.setSize(size.x, size.y);
      this.galaxy.setSize(size.x, size.y);
    }
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.local);
    local();
    renderer.setRenderTarget(this.galaxy);
    galaxy();
    renderer.setRenderTarget(target);
    this.material.uniforms.weight.value = weight;
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.local.dispose();
    this.galaxy.dispose();
    this.material.dispose();
    (this.scene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
