import * as THREE from 'three';

// Display timing only. Match the lens onset, ease in the emissive disk, then
// leave the original brightness entirely alone as the close-up takes over.
const DISK_EMISSION_FADE_END = 0.36;
export function blackHoleDiskEmissionGain(visibility: number) {
  const t = Math.max(0, Math.min(1, visibility / DISK_EMISSION_FADE_END));
  return t * t * (3 - 2 * t);
}
// Illustrative approach only: grow the projected nucleus around its actual
// center, not around the screen. No clock: reversing the zoom retraces it.
export function blackHoleNucleusScale(visibility: number) {
  const t = Math.max(0, Math.min(1, visibility / 0.8));
  const growth = t * t * (3 - 2 * t);
  return 1 - 0.68 * (1 - growth);
}
/** Original numerical lens shader. Background is a directional procedural sky, not an observation.
 * Foreground color/depth is rendered separately and preserved ahead of the lens center. */
export const lensFragment = `precision highp float;
varying vec2 uvScreen;
uniform mat4 invProjection, cameraWorld;uniform vec3 center;uniform float time, nearPlane, farPlane, steps, bending, skyWeight;
uniform float diskEmissionAttenuation;
uniform float nucleusContraction;
uniform sampler2D foreground, foregroundDepth;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 sky(vec3 d){
 d=normalize(d);
 float band=exp(-pow((d.y+.2*d.x)*7.,2.));
 // Continuous angular waves, not Cartesian value-noise cells: strong bending
 // otherwise magnifies their faint square lattice along the tunnel sides.
 float w0=sin(dot(d,vec3(17.7,11.3,-9.4))+1.5*sin(dot(d,vec3(4.8,-6.2,3.1))));
 float w1=sin(dot(d,vec3(-38.2,23.6,19.1))+1.2*sin(dot(d,vec3(9.3,5.7,-7.2))));
 float w2=sin(dot(d,vec3(67.4,-41.8,29.3))+sin(dot(d,vec3(-13.1,17.3,8.9))));
 float clouds=clamp(.54+.18*w0+.12*w1+.07*w2,.08,.95);
 vec3 col=vec3(.0008,.0014,.003)+vec3(.018,.024,.043)*band*pow(clouds,1.8);
 // Stable angular sources: the final bent ray samples this same sky. Stars
 // therefore displace, magnify and stretch around the lens when the camera moves.
 vec2 angular=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
 vec2 grid=angular*vec2(640.,320.),cell=floor(grid),local=fract(grid);
 float footprint=clamp(length(fwidth(grid))*.38,.035,.15);
 vec3 stars=vec3(0);
 // A lensed source can span several angular cells. Sampling only the current
 // cell clips its Gaussian into a visible square when magnified. Sum neighbors
 // and wrap longitude so no rectangular cell window or sky seam is exposed.
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 neighbor=vec2(float(x),float(y)),id=cell+neighbor;
  if(id.y<0.||id.y>=320.)continue;
  id.x=mod(id.x+640.,640.);
  float h=hash(vec3(id,7.));
  if(h<.973)continue;
  vec2 offset=vec2(hash(vec3(id,11.)),hash(vec3(id,19.)))*.7+.15;
  float width=mix(.045,.13,pow(hash(vec3(id,31.)),5.));
  float sigma=max(width,footprint);
  vec2 delta=local-neighbor-offset;
  float star=exp(-dot(delta,delta)/(sigma*sigma));
  vec3 tint=mix(vec3(.42,.65,1.),vec3(1.,.7,.36),hash(vec3(id,43.)));
  stars+=star*(.65+pow(hash(vec3(id,53.)),6.)*3.)*tint;
 }
 return col+stars;
}
vec3 acceleration(vec3 p,float h2){float r2=dot(p,p);return -1.5*h2*p/(r2*r2*sqrt(r2));}
// Short-lived, overlapping material fields keep orbital shear bounded. A field
// resets only at zero weight, with zero weight derivative: no visible restart.
vec2 diskFilaments(float r,float angle,float age,vec3 offset){
 float flow=angle-age*7./pow(r,1.5);
 vec3 q=vec3(cos(flow)*6.4,sin(flow)*6.4,r*4.8);
 // Rotate the noise lattice away from the disk axes. Radial compression makes
 // irregular circumferential wisps without a repeated ring/spiral wave carrier.
 q=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64)*q+offset;
 float coarse=noise(q*.55),fine=noise(q*1.81+vec3(17.1,9.2,3.7));
 // Illustrative material-brightness knots, not observed/resolved clumps. Reuse
 // the fine field: soft peaks move with the wisps, not with screen/sky stars.
 float knots=smoothstep(.58,.86,fine)*smoothstep(.25,.65,coarse);
 return vec2(coarse*.68+fine*.32,knots);
}
// Shared outer support: fade emission AND obscuration, not a dark opaque rim.
float diskOuterFade(float r){return 1.-smoothstep(6.5,11.,r);}
vec3 disk(vec3 p,vec3 v){
 float r=length(p.xz),a=atan(p.z,p.x);
 float phase=fract(time/6.),age0=phase*6.,age1=fract(phase+.5)*6.;
 float weight=.5-.5*cos(phase*6.2831853);
 float angle=a-time*.45;
 vec2 f0=diskFilaments(r,angle,age0,vec3(13.2,1.9,7.7));
 vec2 f1=diskFilaments(r,angle,age1,vec3(27.4,53.1,9.8));
 float n0=f0.x,n1=f1.x;
 // Maintain texture contrast through the overlap instead of pulsing between
 // a detailed field and a washed-out average of two independent fields.
 float n=clamp(.5+((n0-.5)*weight+(n1-.5)*(1.-weight))/sqrt(weight*weight+(1.-weight)*(1.-weight)),0.,1.);
 float heat=pow(3./r,.85);
 float facing=dot(normalize(vec3(-p.z,0,p.x)),normalize(-v));
 float beta=sqrt(.5/max(1.1,r-1.));
 // Illustrative frequency/brightness shift; no calibrated transfer claim.
 float shift=sqrt(1.-1./r)*sqrt(1.-beta*beta)/max(.2,1.-beta*facing);
 vec3 col=mix(vec3(1.,.16,.018),vec3(1.,.75,.38),clamp(heat*shift,0.,1.));
 col=mix(col,vec3(1.,.98,.9),clamp(pow(heat*shift,4.)*.65,0.,.9));
 float boost=pow(shift,3.);
 // Shape peaks before the smooth lifetime blend; never threshold the blended
 // field into blinking speckles. Preserve the luminous inner disk exactly.
 float knots=mix(f1.y,f0.y,weight);
 float knotContrast=.32*smoothstep(4.8,7.4,r);
 float structure=(.14+n*n*1.6)*(1.+knotContrast*knots);
 float inner=smoothstep(3.,3.24,r),outer=diskOuterFade(r);
 return col*structure*boost*heat*heat*4.*inner*outer;
}
void main(){vec2 xy=uvScreen*2.-1.;vec4 cp=invProjection*vec4(xy,1,1);vec3 rd=normalize((cameraWorld*vec4(normalize(cp.xyz/cp.w),0)).xyz);vec3 origin=cameraWorld[3].xyz-center;vec3 host=texture2D(foreground,uvScreen).rgb;
 float depth=texture2D(foregroundDepth,uvScreen).r;float viewDepth=nearPlane*farPlane/(farPlane-depth*(farPlane-nearPlane));
 vec3 forward=normalize(-cameraWorld[2].xyz);float centerDepth=dot(-origin,forward);
 // The trace target's spare alpha stores *where host light is occluded*;
 // RGB remains the original fully revealed lens. Genuine foreground stays intact.
 if(depth<.999999&&viewDepth<centerDepth){gl_FragColor=vec4(host,0.);return;}
 // Convert to units of the growing nucleus only after the real scene-depth
 // test. Directions stay fixed: horizon, disk and bending shrink together.
 if(nucleusContraction>0.)origin/=1.-nucleusContraction;
 if(bending<.5){float t=-origin.y/rd.y;vec3 hit=origin+rd*t;float rad=length(hit.xz);float b=dot(origin,rd),c=dot(origin,origin)-1.;float dis=b*b-c;float horizon=dis>0.?-b-sqrt(dis):1e9;bool captured=horizon>0.&&horizon<1e8;float occlusion=captured?1.:0.;vec3 col=captured?vec3(0):mix(host,sky(rd),skyWeight);if(t>0.&&t<horizon&&rad>3.&&rad<11.){
   // The sky is already in the trace target's color space; expose only the disk.
   // disk() includes the illustrative outer coverage. Unweight before exposure,
   // then composite, so a vanishing rim reveals exactly the unmodified backdrop.
   float coverage=diskOuterFade(rad);
   if(coverage>0.){
    vec3 emission=disk(hit,rd)/coverage;
    vec3 exposed=pow(vec3(1.)-exp(-emission*1.25),vec3(.9));
    col=mix(col,exposed*(1.-diskEmissionAttenuation),coverage);
    occlusion=max(occlusion,coverage);
   }
  }
  gl_FragColor=vec4(col,occlusion);return;}
 vec3 p=origin,v=rd;float h2=dot(cross(p,v),cross(p,v));vec3 color=vec3(0);float transmission=1.,turn=0.,occlusion=0.;bool captured=false;
 // Skip rays pointing away from the bounded influence region.
 if(dot(p,v)>0.&&length(p)>30.){gl_FragColor=vec4(mix(host,sky(v),skyWeight),0.);return;}
 // Analytically approach the bounded tracing sphere. Far host views must not
 // consume the integration budget before reaching the actual compact nucleus.
 float b=dot(p,v),disc=b*b-dot(p,p)+70.*70.;
 if(length(p)>70.){
  if(disc<0.||b>0.){gl_FragColor=vec4(mix(host,sky(v),skyWeight),0.);return;}
  p+=v*max(0.,-b-sqrt(disc));
 }
 for(int i=0;i<int(steps);i++){float r=length(p);if(r<1.01){captured=true;break;}if(r>70.&&dot(p,v)>0.)break;
  float dt=clamp(r*(steps>300.?.027:.045),.012,2.);vec3 old=p;vec3 a=acceleration(p,h2)*bending;v+=a*dt*.5;p+=v*dt;v+=acceleration(p,h2)*bending*dt*.5;
  turn+=length(cross(old,p))/max(.001,length(old)*length(p));
  float radius=length(p.xz);
  if(radius>3.&&radius<11.&&abs(p.y)<.45){
   float corona=exp(-abs(p.y)*12.)*diskOuterFade(radius)*dt*.11;
   color+=transmission*vec3(1.,.38,.075)*corona;
  }
  if(old.y*p.y<0.){vec3 hit=mix(old,p,old.y/(old.y-p.y));float rad=length(hit.xz);if(rad>3.&&rad<11.){
   float coverage=diskOuterFade(rad);
   color+=transmission*disk(hit,v)*.88*exp(-max(0.,turn-4.8)*5.);
   transmission*=mix(1.,.055,coverage);
   occlusion+=coverage*(1.-occlusion);
  }}
 }
 vec3 diskLight=color;
 if(!captured){
  // Host light is a background, never a translucent layer over the shadow.
  vec3 backdrop=mix(host,sky(v),skyWeight);
  color+=transmission*(-log(max(vec3(.00001),vec3(1.)-pow(clamp(backdrop,0.,.99999),vec3(1./.9))))/1.25);
 }
 // Filmic exposure, no screen-facing glow ring and no bloom pass.
 color=vec3(1.)-exp(-color*1.25);
 vec3 exposed=pow(color,vec3(.9));
 // Withdraw only the emitted part of the legacy display-space color. Use the
 // disk over black as the reference so the change cannot depend on the
 // backdrop or change a lensed star's contribution through filmic exposure.
 if(diskEmissionAttenuation>0.&&any(greaterThan(diskLight,vec3(0.)))){
  vec3 diskOnly=captured?exposed:pow(vec3(1.)-exp(-diskLight*1.25),vec3(.9));
  exposed-=diskEmissionAttenuation*diskOnly;
 }
 gl_FragColor=vec4(exposed,captured?1.:occlusion);
}`;
const vertex = `varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0,1);}`;
export class BlackHoleLens {
  private configured = false;
  private foreground = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  private traced = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private shader: THREE.ShaderMaterial;
  private output = new THREE.Scene();
  private outputMaterial: THREE.ShaderMaterial;
  constructor() {
    this.foreground.depthTexture = new THREE.DepthTexture(
      1,
      1,
      THREE.UnsignedIntType,
    );
    this.shader = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: lensFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        invProjection: { value: new THREE.Matrix4() },
        cameraWorld: { value: new THREE.Matrix4() },
        center: { value: new THREE.Vector3() },
        time: { value: 0 },
        nearPlane: { value: 0.005 },
        farPlane: { value: 2000 },
        steps: { value: 160 },
        bending: { value: 1 },
        skyWeight: { value: 1 },
        nucleusContraction: { value: 0 },
        diskEmissionAttenuation: { value: 0 },
        foreground: { value: this.foreground.texture },
        foregroundDepth: { value: this.foreground.depthTexture },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shader));
    this.outputMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: this.traced.texture },
        hostImage: { value: this.foreground.texture },
        visibility: { value: 1 },
      },
      vertexShader: vertex,
      fragmentShader: `varying vec2 uvScreen;uniform sampler2D image,hostImage;uniform float visibility;
void main(){
 vec4 host=texture2D(hostImage,uvScreen),lens=texture2D(image,uvScreen);
 // Extinguish the unbent host stars behind the forming silhouette and disk
 // early. Escaping sky and real foreground still use the original crossfade.
 // Use the same continuous curve in reverse, with no on/off threshold or halo.
 float extinction=lens.a*smoothstep(0.,.12,visibility);
 gl_FragColor=vec4(mix(host.rgb*(1.-extinction),lens.rgb,visibility),mix(host.a,1.,visibility));
 #include <colorspace_fragment>
}`,
    });
    this.output.add(
      new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.outputMaterial),
    );
  }
  private configure(renderer: THREE.WebGLRenderer) {
    if (!this.configured) {
      this.traced.texture.type = renderer.extensions.has(
        'EXT_color_buffer_float',
      )
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;
      this.configured = true;
    }
  }
  warm(renderer: THREE.WebGLRenderer) {
    this.configure(renderer);
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.traced);
    const traced = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(previous);
    const output = renderer.compileAsync(this.output, this.camera);
    return Promise.all([traced, output]);
  }
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    center: THREE.Vector3,
    time: number,
    compact: boolean,
    bending: boolean,
    skyWeight = 1,
    background?: () => void,
    visibility = 1,
  ) {
    this.configure(renderer);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()),
      w = Math.min(size.x, compact ? 960 : 1600),
      h = Math.max(1, Math.round((w * size.y) / size.x));
    if (this.traced.width !== w || this.traced.height !== h) {
      this.traced.setSize(w, h);
      this.foreground.setSize(w, h);
    }
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.foreground);
    if (background) background();
    else renderer.render(scene, camera);
    const u = this.shader.uniforms;
    camera.updateMatrixWorld();
    u.invProjection.value.copy(camera.projectionMatrixInverse);
    u.cameraWorld.value.copy(camera.matrixWorld);
    u.center.value.copy(center);
    u.time.value = time;
    u.nearPlane.value = camera.near;
    u.farPlane.value = camera.far;
    u.steps.value = compact ? 280 : 440;
    u.bending.value = bending ? 1 : 0;
    u.skyWeight.value = skyWeight;
    u.nucleusContraction.value = 1 - blackHoleNucleusScale(visibility);
    u.diskEmissionAttenuation.value = 1 - blackHoleDiskEmissionGain(visibility);
    renderer.setRenderTarget(this.traced);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(target);
    this.outputMaterial.uniforms.visibility.value = visibility;
    renderer.render(this.output, this.camera);
  }
  dispose() {
    this.foreground.dispose();
    this.foreground.depthTexture?.dispose();
    this.traced.dispose();
    for (const scene of [this.scene, this.output])
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      });
  }
}
