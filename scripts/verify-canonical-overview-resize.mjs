import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import {solarOverviewFrame,solarNavigationEnvelope} from '../app/solarDisplayScale.ts';
import {isLocalCameraKey, zoomKeyDirection, LocalZoomHold} from '../app/localCameraKeyboard.ts';
import {canResizeCanonicalOverview} from '../app/canonicalOverviewResize.ts';
const source=readFileSync(new URL('../app/SolarSystemScene.tsx',import.meta.url),'utf8');
function extract(start,end){const a=source.indexOf(start), b=source.indexOf(end,a); assert.ok(a>=0 && b>a,'Missing or reordered scene fixture: '+start);return source.slice(a,b);}
const resizeSource=extract('    const onResize =','    const resizeObserver');
const compile=text=>ts.transpile(text,{target:ts.ScriptTarget.ES2022});
const overview=aspect=>new THREE.Vector3(0,57,122).normalize().multiplyScalar(solarOverviewFrame(aspect).distance);
function harness(guard=canResizeCanonicalOverview){
 const camera=new THREE.PerspectiveCamera(60,390/844,.035,65000);camera.position.copy(overview(camera.aspect));
 const controls={enabled:true,freeLook:false,target:new THREE.Vector3()};
 const runtime={canonicalOverviewResizeEligible:true,cosmicScale:'SYSTEM',transition:null,stellarTravel:null,focusedId:null,focusedExoplanetId:null,focusedSystemObjectId:null,releasedInspection:null,releasedDestinationId:null,renderOriginOffset:new THREE.Vector3()};
 const context={camera,controls,host:{clientWidth:1920,clientHeight:855},runtimeRef:{current:runtime},followingRef:{current:true},arrivedStellarRef:{current:null},auroraPreviewRef:{current:false},galaxy:null,galaxyLoading:false,galaxyLost:false,bodyGroups:new Map(),canResizeCanonicalOverview:guard,systemOverviewCamera:overview,solarOverviewFrame,renderer:{setSize(){}},applyQuality(){},qualityRef:{current:'AUTO'}};
 context.resize=vm.runInNewContext(compile(resizeSource+'onResize;'),context);return context;
}
let cases=0;
const c=harness();
for(const [w,h] of [[1920,855],[390,844],[844,390],[700,600],[390,844]]){
 c.host.clientWidth=w;c.host.clientHeight=h;c.resize();
 assert(c.camera.position.distanceTo(overview(w/h))<1e-8);assert.equal(c.camera.fov,solarOverviewFrame(w/h).fov);
 assert(c.camera.position.length()<solarNavigationEnvelope(w/h).stellarStart);assert(c.controls.target.equals(new THREE.Vector3()));cases++;
}
const mutations={
 provenance:x=>x.runtimeRef.current.canonicalOverviewResizeEligible=false,
 localScale:x=>x.runtimeRef.current.cosmicScale='LOCAL_STELLAR',
 disabled:x=>x.controls.enabled=false,
 following:x=>x.followingRef.current=false,
 freeLook:x=>x.controls.freeLook=true,
 galaxy:x=>x.galaxy={}, loading:x=>x.galaxyLoading=true, lost:x=>x.galaxyLost=true,
 transition:x=>x.runtimeRef.current.transition={}, stellarTravel:x=>x.runtimeRef.current.stellarTravel={},
 solarFocus:x=>x.runtimeRef.current.focusedId='earth',
 planetFocus:x=>x.runtimeRef.current.focusedExoplanetId='proxima-b',
 memberFocus:x=>x.runtimeRef.current.focusedSystemObjectId='sirius-b',
 arrived:x=>x.arrivedStellarRef.current='proxima-centauri',
 releasedInspection:x=>x.runtimeRef.current.releasedInspection={},
 releasedDestination:x=>x.runtimeRef.current.releasedDestinationId='sirius-a',
 interior:x=>x.bodyGroups.set('earth',{userData:{interiorGroup:{visible:true}}}),
 aurora:x=>x.auroraPreviewRef.current=true,
 origin:x=>x.runtimeRef.current.renderOriginOffset.x=.001,
 target:x=>x.controls.target.x=.001,
 up:x=>x.camera.up.x=.001,
 position:x=>x.camera.position.x=.001,
 fov:x=>x.camera.fov+=.001,
};
for(const [name,mutate] of Object.entries(mutations)){
 const x=harness();mutate(x);const p=x.camera.position.clone(),t=x.controls.target.clone(),f=x.camera.fov,offset=x.runtimeRef.current.renderOriginOffset.clone();x.resize();
 assert(x.camera.position.equals(p),name+' preserves position');assert(x.controls.target.equals(t),name+' preserves target');assert.equal(x.camera.fov,f,name+' preserves FOV');assert(x.runtimeRef.current.renderOriginOffset.equals(offset),name+' never rebases');assert.equal(x.camera.aspect,1920/855);cases++;
 // Independent removed-guard control: the same protected case is incorrectly reframed.
 const broken=harness(()=>true);mutate(broken);const before=broken.camera.position.clone();broken.resize();assert(!broken.camera.position.equals(before),name+' negative control exposes broad resize');cases++;
}
// Execute real passive-input invalidation and registration/removal ownership.
const invalidate=extract('    const invalidateOverviewResize =',"    renderer.domElement.addEventListener(");
const x=harness();vm.runInNewContext(compile(invalidate+'invalidateOverviewResize();'),x);assert.equal(x.runtimeRef.current.canonicalOverviewResizeEligible,false);const p=x.camera.position.clone();x.resize();assert(x.camera.position.equals(p));cases++;
// Inspect real TypeScript call arguments, not indentation or trailing commas.
const tree=ts.createSourceFile('scene.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const listenerCalls=[]; const compact=t=>t.replace(/\s+/g, "").replace(/,}/g,"}");
function findListeners(node){
 if(ts.isCallExpression(node)&&node.arguments[1]?.getText(tree)==='invalidateOverviewResize')listenerCalls.push(node);
 ts.forEachChild(node,findListeners);
}
findListeners(tree);
for(const type of ['pointerdown','wheel'])for(const op of ['addEventListener','removeEventListener']){
 const calls=listenerCalls.filter(c=>c.expression.getText(tree)==='renderer.domElement.'+op && c.arguments[0]?.text===type);
 assert.equal(calls.length,1,type+" "+op);
 assert.equal(compact(calls[0].arguments[2].getText(tree)),op==='addEventListener'?'{capture:true,passive:true}':'{capture:true}');
}
assert(source.includes('canonicalOverviewResizeEligible: true'));
const rearmMatch = source.match(/runtime\.canonicalOverviewResizeEligible\s*=\s*transition\.targetDomain\s*===\s*'solar'\s*&&\s*transition\.targetId\s*===\s*null;/);
assert.ok(rearmMatch, 'only a solar overview arrival may rearm resizing');
assert(compact(source).includes('if(/^[wasdqe]$/i.test(event.key))invalidateOverviewResize()'));
assert.match(source, /\bif\s*\(\s*runtime\?\.transition\s*\|\|\s*runtime\?\.stellarTravel\s*\)\s*(?:\{\s*)?invalidateOverviewResize\(\)/, 'An actual transition checks ownership and invalidates the overview before any other action');
console.log(`Canonical overview resize: ${cases} actual-handler cases passed, including 23 independent protected states and 23 removed-guard controls; bidirectional responsive overview stays Solar.`);

// Execute accepted-key ownership bookkeeping, not just its source spelling.
class Element {constructor(ui=false){this.ui=ui;}closest(){return this.ui;}}
const keySource=extract('    const onKeyDown =','    const cancelInspectionReentry');
for(const key of ['ArrowRight','ArrowUp','+','-','w','a','s','d','q','e','i','m','Escape']) for(const ui of [false,true]) {
 const x=harness(); const canvas=new Element();x.HTMLElement=Element;x.renderer.domElement=canvas;x.document={querySelector:()=>null};x.cameraKeys=[];x.pressed=new Set();x.isLocalCameraKey=isLocalCameraKey;x.zoomKeyDirection=zoomKeyDirection;x.heldZoom=new LocalZoomHold();
 x.invalidateOverviewResize=vm.runInNewContext(compile(invalidate+'invalidateOverviewResize;'),x);
 const handler=vm.runInNewContext(compile(keySource+'onKeyDown;'),x);
 handler({key,target:ui?new Element(true):canvas,preventDefault(){}});
 assert.equal(x.runtimeRef.current.canonicalOverviewResizeEligible,ui || ['i','m','Escape'].includes(key));
}
const rearm=rearmMatch[0];
for(const targetDomain of ['solar','neighborhood','exoplanet','system-object']) for(const targetId of [null,'earth']) {
 const runtime={canonicalOverviewResizeEligible:false};vm.runInNewContext(rearm,{runtime,transition:{targetDomain,targetId}});
 assert.equal(runtime.canonicalOverviewResizeEligible,targetDomain==='solar'&&targetId===null);
}
console.log('Provenance: 26 real key-handler ownership cases and 8 real arrival-rearm cases passed.');
