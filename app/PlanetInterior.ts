import * as THREE from 'three';
import type { World } from './worlds';

/** Schematic teaching proportions, not measured layer boundaries. Thin outer
 * regions are widened for legibility. The existing evidence records remain
 * authoritative; no literal solid shell is implied for a fluid giant. */
export const PLANET_INTERIOR_RADII: Record<string, readonly number[]> = {
  mercury: [0.8, 0.94, 1],
  venus: [0.48, 0.9, 0.96, 1],
  earth: [0.2, 0.55, 0.94, 1],
  mars: [0.51, 0.94, 1],
  jupiter: [0.34, 0.71, 0.93, 1],
  saturn: [0.33, 0.64, 0.92, 1],
  uranus: [0.25, 0.78, 1],
  neptune: [0.26, 0.79, 1],
};

export type PlanetInterior = {
  group: THREE.Group;
  resources: Array<{ dispose(): void }>;
  setLayer(index: number): void;
  update(delta: number, elapsed: number, immediate?: boolean): void;
};

// A radial half-annulus is a genuine meridian face, not a screen-facing disk.
// Two perpendicular faces close a removed 90-degree wedge. Together with the
// curved 270-degree shell they retain volume from the side, rear and poles.
export function createSectionFace(inner: number, outer: number, side: 0 | 1) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const segments = 96;
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI;
    for (const radius of [inner, outer]) {
      const horizontal = -Math.sin(angle) * radius;
      positions.push(
        side === 0 ? horizontal : 0,
        Math.cos(angle) * radius,
        side === 1 ? horizontal : 0,
      );
      uvs.push(i / segments, radius / outer);
    }
    if (i < segments) {
      const p = i * 2;
      indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Hide a sectional leader when the opaque retained sphere is in the way.
 * The first sphere-entry point must lie in the removed front-left quadrant.
 * This analytic test avoids raycasting tens of thousands of triangles per frame. */
export function isPlanetSectionVisible(
  camera: THREE.Vector3,
  anchor: THREE.Vector3,
  radius: number,
): boolean {
  const direction = anchor.clone().sub(camera).normalize();
  const b = camera.dot(direction);
  const c = camera.lengthSq() - radius * radius;
  const discriminant = b * b - c;
  if (discriminant < 0 || !Number.isFinite(discriminant)) return false;
  const distance = Math.max(0, -b - Math.sqrt(discriminant));
  const entry = camera.clone().addScaledVector(direction, distance);
  const tolerance = radius * 0.00001;
  return entry.x <= tolerance && entry.z <= tolerance;
}

const vertexShader = `
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  void main() {
    vPosition = position;
    vNormal = normalize(normalMatrix * normal);
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;
const fragmentShader = `
  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uInner;
  uniform float uOuter;
  uniform float uActive;
  uniform float uFluid;
  uniform float uCore;
  uniform float uFace;
  uniform float uTime;
  uniform float uMapEnabled;
  uniform sampler2D uMap;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  float hash(vec3 p) { p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
  float noise3(vec3 p) {
    vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p) { return noise3(p)*.57+noise3(p*2.07)*.28+noise3(p*4.11)*.15; }
  void main() {
    vec3 p=vPosition/uRadius;
    vec3 n=normalize(vNormal);
    if (!gl_FrontFacing) n=-n;
    vec3 view=normalize(vView);
    float coarse=fbm(p*7.0+vec3(0,uTime*.007*uFluid,0));
    float fine=fbm(p*46.0);
    float grain=mix(.84,1.12,coarse)*mix(.95,1.04,fine);
    float flow=sin(length(p)*57.0+coarse*6.0+p.y*6.0);
    grain *= 1.0 + uFluid * flow * .045;
    vec3 base=uColor*grain;
    if(uMapEnabled>.5) base=texture2D(uMap,vUv).rgb;
    #ifdef EARTH_CUTAWAY_OCEAN
      // The Blue Marble's deep water is about sRGB (2,5,20). In linear
      // light that is nearly black under the cutaway's studio lighting.
      // Give dark, strongly blue water a muted cartographic lift before
      // lighting; leave bright shelves, neutral ice and land alone.
      float blueExcess=base.b-max(base.r,base.g);
      float water=smoothstep(.0015,.005,blueExcess)
                *smoothstep(.35,.68,blueExcess/max(base.b,.001))
                *(1.-smoothstep(.012,.08,base.b));
      base+=water*vec3(.004,.029,.084);
    #endif
    // A restrained studio light is deliberately independent of distance from
    // the Sun: this is an explanatory section, not the view down a real borehole.
    float key=max(dot(n,normalize(vec3(-.4,.65,1.))),0.);
    float fill=max(dot(n,normalize(vec3(.8,-.25,.35))),0.);
    float rim=pow(1.-max(dot(n,view),0.),3.);
    vec3 lit=base*(.47+.57*key+.17*fill);
    float spec=pow(max(dot(reflect(-normalize(vec3(-.4,.65,1.)),n),view),0.),mix(20.,44.,uCore));
    lit+=vec3(1.,.85,.66)*spec*(.05+.1*uCore);
    lit+=base*(.08*uCore+.12*uActive)+vec3(.9,.83,.69)*rim*.035;
    // Boundaries are narrow rather than heavy black outlines. Only the selected
    // section's edge receives a quiet warm highlight, eased by the CPU uniform.
    float r=length(p);
    float edge=min(abs(r-uOuter),abs(r-uInner));
    float line=(1.-smoothstep(.0015,.006,edge))*uFace;
    lit=mix(lit,lit*.67,line*(1.-uActive*.65));
    lit+=vec3(1.,.86,.57)*line*uActive*.24;
    gl_FragColor=vec4(lit,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanetInterior(
  world: World,
  radius: number,
  exteriorMap: THREE.Texture | null,
): PlanetInterior {
  const radii = PLANET_INTERIOR_RADII[world.id];
  if (!radii || radii.length !== world.layers.length)
    throw new Error(`Missing interior layout: ${world.id}`);
  const group = new THREE.Group();
  group.name = `planet-interior-${world.id}`;
  group.userData.planetCutaway = true;
  const resources: Array<{ dispose(): void }> = [];
  const materials: THREE.ShaderMaterial[][] = [];
  let selected = 0;
  const fluid = ['jupiter', 'saturn', 'uranus', 'neptune'].includes(world.id);
  world.layers.forEach((layer, index) => {
    const outer = radii[index];
    const inner = index === 0 ? 0 : radii[index - 1];
    const outermost = index === radii.length - 1;
    const makeMaterial = (face: boolean) => {
      const material = new THREE.ShaderMaterial({
        defines:
          world.id === 'earth' && !face && outermost && exteriorMap
            ? { EARTH_CUTAWAY_OCEAN: 1 }
            : {},
        uniforms: {
          uColor: { value: new THREE.Color(layer.color) },
          uRadius: { value: radius },
          uInner: { value: inner },
          uOuter: { value: outer },
          uActive: { value: index === 0 ? 1 : 0 },
          uFluid: { value: fluid || /liquid|molten/i.test(layer.note) ? 1 : 0 },
          uCore: { value: /core/i.test(layer.name) ? 1 : 0 },
          uFace: { value: face ? 1 : 0 },
          uTime: { value: 0 },
          uMap: { value: exteriorMap },
          uMapEnabled: { value: !face && outermost && exteriorMap ? 1 : 0 },
        },
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
      });
      resources.push(material);
      return material;
    };
    const curved = makeMaterial(false);
    const section = makeMaterial(true);
    materials.push([curved, section]);
    const geometry = new THREE.SphereGeometry(
      radius * outer,
      96,
      64,
      0,
      Math.PI * 1.5,
    );
    // SphereGeometry otherwise stretches a complete equirectangular map over
    // the retained 270 degrees. Preserve the exterior globe's longitude scale.
    const shellUv = geometry.getAttribute('uv');
    for (let i = 0; i < shellUv.count; i++)
      shellUv.setX(i, shellUv.getX(i) * 0.75);
    const shell = new THREE.Mesh(geometry, curved);
    shell.name = `${layer.name} curved volume`;
    shell.userData.layerIndex = index;
    group.add(shell);
    resources.push(geometry);
    for (const side of [0, 1] as const) {
      const faceGeometry = createSectionFace(
        radius * inner,
        radius * outer,
        side,
      );
      const face = new THREE.Mesh(faceGeometry, section);
      face.name = `${layer.name} meridian ${side}`;
      face.userData.layerIndex = index;
      group.add(face);
      resources.push(faceGeometry);
    }
    const anchor = new THREE.Object3D();
    const mid = index === 0 ? outer * 0.48 : (inner + outer) * 0.5;
    anchor.position.set(
      -mid * radius * 0.8,
      mid * radius * 0.6,
      -0.004 * radius,
    );
    anchor.userData.layerCalloutAnchor = true;
    anchor.userData.layerIndex = index;
    group.add(anchor);
  });
  return {
    group,
    resources,
    setLayer(index) {
      selected = Math.max(0, Math.min(world.layers.length - 1, index));
    },
    update(delta, elapsed, immediate = false) {
      materials.forEach((pair, index) =>
        pair.forEach((material) => {
          const target = selected === index ? 1 : 0;
          material.uniforms.uActive.value = immediate
            ? target
            : THREE.MathUtils.damp(
                material.uniforms.uActive.value,
                target,
                8,
                Math.min(delta, 0.1),
              );
          material.uniforms.uTime.value = elapsed;
        }),
      );
    },
  };
}
