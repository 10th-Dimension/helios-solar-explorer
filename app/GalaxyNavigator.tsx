'use client';
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { AccessibleDialog } from './AccessibleDialog';
import CameraModeSwitch from './CameraModeSwitch';
import {
  galaxyById,
  galaxyCatalog,
  galaxyProvenance,
  modeledFlightDistanceLabel,
  destinationDistanceLabel,
  KPC_TO_LY,
  type GalaxyCommand,
  type GalaxyRecord,
  type GalaxyState,
  type UniverseView,
} from './galaxies';
import { journeySources } from './cosmicJourney';
import type { GalaxyLabel } from './GalaxyDomain';
import { NebulaInformation } from './NebulaInformation';
import { hostPhysicalRadiusKpc, hostScaleEvidence } from './nebulaHostScale';
import { GalaxyLibraryEvidence } from './GalaxyLibraryEvidence';
import { AtlasPickGesture } from './atlasNavigationIntent';
import { nebulaNavigationRoutes } from './nebulaNavigation';
import portraitSources from '../data/galaxy-portrait-references.json';

function panelPrimaryReference(record: GalaxyRecord | undefined) {
  if (!record?.reference) return null;
  const portrait =
    record.kind === 'galaxy'
      ? portraitSources.rows.find((item) => item.id === record.id)
      : undefined;
  if (portrait) {
    const type =
      record.id === 'ngc-4151'
        ? 'Research study'
        : record.id === 'ngc-5128'
          ? 'ESO observing release'
          : record.id === 'm77' || record.id === 'm101' || record.id === 'm106'
            ? 'NASA/Hubble feature'
            : 'Observatory imagery';
    return { url: portrait.url, label: `${type}: ${record.name}` };
  }
  const label =
    record.id === 'm31' || record.id === 'm33'
      ? 'ESA/Hubble image'
      : record.id === 'milky-way'
        ? 'NASA Milky Way reference'
        : record.id === 'lmc'
          ? `NASA feature: ${record.name}`
          : record.id === 'm87' || record.id === 'm104'
            ? `NASA/Hubble feature: ${record.name}`
            : record.sourceGroup === 'PHANGS-JWST'
              ? 'Survey reference'
              : record.kind === 'black-hole'
                ? 'Research reference'
                : 'Source reference';
  return { url: record.reference, label };
}

// Keep the original wording searchable as well as compact catalog numbers.
// Do not strip punctuation globally: M87* is distinct from its host, M87.
function compactCatalogIds(text: string) {
  return text
    .replace(/\bm(?:essier)?[\s-]*(\d+)/g, 'm$1')
    .replace(/\bngc[\s-]*(\d+)/g, 'ngc$1');
}

