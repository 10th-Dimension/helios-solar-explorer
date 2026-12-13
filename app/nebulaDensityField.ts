/** Original observation-guided volume. Projected landmarks follow the retained
 * reference images; all depth, erosion, illumination and hidden sides are artistic.
 * Retained source imagery conditions color and filaments inside a continuous volume. */
export const nebulaDensityField = `
precision highp float;
uniform highp sampler3D noiseField;
uniform float kind;
uniform vec3 seedOffset;
float n3(vec3 p){return texture(noiseField,(p+seedOffset)/48.).r;}
float fbm(vec3 p){return n3(p*5.)*.48+n3(p*13.)*.27+n3(p*37.)*.16+n3(p*101.)*.09;}
float ell(vec3 p,vec3 r){return length(p/r);}
float sq(float v){return v*v;}
float oval(vec3 p,vec3 r){return (ell(p,r)-1.)*min(r.x,min(r.y,r.z));}
float join(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){
 vec3 v=b-a;float t=clamp(dot(p-a,v)/dot(v,v),0.,1.);
 return length(p-a-v*t)-mix(ra,rb,t);
}
float cliffEdge(float x,float z){
 // Broad concavity with isolated peaks, not a repeating mountain waveform.
 float edge=-.12+.43*x*x+.045*sin(x*8.3+z*3.)+.018*sin(x*27.-z*8.);
 edge+=.20*exp(-sq((x+.64+z*.07)*31.));
 edge+=.12*exp(-sq((x+.08-z*.06)*13.));
 edge+=.10*exp(-sq((x-.31+z*.04)*36.));
 edge-=.075*exp(-sq((x+.40)*9.));
 return edge+.055*sin(z*6.+x*4.);
}
float pillars(vec3 p){
 // Distinct diagonal trunks occupy unequal depths. The tallest exposed stalk
 // rises about .9 normalized units (~3 ly) above its irregular branching root.
 vec3 q=p;
 // Use the existing inferred depth envelope; do not flatten it twice.
 q.z/=1.45;
 q.x+=.012*sin(p.y*39.+p.z*13.)+.008*sin(p.y*71.-p.z*23.);
 q.z+=.017*sin(p.y*24.+p.x*9.);
 float a=limb(q,vec3(-.35,-.70,-.21),vec3(-.29,-.38,-.19),.16,.13);
 a=join(a,limb(q,vec3(-.29,-.38,-.19),vec3(-.12,-.04,-.11),.13,.10),.055);
 a=join(a,limb(q,vec3(-.12,-.04,-.11),vec3(.23,.35,-.03),.10,.12),.045);
 a=join(a,oval(q-vec3(.32,.40,-.02),vec3(.21,.115,.17)),.05);
 a=join(a,limb(q,vec3(.44,.41,.01),vec3(.45,.27,.07),.075,.038),.035);
 a=join(a,oval(q-vec3(.19,.48,-.06),vec3(.09,.075,.12)),.035);
 a=join(a,limb(q,vec3(-.26,-.30,-.15),vec3(-.02,-.20,-.03),.08,.034),.025);
 a=join(a,limb(q,vec3(-.23,-.18,-.19),vec3(-.43,-.15,-.24),.07,.025),.025);
 float b=limb(q,vec3(-.07,-.79,.32),vec3(.11,-.48,.28),.14,.11);
 b=join(b,limb(q,vec3(.11,-.48,.28),vec3(.55,-.08,.18),.11,.068),.04);
 b=join(b,oval(q-vec3(.57,-.06,.18),vec3(.11,.075,.12)),.03);
 b=join(b,limb(q,vec3(.18,-.39,.27),vec3(.12,-.22,.30),.055,.018),.018);
 float c=limb(q,vec3(.19,-.86,-.39),vec3(.39,-.62,-.34),.12,.095);
 c=join(c,limb(q,vec3(.39,-.62,-.34),vec3(.64,-.34,-.25),.095,.041),.035);
 c=join(c,oval(q-vec3(.61,-.37,-.24),vec3(.09,.085,.10)),.025);
 // A separate foreground spur and receding tendrils replace the old plinth.
 float spur=limb(q,vec3(-.69,-.91,.34),vec3(-.61,-.55,.26),.13,.038);
 spur=join(spur,limb(q,vec3(-.64,-.83,.31),vec3(-.44,-.91,.12),.11,.06),.03);
 float roots=limb(q,vec3(-.33,-.75,-.25),vec3(-.07,-.91,-.40),.12,.075);
 roots=join(roots,limb(q,vec3(-.06,-.83,.28),vec3(.08,-.96,.05),.10,.06),.03);
 return min(min(a,b),min(c,min(spur,roots)));
}
float horsehead(vec3 p){
 // A broad infrared mane arches over a left-facing muzzle. The protected hollow
 // cuts the front and left edge, while material remains behind it in depth.
 vec3 q=p+vec3(.014*sin(p.y*32.+p.z*17.),.009*sin(p.x*43.),.012*sin(p.y*26.));
 float d=limb(q,vec3(.13,-.72,-.12),vec3(.18,-.18,-.08),.26,.24);
 d=join(d,oval(q-vec3(.11,.15,-.05),vec3(.35,.33,.32)),.09);
 d=join(d,limb(q,vec3(.20,.31,-.05),vec3(-.24,.35,.03),.19,.12),.07);
 d=join(d,limb(q,vec3(-.24,.35,.03),vec3(-.47,.08,.10),.12,.071),.05);
 d=join(d,oval(q-vec3(-.22,.43,.01),vec3(.085,.085,.12)),.025);
 float hook=limb(q,vec3(-.41,-.17,.16),vec3(-.18,.055,.18),.17,.13);
 hook=join(hook,oval(q-vec3(-.08,-.16,.25),vec3(.18,.29,.30)),.04);
 d=max(d,-hook);
 // Billowing, diagonally receding bases, without a horizontal rectangular floor.
 d=join(d,limb(q,vec3(.14,-.63,-.13),vec3(.47,-.83,-.30),.23,.19),.06);
 d=join(d,limb(q,vec3(.08,-.68,-.06),vec3(-.33,-.90,.12),.20,.13),.06);
 d=join(d,oval(q-vec3(.40,-.40,.21),vec3(.16,.21,.20)),.045);
 return d;
}
float cliffs(vec3 p){
 float ridge=cliffEdge(p.x,p.z);
 // An extended, curved molecular wall, not a closed ellipsoidal boulder.
 // The lower cloud disperses in field(); no geometrical bottom cap is lit.
 float bend=-.13+.18*p.x*p.x+.075*sin(p.x*6.+p.y*3.);
 float wall=max(p.y-ridge,oval(vec3(p.x,0.,p.z-bend),vec3(1.10,1.,.56)));
 // Deep, oblique channels continue down through the fading cloud.
 float channel=limb(p,vec3(-.55,-1.16,.44),vec3(-.32,-.11,.40),.17,.075);
 wall=max(wall,-channel);
 channel=limb(p,vec3(-.02,-1.12,.41),vec3(.24,-.14,.42),.19,.08);
 wall=max(wall,-channel);
 channel=limb(p,vec3(.68,-1.09,.40),vec3(.50,.02,.43),.155,.055);
 wall=max(wall,-channel);
 wall=max(wall,-oval(p-vec3(-.58,-.38,.32),vec3(.16,.12,.23)));
 // Small front-facing knobs contrast with receding, nonplanar gullies.
 wall=join(wall,limb(p,vec3(-.18,-.39,.30),vec3(-.13,-.13,.34),.095,.025),.03);
 wall=join(wall,limb(p,vec3(.39,-.51,.25),vec3(.43,-.30,.39),.11,.045),.025);
 return wall;
}

float solidShape(vec3 p){
 float shape=2.;
 if(kind>.5&&kind<1.5)shape=pillars(p);
 else if(kind>1.5&&kind<2.5)shape=cliffs(p);
 else if(kind>2.5&&kind<3.5)shape=horsehead(p);
 return shape;
}

// Image colors constrain only appearance and projected structure. The depth
// field below is an artistic continuous volume, not recovered tomography.
uniform sampler2D referenceField;
uniform float referenceReady;
uniform vec2 referenceExtent;
vec3 referenceAppearance(vec3 p){
 // A weak color/filament prior, not a density extrusion: all geometry,
 // absorption, illumination, hidden surfaces and cavities remain fully 3D.
 vec2 uv=p.xy/referenceExtent*.5+.5;
 float border=smoothstep(0.,.12,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float referenceWeight=border*.65*smoothstep(-.12,.25,p.z);
 // Zero reference weight is exactly neutral; skip noise and texture reads.
 if(referenceWeight<=0.)return vec3(1.);
 vec2 bend=vec2(n3(p*9.+2.)-.5,n3(p*9.+8.)-.5)*abs(p.z)*.055;
 vec3 photo=textureLod(referenceField,clamp(uv+bend,0.,1.),1.5).rgb;
 vec3 broad=textureLod(referenceField,clamp(uv+bend,0.,1.),4.).rgb;
 float l=dot(photo,vec3(.25,.5,.25)),b=dot(broad,vec3(.25,.5,.25));
 float filament=clamp(l/max(.04,b),.55,1.6);
 vec3 hue=pow(photo/max(.09,max(photo.r,max(photo.g,photo.b))),vec3(1.4));
 return mix(vec3(1.),(.55+hue*.65)*filament,referenceWeight);
}
vec4 field(vec3 p){
 float edge=1.-smoothstep(.84,1.,max(abs(p.x),max(abs(p.y),abs(p.z))));
 if(edge<.001)return vec4(0.);
 float n=fbm(p),fine=fbm(p*2.8);
 vec3 warp=vec3(n3(p*6.+vec3(3.,7.,1.)),n3(p*6.+vec3(7.,1.,3.)),n3(p*6.+vec3(1.,3.,7.)))-.5;
 vec3 q=p+warp*.11;
 float lace=pow(clamp(fine*1.65-.25,0.,1.),2.);
 float filaments=pow(1.-abs(fbm(p*vec3(1.4,2.8,1.7))*2.-1.),9.);
 vec3 emission=vec3(0.);float dust=0.,gas=0.;
 vec3 rust=vec3(.72,.16,.075),ivory=vec3(.80,.86,.87),blue=vec3(.22,.51,.72);
 if(kind<.5){
  // M42's asymmetric, open blister: two unequal lobes fan away from the
  // offset bright core. These volumes sit within the 24 ly context, while
  // the retained 11.36 ly image constrains only the central appearance.
  vec3 t=q/vec3(.56,.58,.84);
  float lobeA=oval(t-vec3(.25,-.36,-.13),vec3(.84,.72,.58));
  float lobeB=oval(t-vec3(.43,.19,-.15),vec3(.67,.61,.53));
  float envelope=1.-smoothstep(-.025,.09,join(lobeA,lobeB,.16));
  float cavity=ell(t-vec3(.02,-.06,.31),vec3(.61,.61,.66));
  float excavation=smoothstep(.80,1.04,cavity);
  float openFace=1.-smoothstep(.08,.38,t.z);
  float back=-.23+.28*sq(t.x-.1)+.19*sq(t.y+.1)
    +.075*sin(t.x*7.-t.y*4.);
  float sheet=exp(-sq((t.z-back)*7.));
  float folds=pow(.5+.5*sin(t.x*15.-t.y*11.+fbm(p*2.3)*21.+t.z*9.),7.);
  float innerRim=exp(-sq((cavity-1.)*13.))*openFace;
  float fan=envelope*(sheet*(.035+lace*.95+folds*.95)+innerRim*.72);
  fan*=.18+.82*excavation;
  // The Dark Bay is a wide, irregular foreground wedge, not a straight ray.
  float left=max(0.,-.10-t.x);
  float bayAxis=.10+left*.29+.035*sin(t.x*13.+t.z*6.);
  float bayWidth=.035+left*.25;
  float bay=(1.-smoothstep(bayWidth,bayWidth+.075,abs(t.y-bayAxis)))
    *smoothstep(.02,.27,left)*exp(-sq((t.z-.27)*4.2));
  float core=exp(-pow(ell(t-vec3(-.16,-.075,.12),vec3(.24,.20,.27)),2.)*2.);
  // Compact M43 is visibly separated above-left by an opaque intervening lane.
  float m43=exp(-pow(ell(t-vec3(-.48,.62,.08),vec3(.18,.22,.29)),2.)*2.1);
  float m43Rim=exp(-sq((ell(t-vec3(-.48,.62,.08),vec3(.19,.23,.30))-1.)*7.));
  float divider=exp(-sq((t.x+.56+.07*sin(t.y*9.))*19.))
    *exp(-sq((t.y-.43)*3.1))*exp(-sq((t.z-.25)*4.));
  float halo=(1.-smoothstep(.60,1.0,ell(q,vec3(.97,.93,.62))))*.012;
  gas=fan*(1.-bay*.88)+core*3.2+m43*2.0+m43Rim*.16+halo;
  dust=envelope*(lace*.21+bay*4.2)+divider*1.6+halo*.2;
  float warm=smoothstep(-.15,.65,t.x-t.y*.20);
  vec3 tint=mix(vec3(.77,.20,.37),vec3(.88,.38,.20),warm);
  emission=tint*fan*(1.-bay*.88)+ivory*core*3.2
    +mix(vec3(.64,.20,.39),vec3(.67,.78,.98),clamp(m43*1.8,0.,1.))*m43*2.0
    +vec3(.78,.15,.24)*m43Rim*.18+blue*fan*filaments*.35+vec3(.55,.20,.27)*halo;
 }else if(kind<3.5){
  float d0=solidShape(q);
  float d=d0+(fine-.5)*.105+(n3(p*173.)-.5)*.014;
  float body=0.,skin=0.;
  body=(1.-smoothstep(-.025,.022,d))*(.35+lace*1.9);
  skin=exp(-abs(d)*64.)*(.08+lace*2.+filaments*.22);
  vec3 illumination=normalize(vec3(-.55,.82,.75));
  float facing=clamp((solidShape(q+illumination*.075)-d0)/.075*.5+.5,0.,1.);
  float shadow=exp(-max(0.,-solidShape(q+illumination*.15))*13.);
  float light=.035+.965*pow(facing,3.)*shadow;
  float strands=pow(.5+.5*sin(p.y*42.-p.x*23.+fbm(p*2.1)*24.+p.z*15.),8.);
  vec3 skinColor=mix(vec3(.08,.32,.50),ivory,clamp(light*.9+filaments*.2,0.,1.));
  vec3 coreColor=vec3(.18,.07,.035);
  if(kind>1.5&&kind<2.5){
   skinColor=mix(vec3(.59,.24,.065),vec3(1.,.73,.40),light);
   coreColor=vec3(.20,.052,.018);
   float ridge=cliffEdge(q.x,q.z);
   // Unequal wispy tails fade well before the model boundary; this is an open
   // illuminated cavity edge, not a freestanding mound with a glowing base.
   float tailHeight=q.y+.12*sin(q.x*7.+q.z*4.)+.08*sin(q.x*17.-q.z*6.);
   float lower=smoothstep(-.96,-.48,tailHeight);
   float stream=pow(.5+.5*sin(q.x*21.-q.y*5.+fbm(p*2.)*13.+q.z*8.),5.);
   body*=lower*(.48+.52*stream);
   skin*=lower;
   float rim=exp(-sq((q.y-ridge)*9.));
   skinColor=mix(skinColor,vec3(1.,.82,.51),rim*.55);
   gas=exp(-sq((q.y-ridge-.18)*3.1))*exp(-q.z*q.z*3.5)*.09;
   float tailMask=1.-smoothstep(-.05,.18,d0);
   emission=blue*gas+vec3(.46,.20,.10)*stream*lower*(1.-lower)*tailMask*.10;
   // Illustrative lateral dispersal before the finite box, not measured depth.
   float lateral=1.-smoothstep(.70,.94,abs(p.x)+.055*(n-.5)+.025*(fine-.5));
   body*=lateral;
   skin*=lateral;
   gas*=lateral;
   emission*=lateral;
  }else if(kind>2.5){
   float horse=body;
   coreColor=vec3(.26,.065,.032);
   emission=vec3(.08,.18,.23)*horse*strands*.10;
  }else{
   // Very faint H II haze and red embedded knots, not a gold floodlight.
   gas=exp(-ell(q-vec3(.1,.15,-.34),vec3(.82,.84,.60))*2.)*.032;
   emission=vec3(.52,.12,.08)*gas;
  }
  dust=body*3.1+skin*.62;
  emission+=coreColor*body*(.18+light*.65)+skinColor*skin*(.12+strands*.70)*light*3.2;
 }else if(kind>3.5&&kind<4.5){
  // The Webb field informs the central 340 ly, not the whole 1000 ly envelope.
  vec3 t=(q+warp*.22)/vec3(.38,.30,.65);
  float envelope=1.-smoothstep(.8,1.2,ell(t,vec3(1.04,1.04,.85)));
  vec3 c=t-vec3(-.25,-.08,.04);
  float cavity=ell(c,vec3(.49,.60,.60));
  float upper=ell(t-vec3(.24,.62,-.18),vec3(.25,.34,.47));
  float lower=ell(t-vec3(.43,-.67,.16),vec3(.37,.29,.43));
  float walls=exp(-pow((cavity-1.)*9.,2.))*.9
   +exp(-pow((upper-1.)*13.,2.))*.58+exp(-pow((lower-1.)*11.,2.))*.70;
  float hollow=smoothstep(.72,1.00,cavity)*smoothstep(.7,.95,upper)*smoothstep(.7,.94,lower);
  float rupture=smoothstep(.38,.65,fbm(p*3.1));
  float web=walls*(.025+lace*2.+filaments*.35)*envelope*rupture;
  float folds=pow(.5+.5*sin(t.x*14.+t.y*18.+fbm(p*3.)*20.+t.z*7.),10.);
  float outer=(1.-smoothstep(.60,1.,ell(q,vec3(.95,.85,.72))))*(.06+lace*.25);
  gas=web*1.2+envelope*hollow*folds*.25+outer*filaments*.8;
  dust=web*.28+envelope*hollow*lace*.35+outer*lace*.3;
  emission=mix(rust,ivory,clamp(web*.70,0.,.88))*gas+blue*web*filaments*.10;
 }else if(kind>4.5){
  // NGC604: unequal, open, overlapping chambers with an offset large cavity.
  vec3 t=q+warp*.42;
  float big=ell(t-vec3(.29,-.01,.03),vec3(.29,.38,.58));
  float upper=ell(t-vec3(.02,.36,-.12),vec3(.22,.18,.42));
  float lower=ell(t-vec3(-.12,-.37,.18),vec3(.17,.20,.34));
  float left=ell(t-vec3(-.43,.01,-.21),vec3(.20,.32,.38));
  float shell=0.,interior=0.;
  shell=exp(-pow((big-1.)*12.,2.))*.8+exp(-pow((upper-1.)*12.,2.))*.55
   +exp(-pow((lower-1.)*14.,2.))*.72+exp(-pow((left-1.)*9.,2.))*.4;
  interior=smoothstep(.74,1.,big)*smoothstep(.74,1.,upper)*smoothstep(.74,1.,lower);
  float env=1.-smoothstep(.72,1.04,ell(t,vec3(.87,.77,.73)));
  float folded=pow(.5+.5*sin(t.x*23.-t.y*16.+fbm(p*1.7)*20.+t.z*11.),8.);
  float sheets=exp(-pow((t.z+.05+t.x*.25-t.y*.32)*7.,2.));
  float rupture=smoothstep(.27,.58,fbm(p*2.4));
  gas=env*(shell*(.025+lace*2.+filaments*.3)*rupture+interior*sheets*(.04+folded*.65));
  dust=env*(shell*lace*.34+interior*lace*.20);
  float overlap=exp(-ell(t-vec3(-.14,-.18,.12),vec3(.37,.28,.50))*2.);
  emission=mix(rust,vec3(.47,.64,.94),clamp(overlap*2.5+shell*.22,0.,.87))*gas;
 }
 vec4 procedural=vec4(emission*edge,dust*edge);
 if(referenceReady>.5)procedural.rgb*=referenceAppearance(p);
 return procedural;
}`;
