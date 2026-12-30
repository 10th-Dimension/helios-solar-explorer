'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import './education-polish.css';
import './heliosEducation.css';
import { EducationResizeHandle } from './EducationResizeHandle';
import { ReadingLibrary, ReadThroughLesson } from './ReadThroughLesson';
import type { ReadingLesson, ReadingSceneTarget } from './readingLessons';
import type { EducationObserved, EducationTarget } from './education';

export type EducationPanelProps = {
  onClose: () => void;
  onNavigate: (target: EducationTarget) => void;
  onVisitGalaxy: (
    id: Extract<ReadingSceneTarget, { kind: 'galaxy' }>['id'],
  ) => void;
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
  onVisitGalaxy,
  onCancelNavigation,
  sceneUnavailable = false,
  onResize,
}: EducationPanelProps) {
  // Old classroom records remain in local storage but cannot reopen the old interface.
  const [lesson, setLesson] = useState<ReadingLesson | null>(null);
  const [showScene, setShowScene] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const scene = showScene && !sceneUnavailable;
  const hidden = minimized || scene;
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const reading = useRef<HTMLDivElement>(null);
  const restoreCard = useRef<string | null>(null);
  const scroll = useRef<{ panel: number; reading: number } | null>(null);
  const viewButton = useRef<HTMLButtonElement>(null);
  const minimizeButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const id = restoreCard.current;
    restoreCard.current = null;
    const card =
      id &&
      Array.from(
        reading.current?.querySelectorAll<HTMLButtonElement>(
          '[data-reading-id]',
        ) ?? [],
      ).find((button) => button.dataset.readingId === id);
    if (card) card.focus();
    else {
      if (panel.current) panel.current.scrollTop = 0;
      if (reading.current) reading.current.scrollTop = 0;
      heading.current?.focus({ preventScroll: true });
    }
  }, [lesson]);

  useLayoutEffect(() => {
    if (hidden || !scroll.current) return;
    if (panel.current) panel.current.scrollTop = scroll.current.panel;
    if (reading.current) reading.current.scrollTop = scroll.current.reading;
    scroll.current = null;
  }, [hidden]);

  function rememberScroll() {
    if (!hidden)
      scroll.current = {
        panel: panel.current?.scrollTop ?? 0,
        reading: reading.current?.scrollTop ?? 0,
      };
  }

  function close() {
    onCancelNavigation();
    onClose();
  }

  return (
    <aside
      ref={panel}
      className="education-panel education-polish"
      aria-label="Education Mode"
      data-education-panel="true"
      data-view={
        minimized
          ? 'minimized'
          : scene
            ? 'scene'
            : lesson
              ? 'lesson'
              : 'library'
      }
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        event.stopPropagation();
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (minimized) {
          setMinimized(false);
          minimizeButton.current?.focus();
        } else if (scene) {
          setShowScene(false);
          viewButton.current?.focus();
        } else close();
      }}
    >
      {lesson && !hidden && <EducationResizeHandle onResize={onResize} />}
      <header className="education-header">
        <div>
          <span>HELIOS · EDUCATION</span>
          <h2
            ref={heading}
            tabIndex={-1}
            title={scene ? lesson?.title : undefined}
          >
            {lesson?.title ?? 'Lesson library'}
          </h2>
        </div>
        <div className="education-header-actions">
          {!minimized && !sceneUnavailable && lesson && (
            <button
              ref={viewButton}
              type="button"
              aria-expanded={!scene}
              aria-controls="education-reading"
              onClick={() => {
                rememberScroll();
                setShowScene(!scene);
              }}
            >
              {scene ? 'Read lesson' : 'Show current view'}
            </button>
          )}
          <button
            ref={minimizeButton}
            type="button"
            aria-expanded={!minimized}
            onClick={() => {
              rememberScroll();
              setMinimized(!minimized);
            }}
          >
            {minimized ? 'Expand education' : 'Minimize'}
          </button>
          <button type="button" aria-label="Exit education" onClick={close}>
            Exit ×
          </button>
        </div>
      </header>
      <div
        id="education-reading"
        className="education-reading"
        ref={reading}
        hidden={hidden}
        inert={hidden}
        role={lesson ? 'region' : undefined}
        aria-label={lesson ? 'Lesson workspace' : undefined}
        tabIndex={lesson && !hidden ? 0 : undefined}
      >
        {lesson ? (
          <ReadThroughLesson
            key={lesson.id}
            lesson={lesson}
            sceneUnavailable={sceneUnavailable}
            onExit={() => {
              restoreCard.current = lesson.id;
              scroll.current = null;
              setShowScene(false);
              setLesson(null);
              onCancelNavigation();
            }}
            onExplore={(target) => {
              if (sceneUnavailable) return;
              if (target.kind === 'galaxy') onVisitGalaxy(target.id);
              else onNavigate(target);
              if (
                target.kind === 'galaxy' ||
                window.matchMedia('(max-width: 900px)').matches
              ) {
                rememberScroll();
                setShowScene(true);
                viewButton.current?.focus({ preventScroll: true });
              }
            }}
          />
        ) : (
          <ReadingLibrary onSelect={setLesson} />
        )}
      </div>
    </aside>
  );
}
