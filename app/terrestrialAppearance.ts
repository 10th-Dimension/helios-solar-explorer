import * as THREE from 'three';
import {
  createMappedRockMaterial,
  createVenusCloudMaterial,
} from './planetAppearance.ts';
import {
  createEarthMaterial,
  createCloudMaterial,
} from './celestialMaterials.ts';

/** Fail closed if the upstream shader contract changes; no silent partial patch. */
function replaceOnce(m: THREE.ShaderMaterial, old: string, next: string) {
  if (m.fragmentShader.split(old).length !== 2)
    throw new Error(`Terrestrial shader contract changed: ${m.name}`);
  m.fragmentShader = m.fragmentShader.replace(old, next);
}
export function terrestrialContrastGain(
  center: number,
  neighborhood: number,
  strength: number,
) {
  return Math.min(
    1.16,
    Math.max(
      0.84,
      1 +
        (Math.min(0.65, Math.max(0, strength)) * (center - neighborhood)) /
          Math.max(center, 0.035),
    ),
  );
}
/** Source luminance only, never inferred elevation. Four extra taps at resolved scales.
 * UVs, source colours, poles, terminator and texture objects remain unchanged. */
export function createTerrestrialRockMaterial(map: THREE.Texture, id: string) {
  if (id !== 'mercury' && id !== 'mars')
    throw new Error('Terrestrial rock requires mercury or mars');
  const m = createMappedRockMaterial(map, id);
  m.name += ' / bounded resolved contrast';
  m.uniforms.uMapTexel = {
    value: new THREE.Vector2(
      1 / (id === 'mercury' ? 1280 : 1440),
      1 / (id === 'mercury' ? 640 : 720),
    ),
  };
  replaceOnce(
    m,
    'uniform vec3 uTint;',
    `uniform vec3 uTint;
    uniform vec2 uMapTexel;
    vec3 mappedSample(vec2 uv) {
      return texture2D(uSurfaceMap,vec2(fract(uv.x),clamp(uv.y,0.,1.))).rgb;
    }`,
  );
  replaceOnce(
    m,
    'vec3 color=texture2D(uSurfaceMap,vUv).rgb*uTint*(.004+1.15*diffuse);',
    `vec3 source=texture2D(uSurfaceMap,vUv).rgb;
      float footprint=max(length(dFdx(vUv)/uMapTexel),length(dFdy(vUv)/uMapTexel));
      float resolved=(1.-smoothstep(1.0,3.0,footprint))*smoothstep(.02,.10,sin(vUv.y*3.14159265));
      float gain=1.;
      if(uQuality>.5 && resolved>.001) {
        vec2 dx=vec2(uMapTexel.x*2.,0.),dy=vec2(0.,uMapTexel.y*2.);
        vec3 mean=(mappedSample(vUv+dx)+mappedSample(vUv-dx)+mappedSample(vUv+dy)+mappedSample(vUv-dy))*.25;
        float y=dot(source,vec3(.2126,.7152,.0722));
        float low=dot(mean,vec3(.2126,.7152,.0722));
        gain=clamp(1.+.55*(y-low)/max(y,.035),.84,1.16);
      }
      vec3 color=source*mix(1.,gain,resolved)*uTint*(.004+1.15*diffuse);`,
  );
  return m;
}
/** Subtle paired polar circulation/collar, illustrative morphology, not a measured
 * vortex map or UV image. Existing seamless zonal flow and shared clock retained. */
export function createTerrestrialVenusMaterial() {
  const m = createVenusCloudMaterial();
  m.name += ' / polar circulation';
  replaceOnce(
    m,
    'float hood = smoothstep(.63,.96,abs(n.y));',
    `float hood = smoothstep(.63,.96,abs(n.y));
      float polar=smoothstep(.72,.94,abs(n.y));
      float phase=uTime*.009;
      vec2 polarPlane=vec2(q.x*cos(phase)-q.z*sin(phase),q.x*sin(phase)+q.z*cos(phase));
      float longitude=length(polarPlane)>.0001?atan(polarPlane.y,polarPlane.x):0.;
      float swirl=sin(longitude*2.+length(polarPlane)*19.);
      float coreFade=smoothstep(.025,.12,length(polarPlane));
      float collar=exp(-pow((abs(n.y)-.86)/.055,2.));
      cloud+=.075*polar*coreFade*swirl-.045*collar;`,
  );
  return m;
}
/** Two-width ocean glint, not a new ocean mask or calibrated wave simulation. */
export function createTerrestrialEarthMaterial(
  day: THREE.Texture,
  night: THREE.Texture,
) {
  const m = createEarthMaterial(day, night);
  m.name += ' / rough ocean glint';
  replaceOnce(
    m,
    'float specular = pow(max(dot(normal, halfDirection), 0.0), 105.0);',
    `float halfCos=max(dot(normal,halfDirection),0.0);
      float specular=.70*pow(halfCos,150.)+.30*pow(halfCos,28.);`,
  );
  return m;
}
/** Existing cloud-map coverage gains optical-thickness shading, not new weather.
 * Alpha remains independent of sunlight so night-side cities stay occluded. */
export function createTerrestrialCloudMaterial(map: THREE.Texture) {
  const m = createCloudMaterial(map);
  m.name += ' / optical thickness';
  replaceOnce(
    m,
    'vec3 color = vec3(0.0018, 0.0025, 0.004) + vec3(0.94, 0.97, 1.0) * day;',
    `float density=clamp(dot(cloud.rgb,vec3(.333333)),0.,1.);
      float thickness=1.-exp(-density*2.6);
      vec3 viewDirection=normalize(cameraPosition-vWorldPosition);
      float forward=pow(max(dot(-viewDirection,lightDirection),0.),8.);
      vec3 color=vec3(.0018,.0025,.004)+vec3(.94,.97,1.)*pow(day,.88)*(.68+.32*thickness);
      color+=vec3(.16,.17,.18)*forward*sqrt(day)*(1.-thickness);`,
  );
  replaceOnce(
    m,
    'float coverage = cloud.a * smoothstep(0.02, 0.55, dot(cloud.rgb, vec3(0.3333)));',
    'float coverage = cloud.a * smoothstep(0.02, 0.55, density);',
  );
  return m;
}
