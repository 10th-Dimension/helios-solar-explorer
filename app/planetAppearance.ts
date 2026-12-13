import * as THREE from 'three';
import { enhanceIllustrativeExoplanetMaterial } from './exoplanetMaterialDetail.ts';

/** Observation textures retain their source contrast and baked-in illumination.
 * They are historic mosaics, not current weather, elevation maps or ephemerides.
 * See docs/PLANET_APPEARANCE.md for the exact sources and limits. */
export const PLANET_MAPS: Record<string, string> = {
  mercury: '/planet-maps/mercury-messenger-2012.jpg',
  mars: '/planet-maps/mars-viking-jpl.jpg',
  jupiter: '/planet-maps/jupiter-cassini-2000.jpg',
};

const vertexShader = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    vLocal = normalize(position);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }
`;
const header = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;
  uniform float uQuality;
  uniform float uOpacity;
  uniform vec3 uSunPosition;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vUv;
  float hash(vec3 p) {
    p = fract(p * .1031); p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
      mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
      mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p) {
    return noise3(p)*.57 + noise3(p*2.03+17.)*.28 + noise3(p*4.09-11.)*.15;
  }
`;
function material(
  name: string,
  fragment: string,
  uniforms: Record<string, THREE.IUniform> = {},
) {
  const result = new THREE.ShaderMaterial({
    name,
    vertexShader,
    fragmentShader: header + fragment,
    uniforms: {
      uTime: { value: 0 },
      uActivity: { value: 0 },
      uQuality: { value: 1 },
      uOpacity: { value: 1 },
      uSunPosition: { value: new THREE.Vector3() },
      ...uniforms,
    },
  });
  result.userData.celestialMaterial = true;
  return result;
}

/** Thick opaque sulfuric-acid clouds, not the radar-mapped rocky surface.
 * Galileo PIA00111 informs the broad zonal flow and brighter polar hoods.
 * Visible-light contrast is deliberately restrained; structures are illustrative.
 * Noise lives in sphere coordinates so there is no longitude seam or pole pinch. */
