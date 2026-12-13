import assert from 'node:assert/strict';
import {
  currentEducationStage,
  educationLessonComplete,
  educationReducer,
  educationStageComplete,
  initialEducationSession,
  lessons,
  parseEducationSession,
} from '../app/education.ts';

const blank = {
  worldId: null,
  layerIndex: null,
  stellarId: null,
  exoplanetId: null,
  compareOpen: false,
  interiorMode: false,
};
const observation = (target) =>
  target.kind === 'home'
    ? blank
    : target.kind === 'world'
      ? {
          ...blank,
          worldId: target.id,
          layerIndex: target.layerIndex ?? null,
          interiorMode: target.layerIndex !== undefined,
          compareOpen: Boolean(target.compare),
        }
      : target.kind === 'stellar'
        ? { ...blank, stellarId: target.id }
        : { ...blank, exoplanetId: target.id };
const completeStage = (state) => {
  const stage = currentEducationStage(state);
  state = educationReducer(state, { type: 'alternative' });
  return stage.question
    ? educationReducer(state, {
        type: 'answer',
        optionId: stage.question.options[0].id,
      })
    : state;
};

for (const lesson of lessons) {
  const started = educationReducer(initialEducationSession(), {
    type: 'start',
    lessonId: lesson.id,
  });
  let state = educationReducer(started, {
    type: 'select-stage',
    stageId: lesson.stages.at(-1).id,
  });
  assert.equal(
    state.stageIndex,
    lesson.stages.length - 1,
    'Every topic can be browsed immediately',
  );
  assert.deepEqual(state.answers, {});
  assert.deepEqual(state.observedStageIds, []);
  assert.deepEqual(state.alternativeStageIds, []);
  assert.equal(educationLessonComplete(state), false);
  assert.strictEqual(educationReducer(state, { type: 'complete' }), state);
  state = completeStage(state);
  assert.equal(educationStageComplete(state, lesson.stages.at(-1)), true);
  assert.strictEqual(
    educationReducer(state, { type: 'next' }),
    state,
    'A finished last stage cannot skip unfinished topics',
  );
  assert.strictEqual(
    educationReducer(state, { type: 'complete' }),
    state,
    'Explicit completion has the same all-stage guard',
  );
  assert.deepEqual(
    parseEducationSession(JSON.stringify(state)),
    state,
    'Direct browsing and partial progress survive hydration',
  );
  assert.strictEqual(
    educationReducer(state, {
      type: 'select-stage',
      stageId: 'invented-stage',
    }),
    state,
  );
  assert.strictEqual(
    educationReducer(state, {
      type: 'select-stage',
      stageId: lesson.stages.at(-1).id,
    }),
    state,
    'Repeated topic selection is idempotent',
  );
  const paused = educationReducer(state, { type: 'pause' });
  for (const action of [
    { type: 'select-stage', stageId: lesson.stages[0].id },
    { type: 'observe', observed: observation(lesson.stages.at(-1).target) },
    { type: 'complete' },
  ])
    assert.strictEqual(
      educationReducer(paused, action),
      paused,
      'Paused sessions cannot accrue completion evidence or browse',
    );
  state = educationReducer(parseEducationSession(JSON.stringify(paused)), {
    type: 'resume',
  });
  assert.equal(state.stageIndex, lesson.stages.length - 1);
  assert.deepEqual(state.answers, paused.answers);
  const library = educationReducer(state, { type: 'library' });
  assert.deepEqual(
    educationReducer(parseEducationSession(JSON.stringify(library)), {
      type: 'resume',
    }),
    state,
  );
  // Reverse order verifies that the final completed topic need not be the last
  // numbered stage. Participation remains distinct from answer accuracy.
  for (const stage of lesson.stages.slice(0, -1).reverse()) {
    state = educationReducer(state, {
      type: 'select-stage',
      stageId: stage.id,
    });
    state = completeStage(state);
  }
  assert.equal(state.stageIndex, 0);
  assert.equal(educationLessonComplete(state), true);
  state = educationReducer(state, { type: 'complete' });
  assert.equal(state.status, 'completed');
  assert.equal(
    state.stageIndex,
    lesson.stages.length - 1,
    'Completion retains the existing persisted format',
  );
  assert.deepEqual(parseEducationSession(JSON.stringify(state)), state);
  const retake = educationReducer(state, { type: 'retake-questions' });
  assert.equal(educationLessonComplete(retake), false);
  assert.deepEqual(retake.alternativeStageIds, state.alternativeStageIds);
  assert.deepEqual(retake.completedLessonIds, state.completedLessonIds);
  assert.strictEqual(
    educationReducer(retake, { type: 'complete' }),
    retake,
    'Historical completion cannot finish a new unanswered attempt',
  );
  // A late arrival for a different target cannot complete the newly selected topic.
  const distinct = lesson.stages.find(
    (stage) =>
      JSON.stringify(stage.target) !== JSON.stringify(lesson.stages[0].target),
  );
  let early = educationReducer(started, {
    type: 'observe',
    observed: observation(lesson.stages[0].target),
  });
  assert.ok(early.observedStageIds.includes(lesson.stages[0].id));
  if (distinct) {
    early = educationReducer(early, {
      type: 'select-stage',
      stageId: distinct.id,
    });
    const late = educationReducer(early, {
      type: 'observe',
      observed: observation(lesson.stages[0].target),
    });
    assert.equal(late.observedStageIds.includes(distinct.id), false);
    assert.equal(educationStageComplete(late, distinct), false);
  }
}
console.log(
  'Education polish: free/repeated/invalid topic browsing, all-stage completion, reverse-order participation, partial/completed storage, pause/resume/library, retakes and early/late observations passed for every lesson.',
);
await import('./verify-education-menu-preservation.mjs');
