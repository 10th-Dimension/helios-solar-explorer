import * as THREE from 'three';
import {
  PROMINENCE_STYLE,
  prominenceLifecycleGLSL,
  prominenceDissolveGLSL,
} from './prominenceLifecycle.ts';

// Observation-informed, exposure-compressed solar illustration, not a live map.
// The red false-color surface and enhanced narrowband-inspired limb activity
// are an illustrative composite, not a natural-color or live solar observation.
// Loop lifecycle is shared only with the existing eligible nearby stellar classes.
const vertex = `
uniform float uTime;
uniform float uLoop;
uniform float uPhase;
uniform float uTimeOffset;
uniform float uRegion;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vLocal = position;
  vUv = uv;
  float phase = fract((uTime + uTimeOffset + uRegion * 3.37) / 19.0);
  float rise = smoothstep(.22,.63,phase);
  float release = smoothstep(.59,.82,phase);
  float arch = pow(max(0.,sin(uv.x*3.141593)),.8);
  float lift = arch*(rise*.16+.014*sin(uTime*2.8+uv.x*15.+uPhase)) + release*.06;
  vec3 displaced = position + normalize(position)*length(position)*lift*uLoop;
  vec4 w = modelMatrix * vec4(displaced, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// The surface's original vertex shader remains untouched. Only loop meshes use
// this synchronized, wrap-safe lifecycle; no persistent per-frame geometry state.
const loopVertex = /* glsl */ `
uniform float uTime,uTimeOffset,uRegion,uPhase,uLoop,uStrand;
uniform float uLoopLift,uLoopWobble,uLoopDispersal;
uniform vec3 uLoopAcross;
varying vec3 vLocal,vNormal,vWorld;
varying vec2 vUv;
varying float vLoopLife,vLoopDispersal;
${prominenceLifecycleGLSL}
void main(){
 vLocal=position;vUv=uv;
 vec4 state=prominenceLifecycle(uTime,uTimeOffset,uRegion,uStrand);
 vLoopLife=state.x;vLoopDispersal=state.w;
 float arch=pow(max(0.,sin(uv.x*3.141593)),.8);
 // Quiescent cycles relax slightly while fading; only selected cycles disperse.
 float quietRelax=1.-.18*(state.z-state.w);
 float lift=arch*(state.y*quietRelax*uLoopLift+uLoopWobble*sin(uTime*2.8+uv.x*15.+uPhase));
 lift+=state.w*uLoopDispersal*(.18+.82*arch);
 vec3 displaced=position+normalize(position)*length(position)*lift*uLoop;
 displaced+=uLoopAcross*length(position)*(uStrand-1.)*.012*state.w*arch*uLoop;
 vec4 w=modelMatrix*vec4(displaced,1.);
 vWorld=w.xyz;vNormal=normalize(mat3(modelMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*w;
}`;
const noise = `
float hash(vec3 p) {
  p = fract(p * .1031); p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
    mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
    mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p) {
  return noise3(p)*.55+noise3(p*2.03+13.)*.28+noise3(p*4.1-7.)*.17;
}
`;
function material(name: string, fragment: string, transparent = false) {
  const m = new THREE.ShaderMaterial({
    name,
    vertexShader: vertex,
    fragmentShader:
      `uniform float uTime;
uniform float uUvView;
uniform float uOpacity;
uniform vec3 uTint;
uniform float uFalseColor;
uniform float uTimeOffset;
uniform float uActivityStrength;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec2 vUv;
` +
      noise +
      fragment,
    uniforms: {
      uTime: { value: 0 },
      uUvView: { value: 1 },
      uLoop: { value: 0 },
      uRegion: { value: 0 },
      uPhase: { value: 0 },
      uOpacity: { value: 1 },
      uTint: { value: new THREE.Color(1, 0.55, 0.14) },
      uFalseColor: { value: 1 },
      uActivityStrength: { value: 1 },
      uTimeOffset: { value: 0 },
      uSunPosition: { value: new THREE.Vector3() },
      uActivity: { value: 0 },
      uQuality: { value: 1 },
    },
    transparent,
    depthWrite: !transparent,
    blending: transparent ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return m;
}

export function createHomeSurface() {
  return material(
    'Helios Sun animated false-color activity composite',
    `
uniform float uActivity;
uniform float uQuality;
void main() {
  vec3 n=normalize(vLocal);
  float mu=clamp(dot(normalize(vNormal),normalize(cameraPosition-vWorld)),0.,1.);
  // Accelerated chromospheric-style evolution, not real-time solar weather.
  // Smooth advected fields avoid fixed cellular outlines or a spot-pattern skin.
  float t=(uTime+uTimeOffset)*.34;
  vec3 warp=vec3(
    fbm(n*7.+vec3(t*.72,0.,-t*.18)),
    fbm(n*7.+21.+vec3(-t*.12,-t*.61,0.)),
    fbm(n*7.-17.+vec3(0.,t*.17,t*.79)))-.5;
  // Fine convection-like texture moves as well as deforming with the broad flow.
  // The motion remains present at reduced quality through the larger folds.
  vec3 p=n*110.+warp*5.+vec3(t*.63,-t*.91,t*.47);
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float detail=(1.-smoothstep(.55,1.8,footprint))*clamp(uQuality,0.,1.);
  float granules=mix(.5,noise3(p),detail);
  vec3 fieldDomain=n*36.+warp*5.+vec3(-t*.23,t*.31,t*.13);
  float fieldFootprint=max(length(dFdx(fieldDomain)),length(dFdy(fieldDomain)));
  float resolved=1.-smoothstep(.45,1.4,fieldFootprint);
  float field=fbm(fieldDomain);
  // Broad, irregular luminous folds, not enclosed Voronoi cell boundaries.
  float network=pow(clamp(1.-abs(2.*field-1.),0.,1.),3.);
  // Filter the nonlinear emission, not its input toward a bright ridge maximum.
  network=mix(.64,network,resolved);
  float filaments=smoothstep(.52,.72,fbm(n*15.+warp*3.+vec3(t*.09,0.,-t*.11)));
  float activeRegion=smoothstep(.57,.76,fbm(n*5.+vec3(.1,t*.08,.4)));
  float strands=pow(clamp(1.-abs(2.*fbm(n*34.+warp*6.+vec3(0.,-t*.2,t*.16))-1.),0.,1.),6.);
  strands=mix(.47,strands,resolved);
  float emission=.07+.46*network+.15*granules+activeRegion*(.11+.28*strands);
  emission*=1.-filaments*.44;
  emission=clamp(emission,0.,1.);
  vec3 color=mix(vec3(.13,.002,.001),vec3(2.1,.16,.009),emission);
  color+=vec3(.72,.21,.016)*activeRegion*strands*(.8+.2*clamp(uActivity,0.,1.));
  color*=.60+.40*mu;
  gl_FragColor=vec4(color,uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  );
}
const solarProminenceFragment = /* glsl */ `
uniform float uGlow;
uniform float uPhase;
uniform float uRegion;
uniform float uActivity;
uniform vec3 uSunPosition;
${prominenceDissolveGLSL}
void main() {
  float thread=pow(.5+.5*cos(vUv.y*6.283),2.);
  float flow=.48+.52*pow(.5+.5*sin(vUv.x*27.-uTime*2.1-uPhase),3.);
  float life=vLoopLife*prominenceDissolve(vUv,uPhase);
  life*=.48+.52*pow(.5+.5*sin(uRegion*2.3+uTime*.08),2.);
  vec3 radial=normalize(vWorld-uSunPosition);
  vec3 view=normalize(cameraPosition-vWorld);
  float limb=.08+.92*pow(1.-abs(dot(radial,view)),1.5);
  // Red/pink narrowband-inspired emission, visibility enhanced in this composite.
  // This is not an inferred magnetic field, live eruption, or calibrated H-alpha map.
  vec3 color=mix(vec3(1.8,.12,.10),vec3(3.1,.36,.23),flow);
  float alpha=life*thread*(.58+.42*flow)*limb;
  alpha*=uActivityStrength*uUvView*uOpacity*(.9+.1*clamp(uActivity,0.,1.));
  gl_FragColor=vec4(color,alpha*mix(1.,.15,uGlow));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createHomeLoops(radius: number, solarComposite = false) {
  const group = new THREE.Group();
  group.name = solarComposite
    ? 'Sun enhanced composite prominence arcades'
    : 'Home ultraviolet magnetic arcades';
  const mats: THREE.ShaderMaterial[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const regions = [
    new THREE.Vector3(0.45, 0.28, 0.85),
    new THREE.Vector3(-0.82, -0.22, 0.52),
    new THREE.Vector3(0.85, 0.2, -0.48),
    new THREE.Vector3(-0.35, 0.25, -0.9),
    new THREE.Vector3(0.1, solarComposite ? -0.24 : -0.9, 0.35),
    new THREE.Vector3(0.05, solarComposite ? 0.2 : 0.75, 0.65),
  ];
  regions.forEach((axis, region) => {
    axis.normalize();
    const tangent = new THREE.Vector3()
      .crossVectors(axis, new THREE.Vector3(0, 1, 0))
      .normalize();
    const across = new THREE.Vector3().crossVectors(axis, tangent).normalize();
    for (let strand = 0; strand < 3; strand++) {
      const width = solarComposite
        ? 0.085 + strand * 0.015
        : 0.1 + strand * 0.018;
      const height =
        (solarComposite ? 0.08 + strand * 0.018 : 0.12 + strand * 0.022) *
        (1 + 0.08 * Math.sin(strand * 2.4 + region));
      const points: THREE.Vector3[] = [];
      for (let j = 0; j <= 56; j++) {
        const t = j / 56;
        const direction = axis
          .clone()
          .addScaledVector(tangent, Math.cos(t * Math.PI) * width)
          .addScaledVector(
            across,
            ((strand - 2.5) * 0.012 + 0.018 * Math.sin(t * 6.28 + strand)) *
              Math.sin(t * Math.PI),
          )
          .normalize();
        points.push(
          direction.multiplyScalar(
            radius *
              (1 +
                height *
                  Math.pow(Math.sin(t * Math.PI), 0.85) *
                  (1 + 0.06 * Math.sin(t * 9 + region))),
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const geometry = new THREE.TubeGeometry(
        curve,
        64,
        radius * (solarComposite ? 0.0028 : 0.0032),
        6,
        false,
      );
      geometries.push(geometry);
      const m = material(
        'Helios ultraviolet plasma strand',
        `
uniform float uGlow;
uniform float uPhase;
uniform float uRegion;
${prominenceDissolveGLSL}
void main() {
  float thread=pow(.5+.5*cos(vUv.y*6.283),2.);
  float flow=.42+.58*pow(.5+.5*sin(vUv.x*31.-uTime*4.5-uPhase),3.);
  float pulse=.72+.28*sin(uTime*1.2+vUv.x*5.);
  vec3 color=mix(vec3(2.2,.15,.004),vec3(3.2,.6,.025),flow);
  color=mix(color,vec3(1.8,.07,.001),uGlow);
  float life=vLoopLife*prominenceDissolve(vUv,uPhase);
  // Existing asynchronous arcade strengths, with a fully dark reset interval.
  life*=.28+.72*pow(.5+.5*sin(uRegion*2.3+uTime*.08),2.);
  color=mix(uTint*(1.4+flow*.8),color,uFalseColor);
  gl_FragColor=vec4(color,life*thread*(.5+.5*flow)*pulse*uActivityStrength*uUvView*uOpacity*mix(1.,.16,uGlow));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
        true,
      );
      m.uniforms.uTime.value = region + strand;
      m.uniforms.uGlow = { value: 0 };
      m.uniforms.uLoop.value = 1;
      m.uniforms.uPhase.value = region * 1.93 + strand * 0.065;
      m.uniforms.uRegion = { value: region };
      const style = solarComposite
        ? PROMINENCE_STYLE.solar
        : PROMINENCE_STYLE.stellar;
      m.vertexShader = loopVertex;
      m.uniforms.uStrand = { value: strand };
      m.uniforms.uLoopLift = { value: style.lift };
      m.uniforms.uLoopWobble = { value: style.wobble };
      m.uniforms.uLoopDispersal = { value: style.dispersal };
      m.uniforms.uLoopAcross = { value: across.clone() };
      if (solarComposite) {
        m.name = 'Helios Sun enhanced prominence strand';
        // Sun-only color/visibility treatment; the lifecycle is shared with stars.
        m.fragmentShader = m.fragmentShader.replace(
          m.fragmentShader.slice(
            m.fragmentShader.indexOf('uniform float uGlow;'),
          ),
          solarProminenceFragment,
        );
      }
      geometry.computeBoundingSphere();
      geometry.boundingSphere!.radius += radius * 0.95;
      mats.push(m);
      group.add(new THREE.Mesh(geometry, m));
      const glowGeometry = new THREE.TubeGeometry(
        curve,
        64,
        radius * (solarComposite ? 0.0085 : 0.01),
        6,
        false,
      );
      glowGeometry.computeBoundingSphere();
      glowGeometry.boundingSphere!.radius += radius * 0.95;
      const glowMaterial = m.clone();
      glowMaterial.uniforms.uGlow.value = 1;
      geometries.push(glowGeometry);
      mats.push(glowMaterial);
      group.add(new THREE.Mesh(glowGeometry, glowMaterial));
    }
  });
  return { group, materials: mats, geometries };
}

