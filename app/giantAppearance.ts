import * as THREE from 'three';
import {
  createRingMaterial,
  createSaturnShadowMaterial,
} from './celestialMaterials.ts';
import { createJupiterCloudMaterial } from './planetAppearance.ts';

/** Observation-informed illustration, not an optical-depth retrieval. Radii in globe units. */
export const GIANT_SATURN_BANDS = [
  [1.24, 2.27, 1, 0xffffff],
  [2.32, 2.335, 1, 0xffffff],
];

// One profile drives visible rings AND their globe shadows. Pixel-footprint
// filtering damps subpixel ringlets instead of turning them into moire stripes.
// Rounded gap radii from PDS (km / 60,268); contrast and F width illustrative.
// https://pds-rings.seti.org/saturn/saturn_rings_table.html
// https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html
export const giantRingProfile = /* glsl */ `
  float ringWindow(float r,float lo,float hi,float w) {
    // Subtract edges: multiplying them retains a 25% false ring even when
    // its projected width tends to zero.
    return smoothstep(lo-w,lo+w,r)-smoothstep(hi-w,hi+w,r);
  }
  vec2 ringProfile(float r,float footprint) {
    float w=max(footprint,0.00035);
    float c=ringWindow(r,1.24,1.526,w);
    float b=ringWindow(r,1.526,1.95,w);
    float a=ringWindow(r,2.03,2.27,w);
    float division=ringWindow(r,1.95,2.03,w);
    float f=ringWindow(r,2.32,2.335,w);
    // Keep the widest subdivisions visible at normal inspection distances
    // while fine structure only emerges close to the ring plane.
    float swath=sin(r*123.+sin(r*59.)*.83+sin(r*27.)*2.1)*exp(-pow(w*90.,2.));
    float coarse=sin(r*173.+sin(r*37.)*1.9+sin(r*83.)*.8)*exp(-pow(w*310.,2.));
    float fine=sin(r*1831.+sin(r*269.)*2.1)*exp(-pow(w*1831.,2.));
    float broad=.12*ringWindow(r,1.61,1.735,max(w,.018))
      +.07*ringWindow(r,1.815,1.855,max(w,.012))
      +.06*ringWindow(r,2.085,2.145,max(w,.014));
    float bCore=ringWindow(r,1.726,1.825,max(w,.024));
    float density=(.16*c+1.6*b+1.45*bCore+.72*a+.045*division+.15*f)
      *(.91-broad*.65+.082*swath+.035*coarse+.055*fine);
    // Colombo, Maxwell, Encke and Keeler, ordered from the planet out.
    density*=1.-.85*ringWindow(r,1.29004,1.29299,w);
    density*=1.-.91*ringWindow(r,1.44924,1.45367,w);
    density*=1.-.98*ringWindow(r,2.21383,2.21917,w);
    density*=1.-.96*ringWindow(r,2.26467,2.26525,w);
    float albedo=.62-.15*c-.13*division+b*(.20+.10*smoothstep(1.526,1.95,r))
      +a*(.16-.08*smoothstep(2.03,2.27,r))-broad+.064*swath+.026*coarse+.013*fine;
    return vec2(max(density,0.),clamp(albedo,0.,1.));
  }
`;

