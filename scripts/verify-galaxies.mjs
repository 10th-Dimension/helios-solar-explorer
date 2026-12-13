import assert from 'node:assert/strict';
import { galaxyCatalog, galaxyPosition, atlasPosition, ATLAS_DISPLAY_SPACING, galaxyById, transitionFraction, widerView } from '../app/galaxies.ts';
import { galaxyParticles } from '../app/galaxyModel.ts';
import { galaxyShaderKind } from '../app/galaxyMorphology.ts';
import { atlasFrameDistance, ATLAS_EXTENT } from '../app/galaxyFraming.ts';
import { declutterAtlasLabels } from '../app/galaxyLabelLayout.ts';
assert.equal(galaxyCatalog.filter(g=>g.kind==='galaxy').length,42);
assert.equal(galaxyCatalog.filter(g=>g.kind==='black-hole').length,13);
assert.equal(new Set(galaxyCatalog.map(g=>g.id)).size,61);
for(const g of galaxyCatalog){
 assert.ok(g.raDeg>=0&&g.raDeg<360&&Math.abs(g.decDeg)<=90);
 assert.ok(Math.abs(Math.hypot(...galaxyPosition(g))-g.distanceKpc)<1e-8);
 assert.ok(g.coordinateBibcode && g.distanceNote && g.distanceSource.startsWith('https://') && g.reference.startsWith('https://'));
 if(g.parent){assert.equal(widerView(g.id),g.parent);if(g.kind==='black-hole') assert.equal(g.distanceKpc,galaxyById(g.parent).distanceKpc);}
 if(g.kind==='galaxy' && g.id!=='milky-way'){
  const p=galaxyPosition(g),r=atlasPosition(g);assert.equal(ATLAS_DISPLAY_SPACING,2,'Approved atlas display expansion');assert.ok(Math.hypot(...r)<230*ATLAS_DISPLAY_SPACING,'Expanded atlas preserves original compressed radial bound');assert.ok(Math.abs(Math.hypot(...r)-ATLAS_DISPLAY_SPACING*55*Math.log10(1+g.distanceKpc/20))<1e-10,'Exact shared radial display mapping');
  for(let j=0;j<3;j++)assert.ok(Math.abs(p[j]/Math.hypot(...p)-r[j]/Math.hypot(...r))<1e-12,'Atlas must preserve Earth-referenced direction');
 }
 if(g.kind!=='nebula') for(const layer of ['stars','haze','dust']){
  const a=galaxyParticles(g,300,layer),b=galaxyParticles(g,600,layer);
  assert.deepEqual(a.positions,b.positions.slice(0,900),'Stable density prefix for LOD');
  assert.ok([...a.positions,...a.sizes,...a.colors].every(Number.isFinite));
  if(g.kind==='galaxy') assert.ok(a.positions.some((v,i)=>i%3===1&&Math.abs(v)>.05),'Depth must be nonzero');
 }
}
assert.deepEqual(galaxyPosition({raDeg:0,decDeg:0,distanceKpc:1}),[1,0,-0]);
assert.ok(Math.abs(galaxyPosition({raDeg:90,decDeg:0,distanceKpc:2})[2]+2)<1e-12);
assert.equal(atlasPosition(galaxyById('milky-way')).every(v=>v===0),true);
assert.equal(widerView('m33'),'atlas');assert.equal(widerView('atlas'),'atlas');
assert.equal(transitionFraction(-100,false),0);assert.equal(transitionFraction(NaN,false),0);assert.equal(transitionFraction(1200,false),.5);assert.equal(transitionFraction(3000,false),1);assert.equal(transitionFraction(0,true),1);
const disk=galaxyParticles(galaxyById('m33'),3000,'stars').positions;
const elliptical=galaxyParticles(galaxyById('m87'),3000,'stars').positions;
function thickness(p){let y=0,xz=0;for(let i=0;i<p.length;i+=3){y+=p[i+1]**2;xz+=p[i]**2+p[i+2]**2;}return y/xz;}
assert.ok(thickness(elliptical)>thickness(disk)*10,'Elliptical volume must differ from thin spiral');
console.log('Galaxies: sourced anchors, units, transforms, seeded volumetric LOD, morphology and finite/reduced transitions pass.');

for(const g of galaxyCatalog.filter(g=>g.kind==='galaxy'))assert.ok(Number.isInteger(galaxyShaderKind(g))&&galaxyShaderKind(g)>=0,'Every galaxy needs an explicit density profile');
for(const [id,kind] of [['milky-way',0],['m31',1],['m33',2],['lmc',3],['m87',4],['m104',5]])assert.equal(galaxyShaderKind(galaxyById(id)),kind,'Approved legacy profiles remain unchanged');
assert.equal(galaxyById('sgr-a').presentationScale,undefined);assert.equal(galaxyById('m87-bh').presentationScale,undefined);
assert.equal(galaxyCatalog.some(g=>g.kind==='black-hole'&&g.parent==='m33'),false,'Do not invent a central hole in M33');
for(const aspect of [1440/1000,390/844,844/390,320/844]){const d=atlasFrameDistance(aspect),half=Math.atan(Math.tan(42*Math.PI/360)*Math.min(1,aspect));assert.ok(ATLAS_EXTENT/(Math.sqrt(d*d-ATLAS_EXTENT*ATLAS_EXTENT)*Math.tan(half))<.8,'Expanded atlas fits even portrait view');}
console.log('Library:61 unique sourced destinations,42 galaxy/system hosts,13 evidenced black holes,6 modeled nebula regions, explicit morphology and portrait-safe atlas bounds pass.');

const anchors=[{name:'Andromeda',x:50,y:50},{name:'Triangulum',x:51,y:51},{name:'Far label',x:70,y:25}];
const pristine=JSON.stringify(anchors);const laid=declutterAtlasLabels(anchors,1440,1000);assert.equal(laid[0].name,'Andromeda');assert.equal(laid.some(a=>a.name==='Triangulum'),false);assert.equal(laid.some(a=>a.name==='Far label'),true);assert.equal(JSON.stringify(anchors),pristine,'Decluttering must not move scientific anchors');assert.equal(declutterAtlasLabels(anchors,1440,1000,[{left:0,top:0,right:1440,bottom:1000}]).length,0);
for(const g of galaxyCatalog.filter(g=>g.kind==='galaxy'&&!['milky-way','m31','m33','lmc','m87','m104'].includes(g.id)))assert.ok(galaxyShaderKind(g)>=6,'New IDs cannot inherit the Milky Way shader');
console.log('Atlas annotations: collision priority, blocked controls, immutable sky anchors and no legacy-profile fallback pass.');
