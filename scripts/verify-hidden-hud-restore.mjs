import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import postcss from 'postcss';
const source=fs.readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
const tree=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const effects=[];(function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='useEffect'&&n.arguments[0]?.getText(tree).includes('const restoreHiddenHud ='))effects.push(n);ts.forEachChild(n,visit)})(tree);
assert.equal(effects.length,1);assert.equal(effects[0].arguments[1].getText(tree),'[minimalUi]');
const code=ts.transpileModule('globalThis.effect = '+effects[0].arguments[0].getText(tree),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
class Element{constructor(editable=false){this.editable=editable}closest(selector){assert.equal(selector,'input,textarea,select,[contenteditable="true"],dialog');return this.editable?this:null}}
let cases=0;
for(const minimalUi of [false,true])for(const key of ['Escape','m','M','w','ArrowLeft','Enter'])for(const editable of [false,true])for(const modifier of [false,true]){
 const listeners=[];let restored=0,prevented=false,stopped=false,navigation=0;
 const context={minimalUi,HTMLElement:Element,setMinimalUi:value=>{assert.equal(value,false);restored++},window:{addEventListener:(type,fn,options)=>listeners.push({type,fn,options}),removeEventListener:(type,fn,options)=>{assert.equal(type,'keydown');assert.equal(fn,listeners[0].fn);assert.equal(options.capture,true);listeners.splice(0)}}};
 vm.runInNewContext(code,context);const cleanup=context.effect();
 assert.equal(listeners.length,minimalUi?1:0);
 const event={key,target:new Element(editable),defaultPrevented:false,ctrlKey:modifier,altKey:false,metaKey:false,preventDefault(){prevented=true},stopImmediatePropagation(){stopped=true}};
 if(listeners[0]){assert.equal(listeners[0].type,'keydown');assert.equal(listeners[0].options.capture,true);listeners[0].fn(event)}
 if(!stopped)navigation++;
 const expected=minimalUi&&!editable&&!modifier&&['Escape','m','M'].includes(key);
 assert.equal(restored,expected?1:0);assert.equal(prevented,expected);assert.equal(navigation,expected?0:1,'restoring Escape never reaches galaxy cancel/back');
 cleanup?.();assert.equal(listeners.length,0);cases++;
}
// The restore button must survive the actual Universe top-level hide selector.
const css=postcss.parse(fs.readFileSync(new URL('../app/globals.css',import.meta.url),'utf8'));
const hides=[];css.walkRules(r=>{if(r.selector.startsWith('.galaxy-active >'))hides.push(r)});
assert.equal(hides.length,1);assert.equal(hides[0].selector,'.galaxy-active > :not(.space-stage):not(.galaxy-interface):not(dialog):not(.restore-ui):not(.phone-hub-toggle):not(.education-panel):not(.catalog-panel.open)');
assert.ok(hides[0].nodes.some(d=>d.prop==='display'&&d.value==='none'&&d.important));
assert.match(source,/ref=\{restoreUiRef\}[\s\S]*?className="restore-ui"[\s\S]*?onClick=\{toggleMinimalUi\}/);
assert.match(source,/restoreUiRef\.current\?\.focus\(\)/);
assert.match(source,/hiddenUiFocusRef\.current\.focus\(\)/);
console.log(`Hidden HUD restore: ${cases} extracted actual capture-listener cases; exact CSS exclusion; existing click/focus hooks preserved. Browser visibility, keyboard/camera isolation and repeated restore still require native acceptance.`);
// Execute the actual earlier-installed GalaxyDomain capture handler together with
// the page restore handler. DOM event order, cancellation and defaultPrevented
// are modeled, not an assumed navigation callback after the restore handler.
const domainSource=fs.readFileSync(new URL('../app/GalaxyDomain.ts',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const domainTree=ts.createSourceFile('GalaxyDomain.ts',domainSource,ts.ScriptTarget.Latest,true);
let keyDown;
(function visit(n){if(ts.isPropertyDeclaration(n)&&n.name.getText(domainTree)==='keyDown')keyDown=n.initializer;ts.forEachChild(n,visit)})(domainTree);
assert.ok(keyDown);
assert.match(domainSource,/window\.addEventListener\('keydown', this\.keyDown, true\)/);
const guard="    // The hidden HUD restore handler owns Escape, regardless of capture order.\n    if (e.key === 'Escape' && document.querySelector('.app-shell.minimal-ui'))\n      return;\n";
assert.ok(domainSource.includes(guard));
function dispatchPair({hidden,transit,order,legacy=false}) {
 const commands=[];let restored=0,stopped=false;const handlers=[];
 const context={minimalUi:hidden,HTMLElement:class {},setMinimalUi:v=>{assert.equal(v,false);restored++},document:{querySelector:selector=>selector==='.app-shell.minimal-ui'&&hidden?{}:null},window:{addEventListener:(_,fn)=>handlers.push(fn),removeEventListener(){}}};
 vm.runInNewContext(code,context);context.effect();
 const actual=keyDown.getText(domainTree);
 const domainCode=ts.transpileModule('globalThis.domainHandler = '+(legacy?actual.replace(guard,''):actual),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(domainCode,context);
 // Arrow lexical this is the VM global; supply the real handler's read state.
 context.active=true;context.transit=transit?{}:null;context.command=c=>commands.push(c.action);
 const event={key:'Escape',target:{closest:()=>null},defaultPrevented:false,ctrlKey:false,altKey:false,metaKey:false,preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){stopped=true}};
 const domain=context.domainHandler;
 const page=handlers[0];const ordered=order==='domain-first'?[domain,page]:[page,domain];
 for(const fn of ordered){if(stopped)break;fn?.(event)}
 return {commands,restored,prevented:event.defaultPrevented};
}
let orderCases=0;
for(const hidden of [false,true])for(const transit of [false,true])for(const order of ['domain-first','page-first']){
 const actual=dispatchPair({hidden,transit,order});
 assert.deepEqual(actual,{commands:hidden?[]:[transit?'cancel':'back'],restored:hidden?1:0,prevented:true});orderCases++;
}
assert.deepEqual(dispatchPair({hidden:true,transit:false,order:'domain-first',legacy:true}),{commands:['back'],restored:0,prevented:true},'negative control reproduces the real R11 M31 hidden HUD Escape failure');
console.log(`Hidden HUD capture ordering: ${orderCases} actual-handler pairs PASS; earlier-domain legacy negative control reproduces back-without-restore; visible Escape back/cancel unchanged.`);
// Narrow decorative-brand suppression prevents intrinsic text overflow without
// modifying route controls or any wider/non-compact layout.
const polish=postcss.parse(fs.readFileSync(new URL('../app/interfacePolish.css',import.meta.url),'utf8'));
const narrowBrand=[];
polish.walkRules(r=>{if(r.selector === ".galaxy-interface[data-compact-navigation='true'] .galaxy-brand" && r.nodes.some(n=>n.prop==='display'&&n.value==='none'))narrowBrand.push(r)});
assert.equal(narrowBrand.length,1);
assert.equal(narrowBrand[0].parent.name,'media');
assert.equal(narrowBrand[0].parent.params,'(max-width: 420px)');
assert.equal(narrowBrand[0].parent.nodes.length,1);
assert.equal(narrowBrand[0].nodes.length,1);
console.log('Compact Universe brand: exact <=420px decorative-only suppression; wider and non-compact selectors unchanged. Actual responsive rendering remains a browser gate.');
