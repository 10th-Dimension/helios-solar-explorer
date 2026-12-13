import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { UniverseOrbitControls } from '../app/UniverseOrbitControls.ts';
import { applyLocalCameraKey, isLocalCameraKey, zoomKeyDirection, LocalZoomHold } from '../app/localCameraKeyboard.ts';
const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
const scene = readFileSync(new URL('../app/SolarSystemScene.tsx', import.meta.url), 'utf8').replace(/\r\n/g,'\n');
const start = scene.indexOf('    const onKeyDown =');
const end = scene.indexOf('    const cancelInspectionReentry', start);
const handler = ts.transpile(scene.slice(start,end)+'\nonKeyDown;', {target:ts.ScriptTarget.ES2022});
class Element { constructor(ui=false) {this.ui=ui;} closest(){return this.ui;} }
let cases=0;
function keyEvent(key,target,extra={}) {return {key,target,preventDefault(){this.defaultPrevented=true;},...extra};}
for(const variant of ['canvas','body','button','transition','stellarTravel','disabled','loading','galaxy','dialog','prevented','ctrl','alt','meta']) {
 const canvas=new Element(), keys=[], pressed=new Set();
 const context={invalidateOverviewResize(){},HTMLElement:Element,renderer:{domElement:canvas},cameraKeys:keys,pressed,isLocalCameraKey,zoomKeyDirection,heldZoom:new LocalZoomHold(),galaxy:variant==='galaxy',galaxyLoading:variant==='loading',document:{querySelector:()=>variant==='dialog'},controls:{enabled:variant!=='disabled'},runtimeRef:{current:{transition:variant==='transition',stellarTravel:variant==='stellarTravel'}}};
 const onKey=vm.runInNewContext(handler,context);
 const event=keyEvent('ArrowRight',variant==='body'?new Element():variant==='button'?new Element(true):canvas,{defaultPrevented:variant==='prevented',ctrlKey:variant==='ctrl',altKey:variant==='alt',metaKey:variant==='meta'});
 onKey(event); assert.equal(keys.length,variant==='canvas'?1:0,variant); cases++;
}
// Source ownership must precede the legacy world shortcut. Its old form fails.
const ownership='target instanceof HTMLCanvasElement && isLocalCameraKey(event.key)';
assert(page.includes(ownership));
assert(page.indexOf(ownership)<page.indexOf("const delta = event.key === 'ArrowRight'"));
assert(!page.replace(ownership,'false').includes(ownership));
assert(scene.includes('document.activeElement === renderer.domElement'));
assert(scene.indexOf('for (const key of cameraKeys) applyLocalCameraKey')<scene.indexOf('if (pendingWheel &&'));
for(const free of [false,true]) for(const damping of [false,true]) for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_']) {
 const camera=new THREE.PerspectiveCamera(42,1.5,.00001,65000); camera.position.set(0,0,30);
 const c=new UniverseOrbitControls(camera,null); c.enableDamping=damping; c.freeLook=free;c.freeDolly=true;c.update();
 const before=camera.position.clone(), target=c.target.clone(), direction=camera.getWorldDirection(new THREE.Vector3());
 assert(applyLocalCameraKey(c,key)); for(let i=0;i<400;i++)c.update();
 if(key.startsWith('Arrow')) {
  if (key === 'ArrowUp' || key === 'ArrowDown') assert((key === 'ArrowUp' ? 1 : -1) * camera.getWorldDirection(new THREE.Vector3()).dot(camera.up) > 0);
  if(free) assert(camera.position.distanceTo(before)<1e-8); else assert(c.target.distanceTo(target)<1e-8);
  assert(camera.getWorldDirection(new THREE.Vector3()).distanceTo(direction)>0.01);
 } else {
  if(free) assert(camera.position.clone().sub(before).distanceTo(c.target.clone().sub(target))<1e-8);
  else assert(c.target.distanceTo(target)<1e-8);
  assert(Math.sign(camera.position.z-before.z)===(key==='+'||key==='='?-1:1));
 }
 assert(Number.isFinite(camera.position.length()));cases++;
}
const c=new UniverseOrbitControls(new THREE.PerspectiveCamera(),null);c.object.position.z=30;c.update();
for(const key of ['w','Escape','m','i','x','Tab']) {const p=c.object.position.clone();assert(!applyLocalCameraKey(c,key));assert(c.object.position.equals(p));cases++;}
c.enabled=false;assert(!applyLocalCameraKey(c,'ArrowRight'));c.enabled=true;c.enableRotate=false;assert(!applyLocalCameraKey(c,'ArrowRight'));c.enableZoom=false;assert(!applyLocalCameraKey(c,'+'));cases+=3;
console.log(`Local keyboard: ${cases} input isolation and real OrbitControls cases passed; global ownership and collision-frame ordering checked.`);

// Execute the real page handler. A canvas arrow must not travel; an unfocused
// legacy arrow must still travel. Removing only the new guard reproduces R13.
class Canvas extends Element {}
const pageStart=page.indexOf('    const handleKey =');
const pageEnd=page.indexOf("    window.addEventListener('keydown', handleKey)",pageStart);
const code=page.slice(pageStart,pageEnd)+'\nhandleKey;';
for(const patched of [true,false]) for(const target of [new Canvas(),new Element(),new Element(true)]) {
 const trips=[];
 const context={HTMLElement:Element,HTMLCanvasElement:Canvas,isLocalCameraKey,document:{querySelector:()=>null},spatialScale:'PLANETARY',worlds:[{id:'sun'},{id:'neptune'}],selectedId:'neptune',travelToWorld:id=>trips.push(id)};
 const source=patched?code:code.replace(/if \(target instanceof HTMLCanvasElement && isLocalCameraKey\(event.key\)\)\s*return;/,'');
 const onKey=vm.runInNewContext(ts.transpile(source,{target:ts.ScriptTarget.ES2022}),context);
 onKey(keyEvent('ArrowRight',target));
 assert.equal(trips.length,target.ui || (patched && target instanceof Canvas)?0:1);
 if(trips.length) assert.equal(trips[0],'sun');
}
console.log('Real page handler: 6 positive/negative ownership cases passed; R13 bug reproduced with guard removed.');

assert(scene.includes('pressed.clear();\n        cameraKeys.length = 0;\n        if (galaxy &&'), 'domain handoff discards queued local keys');
