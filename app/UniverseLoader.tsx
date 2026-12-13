'use client';

import { useEffect, useState } from 'react';
import { AccessibleDialog } from './AccessibleDialog';

type Journey = (typeof import('./UniverseJourney'))['default'];

/** Closing during a slow import must never reopen the journey later. */
export function UniverseLoader(props: {
  onClose: () => void;
  pauseMotion: boolean;
  minimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
}) {
  const [View, setView] = useState<Journey | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    import('./UniverseJourney').then(
      (module) => {
        if (!cancelled) setView(() => module.default);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  if (View) return <View {...props} />;
  return (
    <AccessibleDialog
      className="universe-dialog"
      label="Loading universe journey"
      onClose={props.onClose}
    >
      <h2>Universe journey</h2>
      <p role="status">
        {failed
          ? 'The journey could not load. Your explorer is still available.'
          : 'Loading observation destinations…'}
      </p>
      {failed && (
        <button
          onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        >
          Retry journey
        </button>
      )}
      <button onClick={props.onClose}>Close observations</button>
    </AccessibleDialog>
  );
}
