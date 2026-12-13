import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { AtlasPickGesture } from '../app/atlasNavigationIntent.ts';
import { galaxyById } from '../app/galaxies.ts';
import { nebulaNavigationRoutes, pickNebulaRoute, visibleNebulaRoutes } from '../app/nebulaNavigation.ts';

const routes = nebulaNavigationRoutes('horsehead-nebula');
assert.equal(routes[0].id, 'sgr-a');
assert.ok(routes.some((route) => route.id === 'orion-nebula'));
assert.ok(!routes.some((route) => route.id === 'horsehead-nebula'));
assert.equal(nebulaNavigationRoutes('ngc-604')[0].id, 'm33');
assert.equal(nebulaNavigationRoutes('atlas').length, 0);

const pinned = {...routes[0], x: 0.2, y: 0, z: 0.8};
assert.equal(pickNebulaRoute([pinned], 600, 400, 1000, 800), 'sgr-a');
assert.equal(pickNebulaRoute([pinned], 630, 400, 1000, 800), undefined);
assert.equal(pickNebulaRoute([{...pinned, z: 1.02}], 600, 400, 1000, 800), undefined);
assert.equal(visibleNebulaRoutes([{...pinned, x: 1}, {...pinned, y: 0.95}]).length, 0);

const file = ts.createSourceFile('GalaxyDomain.ts',
  fs.readFileSync(new URL('../app/GalaxyDomain.ts', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest, true);
const pointer = file.statements.filter(ts.isClassDeclaration)
  .flatMap((node) => [...node.members]).find((member) => member.name?.getText(file) === 'pointerUp');
assert.ok(pointer?.initializer);
const pointerCode = ts.transpileModule('pointer = ' + pointer.initializer.getText(file), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const event = { pointerId: 1, button: 0, isPrimary: true, clientX: 600, clientY: 400 };
function exercise({freeLook = true, end = event, drag = false, transit = null, projected = [pinned]} = {}) {
  const moves = [];
  const pickGesture = new AtlasPickGesture();
  const ctx = {galaxyById, pickNebulaRoute, pickGesture, active: true, transit,
    state: {view: 'horsehead-nebula'}, controls: {freeLook},
    canvas: {getBoundingClientRect: () => ({left: 0, top: 0, width: 1000, height: 800})},
    projectNebulaRoutes: () => projected,
    command: (request) => moves.push(request.id),
  };
  vm.runInNewContext(pointerCode, ctx);
  pickGesture.start(event);
  if (drag) pickGesture.move({...event, clientX: 635});
  ctx.pointer(end);
  return moves;
}
assert.deepEqual(exercise(), ['sgr-a']);
assert.deepEqual(exercise({freeLook: false}), ['sgr-a']);
assert.deepEqual(exercise({drag: true}), []);
assert.deepEqual(exercise({end: {...event, shiftKey: true}}), []);
assert.deepEqual(exercise({end: {...event, clientX: 700}}), []);
assert.deepEqual(exercise({transit: {}}), []);
assert.deepEqual(exercise({projected: []}), []);
console.log('Horsehead: real pointer handler admits labeled destinations in both camera modes, rejects drags, modifiers, blank sky, offscreen and in-flight clicks.');
