precision highp float;
varying vec2 uvScreen;
uniform mat4 invProjection, cameraWorld;uniform vec3 center;uniform float time, nearPlane, farPlane, steps, bending;
uniform sampler2D foreground, foregroundDepth;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 sky(vec3 d){
 d=normalize(d);
 float band=exp(-pow((d.y+.2*d.x)*7.,2.));
 float clouds=noise(d*18.)*.65+noise(d*49.)*.35;
 vec3 col=vec3(.0008,.0014,.003)+vec3(.018,.024,.043)*band*pow(clouds,1.8);
 // Stable angular sources: the final bent ray samples this same sky. Stars
 // therefore displace, magnify and stretch around the lens when the camera moves.
 vec2 angular=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
 vec2 grid=angular*vec2(640.,320.),cell=floor(grid),local=fract(grid);
 float h=hash(vec3(cell,7.));
 vec2 offset=vec2(hash(vec3(cell,11.)),hash(vec3(cell,19.)))*.7+.15;
 float width=mix(.045,.13,pow(hash(vec3(cell,31.)),5.));
 float footprint=clamp(length(fwidth(grid))*.38,.035,.15);
 float sigma=max(width,footprint);
 float star=exp(-dot(local-offset,local-offset)/(sigma*sigma))*step(.973,h);
 vec3 tint=mix(vec3(.42,.65,1.),vec3(1.,.7,.36),hash(vec3(cell,43.)));
 return col+star*(.65+pow(hash(vec3(cell,53.)),6.)*3.)*tint;
}
vec3 acceleration(vec3 p,float h2){float r2=dot(p,p);return -1.5*h2*p/(r2*r2*sqrt(r2));}
vec3 disk(vec3 p,vec3 v){
 float r=length(p.xz),a=atan(p.z,p.x);
 float flow=a-time*(.45+7./pow(r,1.5));
 // Orbital shear and localized bright streams, rather than uniform radial stripes.
 vec3 q=vec3(cos(flow)*r*2.,sin(flow)*r*2.,r*8.);
 float n=noise(q)*.48+noise(q*2.3+4.)*.27+noise(q*6.1)*.16+noise(q*17.)*.09;
 float streams=pow(.5+.5*sin(r*24.+n*12.-flow*5.),3.);
 float flares=pow(noise(vec3(cos(flow)*7.,sin(flow)*7.,r*3.)),8.)*11.;
 float lanes=smoothstep(.2,.7,noise(vec3(cos(flow+r*.3)*12.,sin(flow+r*.3)*12.,r*8.)));
 float heat=pow(3./r,.85);
 float facing=dot(normalize(vec3(-p.z,0,p.x)),normalize(-v));
 float beta=sqrt(.5/max(1.1,r-1.));
 // Illustrative frequency/brightness shift; no calibrated transfer claim.
 float shift=sqrt(1.-1./r)*sqrt(1.-beta*beta)/max(.2,1.-beta*facing);
 vec3 col=mix(vec3(1.,.16,.018),vec3(1.,.75,.38),clamp(heat*shift,0.,1.));
 col=mix(col,vec3(1.,.98,.9),clamp(pow(heat*shift,4.)*.65,0.,.9));
 float boost=pow(shift,3.);
 float structure=(.13+pow(n,2.)*2.4+flares)*(.65+streams*.65)*(.3+lanes*.7);
 float inner=smoothstep(3.,3.24,r),outer=1.-smoothstep(7.,11.,r);
 return col*structure*boost*heat*heat*4.*inner*outer;
}
void main(){vec2 xy=uvScreen*2.-1.;vec4 cp=invProjection*vec4(xy,1,1);vec3 rd=normalize((cameraWorld*vec4(normalize(cp.xyz/cp.w),0)).xyz);vec3 origin=cameraWorld[3].xyz-center;
 float depth=texture2D(foregroundDepth,uvScreen).r;float viewDepth=nearPlane*farPlane/(farPlane-depth*(farPlane-nearPlane));
 vec3 forward=normalize(-cameraWorld[2].xyz);float centerDepth=dot(-origin,forward);
 if(depth<.999999&&viewDepth<centerDepth){gl_FragColor=texture2D(foreground,uvScreen);return;}
 if(bending<.5){float t=-origin.y/rd.y;vec3 hit=origin+rd*t;float rad=length(hit.xz);float b=dot(origin,rd),c=dot(origin,origin)-1.;float dis=b*b-c;float horizon=dis>0.?-b-sqrt(dis):1e9;vec3 col=(horizon>0.&&horizon<1e8)?vec3(0):sky(rd);if(t>0.&&t<horizon&&rad>3.&&rad<11.)col=disk(hit,rd);gl_FragColor=vec4(pow(vec3(1.)-exp(-col*1.25),vec3(.9)),1);return;}
 vec3 p=origin,v=rd;float h2=dot(cross(p,v),cross(p,v));vec3 color=vec3(0);float transmission=1.,turn=0.;bool captured=false;
 // Skip rays pointing away from the bounded influence region.
 if(dot(p,v)>0.&&length(p)>30.){gl_FragColor=vec4(sky(v),1);return;}
 for(int i=0;i<int(steps);i++){float r=length(p);if(r<1.01){captured=true;break;}if(r>70.&&dot(p,v)>0.)break;
  float dt=clamp(r*(steps>300.?.027:.045),.012,2.);vec3 old=p;vec3 a=acceleration(p,h2)*bending;v+=a*dt*.5;p+=v*dt;v+=acceleration(p,h2)*bending*dt*.5;
  turn+=length(cross(old,p))/max(.001,length(old)*length(p));
  float radius=length(p.xz);
  if(radius>3.&&radius<11.&&abs(p.y)<.45){
   float corona=exp(-abs(p.y)*12.)*(1.-smoothstep(7.,11.,radius))*dt*.11;
   color+=transmission*vec3(1.,.38,.075)*corona;
  }
  if(old.y*p.y<0.){vec3 hit=mix(old,p,old.y/(old.y-p.y));float rad=length(hit.xz);if(rad>3.&&rad<11.){color+=transmission*disk(hit,v)*.88*exp(-max(0.,turn-4.8)*5.);transmission*=.055;}}
 }
 if(!captured)color+=transmission*sky(v);
 // Filmic exposure, no screen-facing glow ring and no bloom pass.
 color=vec3(1.)-exp(-color*1.25);gl_FragColor=vec4(pow(color,vec3(.9)),1.);
}