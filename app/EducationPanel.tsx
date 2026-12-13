'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import './education-polish.css';
import './heliosEducation.css';
import { EducationResizeHandle } from './EducationResizeHandle';
import { SourceInspector } from './SourceInspector';
import {
  EDUCATION_STORAGE_KEY,
  currentEducationStage,
  educationReducer,
  educationStageComplete,
  educationLessonComplete,
  educationTargetLabel,
  getEducationLesson,
  initialEducationSession,
  lessons,
  parseEducationSession,
  stageCanAdvance,
  type EducationAction,
  type EducationObserved,
  type EducationSession,
  type EducationStage,
  type EducationTarget,
} from './education';

export type EducationPanelProps = {
  onClose: () => void;
  onNavigate: (target: EducationTarget) => void;
  onPresentQuestionTarget?: (target: EducationTarget) => void;
  homeResetVersion?: number;
  onCancelNavigation: (nextQuestionTarget?: EducationTarget) => void;
  observed?: EducationObserved;
  sceneUnavailable?: boolean;
  onResize: (width: number) => void;
};

export function EducationPanel({
  onClose,
  onNavigate,
  onPresentQuestionTarget,
  homeResetVersion = 0,
  onCancelNavigation,
  observed,
  onResize,
  sceneUnavailable = false,
}: EducationPanelProps) {
  function dismissReadingDisclosure(event: KeyboardEvent<HTMLDetailsElement>) {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      !event.currentTarget.open
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget
      .querySelector('summary')
      ?.focus({ preventScroll: true });
    event.currentTarget.open = false;
  }

  const [session, setSession] = useState<EducationSession>(
    initialEducationSession,
  );
  const [sceneView, setSceneView] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [manualExploreRevision, setManualExploreRevision] = useState(0);
  const checkPresentationActive = useRef(false);
  const handledHomeResetVersion = useRef(homeResetVersion);
  const lastQuestionPresentation = useRef<{
    stageId: string;
    targetKey: string;
  } | null>(null);
  const previewOnlyStageIds = useRef<Set<string> | null>(null);
  const sceneActive = sceneView && !sceneUnavailable;
  const readingHidden = minimized || sceneActive;
  const sceneToggleRef = useRef<HTMLButtonElement>(null);
  const minimizeToggleRef = useRef<HTMLButtonElement>(null);
  const readingPositionRef = useRef<{
    owner: 'reading' | 'panel';
    top: number;
    offset: number;
  } | null>(null);
  const outlineToggleRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingLessonId, setPendingLessonId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const questionRef = useRef<HTMLFieldSetElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const alternativeFocusStageRef = useRef<string | null>(null);
  const checkRef = useRef<HTMLElement>(null);
  const jumpFrameRef = useRef<number | null>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const exploreRef = useRef<HTMLElement>(null);
  const readRef = useRef<HTMLDetailsElement>(null);
  const alternativeRef = useRef<HTMLDetailsElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const getReadingScrollOwner = useCallback(() => {
    const reading = readingRef.current;
    const panel = panelRef.current;
    if (reading && window.getComputedStyle(reading).overflowY !== 'visible')
      return reading;
    return panel ?? reading;
  }, []);
  const readingOffsetInPanel = useCallback(() => {
    const reading = readingRef.current;
    const panel = panelRef.current;
    return reading && panel
      ? reading.getBoundingClientRect().top -
          panel.getBoundingClientRect().top +
          panel.scrollTop -
          panel.clientTop
      : 0;
  }, []);
  const dispatch = useCallback(
    (
      action: EducationAction,
      continueChecking = false,
      nextQuestionTarget?: EducationTarget,
    ) => {
      if (
        [
          'start',
          'select-stage',
          'complete',
          'pause',
          'next',
          'back',
          'resume',
          'library',
          'clear',
          'retake-questions',
        ].includes(action.type)
      ) {
        // Stage-map browsing and lesson controls leave Check. The in-lesson
        // Previous/Next controls may carry an already-selected Check forward.
        if (
          action.type !== 'next' &&
          action.type !== 'back' &&
          !continueChecking
        )
          checkPresentationActive.current = false;
        // A canceled request no longer represents what the camera will show.
        // A new Check may reacquire it; repeating Check without cancellation still dedupes.
        lastQuestionPresentation.current = null;
        onCancelNavigation(
          checkPresentationActive.current &&
            !sceneUnavailable &&
            onPresentQuestionTarget
            ? nextQuestionTarget
            : undefined,
        );
        if (jumpFrameRef.current !== null)
          cancelAnimationFrame(jumpFrameRef.current);
        readingPositionRef.current = null;
        setSceneView(false);
        setOutlineOpen(false);
      }
      setSession((current) => educationReducer(current, action));
      if (action.type === 'retake-questions' || action.type === 'select-stage')
        queueMicrotask(() => {
          getReadingScrollOwner()?.scrollTo({ top: 0 });
          headingRef.current?.focus({ preventScroll: true });
        });
    },
    [
      getReadingScrollOwner,
      onCancelNavigation,
      onPresentQuestionTarget,
      sceneUnavailable,
    ],
  );

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    // Defer the browser-only storage read until after the first client paint.
    // Cancellation prevents reopening a panel from receiving an old hydration task.
    const timer = window.setTimeout(() => {
      try {
        setSession(
          parseEducationSession(
            window.localStorage.getItem(EDUCATION_STORAGE_KEY),
          ),
        );
      } catch {
        setStorageAvailable(false);
      }
      setLoaded(true);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      if (jumpFrameRef.current !== null)
        cancelAnimationFrame(jumpFrameRef.current);
      if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus();
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(
        EDUCATION_STORAGE_KEY,
        JSON.stringify(session),
      );
    } catch {
      queueMicrotask(() => setStorageAvailable(false));
    }
  }, [loaded, session]);

  const lesson = getEducationLesson(session.lessonId);
  const stage = currentEducationStage(session);
  const stageId = stage?.id;
  const observedWorld = observed?.worldId;
  const observedLayer = observed?.layerIndex;
  const observedStellar = observed?.stellarId;
  const observedPlanet = observed?.exoplanetId;
  const observedComparison = observed?.compareOpen;
  const observedInterior = observed?.interiorMode;
  const hasObservation = observed !== undefined;

  useEffect(() => {
    const automaticPreview = () =>
      stageId && previewOnlyStageIds.current?.has(stageId);
    if (!loaded || !hasObservation || automaticPreview()) return;
    let cancelled = false;
    // The scene reports arrival asynchronously; acknowledge once per changed
    // observation rather than during render or on each animation frame.
    queueMicrotask(() => {
      if (!cancelled && !automaticPreview())
        dispatch({
          type: 'observe',
          observed: {
            worldId: observedWorld ?? null,
            layerIndex: observedLayer ?? null,
            stellarId: observedStellar ?? null,
            exoplanetId: observedPlanet ?? null,
            compareOpen: observedComparison ?? false,
            interiorMode: observedInterior ?? false,
          },
        });
    });
    return () => {
      cancelled = true;
    };
  }, [
    loaded,
    hasObservation,
    manualExploreRevision,
    stageId,
    session.status,
    observedWorld,
    observedLayer,
    observedStellar,
    observedPlanet,
    observedComparison,
    observedInterior,
    dispatch,
  ]);

  useEffect(() => {
    if (loaded && !readingPositionRef.current) {
      headingRef.current?.focus({ preventScroll: true });
      getReadingScrollOwner()?.scrollTo({ top: 0 });
    }
  }, [
    getReadingScrollOwner,
    loaded,
    session.lessonId,
    session.stageIndex,
    session.status,
  ]);
  useEffect(() => {
    if (confirmClear) deleteButtonRef.current?.focus();
  }, [confirmClear]);
  useEffect(() => {
    if (pendingLessonId) startButtonRef.current?.focus();
  }, [pendingLessonId]);

  useEffect(() => {
    if (sceneActive) sceneToggleRef.current?.focus();
  }, [sceneActive]);

  const rememberReadingPosition = () => {
    if (readingHidden) return;

    const owner = getReadingScrollOwner();
    if (!owner) return;
    readingPositionRef.current = {
      owner: owner === readingRef.current ? 'reading' : 'panel',
      top: owner.scrollTop,
      offset: readingOffsetInPanel(),
    };
  };

  const closeAndSave = useCallback(() => {
    const paused = educationReducer(session, { type: 'pause' });
    try {
      if (loaded)
        window.localStorage.setItem(
          EDUCATION_STORAGE_KEY,
          JSON.stringify(paused),
        );
    } catch {
      /* The in-memory session remains usable until this panel closes. */
    }
    onCancelNavigation();
    onClose();
  }, [onClose, onCancelNavigation, session, loaded]);

  const alternativeRecorded = Boolean(
    stageId && session.alternativeStageIds.includes(stageId),
  );
  const interactionDone = Boolean(
    alternativeRecorded ||
    (stageId && session.observedStageIds.includes(stageId)),
  );
  const selectedAnswer = stage ? session.answers[stage.id] : undefined;
  const correct = Boolean(
    stage?.question && selectedAnswer === stage.question.correctOptionId,
  );
  const showLibrary = session.status === 'library' || !lesson;
  const completedStageCount =
    lesson?.stages.filter((item) => educationStageComplete(session, item))
      .length ?? 0;
  const canAdvance = stageCanAdvance(session);
  const allStagesDone = educationLessonComplete(session);
  const continueStage = (
    action: EducationAction,
    destination?: EducationStage,
  ) => {
    dispatch(
      action,
      true,
      destination?.question ? destination.target : undefined,
    );
  };
  const firstUnfinished = lesson?.stages.find(
    (item) => !educationStageComplete(session, item),
  );
  const presentQuizQuestion = useCallback(() => {
    if (
      !checkPresentationActive.current ||
      !loaded ||
      sceneUnavailable ||
      session.status !== 'active' ||
      !onPresentQuestionTarget ||
      !stage?.question
    )
      return;
    const previous = lastQuestionPresentation.current;
    if (previous?.stageId === stage.id) return;
    const targetKey = JSON.stringify(stage.target);
    lastQuestionPresentation.current = { stageId: stage.id, targetKey };
    if (previous?.targetKey === targetKey) {
      if (previewOnlyStageIds.current?.has(previous.stageId))
        (previewOnlyStageIds.current ??= new Set()).add(stage.id);
      return;
    }
    // Arm the guard before the presentation callback; camera snapshots are
    // not evidence until the learner explicitly chooses the Explore action.
    (previewOnlyStageIds.current ??= new Set()).add(stage.id);
    onPresentQuestionTarget(stage.target);
  }, [
    loaded,
    onPresentQuestionTarget,
    sceneUnavailable,
    session.status,
    stage,
  ]);

  useLayoutEffect(() => {
    if (handledHomeResetVersion.current !== homeResetVersion) {
      handledHomeResetVersion.current = homeResetVersion;
      checkPresentationActive.current = false;
      lastQuestionPresentation.current = null;
      if (jumpFrameRef.current !== null) {
        cancelAnimationFrame(jumpFrameRef.current);
        jumpFrameRef.current = null;
      }
    }
    if (!readingHidden) presentQuizQuestion();
    const position = readingPositionRef.current;
    if (!readingHidden && position) {
      const owner = getReadingScrollOwner();
      if (owner) {
        // If the viewport crossed the short-screen breakpoint while hidden,
        // translate the saved position relative to the same lesson contents.
        const panelOwnsScroll = owner === panelRef.current;
        const sameOwner = panelOwnsScroll === (position.owner === 'panel');
        const contentTop =
          position.top - (position.owner === 'panel' ? position.offset : 0);
        const top = sameOwner
          ? position.top
          : contentTop + (panelOwnsScroll ? readingOffsetInPanel() : 0);
        owner.scrollTo({ top: Math.max(0, top) });
        readingPositionRef.current = null;
      }
    }

    const requestedStage = alternativeFocusStageRef.current;
    if (requestedStage === null) return;
    alternativeFocusStageRef.current = null;
    if (
      requestedStage !== stageId ||
      !alternativeRecorded ||
      readingHidden ||
      session.status !== 'active'
    )
      return;

    // The alternative button itself becomes disabled after this commit.
    if (!canAdvance) {
      const answer = questionRef.current?.querySelector<HTMLInputElement>(
        'input[type="radio"]:not(:disabled)',
      );
      if (answer) {
        checkRef.current?.scrollIntoView({
          block: 'start',
          behavior: 'instant',
        });
        answer.focus();
        return;
      }
    }
    const next = nextButtonRef.current;
    if (next && !next.disabled) next.focus();
    else headingRef.current?.focus();
  }, [
    alternativeRecorded,
    canAdvance,
    getReadingScrollOwner,
    homeResetVersion,
    presentQuizQuestion,
    readingHidden,
    readingOffsetInPanel,
    session.status,
    stageId,
  ]);

  const jumpTo = (part: 'explore' | 'read' | 'check' | 'alternative') => {
    checkPresentationActive.current =
      part === 'check' &&
      Boolean(stage?.question) &&
      !sceneUnavailable &&
      Boolean(onPresentQuestionTarget);
    if (checkPresentationActive.current) presentQuizQuestion();
    setSceneView(false);
    // Wait until the reading workspace has been made visible before focusing it.
    if (jumpFrameRef.current !== null)
      cancelAnimationFrame(jumpFrameRef.current);
    jumpFrameRef.current = requestAnimationFrame(() => {
      jumpFrameRef.current = null;
      if (part === 'alternative' && alternativeRef.current)
        alternativeRef.current.open = true;
      if (part === 'read' && readRef.current) readRef.current.open = true;
      const target =
        part === 'check'
          ? checkRef.current
          : part === 'read'
            ? readRef.current
            : part === 'alternative'
              ? alternativeRef.current
              : exploreRef.current;
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (part === 'check')
        (
          questionRef.current?.querySelector('input') ?? checkRef.current
        )?.focus();
      else if (part === 'alternative')
        alternativeRef.current
          ?.querySelector('summary')
          ?.focus({ preventScroll: true });
      else if (part === 'read')
        readRef.current
          ?.querySelector('summary')
          ?.focus({ preventScroll: true });
      else target?.focus({ preventScroll: true });
    });
  };
  const visitStage = () => {
    if (!stage) return;
    checkPresentationActive.current = false;
    if (previewOnlyStageIds.current?.delete(stage.id))
      setManualExploreRevision((revision) => revision + 1);
    onNavigate(stage.target);
    if (
      !sceneUnavailable &&
      window.matchMedia('(max-width: 900px)').matches &&
      !(stage.target.kind === 'world' && stage.target.compare)
    ) {
      rememberReadingPosition();
      setSceneView(true);
    }
  };
  const requestStart = (lessonId: string) => {
    const hasProgress =
      session.observedStageIds.length > 0 ||
      session.alternativeStageIds.length > 0 ||
      Object.keys(session.answers).length > 0;
    if (lesson && hasProgress && !session.attemptCompleted)
      setPendingLessonId(lessonId);
    else dispatch({ type: 'start', lessonId });
  };

  return (
    <aside
      className="education-panel education-polish"
      ref={panelRef}
      aria-label="Education Mode"
      data-view={
        minimized
          ? 'minimized'
          : showLibrary
            ? 'library'
            : sceneActive
              ? 'scene'
              : 'lesson'
      }
      data-education-panel="true"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          if (minimized) {
            setMinimized(false);
            minimizeToggleRef.current?.focus();
          } else if (pendingLessonId) {
            setPendingLessonId(null);
            headingRef.current?.focus();
          } else if (confirmClear) {
            setConfirmClear(false);
            headingRef.current?.focus();
          } else if (outlineOpen && !sceneActive) {
            setOutlineOpen(false);
            outlineToggleRef.current?.focus();
          } else if (sceneActive) setSceneView(false);
          else closeAndSave();
        }
      }}
    >
      {!showLibrary && !readingHidden && (
        <EducationResizeHandle onResize={onResize} />
      )}
      <header className="education-header">
        <div>
          <span>HELIOS · EDUCATION</span>
          <h2
            title={sceneActive ? lesson?.title : undefined}
            ref={
              showLibrary || session.status !== 'active'
                ? headingRef
                : undefined
            }
            tabIndex={-1}
          >
            {showLibrary
              ? 'Lesson library'
              : session.status === 'completed'
                ? 'Lesson complete'
                : lesson.title}
          </h2>
          {minimized && stage && lesson && session.status === 'active' && (
            <small className="education-minimized-stage">
              Stage {session.stageIndex + 1} of {lesson.stages.length}
            </small>
          )}
        </div>
        <div className="education-header-actions">
          {!minimized &&
            !sceneUnavailable &&
            !showLibrary &&
            session.status === 'active' && (
              <button
                type="button"
                ref={sceneToggleRef}
                aria-expanded={!sceneActive}
                aria-controls="education-reading"
                onClick={() => {
                  checkPresentationActive.current = false;
                  rememberReadingPosition();
                  setSceneView((value) => !value);
                }}
              >
                {sceneActive ? 'Read lesson' : 'View scene'}
              </button>
            )}
          <button
            type="button"
            ref={minimizeToggleRef}
            aria-expanded={!minimized}
            onClick={() => {
              rememberReadingPosition();
              setMinimized((value) => !value);
            }}
          >
            {minimized ? 'Expand education' : 'Minimize'}
          </button>
          {!minimized && (
            <button
              type="button"
              onClick={closeAndSave}
              aria-label="Pause education and return to free exploration"
            >
              Exit ×
            </button>
          )}
        </div>
      </header>

      {!minimized &&
        sceneActive &&
        stage &&
        lesson &&
        session.status === 'active' && (
          <section
            className="education-scene-guide"
            aria-label="Current scene task"
          >
            <span className="education-eyebrow">
              Stage {session.stageIndex + 1} / {lesson.stages.length} ·{' '}
              {stage.title}
            </span>
            <p>{stage.instruction}</p>
            <div>
              <span role="status">
                {interactionDone
                  ? 'Exploration recorded.'
                  : 'Use the scene or written alternative.'}
              </span>
              <button
                type="button"
                onClick={() =>
                  jumpTo(
                    interactionDone
                      ? stage.question
                        ? 'check'
                        : 'read'
                      : 'alternative',
                  )
                }
              >
                {interactionDone
                  ? stage.question
                    ? 'Go to question'
                    : 'Continue reading'
                  : 'Use text instead'}
              </button>
            </div>
          </section>
        )}
      <div
        id="education-reading"
        className="education-reading"
        ref={readingRef}
        hidden={readingHidden}
        inert={readingHidden}
        role={
          !showLibrary && session.status === 'active' ? 'region' : undefined
        }
        aria-label={
          !showLibrary && session.status === 'active'
            ? 'Lesson workspace'
            : undefined
        }
        tabIndex={
          !readingHidden && !showLibrary && session.status === 'active'
            ? 0
            : undefined
        }
      >
        {!showLibrary &&
          !readingHidden &&
          session.status === 'active' &&
          lesson &&
          stage && (
            <div className="education-workspace-nav">
              <button
                type="button"
                className="education-back-link"
                onClick={() => dispatch({ type: 'library' })}
              >
                <span aria-hidden="true">&larr;</span> All lessons
              </button>
              <button
                type="button"
                className="education-outline-toggle"
                ref={outlineToggleRef}
                aria-expanded={outlineOpen}
                aria-controls="education-stage-map"
                onClick={() => setOutlineOpen((value) => !value)}
              >
                <span>
                  <strong>
                    Stage {session.stageIndex + 1} of {lesson.stages.length}
                  </strong>
                  <span>
                    {completedStageCount} complete · Browse every topic
                  </span>
                </span>
                <span aria-hidden="true">{outlineOpen ? '−' : '+'}</span>
              </button>
              <div className="education-progress education-progress-at-top">
                <label htmlFor="education-stage-progress">
                  {completedStageCount} of {lesson.stages.length} stages
                  complete
                </label>
                <progress
                  id="education-stage-progress"
                  max={lesson.stages.length}
                  value={completedStageCount}
                />
              </div>
              <nav
                id="education-stage-map"
                className="education-stage-map"
                aria-label="Lesson stage map"
                hidden={!outlineOpen}
              >
                <p>
                  Explore in any order. A correct answer completes a stage. You
                  can also explore or use the written alternative and make any
                  valid attempt. A stop without a question needs Explore.
                </p>
                <ol>
                  {lesson.stages.map((item, index) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={stage.id === item.id ? 'step' : undefined}
                        data-complete={educationStageComplete(session, item)}
                        onClick={() =>
                          dispatch({ type: 'select-stage', stageId: item.id })
                        }
                      >
                        <span
                          className="education-stage-number"
                          aria-hidden="true"
                        >
                          {educationStageComplete(session, item)
                            ? '✓'
                            : String(index + 1).padStart(2, '0')}
                        </span>
                        <span>
                          {item.title}
                          <small>
                            {educationStageComplete(session, item)
                              ? 'Complete'
                              : session.observedStageIds.includes(item.id) ||
                                  session.alternativeStageIds.includes(item.id)
                                ? 'Question remaining'
                                : item.question
                                  ? 'Explore + check'
                                  : 'Explore this stop'}
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
              <nav
                className="education-flow"
                aria-label="Current stage sections"
              >
                <button type="button" onClick={() => jumpTo('explore')}>
                  <span aria-hidden="true">{interactionDone ? '✓' : '01'}</span>{' '}
                  Explore
                  <span className="sr-only">
                    {interactionDone
                      ? ', recorded'
                      : ', scene or written alternative'}
                  </span>
                </button>
                <button type="button" onClick={() => jumpTo('read')}>
                  <span aria-hidden="true">02</span> Read
                </button>
                <button type="button" onClick={() => jumpTo('check')}>
                  <span aria-hidden="true">
                    {(stage.question ? selectedAnswer : interactionDone)
                      ? '✓'
                      : '03'}
                  </span>{' '}
                  Check
                  <span className="sr-only">
                    {stage.question
                      ? selectedAnswer
                        ? ', attempted'
                        : ', answer required'
                      : ', no question at this stop'}
                  </span>
                </button>
              </nav>
            </div>
          )}
        {!loaded ? (
          <p role="status">Loading local lesson progress…</p>
        ) : showLibrary ? (
          <div className="education-library">
            <div className="education-intro">
              <p>Explore the cosmos, one lesson at a time.</p>
              <span>
                Try a scene task or its written alternative, read the
                explanation, and check your understanding.
              </span>
            </div>
            {lesson && (
              <button
                type="button"
                className="education-resume"
                aria-label={
                  session.attemptCompleted
                    ? 'Review completion: ' + lesson.title
                    : 'Continue ' +
                      lesson.title +
                      ', stage ' +
                      (session.stageIndex + 1) +
                      ' of ' +
                      lesson.stages.length
                }
                onClick={() => {
                  setPendingLessonId(null);
                  dispatch({ type: 'resume' });
                }}
              >
                <span className="education-resume-copy">
                  <small>
                    {session.attemptCompleted
                      ? 'Completed lesson'
                      : 'Start where you left off'}
                  </small>
                  <strong>{lesson.title}</strong>
                  <span>
                    {session.attemptCompleted
                      ? 'Review your completion'
                      : 'Stage ' +
                        (session.stageIndex + 1) +
                        ' of ' +
                        lesson.stages.length}
                  </span>
                </span>
                <span className="education-resume-action" aria-hidden="true">
                  {session.attemptCompleted ? 'Review' : 'Continue'} &rarr;
                </span>
              </button>
            )}
            {pendingLessonId && (
              <section
                className="education-clear-confirm"
                aria-label="Confirm changing lesson"
              >
                <p>
                  Start {getEducationLesson(pendingLessonId)?.title}? This
                  restarts the current unfinished lesson progress. Previously
                  completed lessons stay marked complete.
                </p>
                <button
                  type="button"
                  ref={startButtonRef}
                  onClick={() => {
                    dispatch({ type: 'start', lessonId: pendingLessonId });
                    setPendingLessonId(null);
                  }}
                >
                  Start and replace current progress
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingLessonId(null);
                    headingRef.current?.focus();
                  }}
                >
                  Keep current lesson
                </button>
              </section>
            )}
            <details
              className="education-teacher-guide"
              onKeyDown={dismissReadingDisclosure}
            >
              <summary>
                <strong>Teacher guide</strong>
                <span>Classroom setup, discussion prompts, and answer key</span>
              </summary>
              <ol className="education-classroom-steps">
                <li>
                  <strong>Before class</strong>
                  <span>
                    Choose a lesson and try both the scene and written routes on
                    the device learners will use.
                  </span>
                </li>
                <li>
                  <strong>During class</strong>
                  <span>
                    Ask what students observed and what the model leaves out.
                    Open each stage&apos;s scientific evidence to discuss the
                    difference.
                  </span>
                </li>
                <li>
                  <strong>After class</strong>
                  <span>
                    Use Teacher tools &amp; retries to retake questions or start
                    fresh for the next learner. Progress stays in this browser,
                    not a gradebook.
                  </span>
                </li>
              </ol>
              <div className="education-resource-links">
                <a
                  href="https://github.com/10th-Dimension/helios-solar-explorer/blob/main/docs/education/TEACHER_GUIDE.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Teacher guide &amp; answer key ↗
                </a>
                <a
                  href="https://github.com/10th-Dimension/helios-solar-explorer/blob/main/docs/education/STUDENT_GUIDE.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Student guide ↗
                </a>
              </div>
            </details>
            <div className="education-lesson-list">
              {lessons.map((item, lessonIndex) => {
                const isCurrent =
                  session.lessonId === item.id && !session.attemptCompleted;
                const actionLabel = isCurrent
                  ? 'Resume lesson'
                  : session.completedLessonIds.includes(item.id)
                    ? 'Restart lesson'
                    : 'Start lesson';
                return (
                  <article
                    className="education-lesson-card"
                    key={item.id}
                    data-lesson={item.id}
                  >
                    <div className="education-lesson-art" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <b />
                    </div>
                    <div className="education-card-heading">
                      <span className="education-eyebrow">
                        {String(lessonIndex + 1).padStart(2, '0')} /{' '}
                        {item.stages.length} stages
                        {session.completedLessonIds.includes(item.id)
                          ? ' / Completed'
                          : ''}
                      </span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                    <button
                      type="button"
                      className="education-card-start"
                      aria-label={`${actionLabel}: ${item.title}`}
                      onClick={() =>
                        isCurrent
                          ? dispatch({ type: 'resume' })
                          : requestStart(item.id)
                      }
                    >
                      {actionLabel}
                      <span aria-hidden="true">↗</span>
                    </button>
                    <details>
                      <summary>About this journey</summary>
                      <small>{item.level}</small>
                      <h4>Learning objectives</h4>
                      <ul>
                        {item.objectives.map((objective) => (
                          <li key={objective}>{objective}</li>
                        ))}
                      </ul>
                    </details>
                  </article>
                );
              })}
            </div>
            <p className="education-storage-note">
              {storageAvailable
                ? 'Progress stays only in this browser. No account, name or student tracking is required.'
                : 'Browser storage is unavailable. You can finish a lesson now, but closing this panel may lose progress.'}
            </p>
            <details className="education-guidance">
              <summary>First visit? Controls and alternatives</summary>
              <p>
                Drag to orbit; scroll or pinch to approach. Use the lesson’s
                scene button to travel. An interior stage opens the existing
                cutaway. Use its labeled layers to inspect a region. Keyboard
                and screen-reader users can complete every stage through the
                written alternative and knowledge checks below. Escape pauses
                and exits Education.
              </p>
              <p>
                Scene colors, body sizes, spacing and travel times are teaching
                transforms. Inspect the scientific evidence whenever a claim
                needs context.
              </p>
            </details>
            {!confirmClear ? (
              <button
                type="button"
                className="education-clear"
                onClick={() => setConfirmClear(true)}
              >
                Delete saved lesson progress
              </button>
            ) : (
              <div className="education-clear-confirm">
                <p>Delete lesson progress from this browser?</p>
                <button
                  type="button"
                  ref={deleteButtonRef}
                  onClick={() => {
                    try {
                      window.localStorage.removeItem(EDUCATION_STORAGE_KEY);
                    } catch {
                      /* No storage is also safe. */
                    }
                    dispatch({ type: 'clear' });
                    setConfirmClear(false);
                    headingRef.current?.focus();
                  }}
                >
                  Delete progress
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    headingRef.current?.focus();
                  }}
                >
                  Keep progress
                </button>
              </div>
            )}
          </div>
        ) : session.status === 'paused' ? (
          <section className="education-paused">
            <h3>Paused at stage {session.stageIndex + 1}</h3>
            <p>
              The scene remains available. Resume when you are ready; your
              lesson does not depend on where the camera currently points.
            </p>
            <button type="button" onClick={() => dispatch({ type: 'resume' })}>
              Resume lesson
            </button>
            <button type="button" onClick={() => dispatch({ type: 'library' })}>
              Choose a lesson
            </button>
          </section>
        ) : session.status === 'completed' ? (
          <section className="education-complete" role="status">
            <h3>{lesson.title}</h3>
            <p>You completed {lesson.stages.length} stages.</p>
            <p>
              Scene observations recorded: {session.observedStageIds.length}.
              Written alternatives used: {session.alternativeStageIds.length}.
            </p>
            <p>
              Questions correct:{' '}
              {
                lesson.stages.filter(
                  (item) =>
                    item.question &&
                    session.answers[item.id] === item.question.correctOptionId,
                ).length
              }{' '}
              of {lesson.stages.filter((item) => item.question).length}.
              Finishing a journey records participation, not a perfect score.
            </p>
            <button
              type="button"
              onClick={() => dispatch({ type: 'retake-questions' })}
            >
              Retake lesson questions
            </button>
            <ul>
              {lesson.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
            <button type="button" onClick={() => dispatch({ type: 'library' })}>
              Choose another lesson
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'start', lessonId: lesson.id })}
            >
              Restart this lesson
            </button>
            <button type="button" onClick={closeAndSave}>
              Continue free exploration
            </button>
          </section>
        ) : stage ? (
          <section
            className="education-stage"
            aria-labelledby="education-stage-title"
          >
            <h3 id="education-stage-title" ref={headingRef} tabIndex={-1}>
              {stage.title}
            </h3>
            <section
              className="education-explore-section"
              ref={exploreRef}
              tabIndex={-1}
              aria-label="Explore this stage"
            >
              <h4 className="education-section-label">01 / Your task</h4>
              <p className="education-instruction">{stage.instruction}</p>
              {sceneUnavailable && stage.target.kind !== 'home' ? (
                <p role="status" className="education-scene-unavailable">
                  3D rendering is unavailable. Read the written alternative
                  below, then choose &quot;Use this alternative for this
                  stage.&quot; No visual visit will be recorded.
                </p>
              ) : (
                <button
                  type="button"
                  className="education-travel"
                  onClick={visitStage}
                >
                  {educationTargetLabel(stage.target)}{' '}
                  <span aria-hidden="true">↗</span>
                </button>
              )}
              <p className="education-interaction" role="status">
                {interactionDone
                  ? alternativeRecorded
                    ? 'Written alternative recorded for this stage.'
                    : 'Scene interaction reached.'
                  : 'Visit the scene target, or use the written alternative, before continuing.'}
              </p>
              <details
                ref={alternativeRef}
                key={`${stage.id}-${sceneUnavailable ? 'text' : 'scene'}`}
                open={sceneUnavailable || undefined}
                className="education-alternative"
                onKeyDown={dismissReadingDisclosure}
              >
                <summary>Read a nonvisual alternative</summary>
                <p>{stage.accessibleAlternative}</p>
                <button
                  type="button"
                  onClick={() => {
                    alternativeFocusStageRef.current = stage.id;
                    dispatch({ type: 'alternative' });
                  }}
                  disabled={alternativeRecorded}
                >
                  Use this alternative for this stage
                </button>
              </details>
            </section>
            <details
              className="education-read-section"
              key={stage.id}
              ref={readRef}
              aria-label="Read the explanation"
              onKeyDown={dismissReadingDisclosure}
            >
              <summary className="education-section-label">
                02 / Explanation and sources
              </summary>
              <div>
                <p>{stage.explanation}</p>
                <SourceInspector
                  key={stage.id}
                  claimIds={stage.claimIds}
                  label="Scientific evidence for this stage"
                />
              </div>
            </details>
            <section
              ref={checkRef}
              tabIndex={-1}
              className="education-check-section"
              aria-label="Check your understanding"
            >
              <h4 className="education-section-label">
                03 / Check your understanding
              </h4>
              {stage.question ? (
                <fieldset className="education-question" ref={questionRef}>
                  <legend>{stage.question.prompt}</legend>
                  {stage.question.options.map((option) => (
                    <label key={option.id}>
                      <input
                        type="radio"
                        name={stage.question!.id}
                        value={option.id}
                        checked={selectedAnswer === option.id}
                        onChange={() =>
                          dispatch({ type: 'answer', optionId: option.id })
                        }
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                  {selectedAnswer && (
                    <div
                      className={`education-feedback ${correct ? 'correct' : 'retry'}`}
                      role="status"
                    >
                      <strong>
                        {correct
                          ? 'Correct. You can continue.'
                          : interactionDone
                            ? 'Not quite. You can retry or go to the next stage.'
                            : 'Not quite. Try another answer, or complete Explore using the scene or written alternative.'}
                      </strong>
                      <p>{stage.question.explanation}</p>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!selectedAnswer}
                    onClick={() => {
                      dispatch({ type: 'retry-question' });
                      questionRef.current?.querySelector('input')?.focus();
                    }}
                  >
                    Retry question
                  </button>
                </fieldset>
              ) : (
                <p className="education-no-question">
                  No question at this stop. Explore the target or record its
                  written alternative, then continue your journey.
                </p>
              )}
            </section>
          </section>
        ) : null}
        {!readingHidden &&
          !showLibrary &&
          session.status === 'active' &&
          stage &&
          lesson && (
            <footer className="education-footer">
              <div className="education-actions">
                <button
                  type="button"
                  disabled={session.stageIndex === 0}
                  onClick={() =>
                    continueStage(
                      { type: 'back' },
                      lesson.stages[session.stageIndex - 1],
                    )
                  }
                >
                  Previous
                </button>
                <button
                  type="button"
                  ref={nextButtonRef}
                  className="education-next"
                  disabled={!canAdvance}
                  onClick={() => {
                    if (allStagesDone) dispatch({ type: 'complete' });
                    else if (
                      session.stageIndex === lesson.stages.length - 1 &&
                      firstUnfinished
                    )
                      continueStage(
                        {
                          type: 'select-stage',
                          stageId: firstUnfinished.id,
                        },
                        firstUnfinished,
                      );
                    else
                      continueStage(
                        { type: 'next' },
                        lesson.stages[session.stageIndex + 1],
                      );
                  }}
                >
                  {allStagesDone
                    ? 'Complete lesson'
                    : session.stageIndex === lesson.stages.length - 1
                      ? 'Continue unfinished stage'
                      : 'Next stage →'}
                </button>
              </div>
              {!canAdvance && (
                <button
                  type="button"
                  className="education-next-hint"
                  onClick={() =>
                    jumpTo(!interactionDone ? 'alternative' : 'check')
                  }
                >
                  {!interactionDone
                    ? stage.question
                      ? selectedAnswer
                        ? 'Open the written alternative to continue with this attempt, or try another answer.'
                        : 'Open the written alternative and try an answer, or answer correctly to continue.'
                      : 'Open the written alternative or explore the target to continue.'
                    : 'Choose an answer to continue. Any attempt counts after Explore.'}
                </button>
              )}
              <div className="education-secondary-actions">
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'pause' })}
                >
                  Pause lesson
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'library' })}
                >
                  Lesson library
                </button>
                <span>
                  {completedStageCount} / {lesson.stages.length} complete
                </span>
              </div>
            </footer>
          )}
        {loaded && (
          <details
            className="education-teacher-tools"
            onKeyDown={dismissReadingDisclosure}
          >
            <summary>Teacher tools & retries</summary>
            <p>
              Retries are unlimited. A correct answer can stand on its own.
              After Explore or the written alternative, any valid attempt lets
              you continue. Retaking questions keeps recorded Explore progress;
              restarting a lesson starts its route again. Progress belongs only
              to this browser, not a student account or gradebook.
            </p>
            {lesson && (
              <>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'retake-questions' })}
                >
                  Retake lesson questions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'library' });
                    requestStart(lesson.id);
                  }}
                >
                  Restart lesson from beginning
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                dispatch({ type: 'library' });
                setConfirmClear(true);
              }}
            >
              Start fresh for next learner
            </button>
          </details>
        )}
      </div>
    </aside>
  );
}

export default EducationPanel;
