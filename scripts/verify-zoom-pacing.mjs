import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import * as THREE from 'three';
import * as zoom from '../app/smoothWheel.ts';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import { LocalZoomHold, applyLocalCameraKey, applyLocalZoom } from '../app/localCameraKeyboard.ts';
import { BLACK_HOLE_EXIT } from '../app/cosmicJourney.ts';

// Exercise the production Galaxy handlers and transition predicate with actual
// perspective controls. No copied transfer curve, no DOM/GPU timing claims.
const file = ts.createSourceFile('GalaxyDomain.ts', fs.readFileSync(new URL('../app/GalaxyDomain.ts', import.meta.url),'utf8'), ts.ScriptTarget.Latest, true);
const domain = file.statements.find(n => n.name?.text === 'GalaxyDomain');
const member = n => domain.members.find(m => m.name?.text === n);
const zoomFrameVars = member("update").body.statements.filter(statement => ts.isVariableStatement(statement) && statement.declarationList.declarations.some(declaration => ["manualZoomDirection", "pointerZoom"].includes(declaration.name.getText(file))));
assert(zoomFrameVars.length >= 1, "extract actual wheel-frame local declarations");
const findIf = (n, choose) => { if(ts.isIfStatement(n) && choose(n)) return n; return ts.forEachChild(n, c => findIf(c,choose)); };
const wheelStep = findIf(member('update'), n => n.expression.getText(file).includes('this.pendingWheel !== 0'));
const hostExit = findIf(member('update'), n => n.expression.getText(file).includes('nebulaSize * 18 : BLACK_HOLE_EXIT'));
const click = findIf(member('command'), n => n.expression.getText(file).includes("action === 'closer'"));
assert(wheelStep && hostExit && click);
const env={THREE,...zoom,document:{querySelector:()=>null,elementFromPoint:()=>null}, BLACK_HOLE_EXIT, galaxyById:()=>({kind:'galaxy'}),widerView:()=> 'atlas'};
function compile(src){const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;return new Function(...Object.keys(env),js+';return C;')(...Object.values(env));}
const C = compile('class C {'+[member('pendingPointerZoom'),member('wheel'),member('moveCamera'), member('anchorLocalReverse'), member('finishTravelForInput')].filter(Boolean).map(n=>n.getText(file)).join('\n')+'\nclick(action){'+click.getText(file)+'}\nframe(dt){this.pacingRawDeltaMs=dt*1000;'+zoomFrameVars.map(n=>n.getText(file)).join('\n')+'\n'+wheelStep.getText(file)+';this.moveCamera(Math.min(.05,dt),this.keys,dt); const anchor=this.center,nebulaSize=0;'+'if ('+hostExit.expression.getText(file)+') '+hostExit.thenStatement.getText(file)+'}}');
function fixture(start,free=false){
 const c=new C(), center=new THREE.Vector3(7,2,-11);
 Object.assign(c,{models:new Map([['m87',{position:center}]]),camera:new THREE.PerspectiveCamera(42,1,.00001,3500),center,state:{view:'m87'},keys:new Set(),active:true,transit:null,detail(){},publish(){},interrupt(){},manualDistanceLimit:()=>700,pendingWheel:0});
 c.camera.position.copy(center).add(new THREE.Vector3(0,0,start));
 c.controls=new UniverseOrbitControls(c.camera,null);
 c.controls.target.copy(center); c.controls.minDistance=.00001;c.controls.maxDistance=700;
 c.controls.freeDolly=true;c.controls.freeLook=free;c.controls.update();
 return c;
}
const near=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps, a+' vs '+b);
const event=(y,mode=0,ctrl=false)=>({deltaY:y,deltaMode:mode,ctrlKey:ctrl,clientX:450,clientY:300,preventDefault(){},stopImmediatePropagation(){}});
const limits=[];
for(const fps of [5,10,20,30,60,120,144]) for(const mode of ['wheel','farther','held']){
 const c=fixture(22.86),pivot=c.controls.target.clone();
 if(mode==='held')c.keys.add('-');
 let sent=0,t=0;
 for(let f=1;f<=fps*2;f++){
   t=f/fps;
   if(mode!=='held' && sent<3 && t>=(sent*.1)){if(mode==='wheel')c.wheel(event(100));else c.click('farther');sent++;}
   c.frame(1/fps);
   assert(c.camera.position.distanceTo(c.center)>=22.86-1e-8);
   assert(c.controls.target.distanceTo(pivot)<1e-8);
   if(c.state.view==='atlas')break;
 }
 assert.equal(c.state.view,'atlas',mode+' at '+fps+' fps');
 assert.equal(c.controls.freeLook,true);assert(t<=.8, mode+': '+t);
 limits.push({fps,mode,m87ExitSeconds:Number(t.toFixed(3))});
}
for(const start of [.001,1,22.86]) for(const fps of [5,20,60,144]){
 const a=fixture(start),b=fixture(start);b.reduced=true;
 const cam=new THREE.PerspectiveCamera();cam.position.z=start;
 const ctrl=new UniverseOrbitControls(cam,null);ctrl.zoomSpeed=.75;ctrl.minDistance=.0000001;ctrl.maxDistance=1e9;
 for(const direction of [1,-1]){
  a.wheel(event(direction*100));b.click(direction>0?'farther':'closer');
  let local=zoom.queueZoom(0,zoom.wheelPixels(direction*100,0));
  for(let f=0;f<fps;f++){
   a.frame(1/fps);b.frame(1/fps);
   const s=zoom.smoothWheelStep(local,1/fps);local=s.pending;
   if(s.applied)ctrl._handleMouseWheel({deltaY:zoom.orbitWheelDelta(s.applied,ctrl.zoomSpeed)});
  }
  const expected=start*(direction>0?1.45:1);
  near(a.controls.getDistance(),expected);near(b.controls.getDistance(),expected);near(ctrl.getDistance(),expected);
 }
}
for (const d of [1,-1]) {
 const c=fixture(10,true), cam=c.camera.position.clone(),pivot=c.controls.target.clone();
 c.wheel(event(100*d)); for(let f=0;f<80;f++)c.frame(1/60);
 const first=c.camera.position.clone().sub(cam), shift=c.controls.target.clone().sub(pivot);
 near(first.distanceTo(shift),0);assert.equal(Math.sign(first.z),d);
 c.wheel(event(-100*d));for(let f=0;f<80;f++)c.frame(1/60);
 near(c.camera.position.distanceTo(cam),0);near(c.controls.target.distanceTo(pivot),0);
}
for (const fps of [5,10,30,60,144]) {
 const c=fixture(1),hold=new LocalZoomHold(),e={key:'=',code:'Equal',timeStamp:0};
 assert(hold.press(e)); assert(!hold.press({...e,repeat:true}));assert(!hold.press({...e,key:'+', code:'NumpadAdd'}));
 applyLocalCameraKey(c.controls,'=');
 for(let f=1;f<=fps;f++)applyLocalZoom(c.controls,hold.sample(f*1000/fps));
 near(c.controls.getDistance(),Math.exp(-2.6)/1.45);
 hold.release({...e,key:'+'});assert(hold.active);
 hold.release({...e,code:'NumpadAdd'});assert(!hold.active);
}
assert.equal(zoom.queueZoom(200,-3),-3);assert.equal(zoom.wheelPixels(3,1),48);assert.equal(zoom.wheelPixels(1,2),100);
assert.equal(zoom.wheelPixels(Infinity,0),0);assert.equal(zoom.wheelPixels(1e12,0),320);assert.equal(zoom.queueZoom(460,900),480);
const extreme=zoom.smoothWheelStep(480,15);assert(extreme.applied<=200);
for(const fps of [20,30,60,120]) {
 const batch=start=>{let p=start;for(let i=0;i<Math.round(fps*.1);i++)p=zoom.smoothWheelStep(p,1/fps).pending;return p;};
 near(batch(480),280,1e-7);
}
console.log(JSON.stringify({measuredIn:'controller simulation, no GPU',limits,precisionAndReversal:'pass'},null,2));
