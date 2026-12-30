import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
const tree=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const nodes=[];(function visit(n){nodes.push(n);ts.forEachChild(n,visit)})(tree);
const details=nodes.find(n=>ts.isJsxOpeningElement(n)&&n.attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(tree)==='className'&&p.initializer?.text==='system-intro solar-overview-science scene-science-controls'));
assert.ok(details);
let visibilityCases=0;
for(const name of ['hidden','inert','aria-hidden']){
 const attr=details.attributes.properties.find(p=>p.name?.getText(tree)===name);
 const expression=attr.initializer.expression.getText(tree);
 assert.match(expression,/interiorMode/);
 for(const interiorMode of [false,true])for(const otherHidden of [false,true]){
  const result=vm.runInNewContext(expression,{interiorMode,minimalUi:otherHidden,educationOpen:false,experienceMode:'EXPLORE',galaxyState:{active:false}});
  assert.equal(result,interiorMode||otherHidden);visibilityCases++;
 }
}
const effect=nodes.find(n=>ts.isCallExpression(n)&&n.expression.getText(tree)==='useEffect'&&n.arguments[0]?.getText(tree).includes('previousInteriorModeRef.current === interiorMode'));
assert.equal(effect.arguments[1].getText(tree),'[interiorMode, detailOpen]');
const quizOwner=nodes.find(n=>ts.isCallExpression(n)&&n.expression.getText(tree)==='useLayoutEffect'&&n.arguments[0]?.getText(tree).includes('quizOwnsInteriorFocusRef.current ='));
assert.equal(quizOwner.arguments[1].getText(tree),'[educationOpen, educationQuizCamera]');
const code=ts.transpileModule('globalThis.effect = '+effect.arguments[0].getText(tree)+';globalThis.syncFocus = '+quizOwner.arguments[0].getText(tree),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
let transitionCases=0;
for(const detailOpen of [false,true])for(const initial of [false,true])for(const hiddenTrigger of [false,true])for(const educationOpen of [false,true])for(const educationQuizCamera of [false,true]){
 const actions=[];
 const context={detailOpen,informationHeadingRef:{current:{closest:s=>{assert.equal(s,'[hidden], [inert]');return hiddenTrigger?{}:null},focus:()=>actions.push(['focus','heading'])}},educationOpen,educationQuizCamera,quizOwnsInteriorFocusRef:{current:false},interiorMode:initial,previousInteriorModeRef:{current:initial},setScienceControlsOpen:v=>actions.push(['disclosure',v]),interiorInspectorRef:{current:{focus:()=>actions.push(['focus','inspector'])}},destinationInfoToggleRef:{current:{closest:s=>{assert.equal(s,'[hidden], [inert]');return hiddenTrigger?{}:null},focus:()=>actions.push(['focus','trigger'])}}};
 const quizOwnsFocus=educationOpen&&educationQuizCamera;
 vm.runInNewContext(code,context);context.syncFocus();context.effect();assert.deepEqual(actions,[],'initial mount never steals focus');
 context.interiorMode=true;context.effect();assert.deepEqual(actions,initial?[]:quizOwnsFocus?[['disclosure',false]]:[['disclosure',false],['focus','inspector']]);
 actions.length=0;context.effect();assert.deepEqual(actions,[],'same mode/destination render never steals focus');
 context.educationOpen=!educationOpen;context.educationQuizCamera=!educationQuizCamera;context.syncFocus();context.effect();assert.deepEqual(actions,[],'switching quiz ownership without a mode transition never focuses');
 const latestQuizOwnsFocus=!educationOpen&&!educationQuizCamera;
 context.interiorMode=false;context.effect();assert.deepEqual(actions,hiddenTrigger||latestQuizOwnsFocus?[]:[['focus',detailOpen?'heading':'trigger']]);
 actions.length=0;context.effect();assert.deepEqual(actions,[]);transitionCases++;
}
assert.match(source,/ref=\{interiorInspectorRef\}\s+tabIndex=\{-1\}\s+className="interior-inspector"/);
console.log(`Interior exclusivity: ${visibilityCases} actual hidden/inert/aria conditions and ${transitionCases} mount/entry/repeat/exit sequences pass. No navigation commands supplied to actual effect. Browser geometry/layer access unverified.`);
