import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import postcss from 'postcss';
import * as jsx from 'react/jsx-runtime';
import * as education from '../app/education.ts';
import * as science from '../app/science.ts';

const root = resolve(process.env.HELIOS_SUBJECT_ROOT ?? '.');
const read = (name) => readFileSync(resolve(root, 'app', name), 'utf8');
const referenceLabel = 'Scientific evidence for this stage';
const list = (tree) =>
  !tree || typeof tree !== 'object'
    ? []
    : Array.isArray(tree)
      ? tree.flatMap(list)
      : [tree, ...list(tree.props?.children)];
const text = (tree) =>
  tree == null || typeof tree === 'boolean'
    ? ''
    : Array.isArray(tree)
      ? tree.map(text).join('')
      : typeof tree === 'object'
        ? text(tree.props?.children)
        : String(tree);
const cssClass = (tree, name) =>
  list(tree).find((n) => n.props?.className === name);
const button = (tree, label) =>
  list(tree).find((n) => n.type === 'button' && text(n).trim() === label);
const exportsOf = (file, hooks, extras = {}) => {
  const source = read(file),
    exports = {};
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  runInNewContext(compiled.outputText, {
    require(name) {
      if (name === 'react') return hooks;
      if (name === 'react/jsx-runtime') return jsx;
      if (name === './education') return education;
      if (name === './science') return science;
      if (name.endsWith('.css')) return {};
      if (name === './SourceInspector') return { SourceInspector() {} };
      if (name === './EducationResizeHandle')
        return { EducationResizeHandle() {} };
      assert.fail(name);
    },
    exports,
    ...extras,
  });
  return exports;
};

const lesson = education.lessons.find((l) => l.stages.some((s) => s.question));
const stage = lesson.stages.find((s) => s.question);
let initial = education.educationReducer(education.initialEducationSession(), {
  type: 'start',
  lessonId: lesson.id,
});
initial = education.educationReducer(initial, {
  type: 'select-stage',
  stageId: stage.id,
});
initial = education.educationReducer(initial, { type: 'alternative' });
initial = education.educationReducer(initial, {
  type: 'answer',
  optionId: stage.question.options[0].id,
});

