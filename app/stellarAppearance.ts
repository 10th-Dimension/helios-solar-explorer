import * as THREE from 'three';
import type { StellarObjectRecord } from './stellar';
import { createHomeLoops } from './solarObservatory.ts';
import {
  stellarRadiativeProfile,
  STELLAR_RADIATIVE_GLSL,
} from './stellarRadiativeDetail.ts';

/** Catalog color families with illustrative photospheres, not measured maps. */
export function stellarAppearanceProfile(
  object: Pick<
    StellarObjectRecord,
    'id' | 'objectClass' | 'spectralType' | 'visual'
  >,
) {
  const raw = object.spectralType.trim().toUpperCase();
  const spectral =
    object.objectClass === 'STAR'
      ? raw.replace(/^(?:USD|ESD|SD|D)(?=[OBAFGKM])/, '')
      : raw;
  const brown = object.objectClass === 'BROWN_DWARF';
  const remnant = object.objectClass === 'WHITE_DWARF';
  const known = /^[OBAFGKM]/.test(spectral) && object.objectClass === 'STAR';
  const hot = known && /^[OBA]/.test(spectral);
  let seed = 2166136261;
  for (const c of object.id)
    seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const colors: Record<string, string> = {
    O: '#a9c6ff',
    B: '#b1cdff',
    A: '#bdd5ff',
    F: '#fff8ef',
    G: '#fff0da',
    K: '#ffdaad',
    M: '#ffb67b',
  };
  // Brown dwarfs are an enhanced-infrared weather interpretation. L/T/Y select
  // restrained display palettes, not measured RGB colors or visible luminosity.
  const brownBand = spectral.startsWith('Y')
    ? 2
    : spectral.startsWith('T')
      ? 1
      : 0;
  const tint = brown
    ? ['#d49a78', '#b87e68', '#918079'][brownBand]
    : remnant
      ? object.visual.color
      : (colors[spectral[0]] ?? '#f1eee8');
  const phase = (seed % 65521) / 371;
  const variation = ((seed >>> 16) & 65535) / 65535;
  const lateBrown = brown && brownBand > 0;
  return {
    kind: brown
      ? 'SUBSTELLAR_WEATHER'
      : remnant
        ? 'COMPACT_PHOTOSPHERE'
        : !known
          ? 'UNKNOWN_PHOTOSPHERE'
          : hot
            ? 'HOT_PHOTOSPHERE'
            : 'CONVECTIVE_PHOTOSPHERE',
    tint: new THREE.Color(tint),
    radianceTint: new THREE.Color(
      brown ? ['#ffc391', '#ffa16a', '#d6ad91'][brownBand] : tint,
    ),
    activity:
      brown || remnant || hot || !known
        ? 0
        : spectral.startsWith('M')
          ? 0.66
          : 0.4,
    contrast: remnant ? 0.28 : !known ? 0.45 : hot ? 0.56 : 0.85,
    phase,
    variation,
    brown,
    brownBand,
    remnant,
    known,
    hot,
    radiative: stellarRadiativeProfile({
      brown,
      brownBand,
      remnant,
      known,
      hot,
      spectralFamily: spectral[0],
    }),
    granuleScale: hot ? 154 : 108 + variation * 38,
    glowStrength: brown
      ? lateBrown
        ? brownBand === 2
          ? 0.18
          : 0.23
        : 0.25
      : remnant
        ? 0.2
        : hot
          ? 0.28
          : 0.3,
    haloExtent: brown ? 1.95 : remnant ? 1.85 : hot || !known ? 2.1 : 2.35,
    glowScale: brown ? 3.1 : remnant ? 6.0 : 9.2,
    glowOpacity: brown ? 0.08 : remnant ? 0.34 : 0.5,
  };
}

const noise = /* glsl */ `
float hash(vec3 p) { p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float noise3(vec3 p) {
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p) { return noise3(p)*.57+noise3(p*2.03+11.7)*.28+noise3(p*4.11-4.2)*.15; }
float filteredNoise(vec3 p) {
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  return mix(noise3(p),.5,smoothstep(.65,1.8,footprint));
}
vec3 rotateY(vec3 p,float a) { return vec3(p.x*cos(a)-p.z*sin(a),p.y,p.x*sin(a)+p.z*cos(a)); }
`;
const vertexShader = /* glsl */ `
  varying vec3 vLocal; varying vec3 vNormal; varying vec3 vWorld;
  void main() { vLocal=position; vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz;
    vNormal=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }
`;