export function createVenusCloudMaterial() {
  return material(
    'Helios Venus continuous cloud deck',
    /* glsl */ `
    void main() {
      vec3 n = normalize(vLocal);
      float latitude = asin(clamp(n.y,-1.,1.));
      // Differential advection is accelerated; uTime is the shared pause clock.
      float angle = uTime*.006*(1.-.28*n.y*n.y);
      vec3 q = vec3(n.x*cos(angle)-n.z*sin(angle),n.y,n.x*sin(angle)+n.z*cos(angle));
      float broad = fbm(vec3(q.x*3., q.y*7., q.z*3.));
      float shear = latitude + .10*sin(q.x*3.2 + q.z*2.7) + .07*(broad-.5);
      float veils = fbm(vec3(q.x*4., shear*24., q.z*4.));
      float threads = fbm(vec3(q.x*10., shear*65.+veils*2.2, q.z*10.));
      float cloud = .56 + .35*(broad-.5) + .90*(veils-.5) + .12*(threads-.5);
      float hood = smoothstep(.63,.96,abs(n.y));
      vec3 albedo = mix(vec3(.58,.51,.37),vec3(.91,.85,.69),clamp(cloud+hood*.22,0.,1.));
      vec3 N = normalize(vNormal), L = normalize(uSunPosition-vWorld);
      vec3 V = normalize(cameraPosition-vWorld);
      float day = max(dot(N,L),0.);
      // Broad diffuse cloud scattering, not a glossy solid surface.
      float lighting = pow(day,.68);
      vec3 color = albedo*(.006+lighting*1.03);
      float rim = pow(1.-max(dot(N,V),0.),4.);
      color += vec3(.11,.075,.035)*rim*pow(day,.45);
      gl_FragColor = vec4(color,uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  );
}

/** Host-relative appearance for the two historic rocky-world mosaics.
 * No invented displacement or speculative relief is derived from image colour. */
export function createMappedRockMaterial(map: THREE.Texture, id: string) {
  return material(
    `Helios ${id} observation mosaic`,
    /* glsl */ `
    uniform sampler2D uSurfaceMap;
    uniform vec3 uTint;
    void main() {
      vec3 N=normalize(vNormal), L=normalize(uSunPosition-vWorld);
      vec3 V=normalize(cameraPosition-vWorld);
      float incidence=max(dot(N,L),0.);
      float emission=max(dot(N,V),.03);
      // A restrained lunar/Lommel-Seeliger contribution preserves crater detail
      // without raising the night side or turning airless rock into glossy plastic.
      float diffuse=.78*incidence+.22*incidence/(incidence+emission+.06);
      vec3 color=texture2D(uSurfaceMap,vUv).rgb*uTint*(.004+1.15*diffuse);
      gl_FragColor=vec4(color,uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
    {
      uSurfaceMap: { value: map },
      uTint: {
        value: new THREE.Color(id === 'mercury' ? '#f4eee5' : '#ffffff'),
      },
    },
  );
}

/** Unresolved exoplanets: subtle schematic texture only. Neither continents,
 * oceans, cloud detections nor habitability are asserted by these patterns. */
export function createIllustrativeExoplanetMaterial(
  color: string,
  hostColor: string,
  seed = 0,
  giant = false,
) {
  const result = material(
    'Helios illustrative exoplanet',
    /* glsl */ `
    uniform vec3 uSurfaceColor;
    uniform vec3 uHostColor;
    uniform float uSeed;
    uniform float uGiant;
    uniform vec3 uSeedOffset;
    // Per-octave screen-space filtering; unresolved signal tends to its mean.
    // This helper is exoplanet-only: Solar cloud materials remain unchanged.
    float exoNoise(vec3 p) {
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      float weight=1.-smoothstep(.30,1.1,footprint);
      return mix(.5,noise3(p),weight);
    }
    float exoFbm(vec3 p) {
      return exoNoise(p)*.57+exoNoise(p*2.03+17.)*.28+exoNoise(p*4.09-11.)*.15;
    }
    void main() {
      vec3 n=normalize(vLocal);
      // A deterministic 3D field, not a flat repeated texture or a claimed map.
      vec3 offset=uSeedOffset;
      vec3 q=n;
      if(uGiant>.5) {
        float drift=uTime*.014*(1.-.42*n.y*n.y);
        q=vec3(n.x*cos(drift)-n.z*sin(drift),n.y,n.x*sin(drift)+n.z*cos(drift));
      }
      vec3 warp=vec3(exoFbm(q*3.3+offset),exoFbm(q*3.3+offset+19.1),exoFbm(q*3.3+offset-7.3))-.5;
      vec3 albedo;
      float mineralHeight=0.;
      if(uGiant<.5) {
      vec3 p=q*(3.5+fract(uSeed*.071)*2.8)+offset;
      float provinces=exoFbm(p+warp*1.9);
      float relief=exoFbm(q*18.+offset+warp*4.);
      float ridge=1.-abs(2.*exoFbm(q*37.+offset+warp*7.)-1.);
      float footprint=max(length(dFdx(q*100.)),length(dFdy(q*100.)));
      float detail=1.-smoothstep(.45,2.1,footprint);
      float grain=mix(.5,exoNoise(q*130.+offset),detail);
      // Soft mineral provinces and fine eroded-looking variation: no oceans,
      // vegetation, artificial cities or measured topography are asserted.
      float neutral=dot(uSurfaceColor,vec3(.2126,.7152,.0722));
      vec3 mineral=mix(vec3(neutral),uSurfaceColor,.43);
      vec3 dark=mineral*.79;
      vec3 pale=mineral*1.14;
      float field=smoothstep(.23,.76,provinces*.72+relief*.28);
      albedo=mix(dark,pale,field);
      albedo*=.96+.08*(relief-.5)+.045*(grain-.5);
      mineralHeight=.0022*relief+.0008*ridge+.00015*grain;
      } else {
        // Differential flow in sphere coordinates. Irregular jets rather than
        // evenly spaced sinusoidal rings; this is illustrative weather.
        float latitude=q.y+warp.x*.12+warp.z*.045;
        vec3 flow=vec3(q.x*7.,latitude*(24.+fract(uSeed*.13)*16.),q.z*7.);
        float jets=exoFbm(flow+offset+warp*2.4);
        float wisps=exoFbm(vec3(q.x*28.,latitude*95.,q.z*28.)+offset+warp*8.);
        float cloud=smoothstep(.18,.82,jets*.77+wisps*.23);
        vec3 cream=mix(uSurfaceColor,vec3(.81,.78,.71),.48);
        albedo=mix(uSurfaceColor*.49,cream,cloud);
        albedo*=.91+.14*wisps;
      }
      vec3 N=normalize(vNormal), L=normalize(uSunPosition-vWorld);
      vec3 V=normalize(cameraPosition-vWorld);
      float geometricDay=max(dot(N,L),0.);
      if(uGiant<.5) {
        // Small illustrative mineral roughness, not actual elevation recovery.
        vec3 dx=dFdx(vWorld),dy=dFdy(vWorld);
        vec3 rx=cross(dy,N),ry=cross(N,dx);
        float det=dot(dx,rx);
        float radius=length(dx)/max(length(dFdx(n)),.000001);
        vec3 gradient=radius*(dFdx(mineralHeight)*rx+dFdy(mineralHeight)*ry);
        N=normalize(abs(det)*N-sign(det)*gradient);
      }
      float day=max(dot(N,L),0.)*smoothstep(0.,.035,geometricDay);
      float emission=max(dot(N,V),.04);
      float diffuse=mix(.76*day+.24*day/(day+emission+.09),pow(day,.78),uGiant);
      vec3 light=mix(vec3(1.),uHostColor,.28);
      vec3 appearance=albedo*(vec3(.003)+light*diffuse*1.18);
      gl_FragColor=vec4(appearance,uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
    {
      uSurfaceColor: { value: new THREE.Color(color) },
      uHostColor: { value: new THREE.Color(hostColor) },
      // Bound shader values to retain fractional precision on all GPU tiers.
      uSeed: { value: ((seed >>> 0) % 65521) / 67 },
      uSeedOffset: {
        value: new THREE.Vector3(
          ((Math.imul(seed >>> 0, 1597334677) >>> 0) / 4294967296) * 97,
          ((Math.imul((seed >>> 0) ^ 0x68bc21eb, 3812015801) >>> 0) /
            4294967296) *
            89,
          ((Math.imul((seed >>> 0) ^ 0x02e5be93, 958282617) >>> 0) /
            4294967296) *
            83,
        ),
      },
      uGiant: { value: giant ? 1 : 0 },
    },
  );
  return enhanceIllustrativeExoplanetMaterial(result);
}

/** Historic Cassini PIA07782 mosaic, not current weather or an albedo retrieval.
 * Soft cloud diffuse is illustrative, not calibrated radiative transfer.
 * Preserve source RGB/UV detail; no invented weather, specular lobe or night fill. */
export function createJupiterCloudMaterial(map: THREE.Texture) {
  return material(
    'Helios Jupiter Cassini cloud mosaic',
    /* glsl */ `
    uniform sampler2D uSurfaceMap;
    void main() {
      vec3 N = normalize(vNormal), L = normalize(uSunPosition-vWorld);
      float day = max(dot(N,L),0.);
      float cloudDiffuse = pow(day,.75);
      vec3 color = texture2D(uSurfaceMap,vUv).rgb * cloudDiffuse;
      gl_FragColor = vec4(color,uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
    `,
    { uSurfaceMap: { value: map } },
  );
}
