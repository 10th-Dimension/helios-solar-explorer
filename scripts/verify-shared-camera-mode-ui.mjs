import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
import * as jsx from 'react/jsx-runtime';
const source = (f) => fs.readFileSync(new URL('../'+f, import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source('app/CameraModeSwitch.tsx'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports, require(name) { assert.equal(name,'react/jsx-runtime'); return jsx; } });
const Switch = exports.default;
const flatten = (e) => !e || typeof e !== 'object' ? [] : Array.isArray(e) ? e.flatMap(flatten) : [e, ...flatten(e.props?.children)];
for (const scope of ['solar-local','universe']) for (const mode of ['orbit','free-roam',undefined]) {
  for (const available of [true,false]) {
    const calls=[], focus=[];
    const node=Switch({scope, mode, unavailable:!available, onChange: next=>calls.push(next)});
    const button=flatten(node).find(e=>e.type==='button');
    const desc=flatten(node).find(e=>e.props?.id===button.props['aria-describedby']);
    assert.equal(button.props.disabled,!available||!mode);
    assert.equal(button.props['aria-pressed'],mode==='free-roam'?true:mode==='orbit'?false:undefined);
    assert.match(desc.props.id,new RegExp('^'+scope));
    for (const detail of [0,1]) {
      button.props.onClick({detail,currentTarget:{ownerDocument:{querySelector(selector) {
        assert.equal(selector,scope==='universe'?'canvas[role="application"][aria-label^="3D Universe navigation"]':'canvas[aria-label="Solar System 3D navigation"]');
        return {focus(o){assert.equal(o.preventScroll,true);focus.push(calls.length);}};
      }}}});
    }
    if (available&&mode) {
      assert.deepEqual(calls,Array(2).fill(mode==='orbit'?'free-roam':'orbit'));
      assert.deepEqual(focus,[2]);
    } else { assert.deepEqual(calls,[]); assert.deepEqual(focus,[]); }
  }
}
const page = source('app/page.tsx'), galaxy = source('app/GalaxyNavigator.tsx'), css=source('app/menuPolish.css');
assert.equal([...page.matchAll(/<CameraModeSwitch\b/g)].length,1);
assert.equal([...galaxy.matchAll(/<CameraModeSwitch\b/g)].length,1);
assert.match(page,/\{!inUniverse && !sceneUnavailable && \(\s*<CameraModeSwitch\b[\s\S]*?scope="solar-local"[\s\S]*?mode=\{localCameraMode\?\.mode\}[\s\S]*?sequence: \(current\?\.sequence \?\? 0\) \+ 1/);
assert.match(page,/cameraModeRequest=\{cameraModeRequest\}\s*onCameraModeChange=\{setLocalCameraMode\}/);
assert.match(page,/!localCameraMode\?\.available/);
assert.match(css,/\.explore-hud nav\.scene-first-toolbar \.galaxy-camera-mode \{[^}]*min-height: 44px;/s);
assert.match(css,/\.scene-first-toolbar:has\(\.galaxy-camera-mode\) \{[^}]*flex-wrap: wrap;/s);
console.log('PASS: 12 shared camera states, pointer vs keyboard focus, single active toolbar and exact runtime binding. Layout assertions are source-only.');
