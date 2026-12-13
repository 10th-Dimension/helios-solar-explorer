import * as THREE from 'three';
import type { GalaxyRecord } from './galaxies';
import { nebulaTracers } from './nebulaGeometry.ts';
import { nebulaReferenceField } from './nebulaReferenceField';

import { nebulaDensityField as field } from './nebulaDensityField';
import { volumeTransferGLSL } from './volumeTransfer.ts';

export function nebulaVolume(
  g: GalaxyRecord,
  compact: boolean,
  noiseField: THREE.Data3DTexture,
) {
  const root = new THREE.Group();
  const reference = nebulaReferenceField(g);
  const shared = {
    ...reference.uniforms,
    noiseField: { value: noiseField },
    kind: {
      value: [
        'orion',
        'pillars',
        'cliffs',
        'horsehead',
        'tarantula',
        'ngc604',
      ].indexOf(g.nebula!.shape),
    },
    seedOffset: {
      value: new THREE.Vector3(
        g.model.seed % 97,
        (g.model.seed * 7) % 89,
        (g.model.seed * 13) % 83,
      ),
    },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...shared,
      eye: { value: new THREE.Vector3() },
      samples: { value: compact ? 56 : 88 },
      fade: { value: 1 },
    },
    vertexShader: `varying vec3 point;void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      field +
      volumeTransferGLSL +
      `
 varying vec3 point;uniform vec3 eye;uniform float samples,fade;
 void main(){vec3 rd=normalize(point-eye);vec3 inv=1./vec3(rd.x<0.?min(rd.x,-.000001):max(rd.x,.000001),rd.y<0.?min(rd.y,-.000001):max(rd.y,.000001),rd.z<0.?min(rd.z,-.000001):max(rd.z,.000001));
 vec3 a=(-vec3(1.)-eye)*inv,b=(vec3(1.)-eye)*inv;
 vec3 lo=min(a,b),hi=max(a,b);float begin=max(0.,max(lo.x,max(lo.y,lo.z))),end=min(hi.x,min(hi.y,hi.z));if(end<=begin)discard;
 float stepSize=(end-begin)/samples;vec3 light=vec3(0.);float trans=1.;
 float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
 for(int i=0;i<128;i++){if(float(i)>=samples||trans<.008)break;
 vec3 p=eye+rd*(begin+(float(i)+jitter)*stepSize);vec4 d=field(p);
 float opticalDepth=d.a*stepSize*3.;float absorb=exp(-opticalDepth);light+=trans*d.rgb*stepSize*2.5*segmentEmissionFactor(opticalDepth,absorb);trans*=absorb;}
 vec3 color=1.-exp(-light);float alpha=clamp(max(1.-trans,max(color.r,max(color.g,color.b))),0.,.995);
 if(alpha*fade<.001)discard;gl_FragColor=vec4(color/max(alpha,.001),alpha*fade);}`,
  });
  material.addEventListener('dispose', () => reference.dispose());
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  // Composite absorption after the host's stellar field, not below its stars.
  mesh.renderOrder = 10;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.updateWorldMatrix(true, false);
    material.uniforms.eye.value.copy(camera.position);
    mesh.worldToLocal(material.uniforms.eye.value);
  };
  root.add(mesh);
  const tracers = nebulaTracers(g.model.seed, compact ? 350 : 650),
    geometry = new THREE.BufferGeometry();
  if (g.nebula!.shape === 'orion') {
    // Illustrative Trapezium-like cluster, not individually cataloged star positions.
    tracers.positions.set([
      -0.08, 0.035, 0.21, -0.065, 0.055, 0.22, -0.04, 0.022, 0.2, -0.055, 0.008,
      0.23,
    ]);
    tracers.colors.set([
      0.78, 0.91, 1, 0.85, 0.93, 1, 0.73, 0.88, 1, 0.92, 0.95, 1,
    ]);
    tracers.sizes.set([5.2, 4.8, 4.5, 4.1]);
  }
  if (g.nebula!.shape === 'tarantula') {
    // Illustrative R136-like young cluster in the sourced central field.
    // Its population and depth are not a star-by-star astrometric catalogue.
    let seed = g.model.seed;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < (compact ? 100 : 180); i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.pow(random(), 1.7) * 0.095;
      tracers.positions.set(
        [
          0.065 + Math.cos(angle) * radius,
          -0.025 + Math.sin(angle) * radius * 1.12,
          0.12 + (random() - 0.5) * 0.16,
        ],
        i * 3,
      );
      tracers.colors.set(
        [0.58 + random() * 0.24, 0.76 + random() * 0.18, 1],
        i * 3,
      );
      tracers.sizes[i] = 3.0 + random() * 3.5;
    }
  }
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(tracers.positions, 3),
  );
  geometry.setAttribute('color', new THREE.BufferAttribute(tracers.colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(tracers.sizes, 1));
  const stars = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...shared,
      eye: { value: new THREE.Vector3() },
      pixels: { value: 1 },
      fade: { value: 1 },
    },
    vertexShader:
      field +
      `
 attribute vec3 color;attribute float size;varying vec3 vColor;varying float visibility;uniform vec3 eye;uniform float pixels;
 void main(){vec3 path=position-eye;float distance=length(path);vec3 rd=path/max(distance,.000001);float extinction=0.;
 // Only integrate the bounded local field, including dust in front of each star.
 float span=min(distance,3.5);for(int i=0;i<12;i++){vec3 p=position-rd*(float(i)+.5)*span/12.;extinction+=field(p).a*span/12.;}
 vColor=color*exp(-extinction*3.);vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;
 float projected=pixels*length(modelViewMatrix[0].xyz)/max(.000001,-q.z);visibility=smoothstep(4.,18.,projected);gl_PointSize=clamp(size*projected*.004,.65,4.5);}`,
    fragmentShader: `varying vec3 vColor;varying float visibility;uniform float fade;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(vColor,exp(-r*r*5.)*(1.-smoothstep(.5,1.,r))*fade*visibility);}`,
  });
  const points = new THREE.Points(geometry, stars),
    viewport = new THREE.Vector4();
  points.renderOrder = 11;
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport);
    stars.uniforms.pixels.value =
      viewport.w * camera.projectionMatrix.elements[5] * 0.5;
    points.updateWorldMatrix(true, false);
    stars.uniforms.eye.value.copy(camera.position);
    points.worldToLocal(stars.uniforms.eye.value);
  };
  root.add(points);
  root.scale.z = g.nebula!.depthLy / g.nebula!.extentLy;
  root.userData.nebula = true;
  root.userData.record = g;
  return root;
}
