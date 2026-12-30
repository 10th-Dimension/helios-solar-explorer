import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import postcss from 'postcss';
import * as jsx from 'react/jsx-runtime';
import * as education from '../app/education.ts';
import * as science from '../app/science.ts';
import * as library from '../app/readingLibrary.ts';

const root = resolve(process.env.HELIOS_SUBJECT_ROOT ?? '.');
const read = (name) => readFileSync(resolve(root, 'app', name), 'utf8');
const referenceLabel = 'Scientific evidence for this selection';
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
const exportsOf = (file, hooks, extras = {}, modules = {}) => {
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
      if (name === './science') return science;
      if (name.endsWith('.css')) return {};
      if (Object.hasOwn(modules, name)) return modules[name];
      assert.fail(name);
    },
    exports,
    ...extras,
  });
  return exports;
};

// The live UI is read-through, not the retired classroom stage machine. Test
// the production library, panel and article callbacks; no simulated arrival
// counts as a browser test. The separate legacy reducer tests still exercise
// saved stages, explicit participation, correct-only advances and retries.
const lessons = library.readingTopics.flatMap((topic) => topic.lessons);
const expectedTrips = [
  'world:jupiter', 'world:venus', 'world:mars', 'world:jupiter', 'world:sun:2',
  'stellar:proxima-centauri', 'exoplanet:proxima-centauri-b',
  'galaxy:pillars-of-creation', 'galaxy:cosmic-cliffs', 'galaxy:m31',
  'galaxy:sgr-a', 'galaxy:m87-bh',
];
const tripId = (target) =>
  [target.kind, target.id, target.layerIndex].filter((v) => v !== undefined).join(':');