/** Same single 1.24R shell as before; no bloom, textures, or extra render pass.
 * White eclipse-like streamers and a red inner rim are exposure-compressed
 * with the photosphere for teaching, not a natural simultaneous observation. */
export function createHomeCorona(radius: number) {
  if (!Number.isFinite(radius) || radius <= 0)
    throw new RangeError('The solar corona requires a positive finite radius.');
  return new THREE.ShaderMaterial({
    name: 'Helios Sun enhanced composite low corona',
    vertexShader: /* glsl */ `
      uniform float uRadius;
      varying vec3 vLocal;
      varying vec3 vLocalCamera;
      void main() {
        vLocal=position/uRadius;
        vec3 delta=cameraPosition-modelMatrix[3].xyz;
        float scaleSquared=dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
        vLocalCamera=vec3(dot(delta,modelMatrix[0].xyz),dot(delta,modelMatrix[1].xyz),dot(delta,modelMatrix[2].xyz))/(scaleSquared*uRadius);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uActivity;
      uniform float uQuality;
      uniform float uShellScale;
      uniform vec3 uEventDirection;
      varying vec3 vLocal;
      varying vec3 vLocalCamera;
      ${noise}
      void main() {
        vec3 ray=normalize(vLocal-vLocalCamera);
        // Closest point on the FORWARD ray, never the infinite line behind the eye.
        float closestT=max(-dot(vLocalCamera,ray),0.);
        vec3 closest=vLocalCamera+ray*closestT;
        float projected=length(closest);
        float height=max(projected-1.,0.);
        float pixel=max(fwidth(projected),.001);
        float inner=smoothstep(1.-pixel,1.+pixel,projected);
        float outer=1.-smoothstep(uShellScale-.085,uShellScale-.005,projected);
        vec3 direction=closest/max(projected,.001);
        float t=uTime*.008;
        float broad=noise3(direction*6.+vec3(t,0.,-t));
        float streamers=pow(smoothstep(.22,.83,noise3(direction*24.+broad*2.)),2.);
        float fineWeight=(1.-smoothstep(.6,1.6,max(length(dFdx(direction)),length(dFdy(direction)))*85.))*clamp(uQuality,0.,1.);
        float fine=.5;
        if(fineWeight>.001)fine=noise3(direction*85.+vec3(height*8.,t*.3,0.));
        float structure=.83+.34*(fine-.5)*fineWeight;
        float eventRegion=smoothstep(.91,.995,dot(direction,normalize(uEventDirection)));
        float corona=exp(-height*10.)*(.11+.22*streamers)*structure;
        corona*=1.+clamp(uActivity,0.,1.)*eventRegion*.35;
        float chromosphere=exp(-height*95.)*.15;
        float strength=corona+chromosphere;
        vec3 color=(vec3(.90,.95,1.)*corona+vec3(1.1,.10,.07)*chromosphere)/max(strength,.0001);
        gl_FragColor=vec4(color,inner*outer*strength*uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uRadius: { value: radius },
      uShellScale: { value: 1.24 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uActivity: { value: 0 },
      uQuality: { value: 1 },
      uSunPosition: { value: new THREE.Vector3() },
      uEventDirection: {
        value: new THREE.Vector3(0.28, 0.51, 0.81).normalize(),
      },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
}