export default function GalaxyNavigator({
  state,
  info,
  setInfo,
  phoneCollapsed,
  phoneActions,
  onPhoneNavigate,
  minimalUi,
  scienceControlsOpen,
  onScienceControlsOpenChange,
  commonControls,
  cameraControls,
  qualityControl,
  hideHudControl,
  onCatalog,
  labels,
  command,
  onHome,
  onEarth,
  onSun,
  onNeighborhood,
  sceneUnavailable,
  pauseMotion,
  onPause,
}: {
  state: GalaxyState;
  info: boolean;
  setInfo: (open: boolean) => void;
  phoneCollapsed?: boolean;
  phoneActions?: ReactNode;
  onPhoneNavigate?: () => void;
  minimalUi: boolean;
  scienceControlsOpen: boolean;
  onScienceControlsOpenChange: (open: boolean) => void;
  commonControls: ReactNode;
  cameraControls: ReactNode;
  qualityControl?: ReactNode;
  hideHudControl: ReactNode;
  onCatalog: () => void;
  labels: GalaxyLabel[];
  command: (action: GalaxyCommand['action'], id?: UniverseView) => void;
  onHome: () => void;
  onEarth: () => void;
  onSun: () => void;
  onNeighborhood: () => void;
  sceneUnavailable: boolean;
  pauseMotion: boolean;
  onPause: () => void;
}) {
  const [kind, setKind] = useState<'all' | 'galaxy' | 'black-hole' | 'nebula'>(
    'all',
  );
  const galaxyCount = galaxyCatalog.filter((g) => g.kind === 'galaxy').length;
  const holeCount = galaxyCatalog.filter((g) => g.kind === 'black-hole').length;
  const nebulaCount = galaxyCatalog.filter((g) => g.kind === 'nebula').length;
  const [menu, setMenu] = useState(false),
    [query, setQuery] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const breadcrumbRef = useRef<HTMLDivElement>(null);
  const disclosureRef = useRef<HTMLElement>(null);
  const contextRef = useRef<HTMLElement>(null);
  const scienceButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const transitionRef = useRef<HTMLDivElement>(null);
  const [contextClearance, setContextClearance] = useState(198);
  const [hudClearance, setHudClearance] = useState(150);
  const [footerClearance, setFooterClearance] = useState(150);
  const [navigationHeight, setNavigationHeight] = useState(96);
  const phone = Boolean(phoneActions);
  const [compactLayout, setCompactLayout] = useState(false);
  const compactNavigation = phone || compactLayout;
  const [travelExpanded, setTravelExpanded] = useState(false);
  const travelButtonRef = useRef<HTMLButtonElement>(null);
  const travelRoutesRef = useRef<HTMLDivElement>(null);
  const nebulaMarkerGesture = useRef(new AtlasPickGesture());
  const armedNebulaMarker = useRef<string | null>(null);
  useEffect(() => {
    const constrained = window.matchMedia(
      '(max-width: 1100px), (max-height: 580px)',
    );
    const updateLayout = () => {
      setCompactLayout(constrained.matches);
      if (!constrained.matches) setTravelExpanded(false);
      else if (travelRoutesRef.current?.contains(document.activeElement)) {
        // A resize must not hide the route a keyboard user is working with.
        setTravelExpanded(true);
      }
    };
    updateLayout();
    constrained.addEventListener('change', updateLayout);
    return () => constrained.removeEventListener('change', updateLayout);
  }, []);
  useLayoutEffect(() => {
    const measure = () => {
      setHudClearance(
        Math.ceil(
          Math.max(
            headerRef.current?.getBoundingClientRect().bottom ?? 0,
            breadcrumbRef.current?.getBoundingClientRect().bottom ?? 0,
          ),
        ) + 12,
      );
      setContextClearance(
        Math.ceil(
          Math.max(
            headerRef.current?.getBoundingClientRect().bottom ?? 0,
            breadcrumbRef.current?.getBoundingClientRect().bottom ?? 0,
            statusRef.current?.getBoundingClientRect().bottom ?? 0,
            transitionRef.current?.getBoundingClientRect().bottom ?? 0,
          ),
        ) + 12,
      );
      const footer = disclosureRef.current?.getBoundingClientRect();
      if (footer)
        setFooterClearance(Math.ceil(window.innerHeight - footer.top) + 12);
      setNavigationHeight(
        Math.ceil(navigationRef.current?.getBoundingClientRect().height ?? 96),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (headerRef.current) observer.observe(headerRef.current);
    if (breadcrumbRef.current) observer.observe(breadcrumbRef.current);
    if (disclosureRef.current) observer.observe(disclosureRef.current);
    if (navigationRef.current) observer.observe(navigationRef.current);
    if (statusRef.current) observer.observe(statusRef.current);
    if (transitionRef.current) observer.observe(transitionRef.current);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [
    scienceControlsOpen,
    compactNavigation,
    hudClearance,
    minimalUi,
    state.target,
    state.loading,
    state.error,
    state.entryReturn,
  ]);
  // Travel is outside All Controls. Only Destinations belongs to the hub.
  if (phoneCollapsed && menu) setMenu(false);
  useEffect(() => {
    if (!phone || !travelExpanded) return;
    const dismissTravel = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.galaxy-travel-picker')) return;
      if (event.target.closest('canvas')) {
        event.preventDefault();
        event.stopPropagation();
      }
      setTravelExpanded(false);
    };
    document.addEventListener('pointerdown', dismissTravel, true);
    return () => document.removeEventListener('pointerdown', dismissTravel, true);
  }, [phone, travelExpanded]);
  const menuRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const closeDestinations = useCallback(() => {
    setMenu(false);
    // On compact screens the list replaces the tools. Focus once they are visible.
    if (phone) requestAnimationFrame(() => menuRef.current?.focus());
    else menuRef.current?.focus();
  }, [phone]);
  useEffect(() => {
    const back = backRef.current;
    (back?.closest('[hidden]') ? travelButtonRef.current : back)?.focus();
  }, []);
  useEffect(() => {
    if (minimalUi || (!menu && !state.error && !state.loading)) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
        event.ctrlKey || event.altKey || event.metaKey ||
        document.querySelector('dialog[open]')
      ) return;
      if (menu) {
        event.preventDefault();
        closeDestinations();
        return;
      }
      if (event.target instanceof HTMLElement && event.target.closest(
        'input,textarea,select,[contenteditable="true"],.source-inspector,.scene-popover-panel',
      )) return;
      event.preventDefault();
      command('exit');
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [minimalUi, menu, state.error, state.loading, command, closeDestinations]);
  const view = state.target ?? state.view,
    g = galaxyById(view);
  const flightReadout = !state.error ? state.flightReadout : undefined;
  const flightDistance = flightReadout
    ? modeledFlightDistanceLabel(flightReadout.distanceKpc, state.progress)
    : null;
  const nebulaRoute = !state.target && !state.error && !state.loading && !sceneUnavailable
    ? nebulaNavigationRoutes(state.view)[0]
    : undefined;
  const primaryReference = panelPrimaryReference(g);
  const host = g?.parent ? galaxyById(g.parent) : undefined;
  const hostedNebulae =
    g?.kind === 'galaxy'
      ? galaxyCatalog.filter((d) => d.kind === 'nebula' && d.parent === g.id)
      : [];
  const calibratedHost =
    g?.kind === 'galaxy' ? hostScaleEvidence(g) : undefined;
  const galaxyCameraRadiusKpc = g
    ? (state.radius *
        (calibratedHost ? hostPhysicalRadiusKpc(g) : g.model.radius)) /
      6
    : 0;
  const centralHole =
    g?.kind === 'galaxy'
      ? galaxyCatalog.find((d) => d.kind === 'black-hole' && d.parent === g.id)
      : undefined;
  const search = query.trim().toLowerCase();
  const type = search === 'black hole' ? 'black-hole' : search;
  const catalogId = compactCatalogIds(search);
  const found = galaxyCatalog.filter((g) => {
    if (kind !== 'all' && g.kind !== kind) return false;
    if (!search) return true;
    if (type === 'galaxy' || type === 'black-hole' || type === 'nebula') {
      return g.kind === type;
    }
    const text = [
      g.name,
      g.alias,
      g.morphology,
      g.sourceGroup,
      g.parent ? galaxyById(g.parent)?.name : '',
      g.id,
      g.kind,
    ]
      .join(' ')
      .toLowerCase();
    return text.includes(search) || compactCatalogIds(text).includes(catalogId);
  });
  const visit = (id: UniverseView) => {
    onPhoneNavigate?.();
    command('visit', id);
    setMenu(false);
  };
  const chooseScale = (navigate: () => void) => {
    setTravelExpanded(false);
    setMenu(false);
    if (compactNavigation) travelButtonRef.current?.focus();
    onPhoneNavigate?.();
    navigate();
  };
  const guide = (
    <div
      className="galaxy-guide-slot"
      onClickCapture={() => {
        setTravelExpanded(false);
        setMenu(false);
      }}
    >
      {cameraControls}
      <CameraModeSwitch
        scope="universe"
        mode={state.freeRoam === undefined ? undefined : state.freeRoam ? 'free-roam' : 'orbit'}
        unavailable={!state.active || sceneUnavailable || Boolean(state.loading || state.target || state.error)}
        onChange={() => command('toggle-orbit')}
      />
      {qualityControl}
    </div>
  );
  const cameraNavigation = (
    <div
      className="galaxy-navigation"
      aria-label="Universe camera controls"
      ref={navigationRef}
    >
      <button
        onClick={() => command(view === 'atlas' ? 'wider' : 'reset')}
        disabled={Boolean(state.error) || state.loading}
      >
        {view === 'atlas' ? 'Wider View' : 'Recenter'}
      </button>
    </div>
  );
  const sunApproachInFlight =
    view === 'milky-way' &&
    state.target === 'milky-way' &&
    Boolean(state.handoffToLocal) &&
    !state.loading &&
    !state.error;
  const approachSunControl = (
    <button
      onClick={() => command('sun')}
      aria-label="Approach Sun / local neighborhood"
      disabled={Boolean(state.error) || state.loading}
    >
      Approach Sun
    </button>
  );
  const cameraActions = (
    <section className="galaxy-panel-camera" aria-label="View controls">
      <h3>View controls</h3>
      <div
        id="universe-controls-panel"
        className="galaxy-controls-panel"
        hidden={!phone && !scienceControlsOpen}
        onPointerDown={(event) => event.stopPropagation()}
        onWheel={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (!phone || event.key !== 'Escape') event.stopPropagation();
        }}
      >
        <div
          className="galaxy-controls-settings"
          role="group"
          aria-label="Additional camera controls"
        >
          <button
            hidden={view === 'atlas'}
            onClick={() => command('wider')}
            disabled={
              view === 'atlas' || Boolean(state.error) || state.loading
            }
          >
            Wider view ↗
          </button>
          {g?.kind === 'black-hole' && (
            <button
              onClick={() => command('lensing')}
              disabled={Boolean(state.error) || state.loading}
            >
              {state.lensing === false
                ? 'Restore lensing'
                : 'Simple disk (no lensing)'}
            </button>
          )}
          <button onClick={onPause} aria-pressed={pauseMotion}>
            {pauseMotion ? 'Resume motion' : 'Pause motion'}
          </button>
        </div>
      </div>
      <div className="galaxy-panel-routes">
        {view === 'milky-way' && !sunApproachInFlight && approachSunControl}
        {centralHole && (
          <button
            onClick={() => visit(centralHole.id)}
            aria-label={
              'Explore central black hole ' + centralHole.name
            }
          >
            Explore {centralHole.name}
          </button>
        )}
        {g?.parent && !(phone && nebulaRoute?.id === g.parent) && (
          <button onClick={() => visit(g.parent!)}>Host galaxy</button>
        )}
        {(g?.orientation || g?.kind === 'nebula') && (
          <button
            onClick={() => command('earth-view')}
            disabled={Boolean(state.error)}
          >
            Earth direction
          </button>
        )}
      </div>
    </section>
  );
  return (
    <section
      className="galaxy-interface"
      hidden={minimalUi}
      inert={minimalUi}
      aria-hidden={minimalUi}
      style={
        {
          '--galaxy-hud-clearance': `${hudClearance}px`,
          '--galaxy-context-clearance': `${contextClearance}px`,
          '--galaxy-footer-clearance': `${footerClearance}px`,
          '--galaxy-navigation-height': `${navigationHeight}px`,
        } as CSSProperties
      }
      data-view={view}
      data-compact-navigation={compactNavigation}
      data-nebula-frame={g?.kind === 'nebula' || hostedNebulae.length > 0}
      aria-label="3D Universe explorer"
      onKeyDownCapture={(event) => {
        if (info || event.key !== 'Escape') return;
        const target = event.target as Node;
        if (travelExpanded) {
          event.preventDefault();
          event.stopPropagation();
          setTravelExpanded(false);
          travelButtonRef.current?.focus();
        } else if (
          scienceControlsOpen &&
          contextRef.current?.contains(target)
        ) {
          event.preventDefault();
          event.stopPropagation();
          onScienceControlsOpenChange(false);
          const button = phone
            ? headerRef.current?.querySelector<HTMLButtonElement>('.phone-info-toggle')
            : scienceButtonRef.current;
          button?.focus({ preventScroll: true });
        }
      }}
    >
      <header
        id="atlas-hub"
        className="galaxy-header"
        ref={headerRef}
        onClickCapture={(event) => {
          if (phone && (event.target as Element).closest('.phone-info-toggle, .phone-hub-toggle')) {
            setTravelExpanded(false);
            setMenu(false);
          }
        }}
      >
        <div className="galaxy-travel-picker">
          <button
            ref={travelButtonRef}
            type="button"
            className="galaxy-travel-toggle galaxy-disclosure-toggle"
            hidden={!compactNavigation}
            aria-expanded={travelExpanded}
            aria-controls="universe-travel-routes"
            onClick={() => {
              onPhoneNavigate?.();
              setTravelExpanded((expanded) => !expanded);
              setMenu(false);
            }}
          >
            <svg
              className="galaxy-disclosure-chevron"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
              focusable="false"
            >
              <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
            </svg>
            Travel
          </button>
          <div
            id="universe-travel-routes"
            ref={travelRoutesRef}
            className="scale-route-controls"
            role="group"
            aria-label="Travel by scale"
            hidden={compactNavigation && !travelExpanded}
            onPointerDown={(event) => event.stopPropagation()}
            onWheel={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <button
              onClick={() => chooseScale(onEarth)}
              disabled={sceneUnavailable}
              title="Approach Earth"
            >
              Earth
            </button>
            <button
              onClick={() => chooseScale(onSun)}
              disabled={sceneUnavailable}
              title="Approach our Sun"
            >
              Sun
            </button>
            <button
              onClick={() => chooseScale(onHome)}
              disabled={sceneUnavailable}
              title="Frame our Sun and planets"
            >
              Solar System
            </button>
            <button
              onClick={() => chooseScale(onNeighborhood)}
              disabled={sceneUnavailable}
              title="Explore nearby stellar systems"
            >
              Local Neighborhood
            </button>
            <button
              onClick={() => chooseScale(() => visit('milky-way'))}
              aria-pressed={view === 'milky-way'}
            >
              Milky Way
            </button>
            <button
              onClick={() => chooseScale(() => visit('atlas'))}
              aria-pressed={view === 'atlas'}
              title="View the all-galaxy atlas"
            >
              Universe
            </button>
          </div>
          {phone ? phoneActions : guide}
        </div>
        <span className="toolbar-divider" aria-hidden="true">
          |
        </span>
        <div
          id="atlas-tools"
          className={phone ? 'galaxy-toolbar phone-tools' : 'galaxy-toolbar'}
          hidden={phoneCollapsed || (phone && menu)}
          role="group"
          aria-label="Universe tools"
        >
          {phone && guide}
          <button ref={backRef} onClick={() => {
            onPhoneNavigate?.();
            command('back');
          }}>
            ← Back
          </button>
          <button
            aria-controls="object-catalog"
            onClick={onCatalog}
            title="Browse the Solar and nearby-star catalog without leaving this view"
          >
            Catalog
          </button>
          <span className="galaxy-brand">
            HELIOS <small>UNIVERSE</small>
          </span>
          <button
            ref={menuRef}
            onClick={() => {
              setMenu((v) => !v);
              setTravelExpanded(false);
            }}
            aria-expanded={menu}
          >
            Destinations <span>{galaxyCatalog.length}</span>
          </button>
          {nebulaRoute && (
            <button type="button" title={nebulaRoute.name} onClick={() => visit(nebulaRoute.id)}>
              {nebulaRoute.id === 'sgr-a' ? 'Visit Sagittarius A*' : 'Visit host galaxy'}
            </button>
          )}
          <div className="galaxy-view-actions">
            <button
              onClick={() => chooseScale(() => command('exit'))}
              title="Restore the Solar System or nearby-star view you left when opening Universe. The named scale buttons choose a specific destination."
            >
              Return to saved view
            </button>
            {hideHudControl}
          </div>
          {phone && commonControls}
          {phone && cameraNavigation}
          {phone && cameraActions}
        </div>
      </header>
      <div
        className="galaxy-breadcrumb"
        ref={breadcrumbRef}
        hidden={compactNavigation}
      >
        SOLAR SYSTEM <span>→</span> STELLAR NEIGHBORHOOD <span>→</span>{' '}
        {g?.kind === 'black-hole'
          ? 'BLACK HOLE MODEL'
          : g?.kind === 'nebula'
            ? 'NEBULA · ' + (host?.name ?? '').toUpperCase()
            : view === 'atlas'
              ? 'INTERGALACTIC ATLAS'
              : 'GALACTIC FRAME'}
      </div>
      {menu && !phoneCollapsed && (
        <aside className="galaxy-menu" aria-label="Universe destinations">
          <label>
            Find a destination
            <input
              autoFocus
              aria-label="Search Universe destinations"
              placeholder="Name, type or catalog ID"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            className="galaxy-atlas-button"
            onClick={() => visit('atlas')}
          >
            Open intergalactic atlas
          </button>
          <div
            className="galaxy-library-filters"
            role="group"
            aria-label="Destination categories"
          >
            {(['all', 'galaxy', 'nebula', 'black-hole'] as const).map((k) => (
              <button
                key={k}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k === 'all'
                  ? 'All'
                  : k === 'galaxy'
                    ? 'Galaxies'
                    : k === 'nebula'
                      ? 'Nebulae'
                      : 'Black holes'}{' '}
                (
                {k === 'all'
                  ? galaxyCatalog.length
                  : k === 'galaxy'
                    ? galaxyCount
                    : k === 'nebula'
                      ? nebulaCount
                      : holeCount}
                )
              </button>
            ))}
          </div>
          <div className="galaxy-destination-list">
            {found.map((d) => (
              <button
                key={d.id}
                aria-label={`Visit ${d.name}`}
                aria-current={view === d.id ? 'location' : undefined}
                onClick={() => visit(d.id)}
              >
                <strong>{d.name}</strong>
                <small>{d.morphology}</small>
                <span>
                  {destinationDistanceLabel(d)}
                  {d.id === 'milky-way' ? ' to center' : ''}
                </span>
              </button>
            ))}
          </div>
          {!found.length && (
            <p>
              No destination matches. Try Orion, M31, PHANGS or black hole, or
              choose All.
            </p>
          )}
          <p className="galaxy-library-summary">
            {galaxyCount} galaxy/system destinations · {holeCount} evidenced
            black holes · {nebulaCount} nebula destinations. Curated, not
            complete. Scene structure is modeled; observational references are
            linked in Science & sources.
          </p>
          <button onClick={closeDestinations}>Close destinations</button>
        </aside>
      )}
      {!state.error && !state.loading && (
        <div className="galaxy-labels">
          {labels.map((l) => (
            <Fragment key={l.id}>
              {l.offsetX !== undefined && (
                <span
                  className="galaxy-label-leader"
                  aria-hidden="true"
                  style={{
                    left: `${l.x}%`,
                    top: `${l.y}%`,
                    width: Math.hypot(l.lineX ?? 0, l.lineY ?? 0),
                    transform: `rotate(${Math.atan2(l.lineY ?? 0, l.lineX ?? 0)}rad)`,
                  }}
                />
              )}
              <button
                data-galaxy-route={l.id}
                data-identity-marker={l.compact || undefined}
                aria-label={l.compact ? l.name : undefined}
                style={{
                  left: `${l.x}%`,
                  top: `${l.y}%`,
                  ...(l.offsetX !== undefined
                    ? {
                        transform: `translate(${l.offsetX}px,${l.offsetY}px)`,
                        width: l.width,
                        height: l.compact ? 28 : 44,
                      }
                    : {}),
                }}
                onPointerDown={g?.kind === 'nebula' ? (event) => {
                  armedNebulaMarker.current = null;
                  nebulaMarkerGesture.current.start(event);
                } : undefined}
                onPointerMove={g?.kind === 'nebula' ? (event) => {
                  nebulaMarkerGesture.current.move(event);
                } : undefined}
                onPointerLeave={g?.kind === 'nebula' ? () => {
                  nebulaMarkerGesture.current.cancel();
                } : undefined}
                onPointerCancel={g?.kind === 'nebula' ? () => {
                  armedNebulaMarker.current = null;
                  nebulaMarkerGesture.current.cancel();
                } : undefined}
                onPointerUp={g?.kind === 'nebula' ? (event) => {
                  armedNebulaMarker.current = nebulaMarkerGesture.current.finish(event) ? l.id : null;
                } : undefined}
                onClick={(event) => {
                  const allowed = g?.kind !== 'nebula' || event.detail === 0 || armedNebulaMarker.current === l.id;
                  armedNebulaMarker.current = null;
                  if (!allowed) return;
                  if (l.id === 'sun') command('sun');
                  else visit(l.id);
                }}
              >
                {l.compact ? (
                  '◦'
                ) : (
                  <>
                    {l.id === 'sun' ? '☉' : '◦'} {l.name}
                  </>
                )}
                {l.compact && (
                  <span
                    className="galaxy-marker-name"
                    style={{ left: l.tooltipX, top: l.tooltipY }}
                  >
                    {l.name}
                  </span>
                )}
              </button>
            </Fragment>
          ))}
        </div>
      )}
      <aside
        ref={contextRef}
        className="galaxy-context"
        aria-label="Current Universe destination"
        data-expanded={scienceControlsOpen}
        data-kind={g?.kind ?? 'atlas'}
      >
        <div className="galaxy-context-summary">
          <h1
            className="galaxy-context-location"
            aria-label={g?.name ?? 'Islands of light'}
          >
            {phone ? (g?.name ?? 'Islands of light') : (
              <button
                ref={scienceButtonRef}
                type="button"
                className="galaxy-context-toggle galaxy-disclosure-toggle destination-name-trigger"
                aria-label={`${g?.name ?? 'Islands of light'}: ${scienceControlsOpen ? 'Hide' : 'Show'} info & controls`}
                aria-expanded={scienceControlsOpen}
                aria-controls="galaxy-context-details"
                onClick={() => onScienceControlsOpenChange(!scienceControlsOpen)}
              >
                <span className="destination-name">
                  {g?.name ?? 'Islands of light'}
                </span>
                <span className="destination-disclosure-action">
                  {scienceControlsOpen ? 'Hide' : 'Show'} info &amp; controls
                  <svg
                    className="galaxy-disclosure-chevron destination-name-chevron"
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="m3 4.5 3 3 3-3" />
                  </svg>
                </span>
              </button>
            )}
          </h1>
        </div>
        <div
          id="galaxy-context-details"
          className="galaxy-context-details"
          hidden={!scienceControlsOpen}
          onPointerDown={(event) => event.stopPropagation()}
          onWheel={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <h2 className="scene-disclosure-title">Science and Controls</h2>
          <p className="galaxy-distance">
            {g
              ? `${destinationDistanceLabel(g)} ${g.id === 'milky-way' ? 'from Sun to center' : 'from Earth'}`
              : 'Directions from the Sun · compressed distances'}
          </p>
          {!phone && commonControls}
          <div className="galaxy-context-actions galaxy-panel-actions">
            <section
              className="galaxy-panel-references"
              aria-label="Sources for this view"
            >
              <h3>Sources for this view</h3>
              <div className="galaxy-source-actions">
                {primaryReference && (
                  <a
                    href={primaryReference.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {primaryReference.label}
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
                <button onClick={() => setInfo(true)}>
                  Science &amp; sources
                </button>
              </div>
            </section>
            {!phone && cameraActions}
          </div>
          <h2 className="scene-controls-heading">Science and context</h2>
          <span className="galaxy-eyebrow">
            {view === 'atlas' ? 'KNOWN DESTINATIONS' : g?.morphology}
          </span>
          {g?.kind === 'black-hole' && (
            <p className="galaxy-model-qualifier">
              Illustrative non-spinning model · generated disk and sky · not an
              EHT image.
            </p>
          )}
          <output className="galaxy-camera-scale" aria-label="View scale">
            {state.target
              ? 'Transitioning to this modeled view'
              : g?.kind === 'galaxy'
                ? `≈ ${galaxyCameraRadiusKpc.toFixed(1)} model kpc from center`
                : g?.kind === 'nebula' && host
                  ? `≈ ${((state.radius * hostPhysicalRadiusKpc(host) * KPC_TO_LY) / 6).toLocaleString('en-US', { maximumFractionDigits: 2 })} model light-years from nebula center`
                  : g?.kind === 'black-hole'
                    ? 'Non-spinning model · lengths in Schwarzschild radii · host scale compressed'
                    : 'Expanded atlas · compressed radial distances'}
          </output>
          {view === 'milky-way' && (
            <p className="galaxy-route-hint">
              {(state.sunDistance ?? 10) < 0.1
                ? 'Sun’s neighborhood ahead · the Sun approach completes into the local stars.'
                : 'Aim at the center and zoom for Sagittarius A*. Aim at an arm to head toward the Sun and local stars, or choose Approach Sun. Arm routing is a navigation shortcut; our home is at the marked Sun.'}
            </p>
          )}
          {view === 'atlas' && (
            <p className="galaxy-route-hint">
              Names point to distinct cataloged galaxies. Hover or focus a small
              marker to identify it. Use Destinations for the full{' '}
              {galaxyCatalog.length}-object library.
            </p>
          )}
          {hostedNebulae.length > 0 && (
            <details className="nebula-host-routes">
              <summary>Explore nebulae ({hostedNebulae.length})</summary>
              <div>
                {hostedNebulae.map((n) => (
                  <button key={n.id} onClick={() => visit(n.id)}>
                    Visit {n.name}
                  </button>
                ))}
              </div>
              <small>
                Picker markers are enlarged for visibility; cloud volumes retain
                their physical size relative to this host model.
              </small>
            </details>
          )}
          {g?.nebula && (
            <p className="galaxy-route-hint">
              {g.nebula.extentLy.toLocaleString('en-US')} light-years across the
              modeled footprint. Click a labeled destination in either camera mode,
              or use Destinations when it is out of view.
            </p>
          )}
          <p className="galaxy-description">
            {g?.description ??
              'Orbit a sourced atlas of real galaxy systems. Select a label or search Destinations, then fly toward a dimensional reconstruction. Back preserves your previous view.'}
          </p>
          <div
            className="galaxy-model-notes"
            role="note"
            aria-label="Rendering and scale disclosures"
          >
            <strong>
              {g?.kind === 'black-hole'
                ? 'SCHWARZSCHILD LENSING APPROXIMATION'
                : g?.kind === 'nebula'
                  ? 'IMAGE-INFORMED 3D RECONSTRUCTION'
                  : 'PROCEDURAL 3D RECONSTRUCTION'}
            </strong>
            <span>
              {g?.kind === 'black-hole'
                ? state.lensing === false
                  ? 'Straight-light fallback · generated disk and sky'
                  : 'Bent light rays · generated disk and sky · not an EHT image'
                : g?.kind === 'nebula'
                  ? 'Sourced appearance · illustrative volume and hidden sides'
                  : view === 'atlas'
                    ? 'Expanded atlas · distances compressed; galaxy sizes exaggerated. Scroll out for the full map.'
                    : 'Stars and dust are generated tracers, not identified objects'}
            </span>
            <span>
              {g?.kind === 'nebula'
                ? 'Native size relative to host model · no physical animation clock'
                : view === 'milky-way'
                  ? 'Galactic frame held fixed for navigation'
                  : g?.kind === 'black-hole'
                    ? 'Disk flow is accelerated and illustrative · no physical clock'
                    : 'Rotation is accelerated and illustrative · no real-time motion'}
            </span>
          </div>
        </div>
      </aside>
      {!phone && cameraNavigation}
      <footer className="galaxy-disclosure" ref={disclosureRef}>
        <span className="galaxy-render-tag">Procedural 3D reconstruction</span>
      </footer>
      <div
        className="galaxy-status"
        ref={statusRef}
        role="status"
        aria-live="polite"
      >
        {state.error
          ? state.error
          : state.loading
            ? 'Continuing your journey…'
            : state.handoffToLocal
              ? 'Traveling to Local Neighborhood'
              : state.target
                ? `Traveling to ${galaxyById(state.target)?.name ?? 'intergalactic atlas'}`
                : `Exploring ${g?.name ?? 'intergalactic atlas'}`}
      </div>
      {(state.target || state.loading || state.entryReturn) && !state.error && (
        <div className="galaxy-travel" ref={transitionRef}>
          <span>
            {state.entryReturn && !state.target
              ? 'SCROLL JOURNEY · CANCEL RETURNS TO ENTRY'
              : 'REFERENCE-FRAME TRANSITION · NOT PHYSICAL FLIGHT'}
          </span>
          {sunApproachInFlight && approachSunControl}
          <button onClick={() => command('cancel')}>Cancel travel</button>
        </div>
      )}
      {flightDistance && flightReadout && (
        <div className="galaxy-flight-readout" role="group" aria-label="Model light-years remaining" aria-live="off">
          <span>Model light-years remaining</span>
          <strong className="galaxy-flight-distance">{flightDistance}</strong>
          <small>{flightReadout.originLabel}</small>
        </div>
      )}
      {state.error && (
        <div className="galaxy-error" ref={transitionRef}>
          <p>
            3D travel is unavailable. Destination facts and sources remain
            readable.
          </p>
          {!sceneUnavailable && (
            <button onClick={() => command('visit', view)}>Retry 3D</button>
          )}
          <button onClick={() => window.location.reload()}>
            Reload explorer
          </button>
        </div>
      )}
      {info && (
        <AccessibleDialog
          className="galaxy-science"
          label="Universe science and sources"
          onClose={() => setInfo(false)}
        >
          <button
            className="galaxy-science-close"
            onClick={() => setInfo(false)}
          >
            Close sources
          </button>
          <h2>{g?.name ?? 'Intergalactic atlas'} · evidence & model</h2>
          {g?.kind === 'nebula' && <NebulaInformation record={g} />}
          {g && g.kind !== 'nebula' && (
            <>
              <h3>Adopted observations and estimates</h3>
              <p>{g.distanceNote}</p>
              {g.mass && <p>Mass: {g.mass}</p>}
              <p>
                Center direction: RA {g.raDeg.toFixed(6)}°, Dec{' '}
                {g.decDeg.toFixed(6)}°.{' '}
                {g.coordinateFrame ?? galaxyProvenance.coordinates} Reference:{' '}
                {g.coordinateBibcode}.
              </p>
              <p>{galaxyProvenance.uncertainty}</p>
              <p>
                <a href={g.distanceSource} target="_blank" rel="noreferrer">
                  Distance / research source
                </a>{' '}
                ·{' '}
                <a href={g.reference} target="_blank" rel="noreferrer">
                  Observational or morphology reference
                </a>{' '}
                ·{' '}
                <a
                  href={g.coordinateSource ?? galaxyProvenance.coordinateSource}
                  target="_blank"
                  rel="noreferrer"
                >
                  Center coordinate source
                </a>
              </p>
            </>
          )}
          {g?.kind !== 'nebula' && (
            <>
              <h3>What the model adds</h3>
              <p>
                Every luminous point, dust cloud, spiral-arm phase, depth, glow
                and animation is procedural. They are not recovered star
                positions, a photograph of the far side, a measured population
                count, or a dynamical simulation. Colors are chosen for
                readability and informed by reference imagery.
              </p>
              {g?.orientation ? (
                <p>
                  Reference disk inclination {g.orientation.inclination}° and
                  major-axis position angle {g.orientation.pa}° east of north
                  are adopted from{' '}
                  <a
                    href={g.orientation.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    this research
                  </a>
                  . “Earth direction” returns to that line of sight. A single
                  flat disk omits warps, tracer dependence and near-side
                  ambiguity. Initial viewing angle, arm phase and rotation are
                  illustrative.
                </p>
              ) : g?.id !== 'milky-way' ? (
                <p>
                  Orientation and three-dimensional proportions are
                  illustrative, not a fitted deprojection. No measured disk
                  inclination, position angle or hidden-side structure is
                  asserted for this view. A black-hole disk does not inherit its
                  host galaxy’s inclination.
                </p>
              ) : (
                <p>
                  Orientation and three-dimensional proportions are
                  illustrative, not a fitted deprojection. The Milky Way uses a
                  Sun-facing radial axis and Galactic north. The Sun marker
                  adopts 8.275 ± 0.009 statistical ± 0.033 systematic kpc from
                  the center (GRAVITY 2021), and 20.8 ± 0.3 pc above the local
                  mid-plane (Bennett & Bovy 2019). Arm phases and the Local Arm
                  guide are schematic, not a precise map.
                </p>
              )}
              {g?.kind === 'black-hole' ? (
                <p>
                  Rays are numerically bent using a non-spinning Schwarzschild
                  null-orbit equation, with approximate finite-camera
                  initialization and a finite step budget. The disk at 3–11
                  Schwarzschild radii, color, brightness asymmetry, flow and
                  background sky are generated illustrations, not recovered
                  observations of this object. Disk crossings produce
                  camera-dependent arcs. This is not Kerr ray tracing, a plasma
                  simulation, calibrated radiative transfer or physical time
                  evolution. All black holes share this illustrative lensing
                  style. On-screen size is an artistic presentation, not a
                  common physical scale. Foreground geometry ahead of the center
                  retains its original color and depth; embedded near-field
                  matter is not ray-traced. EHT images measure radio emission
                  near the black hole, not its interior.
                </p>
              ) : (
                g && (
                  <p>
                    {calibratedHost ? (
                      <>
                        The host reference span adopts approximately{' '}
                        {Math.round(
                          calibratedHost.adoptedDiameterLy,
                        ).toLocaleString('en-US')}{' '}
                        light-years. {calibratedHost.adoptionNote}{' '}
                        <a
                          href={calibratedHost.source}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Host-size source
                        </a>
                        .{' '}
                      </>
                    ) : (
                      <>
                        Model extent: {g.model.radius} kpc radius is an artistic
                        display parameter, not a measured edge.{' '}
                      </>
                    )}
                    The current camera radius of approximately{' '}
                    {galaxyCameraRadiusKpc.toFixed(1)} model kpc uses this
                    frame’s adopted conversion. It is not a spacecraft position.
                  </p>
                )
              )}
              {g && <GalaxyLibraryEvidence record={g} />}
            </>
          )}
          <h3>Coordinates & scale</h3>
          <p>
            Scientific coordinates remain in heliocentric kpc. The atlas
            preserves adopted sky directions and maps radial distance d to 110 ×
            log10(1 + d / 20) display units. This is a uniform 2× expansion of
            compressed atlas positions, not physical distances or galaxy sizes.
            Galaxy radii are normalized to 6 display units. Compressed
            directions rotate into the Galactic frame around the Sun anchor; the
            Milky Way center defines the origin of that frame. This changes
            pairwise angles and distances away from the Sun. Do not measure
            physical separations from the screen.
          </p>
          <p>
            Local galaxy frames use normalized model coordinates. Nebula volumes
            use the adopted footprint in light-years relative to their sourced
            host reference span; their picker markers are enlarged. Black holes
            use a separate visual scale at their host center. The host overlap
            uses an 8:1 camera transform, not a physical size comparison. Camera
            paths and progress describe an interface transition. Around the Sun,
            overlapping render layers map the existing stellar coordinates into
            the Galactic frame at 148 local display units per light-year. This
            preserves the stellar neighborhood’s adopted separations, but Solar
            System sizes and distances retain their existing transformations.
            Scroll inward near the Sun to return naturally; Return restores your
            departure view. The Oort Cloud is an uncertain, largely unobserved
            reservoir, often described at roughly 2,000–100,000 AU. It overlaps
            interstellar distance scales; it is not the software’s transition
            boundary.
          </p>
          <p>
            <a href={journeySources.center} target="_blank" rel="noreferrer">
              GRAVITY 2021 distance
            </a>{' '}
            ·{' '}
            <a href={journeySources.height} target="_blank" rel="noreferrer">
              Sun’s height / Gaia DR2
            </a>{' '}
            ·{' '}
            <a href={journeySources.oort} target="_blank" rel="noreferrer">
              NASA Oort Cloud
            </a>
          </p>
          {g?.kind === 'black-hole' && (
            <p>
              <a
                href={journeySources.inspiration}
                target="_blank"
                rel="noreferrer"
              >
                James et al. 2015: lensing reference
              </a>{' '}
              ·{' '}
              <a
                href={journeySources.visualReference}
                target="_blank"
                rel="noreferrer"
              >
                NASA / Schnittman: viewing-angle reference
              </a>
              . No film assets or external simulation code are included.
            </p>
          )}
          <h3>Snapshot & rights</h3>
          <p>
            Curated snapshot {galaxyProvenance.snapshot}.{' '}
            {galaxyProvenance.rights}
          </p>
          <p>
            Linked observatory pages document observation dates, credits,
            coverage, and usage terms. Nebula previews retain their
            own source-specific credits and policies. Nebula colors and
            projected filaments are conditioned by those images inside inferred
            absorbing volumes, not measured three-dimensional scans.
          </p>
        </AccessibleDialog>
      )}
    </section>
  );
}
