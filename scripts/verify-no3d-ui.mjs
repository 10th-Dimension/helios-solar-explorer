import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import * as education from '../app/education.ts';
import {SIRIUS_FIT,siriusRelativeAtBesselianEpoch,julianToBesselianEpoch} from '../app/siriusOrbit.ts';
import {majorMoons,moonSizeRatio} from '../app/majorMoons.ts';
import {EPOCH_LIMITS,motionAvailability} from '../app/epochPolicy.ts';
import {localStellarObjects,stellarObjects,stellarSystems,stellarSourceRecordHref} from '../app/stellar.ts';
import {AtlasPickGesture} from '../app/atlasNavigationIntent.ts';
import {nebulaNavigationRoutes} from '../app/nebulaNavigation.ts';
import {getDestinationSystemByAnchor} from '../app/destinationSystems.ts';
import * as galaxies from '../app/galaxies.ts';

// Production JSX/functions with controlled React hooks. This verifies fallback
// decisions and outcome gates; a real no-WebGL browser check remains separate.
function harness(file,name,globals={},localFunctions=[]){
 const ast=ts.createSourceFile(file,readFileSync(new URL('../app/'+file,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(fn);
 const states=[];let hook=0;
 const stateNames=fn.body.statements.filter(ts.isVariableStatement).flatMap(statement=>[...statement.declarationList.declarations]).filter(declaration=>ts.isCallExpression(declaration.initializer)&&declaration.initializer.expression.getText(ast)==='useState').map(declaration=>declaration.name.elements[0].name.getText(ast));
 const context=vm.createContext({...globals,exports:{},require:n=>{assert.equal(n,'react/jsx-runtime');return jsx;},
  useState(initial){const i=hook++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];},
  useRef:()=>({current:null}),useEffect(){},useLayoutEffect(){},useCallback:fn=>fn,queueMicrotask:fn=>fn(),
  window:{matchMedia:()=>({matches:true}),...globals.window},SourceInspector:()=>null,EducationResizeHandle:()=>null,
  WeatherPlayback:()=>null,PerformancePanel:()=>null,NearbyArchive:()=>null});
 const dependencies=localFunctions.map(local=>{
  const declaration=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===local);
  assert.ok(declaration, 'Find real helper '+local);
  return declaration.getText(ast);
 });
 vm.runInContext(ts.transpileModule([...dependencies,fn.getText(ast)].join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,context);
 const component=context.exports[name]??context.exports.default;assert.equal(typeof component,'function',`Find compiled component ${name}`);
 return {states,setState(name,value){const index=stateNames.indexOf(name);assert.ok(index>=0,`Find production state ${name}`);states[index]=value;},render(props){hook=0;return component(props);}};
}
const sharedCameraSwitch = harness('CameraModeSwitch.tsx','CameraModeSwitch').render;
function nodes(n,p,out=[]){if(!n||typeof n!=='object')return out;if(Array.isArray(n)){for(const c of n)nodes(c,p,out);return out;}if(n.type===sharedCameraSwitch)return nodes(sharedCameraSwitch(n.props),p,out);if(p(n))out.push(n);nodes(n.props?.children,p,out);return out;}
const text=n=>n==null||typeof n==='boolean'?'':Array.isArray(n)?n.map(text).join(''):typeof n==='object'?text(n.props?.children):String(n);
const button=(tree,label)=>nodes(tree,n=>n.type==='button'&&text(n)===label)[0];
// Old saved progress must remain valid, without reviving the classroom UI.
let stages = 0;
for (const lesson of education.lessons) {
  let state = education.educationReducer(education.initialEducationSession(), {
    type: 'start', lessonId: lesson.id,
  });
  for (const stage of lesson.stages) {
    assert.equal(education.currentEducationStage(state), stage);
    assert.ok(stage.accessibleAlternative.trim().length > 8);
    assert.equal(education.stageCanAdvance(state), false);
    if (stage.question) {
      const wrong = stage.question.options.find((o) => o.id !== stage.question.correctOptionId);
      const incorrect = education.educationReducer(state, { type: 'answer', optionId: wrong.id });
      assert.equal(education.stageCanAdvance(incorrect), false);
      const correct = education.educationReducer(incorrect, {
        type: 'answer', optionId: stage.question.correctOptionId,
      });
      assert.equal(education.stageCanAdvance(correct), true);
      assert.deepEqual(correct.observedStageIds, []);
      assert.ok(!correct.alternativeStageIds.includes(stage.id));
    }
    state = education.educationReducer(state, { type: 'alternative' });
    assert.ok(state.alternativeStageIds.includes(stage.id));
    if (stage.question) {
      state = education.educationReducer(state, {
        type: 'answer', optionId: stage.question.correctOptionId,
      });
    }
    assert.equal(education.stageCanAdvance(state), true);
    assert.deepEqual(state.observedStageIds, []);
    state = education.educationReducer(state, { type: 'next' });
    stages++;
  }
  assert.equal(state.status, 'completed');
  assert.deepEqual(education.parseEducationSession(JSON.stringify(state)), state);
}
const { verifyReadingMenus } = await import('./verify-education-menu-preservation.mjs');
verifyReadingMenus(true);

const scienceGlobals={SIRIUS_FIT,siriusRelativeAtBesselianEpoch,julianToBesselianEpoch,majorMoons,moonSizeRatio,EPOCH_LIMITS,motionAvailability,localStellarObjects,stellarObjects,stellarSystems,stellarSourceRecordHref,getDestinationSystemByAnchor};
const science=harness('ScienceTools.tsx','ScienceTools',scienceGlobals),calls=[];
const props={epoch:2026.81,busy:false,onEpoch(){},onWorld(){},onStar:id=>calls.push(id),sceneUnavailable:true};
const epochEvidence=science.render(props);
assert.equal(nodes(epochEvidence,n=>n.type==='a'&&text(n)==='Open catalog source')[0].props.href,'/source-record/barnards-star');
science.render(props);
for(const tab of ['Nearby systems','Sirius orbit']){
 calls.length=0;
 button(science.render(props), tab).props.onClick();
 let tree=science.render(props);
 assert.match(text(tree), /3D travel is unavailable/);
 if (tab === 'Nearby systems') {
   const links = nodes(tree, (n) => n.type === 'a' && text(n) === 'Catalog evidence');
   assert.deepEqual(links.map((n) => n.props.href),
     localStellarObjects.filter((o) => o.id !== 'sol').map((o) => stellarSourceRecordHref(o.id)));
 }
 const travel=nodes(tree,n=>n.type==='button'&&/^(Travel to system|Visit fitted Sirius system)$/.test(text(n)));
 assert.equal(travel.length,tab==='Nearby systems'?64:1);
 for(const node of travel){assert.equal(node.props.disabled,true);node.props.onClick();}assert.equal(calls.length,0);
 tree=science.render({...props,sceneUnavailable:false});
 for(const node of nodes(tree,n=>n.type==='button'&&/^(Travel to system|Visit fitted Sirius system)$/.test(text(n)))){assert.equal(node.props.disabled,false);node.props.onClick();}
 assert.deepEqual(calls, tab === 'Nearby systems' ?
   localStellarObjects.filter((o) => o.id !== 'sol').map((o) => o.id) : ['sirius-a']);
}
console.log('No-3D: ' + stages + ' legacy stages preserve saved progress. Current 9-story reader has written lessons/answers without false travel; all 64 science systems and Sirius disable only travel.');

// Render the actual GalaxyNavigator error-panel JSX in both failure states.
// Button calls are controlled component evidence, not real browser actions.
let reloads=0;
const galaxyCalls=[];
const galaxy=harness('GalaxyNavigator.tsx','GalaxyNavigator',{
 ...galaxies,AtlasPickGesture,nebulaNavigationRoutes,CameraModeSwitch:sharedCameraSwitch,window:{location:{reload(){reloads++;}}},
 portraitSources: JSON.parse(readFileSync(new URL('../data/galaxy-portrait-references.json',import.meta.url),'utf8')),
},['panelPrimaryReference','compactCatalogIds']);
const navigatorProps={
 minimalUi:false,scienceControlsOpen:false,labels:[],
 command:(...args)=>galaxyCalls.push(args),
 state:{...galaxies.galaxyHome,active:true,view:'atlas',error:'3D unavailable in fixture'},
};
for(const sceneUnavailable of [true,false]){
 const tree=galaxy.render({...navigatorProps,sceneUnavailable});
 const [panel]=nodes(tree,n=>n.props?.className==='galaxy-error');
 assert.ok(panel, 'Both failure states retain the recovery panel');
 assert.match(text(panel),/Destination facts and sources remain\s*readable/);
 assert.ok(button(tree,`Destinations ${galaxies.galaxyCatalog.length}`),'Destination selection remains present');
 const retry=button(panel,'Retry 3D');
 assert.equal(Boolean(retry),!sceneUnavailable,'Retry 3D is only a valid command when the renderer itself is available');
 galaxyCalls.length=0;
 const [mode]=nodes(tree,n=>n.props?.className==='galaxy-camera-mode');
 assert.ok(mode); assert.equal(mode.props.disabled,true);
 mode.props.onClick({detail:1,currentTarget:{ownerDocument:{querySelector(){assert.fail('Unavailable mode cannot focus canvas');}}}});
 assert.deepEqual(galaxyCalls,[]);
 if(retry)retry.props.onClick();
 assert.deepEqual(galaxyCalls,sceneUnavailable?[]:[['visit','atlas']]);
 button(panel,'Reload explorer').props.onClick();
 button(tree,'Return to saved view').props.onClick();
 assert.deepEqual(galaxyCalls.at(-1),['exit']);
}
assert.equal(reloads,2);
console.log('Universe recovery JSX: hard no-WebGL omits Retry; a Universe load error retains Retry for the same destination; both retain written facts, Reload and Return.');