export function createStellarSurface(object: StellarObjectRecord) {
  const p = stellarAppearanceProfile(object);
  const material = new THREE.ShaderMaterial({
    name: `Helios evolving ${p.kind.toLowerCase()}`,
    vertexShader,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform float uQuality;
      uniform vec3 uTint; uniform float uContrast; uniform float uPhase;
      uniform float uBrown; uniform float uRemnant; uniform float uGranuleScale;
      uniform float uVariation; uniform float uBrownBand; uniform float uHot;
      uniform float uConvectiveSurface;
      varying vec3 vLocal; varying vec3 vNormal; varying vec3 vWorld;
      ${noise}
      ${STELLAR_RADIATIVE_GLSL}
      void main() {
        vec3 n=normalize(vLocal);
        float t=uTime*.17*uEvolutionRate+uPhase;
        float mu=clamp(dot(normalize(vNormal),normalize(cameraPosition-vWorld)),0.,1.);
        float detailQuality=stellarQuality(uQuality);
        vec3 color;
        if(uBrown>.5) {
          // Thermal cloud windows, differential flow and small-scale weather.
          // NO solar granules, flares, plasma loops or assumed aurora. Brightness
          // is enhanced for inspection; especially T/Y are not naked-eye views.
          vec3 flow=rotateY(n,uPhase*.11+uTime*.018+.12*sin(n.y*5.+uTime*.06));
          float latitude=asin(clamp(flow.y,-1.,1.));
          vec3 drift=vec3(uTime*.012,0.,-uTime*.008);
          float broad=stellarFbm(flow*4.+uPhase+drift);
          float shear=latitude*(10.+uVariation*6.)+(broad-.5)*7.;
          vec3 eddies=vec3(stellarFbm(flow*6.+drift),stellarFbm(flow*6.+11.-drift),stellarFbm(flow*6.-7.+drift.yzx))-.5;
          vec3 weather=flow*12.+eddies*4.+vec3(0.,latitude*2.,0.);
          float clouds=stellarFbm(weather+vec3(broad*2.1,uTime*.008,0.));
          float foldResolution;
          float folds=stellarNoise(weather*2.9+clouds*2.8+drift,foldResolution);
          float wisps=filteredNoise(weather*7.2+folds*2.4);
          float bandPhase=shear+clouds*5.;
          float bandResolution=1.-smoothstep(.65,2.4,fwidth(bandPhase));
          float bands=.5+.5*sin(bandPhase)*bandResolution;
          float windows=smoothstep(.38,.70,clouds*.62+bands*.18+folds*.20);
          float edge=pow(1.-abs(2.*folds-1.),5.);
          // A thermal window looks into deeper, hotter layers. The longer slant
          // path at the limb obscures it before the higher cloud structure.
          // Optical depths here are illustrative, not L/T/Y measurements.
          float deepWindows=windows*stellarWindow(mu);
          float heat=.21+.08*bands+.22*clouds+.46*deepWindows;
          heat+=detailQuality*((edge-.5)*.025*foldResolution+(wisps-.5)*.10);
          heat*=mix(1.,.66,uBrownBand*.5);
          vec3 warm=mix(uTint,vec3(.95,.39,.12),.18*(1.-uBrownBand*.25));
          color=mix(uTint*.35,warm,deepWindows*.50+.33)*heat;
          color*=stellarLimb(mu);
          // Enhanced-infrared limb emission joins the cloud disk to its copper
          // display halo; no solar plasma or visible-light luminosity is implied.
          color+=warm*pow(1.-mu,2.8)*.14;
        } else {
          vec3 q=rotateY(n,t*.025*(1.-.28*n.y*n.y));
          vec3 warp=vec3(noise3(q*5.+vec3(t*.22,0,0)),noise3(q*5.+17.+vec3(0,t*.18,0)),noise3(q*5.-11.+vec3(0,0,-t*.21)))-.5;
          // Cells ride the rotating, slowly evolving local field rather than
          // sliding rapidly through a second independent translation.
          vec3 cells=q*uGranuleScale+warp*7.;
          float cellResolution;
          float granules=stellarNoise(cells,cellResolution);
          float fine=filteredNoise(cells*2.43+17.);
          float meso=filteredNoise(q*27.+warp*3.1+vec3(0,t*.15,0));
          float macro=stellarFbm(q*7.+warp*.9+vec3(t*.025));
          float lanes=pow(1.-smoothstep(.16,.62,granules),2.);
          float cellLight=smoothstep(.25,.78,granules);
          float activeRegion=smoothstep(.55,.75,macro);
          float magnetic=pow(1.-abs(2.*stellarFbm(q*21.+warp*3.)-1.),7.);
          float magneticFootprint=max(length(dFdx(q*84.)),length(dFdy(q*84.)));
          magnetic=mix(magnetic,.28,smoothstep(.55,1.6,magneticFootprint));
          float darkRegion=1.-smoothstep(.22,.36,stellarFbm(q*8.+uPhase*.19));
          // Brightness lives on the actual surface, not an overlaid white disk.
          // Keep visible cells and broad active complexes under ACES exposure.
          float cellContrast=((cellLight-.48)*.48-lanes*.27)*cellResolution;
          float brightness=.86+uContrast*uDetailContrast*(detailQuality*(cellContrast+(fine-.5)*.13)+(meso-.5)*.32);
          // Unknown spectra must not acquire an assumed magnetic surface family.
          float magneticStrength=uConvectiveSurface;
          // Facular contrast grows toward the limb; no radial ring or surface
          // map is added. Hot/unknown/compact bodies receive neither this term
          // nor dark magnetic complexes, even at the highest graphics setting.
          float facula=stellarFacula(mu)*magneticStrength;
          brightness+=activeRegion*magnetic*.57*uContrast*facula;
          brightness*=1.-darkRegion*uContrast*.55*magneticStrength;
          color=uTint*brightness;
          color+=mix(uTint,vec3(1.),.52)*activeRegion*magnetic*.20*uContrast*facula;
          color*=stellarLimb(mu);
        }
        gl_FragColor=vec4(color,uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uQuality: { value: 1 },
      uSunPosition: { value: new THREE.Vector3() },
      uActivity: { value: 0 },
      uTint: { value: p.tint },
      uContrast: { value: p.contrast },
      uPhase: { value: p.phase },
      uBrown: { value: Number(p.brown) },
      uBrownBand: { value: p.brownBand },
      uRemnant: { value: Number(p.remnant) },
      uHot: { value: Number(p.hot) },
      uConvectiveSurface: { value: Number(p.known && !p.hot) },
      uGranuleScale: { value: p.granuleScale },
      uVariation: { value: p.variation },
      uLimbCoefficients: {
        value: new THREE.Vector3(
          p.radiative.limbLinear,
          p.radiative.limbQuadratic,
          p.radiative.limbChroma,
        ),
      },
      uDetailContrast: { value: p.radiative.detailContrast },
      uFaculaLimbGain: { value: p.radiative.faculaLimbGain },
      uEvolutionRate: { value: p.radiative.evolutionRate },
      uWindowDepth: { value: p.radiative.windowDepth },
    },
  });
  material.userData.catalogHost = true;
  material.userData.appearanceKind = p.kind;
  material.userData.stellarRadiativeDetail = 'class-aware-limb-v1';
  return material;
}

/** Optical display halo, not a claim of a resolved visible-light corona.
 * Same bounded geometry for hosts and companions. Hot/compact/unknown stars get
 * only this soft halo; no invented Sun-like eruption morphology. */
export function createStellarActivity(
  object: StellarObjectRecord,
  radius: number,
) {
  const p = stellarAppearanceProfile(object);
  const effects = p.activity
    ? createHomeLoops(radius)
    : {
        group: new THREE.Group(),
        materials: [] as THREE.ShaderMaterial[],
        geometries: [] as THREE.BufferGeometry[],
      };
  effects.group.name = `Illustrative stellar radiance: ${object.id}`;
  // Seeded orientations stop every star repeating the same arcade arrangement.
  effects.group.rotation.set(
    p.variation * 0.6,
    p.phase,
    (p.variation - 0.5) * 0.5,
  );
  for (const m of effects.materials) {
    m.uniforms.uTint.value.copy(p.tint);
    m.uniforms.uActivityStrength.value = p.activity;
    m.uniforms.uFalseColor.value = 0;
    m.uniforms.uTimeOffset.value = p.phase;
  }
  // A single perspective-correct back shell adds no fullscreen pass or texture.
  // Its closest-ray radius remains correct when the camera approaches the limb,
  // unlike abs(dot(normal,view)) on a larger shell. The opaque disk occludes it.
  const geometry = new THREE.SphereGeometry(radius * p.haloExtent, 64, 40);
  const material = new THREE.ShaderMaterial({
    name: p.brown
      ? 'Helios substellar thermal display halo'
      : 'Helios stellar radiance envelope',
    vertexShader: /* glsl */ `
      uniform float uRadius;
      varying vec3 vLocal; varying vec3 vLocalCamera;
      void main() {
        vLocal=position/uRadius;
        vec3 cameraDelta=cameraPosition-modelMatrix[3].xyz;
        float scaleSquared=dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
        vLocalCamera=vec3(dot(cameraDelta,modelMatrix[0].xyz),dot(cameraDelta,modelMatrix[1].xyz),dot(cameraDelta,modelMatrix[2].xyz))/(scaleSquared*uRadius);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform vec3 uTint;
      uniform float uStrength; uniform float uPhase; uniform float uExtent;
      uniform float uConvective; uniform float uBrown; uniform float uQuality;
      varying vec3 vLocal; varying vec3 vLocalCamera;
      ${noise}
      void main() {
        vec3 ray=normalize(vLocal-vLocalCamera);
        // Use a forward ray: the infinite line invents a reverse-facing limb inside the shell.
        float closestT=max(-dot(vLocalCamera,ray),0.);
        vec3 closest=vLocalCamera+ray*closestT;
        float projected=length(closest);
        float height=max(projected-1.,0.);
        // Minimum-width antialiasing prevents a hard ring on a distant star.
        float pixel=max(fwidth(projected),.002);
        float inner=smoothstep(1.-pixel,1.+pixel,projected);
        float outer=1.-smoothstep(uExtent-.30,uExtent-.03,projected);
        vec3 direction=closest/max(projected,.001);
        float t=uTime*.08+uPhase;
        float broad=noise3(direction*5.+t*.12);
        float fine=filteredNoise(direction*47.+vec3(height*6.,t*.45,-height*3.));
        float rays=pow(smoothstep(.25,.83,noise3(direction*19.+broad*3.+t*.14)),2.);
        float breathing=.93+.07*sin(t*1.3+broad*9.);
        float atmosphere=exp(-height*mix(10.,11.,uBrown));
        float veil=exp(-height*mix(5.1,4.,uBrown))*mix(.32,.55,uBrown);
        // Only catalog F/G/K/M classes receive illustrative magnetic streamers.
        // Hot/compact/unknown spectra get smooth optical scattering, not flares.
        float streamer=exp(-height*(7.5+4.*(1.-rays)))*rays;
        float structure=mix(1.,.65+fine*.45,uConvective*uQuality);
        float envelope=(atmosphere*1.15+veil)*structure;
        envelope+=uConvective*(streamer*.48+exp(-height*32.)*fine*.50);
        envelope*=inner*outer*breathing;
        vec3 radiance=mix(uTint,vec3(1.),.16*(1.-uBrown));
        gl_FragColor=vec4(radiance,envelope*uStrength*uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uSunPosition: { value: new THREE.Vector3() },
      uActivity: { value: 0 },
      uQuality: { value: 1 },
      uTint: { value: p.radianceTint.clone() },
      uStrength: { value: p.glowStrength },
      uPhase: { value: p.phase },
      uRadius: { value: radius },
      uExtent: { value: p.haloExtent },
      uConvective: { value: p.activity > 0 ? 1 : 0 },
      uBrown: { value: Number(p.brown) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
  effects.geometries.push(geometry);
  effects.materials.push(material);
  effects.group.add(new THREE.Mesh(geometry, material));
  return effects;
}
