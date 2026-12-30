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
/** The Viking and MODIS JPEGs have a brighter/darker column at their joins.
 * Feather only the last three texels on either side, using that map's own
 * adjacent longitudes. No rescaling, mirrored hemisphere or baked-in edits. */
const joinWeight = /* glsl */ `
    float joinWeight(float u, float texel) {
      float distanceInTexels=min(u,1.-u)/texel;
      return .45*(1.-smoothstep(.4,3.,distanceInTexels));
    }`;

/** Source luminance only, never inferred elevation. Four extra taps at resolved
 * scales on High and Ultra; Balanced retains a single surface fetch. */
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
    ${id === 'mars' ? joinWeight : ''}
    vec3 mappedSample(vec2 uv, vec2 gx, vec2 gy) {
      // Gradients from BEFORE the wrap and outside the divergent detail branch.
      // Otherwise the mip sampler can read across an entire globe at longitude 0.
      return textureGrad(uSurfaceMap,vec2(fract(uv.x),clamp(uv.y,0.,1.)),gx,gy).rgb;
    }`,
  );
  replaceOnce(
    m,
    'vec3 color=texture2D(uSurfaceMap,vUv).rgb*uTint*(.004+1.15*diffuse);',
    `vec2 gx=dFdx(vUv),gy=dFdy(vUv);
      float footprint=max(length(gx/uMapTexel),length(gy/uMapTexel));
      float resolved=(1.-smoothstep(1.0,3.0,footprint))*smoothstep(.02,.10,sin(vUv.y*3.14159265));
      ${id === 'mars' ? `// On Balanced use the existing mip chain for a narrow seam repair.
      float join=uQuality>.5?0.:2.*resolved*joinWeight(vUv.x,uMapTexel.x);
      vec3 source=join>0.?textureLod(uSurfaceMap,vUv,mix(log2(max(1.,footprint)),1.55,join)).rgb:
                             textureGrad(uSurfaceMap,vUv,gx,gy).rgb;` : 'vec3 source=texture2D(uSurfaceMap,vUv).rgb;'}
      float gain=1.;
      if(uQuality>.5 && resolved>.001) {
        vec2 dx=vec2(uMapTexel.x*2.,0.),dy=vec2(0.,uMapTexel.y*2.);
        vec3 along=(mappedSample(vUv+dx,gx,gy)+mappedSample(vUv-dx,gx,gy))*.5;
        vec3 mean=along*.5+(mappedSample(vUv+dy,gx,gy)+mappedSample(vUv-dy,gx,gy))*.25;
        ${id === 'mars' ? 'source=mix(source,along,joinWeight(vUv.x,uMapTexel.x)*resolved);' : ''}
        float y=dot(source,vec3(.2126,.7152,.0722));
        float low=dot(mean,vec3(.2126,.7152,.0722));
        gain=clamp(1.+.55*(y-low)/max(y,.035),.84,1.16);
      }
      ${id === 'mercury' ? `// A matte, airless limb. Preserve the MESSENGER mosaic's own crater shading.
      float particulate=incidence/(incidence+emission+.06);
      diffuse=.66*incidence+.46*particulate;` : ''}
      vec3 color=source*mix(1.,gain,resolved)*uTint*(.004+1.15*diffuse);
      ${id === 'mars' ? `// Thin sunlit dust along long sightlines, not a new surface or weather map.
      float grazing=1.-clamp(emission,0.,1.);
      float dust=grazing*grazing*grazing;
      color=mix(color,vec3(.54,.31,.17)*sqrt(incidence),dust*.26);` : ''}`,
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
    'float threads = fbm(vec3(q.x*10., shear*65.+veils*2.2, q.z*10.));',
    `// Galileo's zonal veils are much subtler in visible light. Keep the
      // filaments on the sphere and fade frequencies too fine to display.
      vec3 p=vec3(q.x*10., shear*65.+veils*2.2, q.z*10.);
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      float threads=mix(.5,fbm(p),1.-smoothstep(.22,1.1,footprint));`,
  );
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
      float offset=(abs(n.y)-.86)/.055;
      float collar=exp(-offset*offset);
      // Subtle equatorial chevron, an illustrative cloud wave, not a UV image.
      float wave=q.z-.76*abs(q.y)+.12*(broad-.5);
      float veil=exp(-wave*wave*27.)*smoothstep(-.35,.60,q.x);
      cloud+=.075*polar*coreFade*swirl-.045*collar-.15*veil;
      cloud=.5+1.20*(cloud-.5);`,
  );
  return m;
}
/** Ocean glint and a thin sunlit air column, not an ocean mask or weather model. */
export function createTerrestrialEarthMaterial(
  day: THREE.Texture,
  night: THREE.Texture,
) {
  const m = createEarthMaterial(day, night);
  m.name += ' / rough ocean glint';
  replaceOnce(
    m,
    'float ocean = smoothstep(0.015, 0.10, day.b - max(day.r, day.g));',
    `// Blue Marble's deep water is often sRGB (2,5,20). Texture sampling
      // decodes it to linear RGB: blue excess is only ~.00548, not .059.
      float other=max(day.r,day.g);
      float ocean=smoothstep(.0015,.005,day.b-other)*(1.-smoothstep(.04,.16,other));`,
  );
  replaceOnce(
    m,
    'vec3 halfDirection = normalize(lightDirection + viewDirection);',
    `vec3 halfVector=lightDirection+viewDirection;
      vec3 halfDirection=halfVector*inversesqrt(max(dot(halfVector,halfVector),1.e-6));`,
  );
  replaceOnce(
    m,
    'float specular = pow(max(dot(normal, halfDirection), 0.0), 105.0);',
    `float halfCos=sat(dot(normal,halfDirection));
      float specular=.70*pow(halfCos,150.)+.30*pow(halfCos,28.);`,
  );
  replaceOnce(
    m,
    'float darkness = 1.0 - smoothstep(-0.24, 0.045, ndotl);',
    `// Earth has no separate atmospheric shell. Deepen the blue sightline
      // towards the sunlit horizon on the existing sphere, below the clouds.
      float edge=1.-sat(mu);
      float path=edge*edge*edge;
      vec3 air=vec3(.003,.014,.038)+vec3(.046,.19,.43)*path;
      color=color*(1.-.15*path)+air*sqrt(sat(ndotl));
      float darkness = 1.0 - smoothstep(-0.24, 0.045, ndotl);`,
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
    'uniform sampler2D uCloudMap;',
    `uniform sampler2D uCloudMap;${joinWeight}`,
  );
  replaceOnce(
    m,
    'vec4 cloud = texture2D(uCloudMap, vUv);',
    `vec4 cloud=texture2D(uCloudMap,vUv);
      vec2 gx=dFdx(vUv), gy=dFdy(vUv);
      float texel=1./float(textureSize(uCloudMap,0).x);
      float join=joinWeight(vUv.x,texel);
      if(uQuality>.5 && join>0.) {
        vec2 dx=vec2(2.*texel,0.);
        vec3 along=.5*(textureGrad(uCloudMap,vUv+dx,gx,gy).rgb+
                       textureGrad(uCloudMap,vUv-dx,gx,gy).rgb);
        cloud.rgb=mix(cloud.rgb,along,join);
      }`,
  );
  replaceOnce(
    m,
    'vec3 color = vec3(0.0018, 0.0025, 0.004) + vec3(0.94, 0.97, 1.0) * day;',
    `// This grayscale MODIS map encodes coverage, not reflected radiance.
      // Restore thin clouds from sRGB sampling with a bounded gamma-2 approximation.
      float density=sqrt(clamp(cloud.r,0.,1.));
      float thickness=1.-exp(-density*2.6);
      vec3 viewDirection=normalize(cameraPosition-vWorldPosition);
      float forward=pow(max(dot(-viewDirection,lightDirection),0.),8.);
      vec3 color=vec3(.0018,.0025,.004)+vec3(.94,.97,1.)*pow(day,.88)*(.68+.32*thickness);
      color+=vec3(.16,.17,.18)*forward*sqrt(day)*(1.-thickness);`,
  );
  replaceOnce(
    m,
    'float coverage = cloud.a * smoothstep(0.02, 0.55, dot(cloud.rgb, vec3(0.3333)));',
    'float coverage = cloud.a * smoothstep(0.035, 0.72, density);',
  );
  return m;
}
