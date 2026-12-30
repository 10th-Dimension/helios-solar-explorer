'use client';

import { useState } from 'react';
import { NebulaLessonIllustrations } from './NebulaLessonIllustrations';
import { readingTopics } from './readingLibrary';
import type { ReadingLesson, ReadingSceneTarget } from './readingLessons';
import './readingLessons.css';

export function ReadingLibrary({
  onSelect,
}: {
  onSelect: (lesson: ReadingLesson) => void;
}) {
  return (
    <div className="reading-index">
      <p>
        Choose any topic. Each story stands on its own, with optional questions
        and the observations behind it.
      </p>
      <div className="reading-grid">
        {readingTopics.map((topic) =>
          topic.lessons.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              data-reading-id={lesson.id}
              aria-label={lesson.title}
              onClick={() => onSelect(lesson)}
            >
              <span className="reading-kicker">{topic.title}</span>
              <span className="reading-title">{lesson.title}</span>
              <span aria-hidden="true" className="reading-arrow">
                →
              </span>
            </button>
          )),
        )}
      </div>
    </div>
  );
}

export function ReadThroughLesson({
  lesson,
  onExit,
  onExplore,
  sceneUnavailable,
}: {
  lesson: ReadingLesson;
  onExit: () => void;
  onExplore: (target: ReadingSceneTarget) => void;
  sceneUnavailable: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const sectionId = (id: string) => 'reading-' + lesson.id + '-' + id;
  return (
    <article className="reading-lesson" aria-label={lesson.title}>
      <button className="education-back-link" type="button" onClick={onExit}>
        <span aria-hidden="true">← </span>All lessons
      </button>
      <p className="reading-intro">{lesson.introduction}</p>
      {lesson.sections.map(({ id, title, paragraphs, sources, scene }) => (
        <section key={id} aria-labelledby={sectionId(id)}>
          <h3 id={sectionId(id)} tabIndex={-1}>
            {title}
          </h3>
          {paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <NebulaLessonIllustrations lessonId={lesson.id} sectionId={id} />
          <ul className="reading-sources" aria-label={'Sources for ' + title}>
            {sources.map(({ label, href }) => (
              <li key={href}>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {label} <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
          {scene && !sceneUnavailable && (
            <button
              className="reading-scene"
              type="button"
              title={scene.label}
              onClick={() => onExplore(scene.target)}
            >
              Take me there <span aria-hidden="true">↗</span>
            </button>
          )}
        </section>
      ))}
      <section
        className="reading-practice"
        aria-labelledby={sectionId('questions')}
      >
        <h3 id={sectionId('questions')}>Check your reasoning</h3>
        <p>
          These questions are optional. Start anywhere and try a different
          answer whenever you like.
        </p>
        {lesson.questions.map((question) => {
          const selected = question.options.find(
            (option) => option.id === answers[question.id],
          );
          const correct = selected?.id === question.correct;
          const source = lesson.sections.find(
            (section) => section.id === question.sectionId,
          );
          return (
            <fieldset className="education-question" key={question.id}>
              <legend>
                <span className="reading-kicker">{question.tier}</span>
                {question.prompt}
              </legend>
              {question.options.map((option) => (
                <label key={option.id}>
                  <input
                    name={'reading-answer-' + lesson.id + '-' + question.id}
                    type="radio"
                    value={option.id}
                    checked={selected?.id === option.id}
                    onChange={() =>
                      setAnswers((previous) => ({
                        ...previous,
                        [question.id]: option.id,
                      }))
                    }
                  />
                  <span>{option.label}</span>
                </label>
              ))}
              <div role="status" aria-atomic="true">
                {selected && (
                  <p className={correct ? 'reading-right' : 'reading-rethink'}>
                    <strong>{correct ? 'Correct. ' : 'Not quite. '}</strong>
                    {selected.feedback}
                  </p>
                )}
              </div>
              {selected && source && (
                <button
                  type="button"
                  className="education-back-link"
                  onClick={() => {
                    const target = document.getElementById(
                      sectionId(source.id),
                    );
                    target?.scrollIntoView({ block: 'start' });
                    target?.focus({ preventScroll: true });
                  }}
                >
                  Revisit: {source.title}
                </button>
              )}
            </fieldset>
          );
        })}
      </section>
      <button type="button" onClick={onExit}>
        Back to the lesson library
      </button>
    </article>
  );
}
