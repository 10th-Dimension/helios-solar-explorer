import {
  diskPortrait,
  portraitAspect,
  portraitPhase,
  portraitGLSL,
  portraitInnerRing,
} from './galaxyPortrait.ts';
import {
  morphologyPlate,
  comparisonPortraitGLSL,
  comparisonDensityGLSL,
} from './galaxyPortraitRefinement.ts';
import * as THREE from 'three';
import { galaxyBarProfile, galaxyBarMaskGLSL } from './galaxyBarProfile.ts';
import { galaxyArmFieldGLSL } from './galaxyArmField.ts';
import { galaxyMorphologyDetailGLSL } from './galaxyMorphologyDetail.ts';
import { volumeTransferGLSL } from './volumeTransfer.ts';
import { sculptorSpiralGLSL, starburstMode } from './starburstPortrait.ts';
import type { GalaxyRecord } from './galaxies';
import { galaxyShaderKind } from './galaxyMorphology';
export function galaxyNoise() {
  const n = 48,
    data = new Uint8Array(n * n * n);
  let seed = 7321;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const texture = new THREE.Data3DTexture(data, n, n, n);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
/** Emission/absorption through a bounded 3D density field. Morphology is informed by references;
 * the field, dust depth, arm phases, colors and populations are original reconstructions. */
export function galaxyVolume(
  g: GalaxyRecord,
  compact: boolean,
  noiseField: THREE.Data3DTexture,
) {
  const kind = galaxyShaderKind(g);
  const barProfile = galaxyBarProfile(g.id);
  const d = diskPortrait(g.id),
    aspect = portraitAspect(g.id);
  const phase = d
    ? portraitPhase(d, g.model.phase ?? 0)
    : (barProfile?.phase ?? g.model.phase ?? 0);
  const material = new THREE.ShaderMaterial({
    defines: morphologyPlate(g.id)
      ? { GALAXY_COMPARISON_PORTRAIT: morphologyPlate(g.id) }
      : {},
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      eye: { value: new THREE.Vector3() },
      noiseField: { value: noiseField },
      kind: { value: kind },
      armCount: { value: Math.max(1, g.model.arms) },
      bulgeStrength: { value: g.model.bulge },
      patternPhase: { value: phase },
      portrait: {
        value: new THREE.Vector4(
          d?.winding ?? 3.1,
          d?.coherence ?? 1,
          d?.uneven ?? 0,
          d?.barWidth ?? 1,
        ),
      },
      inverseAspect: {
        value: new THREE.Vector3(
          ...((aspect ?? [1, 1, 1]).map((n) => 1 / n) as [
            number,
            number,
            number,
          ]),
        ),
      },
      barLength: {
        value: d?.barStart ? d.barStart * 4.8 : (barProfile?.length ?? 1),
      },
      barStrength: {
        value: d ? d.barStart * 3.3 : (barProfile?.strength ?? 1),
      },
      armStart: { value: d?.barStart ?? barProfile?.armStart ?? 0 },
      innerRing: { value: portraitInnerRing(g.id) },
      ringRadius: { value: g.model.ring ?? 0 },
      patternOffset: {
        value: new THREE.Vector3(
          (g.model.seed % 251) / 7,
          ((g.model.seed >>> 8) % 251) / 7,
          ((g.model.seed >>> 16) % 251) / 7,
        ),
      },
      companionCenter: {
        value:
          g.id === 'm51' && d
            ? new THREE.Vector2(
                Math.cos(Math.log(0.82 + 0.055) * d.winding + phase) * 0.82,
                Math.sin(Math.log(0.82 + 0.055) * d.winding + phase) * 0.82,
              )
            : new THREE.Vector2(0, 0),
      },
      dwarfWing: { value: g.id === 'smc' ? 1 : 0 },
      oldDisk: { value: g.id === 'ngc-1277' ? 1 : 0 },
      starburstMode: { value: starburstMode(g.id) },
      samples: { value: compact ? 28 : 44 },
      fade: { value: 1 },
    },
    vertexShader: `varying vec3 point;void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp float;varying vec3 point;uniform vec3 eye;uniform float kind,samples,fade,armCount,bulgeStrength,patternPhase,ringRadius,innerRing,dwarfWing,oldDisk,starburstMode,barLength,barStrength,armStart;uniform vec3 patternOffset,inverseAspect;uniform vec2 companionCenter;
 uniform highp sampler3D noiseField;
 float noise(vec3 p){return texture(noiseField,(kind>5.5?p+patternOffset:p)/48.).r;}
 ${galaxyArmFieldGLSL}
 ${portraitGLSL}
 ${comparisonPortraitGLSL}
${galaxyBarMaskGLSL}
${galaxyMorphologyDetailGLSL}
${sculptorSpiralGLSL}
${volumeTransferGLSL}
vec4 density(vec3 p){vec3 unscaled=p;p*=inverseAspect;float r=length(p.xz),a=atan(p.z,p.x),y=abs(p.y);float n=noise(vec3(p.x,0.,p.z)*18.)*.38+noise(vec3(p.x,0.,p.z)*67.)*.3+noise(vec3(p.x,0.,p.z)*211.)*.2+noise(vec3(p.x,0.,p.z)*557.)*.12;
 float filaments=pow(clamp(noise(vec3(p.x,0.,p.z)*75.)*.65+noise(vec3(p.x,0.,p.z)*223.)*.35,0.,1.),2.);
 if(kind>2.5)n=noise(p*24.)*.6+noise(p*59.)*.3+noise(p*141.)*.1;
 float edge=1.-smoothstep(.72,1.,r);float bulge=exp(-length(p*vec3(1.,1.65,1.))*15.);float disk=exp(-r*3.5)*exp(-y*55.)*edge;
 float arms=pow(.5+.5*cos(a*4.-log(r+.055)*11.),7.);float dustArms=pow(.5+.5*cos(a*4.-log(r+.055)*11.+.5),12.);
 float bar=exp(-length(p*vec3(9./barLength,24.,26.)));float knots=pow(max(0.,n-.37)*2.,2.);float dust=0.;vec3 emission,windLight=vec3(0.);
 if(kind>5.5){
  // Shared, explicitly selected morphology families. All positions/depth are modeled.
  bulge*=max(.08,bulgeStrength*4.);
  if(kind<7.5){
  float wave=portraitWave(a,r,armCount,patternPhase);
  float irregularity=noise(p*7.)-.5;
  float side=portraitArmWeight(a,r);
  float spiral=pow(.5+.5*cos(wave+irregularity*mix(6.,.45,portrait.y)),mix(3.,9.,portrait.y))*side;
  float lane=pow(.5+.5*cos(wave+.5+irregularity*(1.-portrait.y)*3.),12.)*side;
  float armMask=galaxyBarArmMask(r,armStart);spiral*=armMask;lane*=armMask;
  disk*=.20+spiral*(.5+1.65*portrait.y)+knots*(.3+2.1*(1.-portrait.y));dust=lane*exp(-y*95.)*edge*pow(n,2.)*2.;if(kind>6.5){bar=exp(-length(p*vec3(9./barLength,23.,18./max(.25,portrait.w))));disk+=bar*.8*barStrength;bulge+=bar*.8*barStrength;}
#ifndef GALAXY_COMPARISON_PORTRAIT
  if(innerRing>0.){float nr=exp(-pow((r-innerRing)*54.,2.));disk+=nr*exp(-y*65.)*.9;}
  if(dot(companionCenter,companionCenter)>.1){vec2 c=p.xz-companionCenter;bulge+=.9*exp(-length(vec3(c.x,p.y*1.4,c.y))*24.);}
  if(ringRadius>0.){float rr=exp(-pow((r-ringRadius)*25.,2.));disk+=rr*exp(-y*60.)*.45;dust+=rr*exp(-y*95.)*n*.5;}
#else
${comparisonDensityGLSL}
#endif
  }
  else if(kind<8.5){float l=exp(-length((p-vec3(-.18,0,.05))*vec3(4.,12.,12.)));float c=exp(-length(p-vec3(.32,0,-.24))*9.)+exp(-length(p-vec3(.12,.02,.35))*14.);float wing=exp(-length((p-vec3(.42,0.,.24))*vec3(4.,16.,9.)))*dwarfWing;disk=(l*.55+c*.25+wing*.65)*(.2+pow(n,1.5)*2.);bulge=l*.08;dust=disk*knots*.4;}
  else if(kind<9.5){float e=length(p*vec3(1.,1.25,.85));disk=0.;bulge=.65*exp(-e*7.5)+1.7*exp(-e*35.);dust=0.;}
  else if(kind<10.5){disk=exp(-y*80.)*edge*exp(-r*3.4)*.4;bulge=exp(-length(p*vec3(1.,1.45,1.))*8.)*1.35;dust=disk*.05;}
  else if(kind<11.5){float ring=exp(-pow((r-.66)*19.,2.));float spokes=pow(.5+.5*cos(a*12.+r*5.),6.);disk=exp(-y*65.)*edge*(ring*(.8+knots*3.)+.65*exp(-pow((r-.2)*35.,2.))+spokes*exp(-r*4.)*.2);bulge*=.3;dust=ring*exp(-y*100.)*n*.7;}
  else if(kind<12.5){vec3 q=p-vec3(.28,0,.12),w=p+vec3(.28,0,.12);float b=exp(-length(q*vec3(1.,2.,1.))*9.)+exp(-length(w*vec3(1.,2.,1.))*9.);float tails=tidalTailDensity(p);disk=b*.6+tails*.50*(.60+knots*.70);bulge=b*.25;dust=disk*knots*.65;}
  else if(kind<13.5){
   if(starburstMode>1.5){
    // NGC 253: broad, irregular spiral bands cut by interleaved dust.
    float wave=sculptorWave(a,r,patternPhase)+(n-.5)*1.8;
    float arm=pow(.5+.5*cos(wave),3.)*(.76+.24*cos(a-.6));
    float lane=pow(.5+.5*cos(wave+.67),7.);
    disk=exp(-r*3.12)*exp(-y*39.)*edge*(.48+arm*1.2+knots*1.35);
    bulge*=.8;
    dust=(.18+lane*(.48+1.65*filaments))*exp(-y*78.-r*1.35)*edge;
    // Localized asymmetric gas, not the extended M82 wind or a star field.
    float h=abs(unscaled.y),rr=length(unscaled.xz-unscaled.y*vec2(.15,.05));
    float delta=(rr-.035-.45*h)*18.;float wind=exp(-delta*delta);
    wind*=smoothstep(.022,.08,h)*(1.-smoothstep(.11,.31,h));
    wind*=unscaled.y>0.?1.:.36;
    windLight=vec3(1.,.34,.20)*wind*.17*(.43+n);
   }else{
    disk=exp(-r*4.5)*exp(-y*70.)*edge*(.4+knots*2.);
    bulge*=.5;
    if(starburstMode>.5){
     // M82: a narrow, mottled split disk and tall warm gas filaments.
     float fiber=noise(unscaled*vec3(136.,18.,136.));
     float split=abs(p.y+.009*sin(p.x*19.+p.z*11.));
     dust=exp(-split*125.-r*2.2)*edge*(.24+1.8*filaments);
     windLight=vec3(1.,.24,.11)*starburstWindDensity(unscaled)*(.19+1.6*fiber*fiber);
    }else{
     disk+=starburstWindDensity(unscaled)*.156;
     dust=exp(-y*110.)*edge*(.2+knots)*exp(-r*2.5);
    }
   }
  }
  else {float e=length(p*vec3(1.,1.25,.85));disk=0.;bulge=.65*exp(-e*7.5)+1.7*exp(-e*35.);dust=exp(-abs(p.y+.19*p.z)*49.)*exp(-abs(p.z+.19*sin(3.*p.x))*7.)*edge*(1.+n*2.)*3.8;}
 }
 else if(kind<.5){arms=pow(.5+.5*cos(a*4.-log(r+.055)*11.+2.4+noise(p*6.)*1.1),7.);dustArms=pow(.5+.5*cos(a*4.-log(r+.055)*11.+2.9+noise(p*6.)*1.1),12.);float localArm=exp(-pow((r-.517-.12*a)*32.,2.)-pow(a*2.8,2.));bulge*=.55;disk*=.3+arms*1.6+localArm*.8;bulge+=bar*1.5;dust=(dustArms+localArm*.3)*exp(-y*95.)*edge*pow(n,2.)*2.8;}
 else if(kind<1.5){float ring=exp(-pow((r-.42)*17.,2.));arms=pow(.5+.5*cos(a*2.-log(r+.06)*8.),7.);disk=exp(-y*65.)*edge*exp(-r*2.5)*(.65+arms*.5+ring*.7);bulge*=1.75;dust=exp(-y*115.)*edge*(ring*1.6+exp(-pow((r-.7)*24.,2.))*.8+arms*.55)*(.15+pow(n,2.)*3.);}
 else if(kind<2.5){arms=pow(.5+.5*cos(a*3.-log(r+.07)*9.+noise(p*8.)*3.),5.);disk=exp(-y*45.)*edge*exp(-r*2.7)*(.22+arms*.8+knots*1.2);bulge*=.13;dust=arms*exp(-y*90.)*edge*n*.55;}
 else if(kind<3.5){float barL=exp(-length((p-vec3(-.12,0,.04))*vec3(4.,12.,16.)));float clumps=exp(-length(p-vec3(.4,0,-.2))*10.)+exp(-length(p-vec3(.12,.02,.37))*15.);disk=.55*(barL+clumps*.45)*(.15+pow(n,1.5)*2.5);bulge=barL*.12;dust=disk*knots*.6;}
 else if(kind<4.5){float ell=length(p*vec3(1.,1.25,.85));disk=0.;bulge=.65*exp(-ell*7.5)+1.7*exp(-ell*35.);dust=0.;}
 else {float belt=exp(-pow((r-.6)*8.,2.));disk=exp(-y*95.)*edge*(exp(-r*4.)*.45+belt*.1);bulge=exp(-length(p*vec3(1.,1.4,1.))*8.)*1.4;dust=belt*exp(-y*95.)*(1.5+n)*2.;}
 vec3 warm=vec3(1.,.63,.31),young=vec3(.26,.49,1.);emission=warm*bulge*3.3+mix(warm,young,clamp(r*1.7,0.,.85)*(1.-.85*oldDisk))*disk*pow(.12+n,2.6)*6.;
 if(starburstMode>1.5)emission*=vec3(1.13,.99,.73);
 emission+=windLight;
 if(kind>1.5&&kind<3.5)emission+=vec3(.7,.25,.35)*disk*pow(knots,3.)*.7;
 emission*=1.-smoothstep(.7,1.04,length(p*vec3(1.,1.25,1.)));return vec4(emission,dust*(18.+filaments*28.)+disk*.18);}
 void main(){vec3 rd=normalize(point-eye),inv=1./rd;vec3 bound=vec3(1.05,kind>3.5?1.05:.65,1.05);vec3 lo=(-bound-eye)*inv,hi=(bound-eye)*inv;vec3 mn=min(lo,hi),mx=max(lo,hi);float start=max(0.,max(mn.x,max(mn.y,mn.z))),end=min(mx.x,min(mx.y,mx.z));if(end<=start)discard;
 // Interior views need dark sky and discrete stars, not an opaque fog wall.
 float interior=1.-smoothstep(.12,.6,abs(eye.y));
 float exposure=mix(1.,.035,interior*(1.-smoothstep(.8,1.1,length(eye.xz))));
 float ds=(end-start)/samples;vec3 light=vec3(0);float trans=1.;
 // Concentrate samples near the luminous disk while retaining its bulge and halo.
 float y0=eye.y+rd.y*start,y1=eye.y+rd.y*end;
 float k=18.;float a0=sign(y0)*log(abs(y0*k)+sqrt(y0*y0*k*k+1.)),a1=sign(y1)*log(abs(y1*k)+sqrt(y1*y1*k*k+1.));
 for(int i=0;i<int(samples);i++){
  float f=(float(i)+.5)/samples;float t=start+(float(i)+.5)*ds;float stepSize=ds;
  if(abs(rd.y)>.08&&(kind<3.5||kind>4.5)){float u=mix(a0,a1,f);t=(sinh(u)/k-eye.y)/rd.y;stepSize=abs((a1-a0)*cosh(u)/(k*rd.y*samples));}
  vec4 d=density(eye+rd*t);float opticalDepth=d.a*stepSize;float absorb=exp(-opticalDepth);light+=trans*d.rgb*stepSize*6.*segmentEmissionFactor(opticalDepth,absorb);trans*=absorb;
 }
 vec3 color=vec3(1.)-exp(-light*exposure);float alpha=clamp(max(color.r,max(color.g,color.b))*1.3,0.,.98);if(alpha*fade<.002)discard;gl_FragColor=vec4(color/max(alpha,.01),alpha*fade);}`,
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, kind > 3.5 ? 2.1 : 1.3, 2.1),
    material,
  );
  mesh.scale.setScalar(g.model.radius);
  mesh.renderOrder = 0;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.updateWorldMatrix(true, false);
    material.uniforms.eye.value.copy(camera.position);
    mesh.worldToLocal(material.uniforms.eye.value);
  };
  return mesh;
}