function educationHarness(sceneUnavailable, shortScreen = false) {
  let panelOwnsScroll = shortScreen;
  const slots = new Map(),
    namedRefs = new Map();
  const src = ts.createSourceFile(
    'EducationPanel.tsx',
    read('EducationPanel.tsx'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const panel = src.statements.find(
    (s) => ts.isFunctionDeclaration(s) && s.name?.text === 'EducationPanel',
  );
  const declarationNames = (hook) =>
    panel.body.statements
      .filter(ts.isVariableStatement)
      .flatMap((s) => [...s.declarationList.declarations])
      .filter(
        (d) =>
          ts.isCallExpression(d.initializer) &&
          d.initializer.expression.getText(src) === hook,
      )
      .map((d) =>
        ts.isArrayBindingPattern(d.name)
          ? d.name.elements[0].name.getText(src)
          : d.name.getText(src),
      );
  const stateNames = declarationNames('useState'),
    refNames = declarationNames('useRef');
  slots.set('loaded', true);
  slots.set('session', initial);
  let s = 0,
    r = 0,
    layout,
    frame,
    paused,
    closeCalls = 0,
    cancelCalls = 0,
    observed,
    effects = [];
  const presentations = [], learners = [];
  const hooks = {
    useState(defaultValue) {
      const name = stateNames[s++];
      assert.ok(name);
      if (!slots.has(name))
        slots.set(
          name,
          typeof defaultValue === 'function' ? defaultValue() : defaultValue,
        );
      return [
        slots.get(name),
        (value) => {
          slots.set(
            name,
            typeof value === 'function' ? value(slots.get(name)) : value,
          );
        },
      ];
    },
    useRef(initialValue) {
      const name = refNames[r++];
      assert.ok(name);
      if (!namedRefs.has(name)) namedRefs.set(name, { current: initialValue });
      return namedRefs.get(name);
    },
    useCallback: (fn) => fn,
    useEffect(fn) { effects.push(fn); },
    useLayoutEffect(fn) {
      layout = fn;
    },
  };
  const e = exportsOf('EducationPanel.tsx', hooks, {
    window: {
      localStorage: {
        setItem(key, raw) {
          assert.equal(key, education.EDUCATION_STORAGE_KEY);
          paused = JSON.parse(raw);
        },
      },
      matchMedia: () => ({ matches: false }),
      getComputedStyle: () => ({ overflowY: panelOwnsScroll ? 'visible' : 'auto' }),
    },
    requestAnimationFrame(fn) {
      frame = fn;
      return 1;
    },
    cancelAnimationFrame() {},
    queueMicrotask(fn) {
      fn();
    },
  });
  const render = () => {
    s = 0;
    r = 0;
    effects = [];
    return e.EducationPanel({
      sceneUnavailable,
      observed,
      onPresentQuestionTarget(target) { presentations.push(target); },
      onClose() {
        closeCalls++;
      },
      onCancelNavigation() {
        cancelCalls++;
      },
      onNavigate(target) { learners.push(target); },
      onResize() {},
    });
  };
  let tree = render();
  const reading = {
    scrollTop: panelOwnsScroll ? 0 : 231,
    getBoundingClientRect: () => ({ top: 200 - aside.scrollTop }),
    scrollTo({ top }) {
      this.scrollTop = top;
    },
  };
  const aside = {
    scrollTop: panelOwnsScroll ? 247 : 0,
    clientTop: 1,
    getBoundingClientRect: () => ({ top: 100 }),
    scrollTo({ top }) {
      this.scrollTop = top;
    },
  };
  let focus = 0,
    focusSummary = 0,
    scroll = 0;
  const readDetails = {
    open: false,
    scrollIntoView() {
      scroll++;
    },
    querySelector(s) {
      assert.equal(s, 'summary');
      return {
        focus() {
          focusSummary++;
        },
      };
    },
  };
  namedRefs.get('readingRef').current = reading;
  namedRefs.get('panelRef').current = aside;
  namedRefs.get('readRef').current = readDetails;
  const minimize = button(tree, 'Minimize');
  assert.ok(minimize, 'Education has a non-pausing Minimize action');
  namedRefs.get('minimizeToggleRef').current = {
    focus() {
      focus++;
    },
  };
  const readingNode = () =>
    list(tree).find((n) => n.props?.id === 'education-reading');

  assert.equal(readingNode().props.tabIndex, 0, 'Visible lesson workspace is keyboard-scrollable');
  assert.equal(readingNode().props['aria-label'], 'Lesson workspace');
  const readingNodes = list(readingNode());
  const regions = ['education-workspace-nav','education-flow','education-stage','education-check-section','education-footer','education-teacher-tools'];
  const positions = regions.map((name) =>
    readingNodes.findIndex((n) => n.props?.className?.split(' ').includes(name)));
  assert.ok(positions.every((p,i) => p >= 0 && (i === 0 || p > positions[i - 1])),
    'One reading surface owns section navigation, Check, progression and then optional teacher tools');
  assert.equal(cssClass(readingNode(),'education-stage-map').props.hidden,true,'Stage Map remains opt-in');
  assert.equal(cssClass(readingNode(),'education-resize-handle'),undefined,'Desktop resize stays outside scrolling lesson');
  const expectAnswered = () =>
    assert.equal(
      list(readingNode()).find(
        (n) =>
          n.type === 'input' && n.props.value === initial.answers[stage.id],
      ).props.checked,
      true,
    );
  minimize.props.onClick();
  tree = render();
  layout();
  assert.equal(tree.props['data-view'], 'minimized');
  assert.equal(readingNode().props.hidden, true);
  assert.equal(readingNode().props.inert, true);
  assert.equal(cssClass(tree, 'education-footer'), undefined);
  assert.equal(button(tree, 'Expand education').props['aria-expanded'], false);
  assert.equal(slots.get('session'), initial);
  assert.equal(
    cancelCalls,
    0,
    'Minimize does not cancel an owned stage action',
  );
  expectAnswered();
  reading.scrollTop = 0;
  aside.scrollTop = 0;
  let prevented = 0;
  tree.props.onKeyDown({
    key: 'Escape',
    stopPropagation() {},
    preventDefault() {
      prevented++;
    },
  });
  tree = render();
  layout();
  assert.equal(prevented, 1);
  assert.equal(focus, 1);
  assert.equal(tree.props['data-view'], 'lesson');
  assert.equal(readingNode().props.inert, false);
  assert.deepEqual([reading.scrollTop, aside.scrollTop], shortScreen ? [0, 247] : [231, 0]);
  assert.equal(closeCalls, 0);
  assert.equal(paused, undefined);
  expectAnswered();
  if (!sceneUnavailable) {
    button(tree, 'View scene').props.onClick();
    tree = render();
    layout();
    assert.equal(tree.props['data-view'], 'scene');
    reading.scrollTop = 0;
    aside.scrollTop = 0;
    panelOwnsScroll = !shortScreen; // Rotate or zoom while the scene is shown.
    button(tree, 'Read lesson').props.onClick();
    tree = render();
    layout();
    assert.equal(tree.props['data-view'], 'lesson');
    assert.deepEqual([reading.scrollTop, aside.scrollTop], shortScreen ? [148, 0] : [0, 330]);
    expectAnswered();
  }

  let questionScrolls = 0, questionFocuses = 0;
  namedRefs.get('checkRef').current = { scrollIntoView({block}) { assert.equal(block,'start'); questionScrolls++; } };
  namedRefs.get('questionRef').current = {
    querySelector() { return { focus(options) { assert.equal(options,undefined,'Allow browser to reveal newly focused answer'); questionFocuses++; } }; },
  };
  const checkNavigation = list(cssClass(tree,'education-flow')).find((n) => n.type==='button'&&text(n).includes('Check'));
  checkNavigation.props.onClick();
  tree=render();frame();
  assert.equal(questionScrolls,1);assert.equal(questionFocuses,1);
  button(tree,'Retry question').props.onClick();
  assert.equal(questionFocuses,2);
  slots.set('session',initial);
  tree=render();
  const readNavigation = list(tree).find(
    (n) => n.type === 'button' && text(n).trim() === '02 Read',
  );
  assert.ok(readNavigation);
  readNavigation.props.onClick();
  tree = render();
  frame();
  assert.equal(readDetails.open, true);
  assert.equal(focusSummary, 1);
  assert.equal(scroll, 1);
  const explanation = cssClass(tree, 'education-read-section');
  assert.equal(explanation.type, 'details');
  assert(text(explanation).includes(stage.explanation));
  explanation.props.onKeyDown({
    key: 'Escape',
    currentTarget: readDetails,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(readDetails.open, false);
  assert.equal(focusSummary, 2);
  button(tree, 'Pause lesson').props.onClick();
  tree = render();
  assert.equal(slots.get('session').status, 'paused');
  button(tree, 'Resume lesson').props.onClick();
  tree = render();
  expectAnswered();
  assert.equal(slots.get('session').stageIndex, initial.stageIndex);
  const progress = list(tree).filter((node) => node.type === 'progress');
  assert.equal(progress.length, 1);
  assert.equal(progress[0].props.max, lesson.stages.length);
  assert.equal(progress[0].props.value, 1);
  const back = cssClass(tree, 'education-back-link');
  assert.ok(back && button(tree, 'Lesson library'), 'Both library routes work');
  back.props.onClick();
  tree = render();
  assert.equal(tree.props['data-view'], 'library');
  assert.equal(slots.get('session').stageIndex, initial.stageIndex);
  assert.deepEqual(slots.get('session').answers, initial.answers);
  const cards = list(tree).filter((n) => n.props?.className === 'education-lesson-card');
  assert.equal(cards.length, education.lessons.length);
  const guide = cssClass(tree, 'education-teacher-guide');
  assert.equal(guide.type, 'details');
  for (const title of ['Before class', 'During class', 'After class'])
    assert(text(guide).includes(title));
  for (const name of ['TEACHER_GUIDE.md', 'STUDENT_GUIDE.md']) {
    const link = list(guide).find((n) => n.type === 'a' &&
      n.props.href === 'https://github.com/10th-Dimension/helios-solar-explorer/blob/main/docs/education/' + name);
    assert.equal(link?.props.target, '_blank');
    assert.equal(link.props.rel, 'noreferrer');
  }
  let guideFocus = 0, guideStop = 0;
  const openGuide = { open: true, querySelector: () => ({ focus() { guideFocus++; } }) };
  guide.props.onKeyDown({ key: 'Escape', currentTarget: openGuide, preventDefault() {}, stopPropagation() { guideStop++; } });
  assert.equal(openGuide.open, false);
  assert.equal(guideFocus, 1);
  assert.equal(guideStop, 1);
  assert.equal(closeCalls, 0, 'Escape in guide does not exit Education');
  const resume = cssClass(tree, 'education-resume');
  assert.equal(
    resume.props['aria-label'],
    'Continue ' + lesson.title + ', stage ' + (initial.stageIndex + 1) + ' of ' + lesson.stages.length,
  );
  assert.ok(text(resume).includes('Stage ' + (initial.stageIndex + 1) + ' of ' + lesson.stages.length));
  resume.props.onClick();
  tree = render();
  expectAnswered();
  assert.equal(slots.get('session').stageIndex, initial.stageIndex);
  const exit = list(tree).find(
    (n) =>
      n.props?.['aria-label'] ===
      'Pause education and return to free exploration',
  );
  exit.props.onClick();
  assert.equal(closeCalls, 1);
  assert.equal(paused.status, 'paused');
  assert.deepEqual(paused.answers, initial.answers);


  // Exercise the real Check radio and footer for the reported Planets case.
  const planets = education.getEducationLesson('inside-the-planets');
  const mantle = planets.stages[0];
  slots.set('session',education.educationReducer(education.initialEducationSession(),{type:'start',lessonId:planets.id}));
  tree=render();
  const next = () => cssClass(tree,'education-next');
  const pick = (id) => list(tree).find((n) => n.type==='input'&&n.props.value===id).props.onChange();
  assert.equal(next().props.disabled,true);
  const wrong=mantle.question.options.find((o)=>o.id!==mantle.question.correctOptionId);
  pick(wrong.id);tree=render();
  assert.equal(next().props.disabled,true,'Wrong without Explore remains explicitly incomplete');
  pick(mantle.question.correctOptionId);tree=render();
  assert.equal(next().props.disabled,false,'Correct seismic-waves answer alone enables the visible Next button');
  assert.ok(text(cssClass(tree,'education-feedback correct')).includes('You can continue'));
  const explore = list(cssClass(tree,'education-flow')).find((n)=>n.type==='button'&&text(n).includes('Explore'));
  assert.match(text(explore),/scene or written alternative/);
  assert.doesNotMatch(text(explore),/recorded/);
  assert.deepEqual(slots.get('session').observedStageIds,[]);
  assert.deepEqual(slots.get('session').alternativeStageIds,[]);
  next().props.onClick();tree=render();
  assert.equal(slots.get('session').stageIndex,1);
  let finish=education.educationReducer(education.initialEducationSession(),{type:'start',lessonId:planets.id});
  for (const item of planets.stages) {
    finish=education.educationReducer(finish,{type:'answer',optionId:item.question.correctOptionId});
    if(item!==planets.stages.at(-1)) finish=education.educationReducer(finish,{type:'next'});
  }
  slots.set('session',finish);tree=render();
  assert.equal(next().props.disabled,false);
  assert.equal(text(next()).trim(),'Complete lesson');
  next().props.onClick();tree=render();
  assert.equal(slots.get('session').attemptCompleted,true);
  const completion=cssClass(tree,'education-complete');
  assert.match(text(completion),/Scene observations recorded: 0. Written alternatives used: 0./);
  assert.match(text(completion),/Questions correct:\s*4 of 4/);

  const clickCheck = () => list(cssClass(tree,'education-flow')).find((n)=>n.type==='button'&&text(n).includes('Check')).props.onClick();
  const runObserved = () => {
    const effect = effects.find((fn) => /type: ['"]observe['"]/.test(String(fn)));
    assert.ok(effect,'Prefer the actual passive observation hook');
    effect();
  };
  // Re-enter the exact reported quiz at stage one with no prior scene visit.
  slots.set('session',education.educationReducer(education.initialEducationSession(),{type:'start',lessonId:planets.id}));
  tree=render();
  presentations.length=0;
  clickCheck();tree=render();layout();frame();
  assert.deepEqual(presentations,sceneUnavailable?[]:[mantle.target]);
  clickCheck();tree=render();layout();frame();
  assert.deepEqual(presentations,sceneUnavailable?[]:[mantle.target],'Repeating the same Check does not retrigger');
  if(!sceneUnavailable){
    observed={worldId:'earth',layerIndex:2,interiorMode:true};
    tree=render();layout();runObserved();
    assert.deepEqual(slots.get('session').observedStageIds,[],'Automatic exact arrival cannot earn Explore credit');
  }
  pick(mantle.question.correctOptionId);tree=render();layout();
  assert.deepEqual(presentations,sceneUnavailable?[]:[mantle.target],'Answering cannot retrigger a camera');
  button(tree,'Minimize').props.onClick();tree=render();layout();
  button(tree,'Expand education').props.onClick();tree=render();layout();
  assert.deepEqual(presentations,sceneUnavailable?[]:[mantle.target],'Minimize/Expand never restarts the camera');
  next().props.onClick();tree=render();layout();
  assert.deepEqual(presentations,sceneUnavailable?[]:[mantle.target,planets.stages[1].target],'Next in Check presents the next exact question');
  button(tree,'Previous').props.onClick();tree=render();layout();
  if(!sceneUnavailable){
    assert.deepEqual(presentations,[mantle.target,planets.stages[1].target,mantle.target],'Previous in Check presents the prior exact question once');
    const visit=cssClass(tree,'education-travel');assert.ok(visit);
    visit.props.onClick();tree=render();layout();runObserved();
    assert.deepEqual(learners,[mantle.target]);
    assert.deepEqual(slots.get('session').observedStageIds,[mantle.id],'Explicit Explore can acknowledge an already settled exact target');
    assert.equal(presentations.length,3,'Explicit Explore is not an automatic camera action');
    next().props.onClick();tree=render();layout();
    assert.equal(presentations.length,3,'After Explore, next is ordinary lesson browsing until Check is selected again');
    // Pausing or browsing the map revokes ownership before an arrival.
    observed=undefined;
    clickCheck();tree=render();layout();
    const launched=presentations.length;
    const cancels=cancelCalls;
    button(tree,'Pause lesson').props.onClick();tree=render();layout();
    assert.ok(cancelCalls>cancels,'Pause cancels the previous flight');
    button(tree,'Resume lesson').props.onClick();tree=render();layout();
    assert.equal(presentations.length,launched,'Resume must not auto-relaunch');
    clickCheck();tree=render();layout();
    assert.equal(presentations.length,launched+1,'Explicit Check reacquires the canceled request');
    clickCheck();tree=render();layout();
    assert.equal(presentations.length,launched+1,'Same live Check does not start another request');
    const mapButton=(index)=>{
      cssClass(tree,'education-outline-toggle').props.onClick();tree=render();layout();
      const map=cssClass(tree,'education-stage-map');
      list(map).filter((n)=>n.type==='button')[index].props.onClick();tree=render();layout();
    };
    mapButton(0);mapButton(1);
    assert.equal(presentations.length,launched+1,'Browsing topics does not issue automatic checks');
    clickCheck();tree=render();layout();
    assert.equal(presentations.length,launched+2,'Reenter Check after visiting the map reacquires the interrupted target');
    assert.deepEqual(slots.get('session').observedStageIds,[mantle.id],'Reacquisition retains legitimate original evidence only');
  }
}

educationHarness(false);
educationHarness(true);
educationHarness(false, true);
educationHarness(true, true);

const lessonLayout = postcss.parse(read('heliosEducation.css'));
const findRule=(container,part)=>container.nodes.find((r)=>r.type==='rule'&&r.selector.includes("[data-view='lesson']")&&r.selector.endsWith(part));
const property=(rule,name)=>rule?.nodes.find((d)=>d.type==='decl'&&d.prop===name)?.value;
assert.equal(property(findRule(lessonLayout,"> .education-reading"),'overflow'),'auto');
assert.equal(property(findRule(lessonLayout,"[data-view='lesson']"),'overflow'),'hidden');
assert.equal(property(findRule(lessonLayout,".education-stage-map"),'max-height'),'none');
assert.equal(property(findRule(lessonLayout,".education-stage-map"),'overflow'),'visible');
assert.equal(property(findRule(lessonLayout,".education-workspace-nav"),'position'),'static');
const shortLesson = lessonLayout.nodes.find((item)=>item.type==='atrule'&&item.name==='media'&&item.params.includes('max-height: 520px'));
assert.equal(property(findRule(shortLesson,"> .education-reading"),'overflow'),'visible');
assert.equal(property(findRule(shortLesson,"[data-view='lesson']"),'overflow'),'auto');

class FakeElement {
  constructor(nearest) {
    this.nearest = nearest;
  }
  closest() {
    return this.nearest;
  }
}
let opened = false;
const source = exportsOf(
  'SourceInspector.tsx',
  {
    useState: () => [
      opened,
      (value) => {
        opened = value;
      },
    ],
  },
  { Element: FakeElement },
);
const chosen = science.claimRegistry.find(
  (claim) => claim.limitations.length > 0,
);
const sources = () =>
  source.SourceInspector({ claimIds: [chosen.id], label: referenceLabel });
let tree = sources();
assert.equal(
  cssClass(tree, 'source-inspector-body'),
  undefined,
  'Unopened evidence stays lazy',
);
assert(text(tree).includes('1 claim'));
const outer = {
  open: true,
  contains(value) {
    return value === inner;
  },
  querySelector() {
    return { focus() {} };
  },
};
let nestedFocus = 0;
const inner = {
  open: true,
  querySelector() {
    return {
      focus() {
        nestedFocus++;
      },
    };
  },
};
tree.props.onToggle({ currentTarget: outer, target: outer });
tree = sources();
const compact = cssClass(tree, 'scientific-claim');
const details = cssClass(compact, 'claim-source-list');
assert(text(compact).includes(chosen.title));
assert(
  text(details).includes(science.confidenceExplanations[chosen.confidence]),
);
for (const limit of chosen.limitations) assert(text(details).includes(limit));
for (const id of chosen.sourceIds) {
  const evidence = science.scientificSources[id];
  const a = list(details).find(
    (n) => n.type === 'a' && n.props.href === evidence.url,
  );
  assert.ok(a, id);
  assert.equal(a.props.rel, 'noopener noreferrer');
  assert(text(details).includes(evidence.scope));
  assert(text(details).includes(evidence.publishedOn ?? 'Not recorded'));
}
let stopped = 0;
tree.props.onKeyDown({
  key: 'Escape',
  currentTarget: outer,
  target: new FakeElement(inner),
  preventDefault() {},
  stopPropagation() {
    stopped++;
  },
});
assert.equal(inner.open, false);
assert.equal(outer.open, true);
assert.equal(nestedFocus, 1);
assert.equal(stopped, 1);
outer.open = false;
tree.props.onToggle({ currentTarget: outer, target: outer });
assert.equal(
  cssClass(sources(), 'source-inspector-body'),
  undefined,
  'Explicitly closing the outer evidence pane keeps the prior lazy-unmount behavior',
);
console.log(
  'Education/Sources component: lesson/fallback minimize-expand and Escape preserve scroll, answers and stage; optional depth, pause/resume/Exit storage and all selected evidence fields/URLs remain reachable. No browser events or geometry claimed.',
);
