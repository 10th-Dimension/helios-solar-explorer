'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import './observation-workspace.css';
import {
  observationDisplayWidth,
  observationSourceSet,
  isHighResolutionSource,
} from './observationImageResolution';
import {
  distanceRulerPosition,
  journeyHome,
  journeyReducer,
  universeDestinations,
  universeProvenance,
} from './universe';

export default function UniverseJourney({
  onClose,
  pauseMotion,
  minimized = false,
  onMinimizedChange,
}: {
  onClose: () => void;
  pauseMotion: boolean;
  minimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
}) {
  const [state, dispatch] = useReducer(journeyReducer, journeyHome);
  const [query, setQuery] = useState('');
  const [imageView, setImageView] = useState<'overview' | 'hubble'>('overview');
  const [zoom, setZoom] = useState(1);
  const [failedImage, setFailedImage] = useState(false);
  const [retry, setRetry] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [failedHighResolution, setFailedHighResolution] = useState(false);
  const [highResolutionRetry, setHighResolutionRetry] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const explicitlyClosed = useRef(false);
  const savedScroll = useRef<{
    dialog: number;
    left: number;
    top: number;
  } | null>(null);
  const destination = universeDestinations.find(
    (item) => item.id === state.target,
  );
  const showingDetail = imageView === 'hubble';
  const observation = showingDetail ? destination : destination?.overview;
  const traveling = state.phase === 'traveling';
  useEffect(() => {
    const modal = dialogRef.current;
    // The loading dialog's passive cleanup restores its opener before this
    // effect, so Close retains the same focus handoff as an ordinary open.
    const opener = document.activeElement;
    return () => {
      const returnFocus = explicitlyClosed.current || modal?.open;
      if (modal?.open) modal.close();
      if (
        returnFocus &&
        opener instanceof HTMLElement &&
        opener.isConnected &&
        !opener.closest('[hidden], [inert], [aria-hidden="true"]') &&
        !(opener instanceof HTMLButtonElement && opener.disabled)
      )
        opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const modal = dialogRef.current;
    if (!modal) return;
    if (minimized) {
      if (modal.open) modal.close(); // Release native background inertness.
      resumeRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!modal.open) modal.showModal();
    const saved = savedScroll.current;
    if (saved) {
      modal.scrollTop = saved.dialog;
      viewport.current?.scrollTo({ left: saved.left, top: saved.top });
      headingRef.current?.focus({ preventScroll: true });
      savedScroll.current = null;
    }
  }, [minimized]);
  useEffect(() => {
    const element = viewport.current;
    if (minimized || state.phase !== 'observing' || !element) return;
    const measure = () => setViewportWidth(element.clientWidth);
    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [minimized, state.phase, state.target]);
  const previewSource = observation
    ? `${observation.image}${retry ? `?retry=${retry}` : ''}`
    : '';
  const highResolutionSource = destination
    ? `${destination.highResolution.path}${highResolutionRetry ? `?retry=${highResolutionRetry}` : ''}`
    : '';
  const displayWidth = observationDisplayWidth(viewportWidth, zoom);
  useEffect(() => {
    if (!traveling) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => dispatch({ type: 'tick', progress: 1 });
    if (pauseMotion || preference.matches) {
      finish();
      return;
    }
    const start = performance.now();
    const timer = window.setInterval(
      () =>
        dispatch({
          type: 'tick',
          progress: (performance.now() - start) / 3200,
        }),
      80,
    );
    const changed = () => {
      if (preference.matches) finish();
    };
    preference.addEventListener('change', changed);
    return () => {
      clearInterval(timer);
      preference.removeEventListener('change', changed);
    };
  }, [traveling, state.target, pauseMotion]);
  const resetView = () => {
    setZoom(1);
    setFailedImage(false);
    setRetry(0);
    setFailedHighResolution(false);
    setHighResolutionRetry(0);
    viewport.current?.scrollTo(0, 0);
  };
  const home = () => {
    dispatch({ type: 'home' });
    setImageView('overview');
    resetView();
  };
  const chooseImage = (view: typeof imageView) => {
    if (imageView === view) return;
    resetView();
    setImageView(view);
  };
  const close = () => {
    explicitlyClosed.current = true;
    onClose();
  };
  const minimize = () => {
    if (traveling || minimized || !onMinimizedChange) return;
    savedScroll.current = {
      dialog: dialogRef.current?.scrollTop ?? 0,
      left: viewport.current?.scrollLeft ?? 0,
      top: viewport.current?.scrollTop ?? 0,
    };
    onMinimizedChange(true);
  };
  const status = traveling
    ? `Changing scale to ${destination?.name}`
    : destination
      ? `Observing ${destination.name} from near Earth`
      : 'Home · choose an observation destination';
  return [
    minimized ? (
      <button
        key="resume"
        type="button"
        ref={resumeRef}
        className="observations-resume"
        onClick={() => onMinimizedChange?.(false)}
      >
        {destination
          ? `Resume ${destination.name} observations`
          : 'Resume observations'}
      </button>
    ) : null,
    <dialog
      key="journey-window"
      ref={dialogRef}
      className="universe-dialog"
      aria-label="Universe observation journey"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <header className="universe-header">
        <div>
          <span className="universe-kicker">
            HELIOS / BEYOND OUR NEIGHBORHOOD
          </span>
          <h2 ref={headingRef} tabIndex={-1}>
            Universe journey
          </h2>
        </div>
        <div className="observation-window-actions">
          {onMinimizedChange && !traveling && (
            <button type="button" onClick={minimize}>
              Minimize observations
            </button>
          )}
          <button type="button" onClick={close}>
            Close observations
          </button>
        </div>
      </header>
      <p className="universe-intro">
        Cross a distance scale, then explore real telescope observations. Your
        Solar System or stellar view stays open behind this journey.
      </p>
      <div className="universe-layout">
        <nav
          className="universe-destinations"
          aria-label="Universe destinations"
        >
          <label htmlFor="universe-search">Find a galaxy</label>
          <input
            id="universe-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or Messier number"
          />
          <button
            onClick={home}
            aria-current={state.phase === 'home' ? 'location' : undefined}
          >
            Home distance scale
          </button>
          {universeDestinations
            .filter((item) =>
              `${item.name} ${item.designation}`
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
            )
            .map((item) => (
              <button
                key={item.id}
                aria-label={`Travel to ${item.name}`}
                aria-current={state.target === item.id ? 'location' : undefined}
                onClick={() => {
                  resetView();
                  setImageView('overview');
                  dispatch({ type: 'start', target: item.id });
                  if (window.innerWidth <= 700)
                    content.current?.scrollIntoView({ block: 'start' });
                }}
                disabled={traveling && state.target === item.id}
              >
                <strong>{item.name}</strong>
                <span>{item.designation}</span>
                <span>
                  ≈ {(item.distanceLy / 1e6).toFixed(1)} million light-years
                </span>
              </button>
            ))}
          {!universeDestinations.some((item) =>
            `${item.name} ${item.designation}`
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          ) && <p>No destination matches. Try M31 or M33.</p>}
          <p>
            Two curated observation waypoints. For nearby-star travel, return to
            the explorer and open CATALOG.
          </p>
        </nav>
        <section
          ref={content}
          className="universe-content"
          aria-label="Observation destination"
        >
          <p
            className="universe-status"
            role="status"
            aria-label="Journey status"
          >
            {status}
          </p>
          <div
            className="universe-ruler"
            aria-label="Logarithmic distance ruler, not a sky map"
          >
            <svg
              viewBox="0 0 800 120"
              role="img"
              aria-label="Home to millions of light-years on a logarithmic ruler. Spacing does not indicate sky direction."
            >
              <line x1="30" y1="45" x2="770" y2="45" stroke="currentColor" />
              {[0, 1, 1000, 100000, 3000000].map((distance, index) => {
                const x = 30 + 740 * distanceRulerPosition(distance);
                return (
                  <g key={distance}>
                    <circle cx={x} cy="45" r="4" fill="currentColor" />
                    <text
                      x={x}
                      y={index % 2 ? 98 : 76}
                      textAnchor={index === 4 ? 'end' : 'start'}
                    >
                      {
                        [
                          'Home',
                          '1 ly',
                          '1,000 ly',
                          '100,000 ly',
                          '3 million ly',
                        ][index]
                      }
                    </text>
                  </g>
                );
              })}
              <circle
                cx={
                  30 +
                  740 *
                    distanceRulerPosition(destination?.distanceLy ?? 0) *
                    state.progress
                }
                cy="45"
                r="9"
                fill="#f2be77"
              />
            </svg>
          </div>
          <p className="universe-disclosure">
            TRANSFORMED SCALE · log₁₀(1 + distance in ly). This is a distance
            ruler, not a sky map or a flight path through the Milky Way. Travel
            duration is illustrative.
          </p>
          {traveling && (
            <div className="universe-transit">
              <h3>From our neighborhood to {destination?.name}</h3>
              <progress
                aria-label="Scale transition progress"
                value={state.progress}
                max={1}
              />
              <p>
                {Math.round(state.progress * 100)}% of visual transition ·
                distances remain measured from Earth, not from your current
                star.
              </p>
              <button onClick={home}>Cancel journey</button>{' '}
              <button onClick={() => dispatch({ type: 'tick', progress: 1 })}>
                Skip transition
              </button>
            </div>
          )}
          {state.phase === 'home' && (
            <div className="universe-welcome">
              <span>LOCAL GROUP / FIRST OBSERVATION WAYPOINTS</span>
              <h3>Beyond the stars we can visit.</h3>
              <p>
                Choose a galaxy to follow the scale change and inspect its
                observed light. A light-year is a distance: how far light
                travels in one year.
              </p>
              <p>
                These waypoints show observed light rather than recovered
                three-dimensional depth. Use UNIVERSE in the explorer for the
                separate procedural galaxy reconstructions.
              </p>
            </div>
          )}
          {state.phase === 'observing' && destination && observation && (
            <article>
              <h3>
                {destination.name} <small>{destination.designation}</small>
              </h3>
              <p>
                ≈ {(destination.distanceLy / 1e6).toFixed(1)} million
                light-years from Earth · Local Group
              </p>
              <div
                className="universe-image-controls"
                role="group"
                aria-label="Observation view"
              >
                <button
                  aria-pressed={!showingDetail}
                  onClick={() => chooseImage('overview')}
                >
                  {destination.overview.label}
                </button>
                <button
                  aria-pressed={showingDetail}
                  onClick={() => chooseImage('hubble')}
                >
                  Hubble detail · optical mosaic
                </button>
              </div>
              <figure>
                <div
                  ref={viewport}
                  className="universe-image-viewport"
                  tabIndex={0}
                  role="region"
                  aria-label="Scrollable telescope observation; use arrow keys or touch to pan after zooming"
                >
                  {failedImage ? (
                    <div className="universe-image-error">
                      <p>
                        The observation image could not load. Destination facts
                        and sources remain available.
                      </p>
                      <button
                        onClick={() => {
                          setFailedImage(false);
                          setRetry((value) => value + 1);
                        }}
                      >
                        Retry image
                      </button>
                    </div>
                  ) : (
                    // Local, bounded scientific preview; native scrolling preserves keyboard/touch panning.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${destination.id}-${imageView}-${retry}`}
                      src={previewSource}
                      srcSet={
                        showingDetail && !failedHighResolution && displayWidth
                          ? observationSourceSet(
                              previewSource,
                              destination.imageWidth,
                              highResolutionSource,
                              destination.highResolution.width,
                            )
                          : undefined
                      }
                      sizes={
                        showingDetail && displayWidth
                          ? `${displayWidth}px`
                          : undefined
                      }
                      alt={observation.alt}
                      decoding="async"
                      onError={(event) => {
                        if (
                          showingDetail &&
                          !failedHighResolution &&
                          isHighResolutionSource(
                            event.currentTarget.currentSrc,
                            destination.highResolution.path,
                          )
                        ) {
                          setFailedHighResolution(true);
                        } else {
                          setFailedImage(true);
                        }
                      }}
                      style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
                    />
                  )}
                </div>
                <figcaption>
                  OBSERVED / PROCESSED COLOR ·{' '}
                  <a
                    href={observation.imageSource}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {observation.credit}
                  </a>{' '}
                  ·{' '}
                  <a
                    href={
                      showingDetail
                        ? universeProvenance.license
                        : destination.overview.terms
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    {showingDetail
                      ? 'CC BY 4.0'
                      : destination.overview.rightsLabel}
                  </a>
                </figcaption>
              </figure>
              <div className="universe-image-controls">
                <label>
                  Image zoom{' '}
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step="0.25"
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.target.value))}
                  />
                </label>
                <output>{zoom}×</output>
                <button onClick={resetView}>Reset image view</button>
              </div>
              {failedHighResolution && !failedImage && (
                <p role="status">
                  Higher-resolution image unavailable. Showing the cached
                  preview.{' '}
                  <button
                    onClick={() => {
                      setHighResolutionRetry((value) => value + 1);
                      setFailedHighResolution(false);
                    }}
                  >
                    Retry higher-resolution image
                  </button>
                </p>
              )}
              <p>{universeProvenance.visual}</p>
              <p>{observation.description}</p>
              <details>
                <summary>Sources, uncertainty & image coverage</summary>
                <p>
                  <a
                    href={destination.distanceSource}
                    target="_blank"
                    rel="noreferrer"
                  >
                    NASA distance reference
                  </a>{' '}
                  · units: light-years. {universeProvenance.uncertainty}
                </p>
                <p>
                  {observation.coverage} No galaxy-center coordinates or 3D
                  depth are inferred from image pixels.
                </p>
                <p>
                  Image release: {observation.releaseDate}.{' '}
                  {showingDetail
                    ? 'Unchanged publisher JPEG variants are selected for display size and zoom.'
                    : 'Unchanged publisher JPEG. The overview loads only when selected.'}{' '}
                  Image delivery is independent of graphics quality. No live
                  data feed.
                </p>
                <p>
                  <a
                    href={
                      showingDetail
                        ? universeProvenance.terms
                        : destination.overview.terms
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Image reuse terms
                  </a>
                  . No provider endorsement implied.
                </p>
                {destination.id === 'm31' && (
                  <p>
                    <a
                      href="https://www.esa.int/media/flyeye-s-view-of-the-andromeda-galaxy"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Wide-field optical view from ESA Flyeye
                    </a>
                  </p>
                )}
              </details>
            </article>
          )}
        </section>
      </div>
    </dialog>,
  ];
}