function educationHarness(sceneUnavailable, compact) {
  let index, slots, effects, articleKey, articleSlots;
  const panelSlots = [];
  const hooks = {
    useState(initial) {
      const storage = slots, i = index++;
      if (!(i in storage)) storage[i] = typeof initial === 'function' ? initial() : initial;
      return [storage[i], (value) => {
        storage[i] = typeof value === 'function' ? value(storage[i]) : value;
      }];
    },
    useRef(initial) {
      const i = index++;
      return slots[i] ??= { current: initial };
    },
    useLayoutEffect(fn, deps) {
      const i = index++, last = slots[i];
      if (!last || !deps || deps.length !== last.length ||
          deps.some((d, k) => !Object.is(d, last[k]))) effects.push(fn);
      slots[i] = deps;
    },
  };
  const old = education.educationReducer(education.initialEducationSession(), {
    type: 'start', lessonId: education.lessons[0].id,
  });
  const saved = JSON.stringify(education.educationReducer(old, { type: 'alternative' }));
  const storage = {
    getItem: (key) => key === education.EDUCATION_STORAGE_KEY ? saved : null,
    setItem() { assert.fail('Do not overwrite saved classroom history'); },
    removeItem() { assert.fail('Do not delete saved classroom history'); },
  };
  const revisits = [], focus = [], trips = [];
  let cancels = 0, closed = 0, slides = 0;
  let panel, article, workspace, heading;
  const dom = {
    localStorage: storage,
    window: {
      localStorage: storage,
      matchMedia(query) {
        assert.equal(query, '(max-width: 900px)');
        return { matches: compact };
      },
    },
    document: {
      getElementById(id) {
        const heading = list(article).find((n) => n.type === 'h3' && n.props.id === id);
        assert.equal(heading?.props.tabIndex, -1, 'Revisit must target a focusable lesson heading');
        return {
          scrollIntoView(options) { assert.equal(options.block, 'start'); slides++; },
          focus(options) { assert.ok(options.preventScroll); revisits.push(id); },
        };
      },
    },
  };
  const illustrations = exportsOf('NebulaLessonIllustrations.tsx', hooks);
  const readThrough = exportsOf('ReadThroughLesson.tsx', hooks, dom, {
    './readingLibrary': library,
    './NebulaLessonIllustrations': illustrations,
  });
  function EducationResizeHandle() {}
  const { EducationPanel } = exportsOf('EducationPanel.tsx', hooks, dom, {
    './ReadThroughLesson': readThrough,
    './EducationResizeHandle': { EducationResizeHandle },
  });
  const aside = { scrollTop: 0 };
  const reading = {
    scrollTop: 0,
    querySelectorAll(selector) {
      assert.equal(selector, '[data-reading-id]');
      return list(article).filter((n) => n.props?.['data-reading-id']).map((n) => ({
        dataset: { readingId: n.props['data-reading-id'] },
        focus() { focus.push(n.props['data-reading-id']); },
      }));
    },
  };
  const props = {
    onClose() { closed++; },
    onCancelNavigation() { cancels++; },
    onPresentQuestionTarget() { assert.fail('Questions must never move the camera'); },
    onNavigate(target) { assert.notEqual(target.kind, 'galaxy'); trips.push(tripId(target)); },
    onVisitGalaxy(id) { trips.push('galaxy:' + id); },
    onResize() {},
  };
  const render = (unavailable = sceneUnavailable) => {
    index = 0;
    slots = panelSlots;
    effects = [];
    panel = EducationPanel({ ...props, sceneUnavailable: unavailable });
    panel.props.ref.current = aside;
    workspace = cssClass(panel, 'education-reading');
    workspace.props.ref.current = reading;
    heading = list(panel).find((n) => n.type === 'h2');
    heading.props.ref.current = { focus() { focus.push('heading'); } };
    for (const n of list(panel).filter((n) => n.type === 'button' && n.props.ref)) {
      n.props.ref.current = { focus() { focus.push(text(n)); } };
    }
    const component = workspace.props.children;
    if (component.key !== articleKey) {
      articleKey = component.key;
      articleSlots = [];
    }
    index = 0;
    slots = articleSlots;
    article = component.type(component.props);
    for (const fn of effects) fn();
  };
  const escape = () => {
    let prevented = false, stopped = false;
    panel.props.onKeyDown({
      key: 'Escape',
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    assert.ok(prevented && stopped, 'Escape belongs to Education, not the camera');
    render();
  };
  const exit = () => list(panel).find((n) => n.props?.['aria-label'] === 'Exit education');
  const view = (expected) => {
    assert.equal(panel.props['data-view'], expected);
    const hidden = expected === 'minimized' || expected === 'scene';
    assert.equal(workspace.props.hidden, hidden);
    assert.equal(workspace.props.inert, hidden);
    assert.ok(exit(), 'A visible Exit stays in the header');
    assert.ok(list(cssClass(panel, 'education-header')).includes(exit()));
    assert.equal(workspace.props.tabIndex, expected === 'lesson' ? 0 : undefined);
    assert.equal(list(panel).filter((n) => n.type === EducationResizeHandle).length,
      expected === 'lesson' ? 1 : 0, 'Resize control is outside the scroll owner, only when reading');
    assert.ok(!list(article).some((n) => n.type === EducationResizeHandle));
  };
  const resetScroll = () => { aside.scrollTop = reading.scrollTop = 0; };
  const checkScroll = () => assert.deepEqual([aside.scrollTop, reading.scrollTop], [0, 231]);
  const cards = () => list(article).filter((n) => n.props?.['data-reading-id']);
  const questions = () => list(article).filter((n) => n.type === 'fieldset');
  const answers = () => list(article).filter((n) => n.type === 'input' && n.props.checked)
    .map((n) => [n.props.name, n.props.value]);
  const choose = (id) => {
    const card = cards().find((n) => n.props['data-reading-id'] === id);
    assert.equal(card.type, 'button');
    assert.ok(!card.props.disabled);
    card.props.onClick();
    render();
  };
  render();
  view('library');
  assert.equal(lessons.length, 9);
  assert.deepEqual(cards().map((n) => n.props['aria-label']), lessons.map((l) => l.title));
  assert.doesNotMatch(text(article), /Guided activities|Resume classroom/i);
  let attemptCount = 0;
  for (const [i, lesson] of lessons.entries()) {
    const previousTrips = trips.length, previousCancels = cancels;
    choose(lesson.id);
    view('lesson');
    assert.equal(focus.at(-1), 'heading');
    assert.equal(text(heading), lesson.title);
    assert.equal(workspace.props['aria-label'], 'Lesson workspace');
    assert.equal(aside.scrollTop, 0);
    assert.equal(reading.scrollTop, 0);
    assert.equal(text(cssClass(article, 'reading-intro')), lesson.introduction);
    assert.equal(Boolean(button(panel, 'Show current view')), !sceneUnavailable);
    const sections = list(article).filter((n) => n.type === 'section');
    assert.equal(sections.length, lesson.sections.length + 1);
    assert.equal(sections.at(-1), cssClass(article, 'reading-practice'),
      'Complete lesson and citations precede questions');
    for (const [j, section] of lesson.sections.entries()) {
      const ui = sections[j];
      assert.equal(ui.props['aria-labelledby'], 'reading-' + lesson.id + '-' + section.id);
      assert.equal(text(list(ui).find((n) => n.type === 'h3')), section.title);
      assert.deepEqual(list(ui).filter((n) => n.type === 'p').map(text), section.paragraphs);
      const links = list(cssClass(ui, 'reading-sources')).filter((n) => n.type === 'a');
      assert.ok(links.length);
      assert.equal(links.length, section.sources.length);
      for (const [k, link] of links.entries()) {
        assert.equal(link.props.href, section.sources[k].href);
        assert.equal(new URL(link.props.href).protocol, 'https:');
        assert.ok(text(link).includes(section.sources[k].label));
        assert.equal(link.props.rel, 'noopener noreferrer');
        assert.equal(link.props.target, '_blank');
      }
    }
    assert.equal(questions().length, 3);
    assert.deepEqual(lesson.questions.map((q) => q.tier), ['Foundation', 'Application', 'Challenge']);
    assert.deepEqual(answers(), []);
    for (const [j, q] of lesson.questions.entries()) {
      assert.ok(text(questions()[j]).includes(q.prompt));
      assert.equal(q.options.filter((o) => o.id === q.correct).length, 1);
      assert.equal(q.options.length, 3);
      for (const option of q.options) {
        const item = list(questions()[j]).find((n) => n.type === 'input' && n.props.value === option.id);
        assert.equal(item.props.type, 'radio');
        assert.ok(!item.props.disabled);
        item.props.onChange();
        render();
        const field = questions()[j];
        const selected = list(field).filter((n) => n.type === 'input' && n.props.checked);
        assert.equal(selected.length, 1);
        assert.equal(selected[0].props.value, option.id);
        const feedback = cssClass(field, option.id === q.correct ? 'reading-right' : 'reading-rethink');
        assert.ok(feedback && option.feedback && text(feedback).includes(option.feedback));
        assert.match(text(feedback), option.id === q.correct ? /^Correct\./ : /^Not quite\./);
        const source = lesson.sections.find((s) => s.id === q.sectionId);
        button(field, 'Revisit: ' + source.title).props.onClick();
        assert.equal(revisits.at(-1), 'reading-' + lesson.id + '-' + source.id);
        attemptCount++;
      }
    }
    const before = answers();
    assert.equal(before.length, 3);
    reading.scrollTop = 231;
    button(panel, 'Minimize').props.onClick();
    render();
    view('minimized');
    assert.equal(button(panel, 'Expand education').props['aria-expanded'], false);
    resetScroll();
    escape();
    view('lesson');
    assert.equal(focus.at(-1), 'Expand education');
    checkScroll();
    assert.deepEqual(answers(), before);
    button(panel, 'Minimize').props.onClick();
    render();
    button(panel, 'Expand education').props.onClick();
    render();
    view('lesson');
    if (!sceneUnavailable) {
      button(panel, 'Show current view').props.onClick();
      render();
      view('scene');
      resetScroll();
      escape();
      assert.equal(focus.at(-1), 'Read lesson');
      view('lesson');
      checkScroll();
    } else {
      // Losing the renderer while the scene is visible must reveal the same text.
      render(false);
      button(panel, 'Show current view').props.onClick();
      render(false);
      view('scene');
      resetScroll();
      render(true);
      view('lesson');
      assert.equal(button(panel, 'Show current view'), undefined);
      checkScroll();
    }
    assert.deepEqual(answers(), before);
    assert.equal(closed, 0);
    assert.equal(cancels, previousCancels);
    assert.equal(trips.length, previousTrips, 'Only explicit travel may move the camera');
    for (const section of lesson.sections) {
      const block = list(article).find((n) =>
        n.props?.['aria-labelledby'] === 'reading-' + lesson.id + '-' + section.id);
      const travel = cssClass(block, 'reading-scene');
      if (sceneUnavailable || !section.scene) {
        assert.equal(travel, undefined);
        if (section.scene) {
          workspace.props.children.props.onExplore(section.scene.target);
          assert.equal(trips.length, previousTrips, 'No stale navigation while 3D is unavailable');
        }
        continue;
      }
      assert.equal(travel.props.title, section.scene.label);
      assert.match(text(travel), /^Take me there/);
      const n = trips.length;
      travel.props.onClick();
      render();
      assert.equal(trips.length, n + 1);
      assert.equal(trips.at(-1), tripId(section.scene.target));
      if (compact || section.scene.target.kind === 'galaxy') {
        view('scene');
        resetScroll();
        button(panel, 'Read lesson').props.onClick();
        render();
      }
      view('lesson');
      checkScroll();
      assert.deepEqual(answers(), before);
    }
    const back = i % 2 === 0 ? button(article, '← All lessons') :
      button(article, 'Back to the lesson library');
    assert.ok(back && !back.props.disabled);
    back.props.onClick();
    render();
    view('library');
    assert.equal(focus.at(-1), lesson.id);
    assert.equal(cancels, previousCancels + 1);
  }
  assert.equal(attemptCount, 81);
  assert.equal(slides, attemptCount);
  assert.equal(revisits.length, attemptCount);
  assert.deepEqual(trips, sceneUnavailable ? [] : expectedTrips);
  choose(lessons[0].id);
  assert.deepEqual(answers(), [], 'Reopening a lesson starts a fresh, optional exercise');
  const beforeExit = cancels;
  escape();
  assert.equal(closed, 1);
  assert.equal(cancels, beforeExit + 1);
  exit().props.onClick();
  assert.equal(closed, 2);
  assert.equal(cancels, beforeExit + 2);
}

export function verifyReadingMenus(sceneUnavailable) {
  for (const compact of [false, true]) educationHarness(sceneUnavailable, compact);
  console.log('Education production JSX (' + (sceneUnavailable ? 'no 3D' : '3D enabled') +
    '): 9 read-through lessons, source links, 81 answer and revisit paths, 12 guarded or explicit routes, scroll, focus, Escape and Exit passed at both simulated widths.');
}
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  verifyReadingMenus(false);
  verifyReadingMenus(true);
}

// The Universe host hides non-Atlas children with !important. A mounted reader
// can therefore disappear in actual Chrome despite every React assertion passing.
const hostCss = postcss.parse(read('globals.css'));
const universeHider = hostCss.nodes.find(rule => rule.type === 'rule' && rule.selector.startsWith('.galaxy-active > :not(.space-stage)'));
assert.ok(universeHider?.selector.includes(':not(.education-panel)'), 'The Universe visibility guard must exempt the Education overlay');
assert.ok(universeHider.nodes.some(d => d.prop === 'display' && d.value === 'none' && d.important), 'Keep hiding unrelated explorer controls');
const universeArticleCover = hostCss.nodes.find(rule => rule.type === 'rule' && rule.selector.includes('.galaxy-active:has(> .education-panel:is('));
assert.ok(universeArticleCover?.selector.includes('[data-view="lesson"]') && universeArticleCover.selector.includes('[data-view="library"]') && !universeArticleCover.selector.includes('[data-view="scene"]'), 'Only open readings cover the Universe HUD, not the return bar');
assert.ok(hostCss.nodes.some(rule => rule.type === 'rule' && rule.selector.includes('.education-active:not(.galaxy-active):has(.education-panel[data-view="lesson"]) .space-stage > .solar-scene')), 'Opening a Universe lesson must not resize the Solar render window');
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

// The final higher-specificity rules supersede the short-screen fallback:
// the header must remain outside the one scrolling surface in landscape too.
const finalProperty = (suffix, name) => lessonLayout.nodes
  .filter((rule) => rule.type === 'rule' && rule.selector ===
    ".app-shell > .education-panel.education-polish[data-view='lesson']" + suffix)
  .map((rule) => property(rule, name)).filter(Boolean).at(-1);
assert.equal(finalProperty('', 'overflow'), 'hidden');
assert.equal(finalProperty(' > .education-reading', 'overflow'), 'auto');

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
  'Education/Sources: one reading scroll owner, nested Escape, lazy evidence details and selected source fields/URLs passed. No browser paint or input claimed.',
);