export function createDetailedSaturnMaterial(map: THREE.Texture) {
  const m = createSaturnShadowMaterial(map);
  const main = m.fragmentShader.indexOf('    void main()');
  if (main < 0) throw new Error('Saturn base shader contract changed');
  m.fragmentShader =
    m.fragmentShader.slice(0, main) +
    giantRingProfile +
    /* glsl */ `
    void main() {
      vec3 ray=uSunPosition-vWorldPosition;
      vec3 L=normalize(ray), N=normalize(vWorldNormal);
      float denominator=dot(ray,uRingNormal);
      float t=abs(denominator)>1.e-9?dot(uRingCenter-vWorldPosition,uRingNormal)/denominator:-1.;
      float rho=length(vWorldPosition+max(t,0.)*ray-uRingCenter)/uGlobeRadius;
      vec2 profile=ringProfile(rho,fwidth(rho));
      float transmission=(t>0.&&t<1.)?exp(-profile.x/max(abs(dot(L,uRingNormal)),.06)):1.;
      float day=max(dot(N,L),0.);
      // A small view-dependent diffuse contribution models the cloud limb,
      // but the *whole* direct term remains shadowed by the same rings.
      float mu=max(dot(N,normalize(cameraPosition-vWorldPosition)),0.);
      float diffuse=.90*pow(day,.82)+.10*(2.*day/max(day+mu,.08));
      vec3 color=texture2D(uSurfaceMap,vUv).rgb*(.016+.984*diffuse*transmission);
      gl_FragColor=vec4(color,uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  m.name = 'Helios Saturn shared particulate shadow';
  return m;
}

/** Uranus delegates unchanged. Saturn requires explicit globe radius, never infers it from a band. */
export function createDetailedGiantRingMaterial(
  id: string,
  inner: number,
  outer: number,
  globeRadius: number,
) {
  const m = createRingMaterial(id, inner, outer);
  if (id !== 'saturn') return m;
  m.uniforms.uPlanetRadius.value = globeRadius;
  m.uniforms.uRingGlobeLocalRadius = { value: globeRadius };
  const main = m.fragmentShader.indexOf('    void main()');
  if (main < 0) throw new Error('Ring base shader contract changed');
  m.fragmentShader =
    m.fragmentShader.slice(0, main) +
    giantRingProfile +
    /* glsl */ `
    void main() {
      float r=length(vLocalPosition.xy)/uRingGlobeLocalRadius;
      vec2 profile=ringProfile(r,fwidth(r));
      vec3 N=normalize(vWorldNormal), L=normalize(uSunPosition-vWorldPosition);
      vec3 V=normalize(cameraPosition-vWorldPosition);
      float mu=max(abs(dot(N,V)),.08), muSun=max(abs(dot(N,L)),.06);
      float alpha=1.-exp(-profile.x/mu);
      bool litFace=dot(N,V)*dot(N,L)>=0.;
      float illumination=litFace ? (.16+.84*sqrt(muSun)) : (.08+.48*exp(-profile.x/muSun));
      vec3 toCenter=uPlanetCenter-vWorldPosition;
      float along=dot(toCenter,L);
      float closest=length(toCenter-L*max(along,0.));
      float shadow=along>0.?smoothstep(uPlanetRadius*.97,uPlanetRadius*1.02,closest):1.;
      vec3 ice=mix(vec3(.63,.56,.44),vec3(.86,.81,.70),profile.y);
      gl_FragColor=vec4(.68*ice*profile.y*illumination*mix(.025,1.,shadow)*uRingColor,alpha*uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  m.fragmentShader =
    'uniform float uRingGlobeLocalRadius;\n' + m.fragmentShader;
  m.name = 'Helios Saturn filtered optical structure';
  return m;
}

/** Preserve the dated Cassini map. A bounded limb-dependent diffuse term is illustrative cloud scattering. */
export function createDetailedJupiterMaterial(
  map: THREE.Texture,
  maximumAnisotropy = 8,
) {
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = Math.max(1, Math.min(16, maximumAnisotropy));
  const m = createJupiterCloudMaterial(map);
  const old = 'vec3 color = texture2D(uSurfaceMap,vUv).rgb * cloudDiffuse;';
  if (!m.fragmentShader.includes(old))
    throw new Error('Jupiter cloud shader contract changed');
  // Mild luminance-only contrast recovery from two scales of the same
  // registered Cassini map. Taper toward subpixel features and the limb.
  m.fragmentShader = m.fragmentShader.replace(
    old,
    /* glsl */ `
      float viewCos = max(dot(N,normalize(cameraPosition-vWorld)),0.);
      cloudDiffuse = min(1.12,.88*cloudDiffuse+.12*(2.*day/max(day+viewCos,.001)));
      vec3 clouds = texture2D(uSurfaceMap,vUv).rgb;
      vec3 broad = texture2D(uSurfaceMap,vUv,2.).rgb;
      vec3 weights = vec3(.2126,.7152,.0722);
      float y = dot(clouds,weights);
      float detail = clamp(.48*dot(clouds-broad,weights)/(.14+y),-.12,.12);
      float footprint = max(length(dFdx(vLocal)),length(dFdy(vLocal)));
      detail *= 1.-smoothstep(.018,.08,footprint);
      float contrast = .84+.16*smoothstep(.2,.65,y)+detail;
      float limb = .84+.16*smoothstep(0.,.83,viewCos);
      vec3 color = clouds * (contrast * limb * cloudDiffuse);
    `,
  );
  m.name = 'Helios Cassini Jupiter filtered cloud scattering';
  return m;
}
