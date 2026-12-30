'use client';

import CameraModeSwitch from './CameraModeSwitch';
import type { CameraModeRequest, CameraModeStatus } from './cameraModeProtocol';

import { isLocalCameraKey } from './localCameraKeyboard';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { catalogObjects, type CatalogObject } from './catalog';
import { catalogPage } from './catalogWindow';
import { ScienceTools } from './ScienceTools';
import { ScenePopover } from './ScenePopover';
import GalaxyNavigator from './GalaxyNavigator';
import {
  galaxyById,
  galaxyHome,
  type GalaxyCommand,
  type UniverseView,
} from './galaxies';
import type { GalaxyLabel } from './GalaxyDomain';
import { checkedStellarEpoch } from './epochPolicy';
import { getDestinationSystemByAnchor } from './destinationSystems';
import {
  destinationNarrative,
  stellarInspectionLabel,
} from './destinationPresentation';
import { exoplanetsForHost, getExoplanet } from './exoplanets';
import {
  localStellarObjects,
  distanceLightYears,
  getStellarObject,
  stellarObjects,
  stellarSourceRecordHref,
  type StellarObjectRecord,
  getStellarSystem,
  separationLightYears,
  STELLAR_EPOCH_POLICY,
} from './stellar';
import type {
  CosmicScale,
  ExoplanetFocusRequest,
  FocusRequest,
  StellarTravelRequest,
  SystemObjectFocusRequest,
} from './SolarSystemScene';
import {
  GRAPHICS_QUALITY_OPTIONS,
  type GraphicsQualitySetting,
} from './graphicsQuality';
import { getBodyOrientation } from './bodyOrientation';
import { confidenceCopy, worlds, type Confidence, type World } from './worlds';
import { AccessibleDialog } from './AccessibleDialog';
import { SourceInspector } from './SourceInspector';
import { StellarSnapshot } from './source-record/StellarSnapshot';
import { claimsForContext } from './science';
import { EducationPanel } from './EducationPanel';
import type { EducationTarget } from './education';

type ViewMode = 'overview' | 'interior' | 'environment';
type ExperienceMode = 'EXPLORE' | 'CATALOG';
type ScaleDestination =
  'earth' | 'sun' | 'solar-system' | 'neighborhood' | 'milky-way' | 'atlas';
type ArrivalSelection = CatalogObject['arrivalSelection'] & {
  fromCatalog?: true;
};
type StellarTravelState = {
  sourceId: string | null;
  targetId: string;
  progress: number;
  totalLightYears: number;
  remainingLightYears: number;
  status: 'traveling' | 'arrived';
};

const SolarSystemScene = dynamic(() => import('./SolarSystemScene'), {
  ssr: false,
  loading: () => (
    <div className="scene-loading">
      <i />
      <span>LOCATING HOME</span>
    </div>
  ),
});

function ConfidenceMark({
  level,
  compact = false,
}: {
  level: Confidence;
  compact?: boolean;
}) {
  return (
    <span className={`confidence ${level}`} title={confidenceCopy[level]}>
      <i aria-hidden="true" />
      <span aria-hidden="true">{compact ? level.slice(0, 3) : level}</span>
      <span className="sr-only">
        {level}: {confidenceCopy[level]}
      </span>
    </span>
  );
}

function PlanetVisual({
  world,
  small = false,
}: {
  world: World;
  small?: boolean;
}) {
  return (
    <div
      className={`planet-visual planet-${world.id} ${small ? 'planet-small' : ''}`}
      style={
        {
          '--planet-color': world.color,
          '--planet-accent': world.accent,
        } as React.CSSProperties
      }
      aria-label={`Illustrative visualization of ${world.name}`}
    >
      <div className="planet-orb">
        <span className="planet-detail" />
      </div>
      {world.id === 'saturn' && <span className="rings" />}
      {world.id === 'uranus' && <span className="rings uranus-rings" />}
      {!small && <span className="planet-shadow" />}
    </div>
  );
}

function Metric({
  label,
  value,
  compare,
  claimId,
}: {
  label: string;
  value: string;
  compare?: string;
  claimId?: string;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {compare && <em>{compare}</em>}
      {claimId && (
        <SourceInspector
          claimIds={[claimId]}
          label={`Evidence: ${label.toLowerCase()}`}
        />
      )}
    </div>
  );
}

function Overview({ world }: { world: World }) {
  return (
    <div className="view-grid">
      <section className="story-card">
        <div className="eyebrow-row">
          <span>PLANET STORY</span>
          <span className="model-note">SUMMARY · MIXED EVIDENCE</span>
        </div>
        <p>{world.story}</p>
        <SourceInspector
          context={{ kind: 'world', id: world.id }}
          label="Evidence for this world's facts"
        />
        <div className="truth-line">
          <ConfidenceMark level="illustrative" />
          <span>{world.visualNote}</span>
        </div>
      </section>
      <section className="metrics-grid">
        <Metric
          claimId={`world.${world.id}.radius`}
          label="RADIUS"
          value={world.radius}
          compare={`${world.radiusEarth.toFixed(world.radiusEarth < 10 ? 2 : 1)}× Earth`}
        />
        <Metric
          claimId={`world.${world.id}.gravity`}
          label="GRAVITY"
          value={world.gravity}
          compare={`${world.gravityEarth.toFixed(world.gravityEarth < 10 ? 2 : 1)}× Earth`}
        />
        <Metric
          claimId={`world.${world.id}.day`}
          label="DAY"
          value={world.day}
        />
        <Metric
          claimId={`world.${world.id}.year`}
          label="YEAR"
          value={world.year}
        />
        <Metric
          claimId={`world.${world.id}.distance`}
          label="FROM SUN"
          value={world.distance}
        />
        <Metric
          claimId={`world.${world.id}.moons`}
          label="MOONS"
          value={world.moons}
        />
      </section>
      <section className="fact-strip">
        {world.facts.map((fact, index) => (
          <div key={fact.label}>
            <ConfidenceMark
              level={
                claimsForContext({ kind: 'world', id: world.id, index })[0]
                  ?.confidence ?? fact.confidence
              }
              compact
            />
            <span>{fact.label}</span>
            <strong>{fact.value}</strong>
            <SourceInspector
              context={{ kind: 'world', id: world.id, index }}
              label={`Evidence: ${fact.label}`}
            />
          </div>
        ))}
      </section>
    </div>
  );
}

function Interior({ world }: { world: World }) {
  const layers = world.layers;
  return (
    <div className="interior-view">
      <div
        className="cutaway-wrap"
        aria-label={`Modeled interior layers of ${world.name}`}
      >
        <div
          className="cutaway"
          style={{ '--shell': world.color } as React.CSSProperties}
        >
          {layers.map((layer, i) => (
            <span
              key={layer.name}
              style={{
                background: layer.color,
                inset: `${i * (42 / Math.max(1, layers.length - 1))}%`,
              }}
            />
          ))}
          <i className="cut-line" />
        </div>
        <p>RELATIVE LAYERS · NOT TO SCALE</p>
      </div>
      <div className="layers-list">
        <div className="eyebrow-row">
          <span>WHAT IT’S MADE OF</span>
          <span className="model-note">MODEL + MEASUREMENT</span>
        </div>
        {layers.map((layer, i) => (
          <article key={layer.name}>
            <span className="layer-number">0{i + 1}</span>
            <i style={{ background: layer.color }} />
            <div>
              <h3>{layer.name}</h3>
              <p>{layer.note}</p>
            </div>
            <ConfidenceMark level={layer.confidence} compact />
            <SourceInspector
              context={{ kind: 'layer', id: world.id, index: i }}
              label={`Evidence: ${layer.name}`}
            />
          </article>
        ))}
        <p className="model-caveat">
          Interior boundaries are simplified. We infer deep structure from
          gravity, magnetic fields, seismology where available, equations of
          state, and formation models—not from direct photographs.
        </p>
      </div>
    </div>
  );
}

function Environment({ world }: { world: World }) {
  const noSurface =
    world.surface.startsWith('No solid') ||
    world.surface.startsWith('No accessible');
  return (
    <div className="environment-view">
      <div className={`horizon horizon-${world.id}`}>
        <span />
        <div className="horizon-copy">
          <b>{noSurface ? 'DESCENDING' : 'AT THE SURFACE'}</b>
          <strong>{world.temperature}</strong>
          <em>{world.pressure}</em>
        </div>
      </div>
      <div className="environment-notes">
        <article>
          <span>01</span>
          <div>
            <b>ATMOSPHERE / EXTERIOR</b>
            <p>{world.atmosphere}</p>
          </div>
        </article>
        <article>
          <span>02</span>
          <div>
            <b>{noSurface ? 'WHY YOU CANNOT LAND' : 'GROUND'}</b>
            <p>{world.surface}</p>
          </div>
        </article>
        <article>
          <span>03</span>
          <div>
            <b>WEATHER & MOTION</b>
            <p>{world.weather}</p>
          </div>
        </article>
        <article className="oddity">
          <span>!</span>
          <div>
            <b>THE STRANGE PART</b>
            <p>{world.oddity}</p>
          </div>
        </article>
      </div>
    </div>
  );
}

function SystemMap({
  current,
  onSelect,
  onClose,
}: {
  current: World;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <AccessibleDialog
      className="modal system-modal"
      label="Solar System map"
      onClose={onClose}
    >
      <button
        className="modal-close"
        onClick={onClose}
        aria-label="Close system map"
      >
        CLOSE ×
      </button>
      <div className="map-heading">
        <span>SYSTEM MAP</span>
        <h2>One star. Eight worlds.</h2>
        <p>
          Orbital spacing and body sizes are compressed for exploration.
          Distances below are real average orbital distances.
        </p>
      </div>
      <div className="system-map">
        <div className="map-sun" />
        {worlds.slice(1).map((world, i) => (
          <button
            key={world.id}
            className={`map-orbit ${current.id === world.id ? 'active' : ''}`}
            style={{ '--orbit': i } as React.CSSProperties}
            onClick={() => onSelect(world.id)}
            aria-label={`Travel to ${world.name}`}
          >
            <span className="orbit-line" />
            <i style={{ background: world.color }} />
            <b>{world.name}</b>
            <em>{world.distance}</em>
          </button>
        ))}
      </div>
      <div className="scale-note">
        <span>EXPLORATION SCALE</span>
        <p>
          A true-scale view would make most worlds microscopic and leave immense
          empty gaps. This map preserves order and relative context without
          pretending the spacing is literal.
        </p>
      </div>
    </AccessibleDialog>
  );
}

function ComparePanel({
  world,
  onClose,
}: {
  world: World;
  onClose: () => void;
}) {
  const earth = worlds.find((item) => item.id === 'earth')!;
  const bars = [
    ['Radius', world.radiusEarth, 1],
    ['Mass', Number.parseFloat(world.mass.replaceAll(',', '')), 1],
    ['Gravity', world.gravityEarth, 1],
  ] as const;
  return (
    <AccessibleDialog
      className="modal compare-modal"
      label={`${world.name} compared with Earth`}
      onClose={onClose}
    >
      <button className="modal-close" onClick={onClose}>
        CLOSE ×
      </button>
      <div className="compare-heading">
        <span>EARTH REFERENCE</span>
        <h2>
          {world.name} <i>vs</i> Earth
        </h2>
      </div>
      <div className="compare-worlds">
        <div>
          {world.id === 'sun' ? (
            <div className="planet-visual planet-small compare-sun-portrait">
              {/* Serve the original, credited local frame without a second canvas. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/observations/aia-304-20240510/frame-0.png"
                width={512}
                height={512}
                alt="The Sun in false-color extreme ultraviolet, with bright active regions across the disk"
              />
            </div>
          ) : (
            <PlanetVisual world={world} small />
          )}
          <strong>{world.name}</strong>
          <span>{world.kind}</span>
        </div>
        <b>:</b>
        <div>
          <PlanetVisual world={earth} small />
          <strong>Earth</strong>
          <span>Reference world</span>
        </div>
      </div>
      {world.id === 'sun' && (
        <p className="compare-sun-credit">
          Portraits are not to scale. About {Math.round(world.radiusEarth)}{' '}
          Earths span the Sun’s diameter.
          <small>
            Sun: archived 304 Å extreme ultraviolet, false color, 10 May 2024.
            NASA/SDO and the AIA science team; visualization via Helioviewer.
          </small>
        </p>
      )}
      <div className="bar-compare">
        {bars.map(([label, a, b]) => {
          const max = Math.max(a, b, 1);
          return (
            <div key={label}>
              <span>{label}</span>
              <div>
                <i
                  style={{
                    width: `${Math.max(3, (a / max) * 100)}%`,
                    background: world.color,
                  }}
                />
                <em>{a.toLocaleString()}×</em>
              </div>
              <div>
                <i
                  style={{
                    width: `${Math.max(3, (b / max) * 100)}%`,
                    background: earth.color,
                  }}
                />
                <em>1×</em>
              </div>
            </div>
          );
        })}
      </div>
      <div className="weight-card">
        <span>IF YOU WEIGH 180 LB ON EARTH</span>
        <strong>
          {Math.round(180 * world.gravityEarth).toLocaleString()} lb
        </strong>
        <p>
          Scale reading based on surface/cloud-top gravity—not mass or the
          experience of standing there.
        </p>
      </div>
    </AccessibleDialog>
  );
}

function CatalogPanel({
  open,
  epoch,
  selectedId,
  onSelect,
  onTravel,
  onClose,
  sceneUnavailable = false,
}: {
  open: boolean;
  epoch: number;
  selectedId: string;
  onSelect: (id: string) => void;
  onTravel: (object: CatalogObject) => void;
  onClose: () => void;
  sceneUnavailable?: boolean;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    panelRef.current?.focus();
    return () => {
      // The compact Catalog trigger is hidden once its menu closes.
      // Resolve the active header now, after any resize or explicit trip.
      const trigger =
        document.querySelector<HTMLButtonElement>('.phone-hub-toggle') ??
        document.querySelector<HTMLButtonElement>(
          '[aria-controls="object-catalog"]',
        ) ??
        previous;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [distanceLimit, setDistanceLimit] = useState(100);
  const [spectral, setSpectral] = useState('ALL');
  const [catalogPageIndex, setCatalogPageIndex] = useState(0);
  const filtered = useMemo(() => {
    const searchText = (value: string) =>
      value.toLowerCase().replace(/[‘’]/g, "'");
    const normalized = searchText(query.trim());
    return catalogObjects.filter(
      (object) =>
        (category === 'ALL' ||
          object.category === category ||
          (category === 'PLANETARY SYSTEM' && object.hasPlanets) ||
          (category === 'MULTIPLES' &&
            object.architecture !== 'single' &&
            Boolean(object.architecture))) &&
        object.distanceLightYears <= distanceLimit &&
        (spectral === 'ALL' || object.spectralGroup === spectral) &&
        (!normalized ||
          searchText(
            `${object.name} ${object.designation} ${object.type}`,
          ).includes(normalized)),
    );
  }, [category, query, distanceLimit, spectral]);
  const page = catalogPage(filtered, catalogPageIndex);
  const selected =
    page.items.find((object) => object.id === selectedId) ?? page.items[0];

  return (
    <aside
      ref={panelRef}
      id="object-catalog"
      className={`catalog-panel ${open ? 'open' : ''}`}
      aria-hidden={!open}
      inert={!open}
      aria-label="Helios object catalog"
      tabIndex={open ? 0 : -1}
      onKeyDown={(event) => {
        // Keep native scrolling/editing, but never pass catalog keys to the scene.
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="catalog-heading">
        <h2>Object catalog</h2>
        <button onClick={onClose}>CLOSE CATALOG x</button>
        <p>
          {sceneUnavailable
            ? 'Browse objects and source records. 3D travel is unavailable.'
            : 'Select an object to inspect it, or travel from its result row.'}
        </p>
      </div>
      <label className="catalog-search">
        <span>SEARCH OBJECTS</span>
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCatalogPageIndex(0);
          }}
          placeholder="Name, designation, or object type"
          autoComplete="off"
        />
      </label>
      {selected && (
        <section
          className="catalog-detail"
          aria-label={`${selected.name} catalog detail`}
        >
          <span>Selected object · {selected.category}</span>
          <strong>{selected.name}</strong>
          <h3>{selected.type}</h3>
          <p>{selected.designation}</p>
          <dl className="catalog-quick-facts">
            <div>
              <dt>
                {selected.category === 'PLANET'
                  ? 'Host distance'
                  : 'Reference distance'}
              </dt>
              <dd>{selected.distanceLightYears.toFixed(2)} light-years</dd>
            </div>
          </dl>
          <a
            className="catalog-source"
            href={
              getExoplanet(selected.id)?.provenance.sourceUrl ??
              stellarSourceRecordHref(selected.id)
            }
            target="_blank"
            rel="noreferrer"
          >
            OPEN SOURCE RECORD ↗
          </a>
          <details className="catalog-notes">
            <summary>Catalog notes &amp; evidence</summary>
            <dl>
              <div>
                <dt>POSITION POLICY</dt>
                <dd>
                  {selected.id === 'sol'
                    ? 'Heliocentric origin'
                    : `ICRS · Julian epoch ${epoch} linear motion`}
                </dd>
              </div>
              <div>
                <dt>PROVENANCE</dt>
                <dd>{selected.provenance}</dd>
              </div>
            </dl>
            {selected.category === 'STELLAR REMNANT' && (
              <p className="catalog-object-science">
                A white dwarf is an exposed stellar core: roughly planet-sized
                in physical radius, supported by electron degeneracy, with
                extreme density. Render size and brightness are exaggerated for
                approach; spectral type is cataloged. No accretion disk is
                invented.
              </p>
            )}
            {selected.category === 'BROWN DWARF' && (
              <p className="catalog-object-science">
                A cool substellar object below sustained hydrogen fusion. Its
                spectral class is cataloged; the dim warm rendering is
                illustrative and does not imply a resolved visible-light
                photograph.
              </p>
            )}
            <SourceInspector
              context={
                selected.id === 'sol'
                  ? { kind: 'world', id: 'sun' }
                  : {
                      kind:
                        selected.category === 'PLANET'
                          ? 'exoplanet'
                          : 'stellar',
                      id: selected.id,
                    }
              }
              label="Catalog evidence and dates"
            />
          </details>
          {sceneUnavailable && selected.id !== 'sol' && (
            <p role="status">
              3D travel is unavailable. You can still inspect this catalog
              record and its evidence, or use EDUCATION’s written alternatives.
            </p>
          )}
        </section>
      )}
      <div
        className="catalog-filters"
        role="group"
        aria-label="Catalog categories"
      >
        {(
          [
            'ALL',
            'STAR',
            'PLANET',
            'PLANETARY SYSTEM',
            'MULTIPLES',
            'STELLAR REMNANT',
            'BROWN DWARF',
          ] as const
        ).map((item) => (
          <button
            key={item}
            className={category === item ? 'active' : ''}
            aria-pressed={category === item}
            onClick={() => {
              setCategory(item);
              setCatalogPageIndex(0);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="catalog-refine">
        <label>
          RANGE{' '}
          <select
            aria-label="Catalog distance"
            value={distanceLimit}
            onChange={(event) => {
              setDistanceLimit(Number(event.target.value));
              setCatalogPageIndex(0);
            }}
          >
            <option value={10}>WITHIN 10 LY</option>
            <option value={20}>WITHIN 20 LY</option>
            <option value={100}>ALL NEARBY</option>
          </select>
        </label>
        <label>
          STAR / HOST SPECTRUM{' '}
          <select
            aria-label="Star or host spectral group"
            title="For planets, filter by the host star's catalog spectral type."
            value={spectral}
            onChange={(event) => {
              setSpectral(event.target.value);
              setCatalogPageIndex(0);
            }}
          >
            {['ALL', 'A', 'F', 'G', 'K', 'M', 'D', 'L', 'T', 'Y'].map(
              (group) => (
                <option key={group}>{group}</option>
              ),
            )}
          </select>
        </label>
        <span>{filtered.length} OBJECTS</span>
      </div>
      <div className="catalog-results" aria-label="Scientific objects">
        {page.items.map((object) => {
          const isSelected = selected?.id === object.id;
          const isHome = object.id === 'sol';
          const travelDisabled = sceneUnavailable && !isHome;
          const travelLabel = isHome
            ? 'RETURN HOME'
            : travelDisabled
              ? '3D TRAVEL UNAVAILABLE'
              : 'TAKE ME THERE';

          return (
            <div
              key={object.id}
              className={`catalog-result${isSelected ? ' active' : ''}`}
              data-catalog-target={object.id}
            >
              <button
                type="button"
                className="catalog-select"
                aria-pressed={isSelected}
                onClick={() => onSelect(object.id)}
              >
                <i aria-hidden="true" />
                <span>
                  <strong>{object.name}</strong>
                  <em>
                    {object.category} · {object.distanceLightYears.toFixed(2)}{' '}
                    LY
                  </em>
                </span>
                <b aria-hidden="true">↗</b>
              </button>
              <button
                type="button"
                className="catalog-travel"
                aria-label={`${travelLabel}: ${object.name}`}
                disabled={travelDisabled}
                onClick={() => {
                  if (!travelDisabled) onTravel(object);
                }}
              >
                {travelLabel}
              </button>
            </div>
          );
        })}
        {!filtered.length && <p>No objects match this search.</p>}
      </div>
      {page.pages > 1 ? (
        <nav className="catalog-pagination" aria-label="Catalog result pages">
          <button
            disabled={page.page === 0}
            onClick={() => setCatalogPageIndex(page.page - 1)}
          >
            Previous
          </button>
          <span role="status">
            Page {page.page + 1} of {page.pages} · {page.total} objects
          </span>
          <button
            disabled={page.page + 1 >= page.pages}
            onClick={() => setCatalogPageIndex(page.page + 1)}
          >
            Next
          </button>
        </nav>
      ) : (
        <p className="catalog-page-summary" role="status">
          All {page.total} objects are on this page.
        </p>
      )}
    </aside>
  );
}

export default function Home() {
  const [toolbarMenu, setToolbarMenu] = useState<
    'travel' | 'local-controls' | 'universe-controls' | null
  >(null);
  const [graphicsQuality, setGraphicsQuality] =
    useState<GraphicsQualitySetting>('AUTO');
  const [eventPreview, setEventPreview] = useState(0);
  const [stellarEpoch, setStellarEpoch] = useState<number>(2026.81);
  const [pauseAnimations, setPauseAnimations] = useState(false);
  const [experienceMode, setExperienceMode] =
    useState<ExperienceMode>('EXPLORE');
  const [selectedCatalogId, setSelectedCatalogId] =
    useState('proxima-centauri');
  const [selectedId, setSelectedId] = useState('earth');
  const [view, setView] = useState<ViewMode>('overview');
  const [travelTo, setTravelTo] = useState<World | null>(null);
  const [sceneUnavailable, setSceneUnavailable] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [sourceRecord, setSourceRecord] = useState<StellarObjectRecord | null>(
    null,
  );
  const [galaxyState, setGalaxyState] = useState(galaxyHome);
  const [galaxySourcesOpen, setGalaxySourcesOpen] = useState(false);
  const wasGalaxyActive = useRef(false);
  const restoreUniverseFocus = useRef(true);
  const universeEntryButtonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const returning = wasGalaxyActive.current && !galaxyState.active;
    wasGalaxyActive.current = galaxyState.active;
    if (galaxyState.active) restoreUniverseFocus.current = true;
    if (!returning || !restoreUniverseFocus.current) return;
    const frame = requestAnimationFrame(() =>
      (universeEntryButtonRef.current?.isConnected
        ? universeEntryButtonRef.current
        : document.getElementById('universe-entry')
      )?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [galaxyState.active]);
  const [galaxyLabels, setGalaxyLabels] = useState<GalaxyLabel[]>([]);
  const [galaxyRequest, setGalaxyRequest] = useState<GalaxyCommand>();
  const [galaxyDeparture, setGalaxyDeparture] = useState(false);
  const sendGalaxyCommand = (
    action: GalaxyCommand['action'],
    id?: UniverseView,
  ) => {
    if (sceneUnavailable) {
      setGalaxyState((state) =>
        action === 'exit' || action === 'back' || action === 'cancel'
          ? galaxyHome
          : {
              ...state,
              active: true,
              view: id ?? state.view,
              error:
                '3D rendering is unavailable. Explore the written destination evidence below.',
            },
      );
      return;
    }
    if (action === 'visit') setGalaxyDeparture(true);
    else if (action === 'exit' || action === 'back' || action === 'cancel')
      setGalaxyDeparture(false);
    setGalaxyRequest((previous) => ({
      sequence: (previous?.sequence ?? 0) + 1,
      action,
      id,
    }));
  };
  const hudRef = useRef<HTMLElement>(null);
  const [compactScaleRoutes, setCompactScaleRoutes] = useState(true);
  useLayoutEffect(() => {
    // Match the Galaxy toolbar: keep the short-window / phone disclosure.
    const compact = window.matchMedia(
      '(max-width: 1100px), (max-height: 580px)',
    );
    const update = () => {
      const activeRoute = hudRef.current?.querySelector(
        '.scale-route-controls',
      );
      if (compact.matches && activeRoute?.contains(document.activeElement))
        setToolbarMenu('travel');
      setCompactScaleRoutes(compact.matches);
    };
    update();
    compact.addEventListener('change', update);
    return () => compact.removeEventListener('change', update);
  }, []);
  const [hudClearance, setHudClearance] = useState(86);
  const [localContextClearance, setLocalContextClearance] = useState(144);
  useLayoutEffect(() => {
    const hud = hudRef.current;
    if (!hud) return;
    const measure = () => {
      const hudBottom = Math.ceil(hud.getBoundingClientRect().bottom);
      setHudClearance(hudBottom + 10);
      setLocalContextClearance(hudBottom + 8);
    };
    // Commit HUD clearance outside the ResizeObserver delivery cycle.
    let pendingMeasure: number | null = null;
    const observer = new ResizeObserver(() => {
      if (pendingMeasure !== null) return;
      pendingMeasure = window.requestAnimationFrame(() => {
        pendingMeasure = null;
        measure();
      });
    });
    observer.observe(hud);
    measure();
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      if (pendingMeasure !== null) window.cancelAnimationFrame(pendingMeasure);
      window.removeEventListener('resize', measure);
    };
  }, []);
  const [educationOpen, setEducationOpen] = useState(false);
  const [pendingReadingDestination, setPendingReadingDestination] =
    useState<EducationTarget | null>(null);
  const educationButtonRef = useRef<HTMLButtonElement>(null);
  // A quiz preview does not count as a learner visiting the scene, including
  // after closing and reopening the lesson at the same camera position.
  const [educationQuizCamera, setEducationQuizCamera] = useState(false);
  const [educationHomeReset, setEducationHomeReset] = useState(0);
  const [educationPanelWidth, setEducationPanelWidth] = useState<number | null>(
    null,
  );
  const [educationTarget, setEducationTarget] =
    useState<EducationTarget | null>(null);
  // Ownership survives arrival so changing topics can also cancel an in-flight
  // education planet approach, without changing ordinary exploration travel.
  const educationNavigationRef = useRef<
    | (EducationTarget & { presentation?: true; pendingSolarFocus?: boolean })
    | null
  >(null);
  const educationNavigationRevision = useRef(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [selectedStellarId, setSelectedStellarId] = useState<string | null>(
    null,
  );
  const [arrivedStellarId, setArrivedStellarId] = useState<string | null>(null);
  const [selectedExoplanetId, setSelectedExoplanetId] = useState<string | null>(
    null,
  );
  const [focusedExoplanetId, setFocusedExoplanetId] = useState<string | null>(
    null,
  );
  const [selectedSystemObjectId, setSelectedSystemObjectId] = useState<
    string | null
  >(null);
  const [focusedSystemObjectId, setFocusedSystemObjectId] = useState<
    string | null
  >(null);
  const [scienceControlsOpen, setScienceControlsOpen] = useState(false);
  const destinationInfoOpen = scienceControlsOpen;
  const destinationInfoToggleRef = useRef<HTMLElement>(null);
  const closeDestinationInformation = useCallback(() => {
    setScienceControlsOpen(false);
    destinationInfoToggleRef.current?.focus();
  }, []);
  const [stellarTravel, setStellarTravel] = useState<StellarTravelState | null>(
    null,
  );
  const [interiorMode, setInteriorMode] = useState(false);
  const [activeLayer, setActiveLayer] = useState(0);
  const [minimalUi, setMinimalUi] = useState(false);
  const restoreUiRef = useRef<HTMLButtonElement>(null);
  const hiddenUiFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (minimalUi) {
      restoreUiRef.current?.focus();
    } else if (hiddenUiFocusRef.current?.isConnected) {
      hiddenUiFocusRef.current.focus();
      hiddenUiFocusRef.current = null;
    }
  }, [minimalUi]);
  const [following, setFollowing] = useState(true);
  const [localCameraMode, setLocalCameraMode] = useState<CameraModeStatus>();
  const [cameraModeRequest, setCameraModeRequest] =
    useState<CameraModeRequest>();
  const [quickTravelOpen, setQuickTravelOpen] = useState(false);
  const quickTravelButtonRef = useRef<HTMLButtonElement>(null);
  const closeQuickTravel = useCallback(() => {
    setQuickTravelOpen(false);
    const trigger = quickTravelButtonRef.current;
    if (
      trigger?.isConnected &&
      !trigger.disabled &&
      !trigger.closest('[hidden], [inert], [aria-hidden="true"]') &&
      trigger.getClientRects().length > 0 &&
      window.getComputedStyle(trigger).visibility === 'visible'
    )
      trigger.focus({ preventScroll: true });
    else hubButton.current?.focus({ preventScroll: true });
  }, []);
  const [spatialScale, setSpatialScale] = useState<CosmicScale>('SYSTEM');
  const [neighborhoodRequest, setNeighborhoodRequest] = useState(0);
  const [neighborhoodDeparture, setNeighborhoodDeparture] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest>({
    targetId: null,
    sequence: 0,
  });
  const [stellarTravelRequest, setStellarTravelRequest] =
    useState<StellarTravelRequest>({
      targetId: null,
      sourceId: null,
      distanceLightYears: 0,
      sequence: 0,
    });
  const [exoplanetFocusRequest, setExoplanetFocusRequest] =
    useState<ExoplanetFocusRequest>({ targetId: null, sequence: 0 });
  const [systemObjectFocusRequest, setSystemObjectFocusRequest] =
    useState<SystemObjectFocusRequest>({ targetId: null, sequence: 0 });
  const arrivalSelectionRef = useRef<ArrivalSelection | null>(null);
  const authoredStellarIntent = useRef<{
    targetId: string;
    sourceId: string;
    ticket: symbol;
    quizOwned?: boolean;
  } | null>(null);
  const interiorNoteRef = useRef<HTMLElement>(null);
  const interiorInspectorRef = useRef<HTMLElement>(null);
  const informationHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousInteriorModeRef = useRef(interiorMode);
  const quizOwnsInteriorFocusRef = useRef(false);
  useLayoutEffect(() => {
    // Capture the active question focus before the real mode transition runs.
    quizOwnsInteriorFocusRef.current = educationOpen && educationQuizCamera;
  }, [educationOpen, educationQuizCamera]);
  useEffect(() => {
    if (previousInteriorModeRef.current === interiorMode) return;
    previousInteriorModeRef.current = interiorMode;
    if (interiorMode) {
      // One entry transition synchronizes tool exclusivity across all entry routes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setScienceControlsOpen(false);
      if (!quizOwnsInteriorFocusRef.current)
        interiorInspectorRef.current?.focus();
    } else if (!quizOwnsInteriorFocusRef.current) {
      // I can switch straight from the cutaway to the information drawer.
      const trigger = detailOpen
        ? informationHeadingRef.current
        : destinationInfoToggleRef.current;
      if (trigger && !trigger.closest('[hidden], [inert]')) trigger.focus();
    }
  }, [interiorMode, detailOpen]);

  const worldInfoButtonRef = useRef<HTMLButtonElement>(null);
  const closeWorldInformation = useCallback(() => {
    setDetailOpen(false);
    // Only explicit drawer Close returns focus. Route/tool changes keep theirs.
    const trigger = worldInfoButtonRef.current;
    if (
      trigger?.isConnected &&
      !trigger.disabled &&
      !trigger.closest('[hidden], [inert], [aria-hidden="true"]') &&
      trigger.getClientRects().length > 0 &&
      window.getComputedStyle(trigger).visibility === 'visible'
    )
      trigger.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (
      sceneUnavailable &&
      detailOpen &&
      !(educationOpen && educationQuizCamera)
    )
      informationHeadingRef.current?.focus();
  }, [
    sceneUnavailable,
    detailOpen,
    educationOpen,
    educationQuizCamera,
    selectedId,
  ]);
  const world = useMemo(
    () => worlds.find((item) => item.id === selectedId)!,
    [selectedId],
  );
  const selectedStellarObject = useMemo(
    () =>
      selectedStellarId ? (getStellarObject(selectedStellarId) ?? null) : null,
    [selectedStellarId],
  );
  const selectedStellarSystem = selectedStellarObject
    ? getStellarSystem(selectedStellarObject.systemId)
    : null;
  const selectedExoplanet = useMemo(
    () =>
      selectedExoplanetId ? (getExoplanet(selectedExoplanetId) ?? null) : null,
    [selectedExoplanetId],
  );
  const selectedSystemObject = useMemo(
    () =>
      selectedSystemObjectId
        ? (getStellarObject(selectedSystemObjectId) ?? null)
        : null,
    [selectedSystemObjectId],
  );
  const arrivedStellarObject = useMemo(
    () =>
      arrivedStellarId ? (getStellarObject(arrivedStellarId) ?? null) : null,
    [arrivedStellarId],
  );
  const selectedStarPlanetCount = useMemo(
    () => (selectedStellarId ? exoplanetsForHost(selectedStellarId).length : 0),
    [selectedStellarId],
  );
  const destinationSystem = useMemo(
    () => getDestinationSystemByAnchor(arrivedStellarId) ?? null,
    [arrivedStellarId],
  );
  const selectedDestinationBody =
    destinationSystem?.bodies.find(
      (body) => body.objectId === selectedSystemObjectId,
    ) ?? null;
  const selectedDestinationOrbit =
    destinationSystem?.orbits.find(
      (orbit) => orbit.bodyId === selectedDestinationBody?.id,
    ) ?? null;
  const canReadWorld = Boolean(
    focusedId || (sceneUnavailable && focusRequest.targetId),
  );
  const travellingStellarObject = stellarTravel
    ? (getStellarObject(stellarTravel.targetId) ?? null)
    : null;

  const travelToWorld = useCallback(
    (id: string) => {
      setNeighborhoodDeparture(false);
      setGalaxyDeparture(false);
      const next = worlds.find((item) => item.id === id)!;
      setSelectedId(id);
      setSelectedStellarId(null);
      setArrivedStellarId(null);
      setSelectedExoplanetId(null);
      setFocusedExoplanetId(null);
      setSelectedSystemObjectId(null);
      setFocusedSystemObjectId(null);
      setStellarTravel(null);
      arrivalSelectionRef.current = null;
      authoredStellarIntent.current = null;
      setStellarTravelRequest((current) => ({
        targetId: null,
        sourceId: null,
        distanceLightYears: 0,
        sequence: current.sequence + 1,
      }));
      setExoplanetFocusRequest((current) => ({
        targetId: null,
        sequence: current.sequence + 1,
      }));
      setSystemObjectFocusRequest((current) => ({
        targetId: null,
        sequence: current.sequence + 1,
      }));
      setView('overview');
      setDetailOpen(sceneUnavailable);
      setFocusedId(null);
      setInteriorMode(false);
      setActiveLayer(0);
      setFollowing(true);
      setMapOpen(false);
      setCompareOpen(false);
      setQuickTravelOpen(false);
      setExperienceMode('EXPLORE');
      setTravelTo(sceneUnavailable ? null : next);
      setFocusRequest((current) => ({
        targetId: id,
        sequence: current.sequence + 1,
      }));
    },
    [sceneUnavailable],
  );

  const returnToNeighborhood = useCallback(() => {
    setNeighborhoodDeparture(false);
    setDetailOpen(false);
    setFocusedId(null);
    setInteriorMode(false);
    setFollowing(true);
    setCompareOpen(false);
    setTravelTo(null);
    setSelectedStellarId(null);
    setArrivedStellarId(null);
    setSelectedExoplanetId(null);
    setFocusedExoplanetId(null);
    setSelectedSystemObjectId(null);
    setFocusedSystemObjectId(null);
    setStellarTravel(null);
    arrivalSelectionRef.current = null;
    authoredStellarIntent.current = null;
    setExperienceMode('EXPLORE');
  }, []);
  const returnToSystem = useCallback(() => {
    setNeighborhoodDeparture(false);
    setGalaxyDeparture(false);
    // Home owns the entire route, including an active or still-loading Universe.
    setGalaxyRequest((previous) => ({
      sequence: (previous?.sequence ?? 0) + 1,
      action: 'exit',
    }));
    setGalaxyState({ ...galaxyHome });
    setDetailOpen(false);
    setFocusedId(null);
    setInteriorMode(false);
    setFollowing(true);
    setCompareOpen(false);
    setTravelTo(null);
    setSelectedStellarId(null);
    setArrivedStellarId(null);
    setSelectedExoplanetId(null);
    setFocusedExoplanetId(null);
    setSelectedSystemObjectId(null);
    setFocusedSystemObjectId(null);
    setStellarTravel(null);
    arrivalSelectionRef.current = null;
    authoredStellarIntent.current = null;
    setStellarTravelRequest((current) => ({
      targetId: null,
      sourceId: null,
      distanceLightYears: 0,
      sequence: current.sequence + 1,
    }));
    setExoplanetFocusRequest((current) => ({
      targetId: null,
      sequence: current.sequence + 1,
    }));
    setSystemObjectFocusRequest((current) => ({
      targetId: null,
      sequence: current.sequence + 1,
    }));
    setFocusRequest((current) => ({
      targetId: null,
      sequence: current.sequence + 1,
    }));
    setExperienceMode('EXPLORE');
  }, []);

  const handleArrival = useCallback(
    (id: string | null) => {
      if (sceneUnavailable) return;
      const owner = educationNavigationRef.current;
      if (owner?.kind === 'world' && owner.id === id)
        owner.pendingSolarFocus = false;
      setTravelTo(null);
      setFocusedId(id);
      if (!id) {
        // A scroll/pinch departure ends inspection without issuing a Home flight.
        setInteriorMode(false);
        setDetailOpen(false);
        setCompareOpen(false);
        setFollowing(true);
      }
    },
    [sceneUnavailable],
  );

  const handleSceneUnavailable = useCallback(() => {
    setNeighborhoodDeparture(false);
    setGalaxyDeparture(false);
    setSceneUnavailable(true);
    // With no 3D scale updates, keep the Solar information routes reachable.
    setSpatialScale('SYSTEM');
    setTravelTo(null);
    setStellarTravel(null);
    arrivalSelectionRef.current = null;
    authoredStellarIntent.current = null;
    setStellarTravelRequest((current) => ({
      targetId: null,
      sourceId: null,
      distanceLightYears: 0,
      sequence: current.sequence + 1,
    }));
    setExoplanetFocusRequest((current) => ({
      targetId: null,
      sequence: current.sequence + 1,
    }));
    setSystemObjectFocusRequest((current) => ({
      targetId: null,
      sequence: current.sequence + 1,
    }));
    setArrivedStellarId(null);
    setFocusedId(null);
    setFocusedExoplanetId(null);
    setFocusedSystemObjectId(null);
    setInteriorMode(false);
    setEducationTarget(null);
    if (focusRequest.targetId) setDetailOpen(true);
  }, [focusRequest.targetId]);

  const selectStellarObject = useCallback((id: string) => {
    setSelectedStellarId(id);
    setSelectedExoplanetId(null);
    setFocusedExoplanetId(null);
    setSelectedSystemObjectId(null);
    setFocusedSystemObjectId(null);
    setDetailOpen(false);
    setCompareOpen(false);
    setDataOpen(false);
    setQuickTravelOpen(false);
  }, []);

  const applyArrivalSelection = useCallback((selection: ArrivalSelection) => {
    setSelectedStellarId(selection.kind === 'STELLAR' ? selection.id : null);
    setSelectedExoplanetId(
      selection.kind === 'EXOPLANET' ? selection.id : null,
    );
    setFocusedExoplanetId((previous) =>
      selection.fromCatalog &&
      selection.kind === 'EXOPLANET' &&
      previous === selection.id
        ? previous
        : null,
    );
    setSelectedSystemObjectId(
      selection.kind === 'SYSTEM_OBJECT' ? selection.id : null,
    );
    setFocusedSystemObjectId((previous) =>
      selection.fromCatalog &&
      selection.kind === 'SYSTEM_OBJECT' &&
      previous === selection.id
        ? previous
        : null,
    );
    // Selection, incidental fly-by and education are not implicit flights.
    // Catalog's explicit action owns the whole route, including its final leg.
    if (selection.fromCatalog && selection.kind === 'SYSTEM_OBJECT')
      setSystemObjectFocusRequest((current) => ({
        targetId: selection.id,
        sequence: current.sequence + 1,
      }));
    else if (selection.fromCatalog && selection.kind === 'EXOPLANET')
      setExoplanetFocusRequest((current) => ({
        targetId: selection.id,
        sequence: current.sequence + 1,
      }));
  }, []);

  const travelToStellarObject = useCallback(
    (
      targetId: string,
      selection: ArrivalSelection = { kind: 'STELLAR', id: targetId },
      ownsQuizFlight?: () => boolean,
    ) => {
      const target = getStellarObject(targetId);
      if (!target || target.id === 'sol') {
        returnToSystem();
        return;
      }
      if (sceneUnavailable) return;
      // A stellar destination owns the dock; don't leave it hidden by a solar interior.
      setInteriorMode(false);
      const inFlight = authoredStellarIntent.current;
      if (inFlight?.targetId === targetId && !ownsQuizFlight) {
        // A new row in the same system updates the final leg, but does not
        // rewind the host flight. The newest row is consumed on arrival.
        arrivalSelectionRef.current = selection;
        setExperienceMode('EXPLORE');
        setQuickTravelOpen(false);
        return;
      }
      if (arrivedStellarId === targetId) {
        if (
          selection.fromCatalog &&
          selection.kind === 'STELLAR' &&
          (selectedExoplanetId || selectedSystemObjectId)
        )
          setSystemObjectFocusRequest((current) => ({
            targetId: null,
            sequence: current.sequence + 1,
          }));
        applyArrivalSelection(selection);
        setExperienceMode('EXPLORE');
        return;
      }
      const sourceId =
        arrivedStellarId ?? authoredStellarIntent.current?.sourceId ?? 'sol';
      setNeighborhoodDeparture(false);
      const ticket = Symbol(targetId);
      authoredStellarIntent.current = {
        targetId,
        sourceId,
        ticket,
        quizOwned: Boolean(ownsQuizFlight),
      };
      const catalogDistance = separationLightYears(
        sourceId,
        targetId,
        stellarEpoch,
      );
      arrivalSelectionRef.current = selection;
      setSelectedStellarId(targetId);
      setArrivedStellarId(null);
      setSelectedExoplanetId(null);
      setFocusedExoplanetId(null);
      setSelectedSystemObjectId(null);
      setFocusedSystemObjectId(null);
      setFocusedId(null);
      setStellarTravel({
        sourceId,
        targetId,
        progress: 0,
        totalLightYears: catalogDistance,
        remainingLightYears: catalogDistance,
        status: 'traveling',
      });
      setStellarTravelRequest((current) => ({
        targetId,
        sourceId,
        ticket,
        ownsFlight: () =>
          authoredStellarIntent.current?.ticket === ticket &&
          ownsQuizFlight?.() !== false,
        distanceLightYears: catalogDistance,
        sequence: current.sequence + 1,
      }));
      setExperienceMode('EXPLORE');
      setQuickTravelOpen(false);
    },
    [
      applyArrivalSelection,
      arrivedStellarId,
      selectedExoplanetId,
      selectedSystemObjectId,
      returnToSystem,
      stellarEpoch,
      sceneUnavailable,
    ],
  );

  const beginStellarTravel = useCallback(() => {
    if (!selectedStellarObject) return;
    travelToStellarObject(selectedStellarObject.id);
  }, [selectedStellarObject, travelToStellarObject]);

  // A marker in the neighborhood is a destination. The same selection inside
  // an arrived system still opens its inspection controls without navigating.
  const activateSceneStar = useCallback(
    (id: string) => {
      if (stellarTravel?.status === 'traveling') {
        if (
          id !== authoredStellarIntent.current?.targetId &&
          getStellarObject(id)?.renderAtLocalScale
        )
          travelToStellarObject(id);
        return;
      }
      selectStellarObject(id);
      if (
        spatialScale === 'LOCAL_STELLAR' &&
        !sceneUnavailable &&
        getStellarObject(id)?.renderAtLocalScale
      ) {
        travelToStellarObject(id);
      }
    },
    [
      stellarTravel,
      selectStellarObject,
      spatialScale,
      sceneUnavailable,
      travelToStellarObject,
    ],
  );

  const handleCatalogTravel = useCallback(
    (object: CatalogObject) => {
      setSelectedCatalogId(object.id);
      if (object.id === 'sol') {
        returnToSystem();
        return;
      }
      travelToStellarObject(object.travelAnchorId, {
        ...object.arrivalSelection,
        fromCatalog: true,
      });
    },
    [returnToSystem, travelToStellarObject],
  );

  const handleStellarTravelProgress = useCallback(
    (targetId: string, progress: number, remainingLightYears: number) => {
      if (sceneUnavailable) return;
      setStellarTravel((current) =>
        current?.targetId === targetId
          ? { ...current, progress, remainingLightYears }
          : current,
      );
    },
    [sceneUnavailable],
  );

  const handleStellarArrival = useCallback(
    (targetId: string, authoredTravel = false, ticket?: symbol) => {
      if (sceneUnavailable) return false;
      // A tap may request a new route just before the old animation's final
      // frame. It must not publish the old arrival or consume the new selection.
      const intent = authoredStellarIntent.current;
      if (
        authoredTravel
          ? !intent || intent.targetId !== targetId || intent.ticket !== ticket
          : Boolean(intent)
      )
        return false;
      authoredStellarIntent.current = null;
      setArrivedStellarId(targetId);
      setStellarTravel((current) =>
        current?.targetId === targetId
          ? {
              ...current,
              progress: 1,
              remainingLightYears: 0,
              status: 'arrived',
            }
          : current,
      );
      const intendedSelection = arrivalSelectionRef.current ?? {
        kind: 'STELLAR' as const,
        id: targetId,
      };
      arrivalSelectionRef.current = null;
      applyArrivalSelection(intendedSelection);
      return true;
    },
    [applyArrivalSelection, sceneUnavailable],
  );

  const selectExoplanet = useCallback(
    (id: string, intent?: 'approach') => {
      setSelectedExoplanetId(id);
      setFocusedExoplanetId(null);
      setSelectedSystemObjectId(null);
      setFocusedSystemObjectId(null);
      // A canvas tap targets the body under the pointer, not the previous
      // selection. Passive inspection re-entry still does not start a trip.
      if (intent === 'approach' && !sceneUnavailable)
        setExoplanetFocusRequest((current) => ({
          targetId: id,
          sequence: current.sequence + 1,
        }));
    },
    [sceneUnavailable],
  );

  const selectSystemObject = useCallback((id: string) => {
    setSelectedSystemObjectId(id);
    setFocusedSystemObjectId(null);
    setSelectedExoplanetId(null);
    setFocusedExoplanetId(null);
  }, []);

  const approachExoplanet = useCallback(() => {
    if (!selectedExoplanet || sceneUnavailable) return;
    setExoplanetFocusRequest((current) => ({
      targetId: selectedExoplanet.id,
      sequence: current.sequence + 1,
    }));
  }, [selectedExoplanet, sceneUnavailable]);

  const returnToDestinationSystem = useCallback(
    (preserveEducationRoute = false) => {
      const owner = educationNavigationRef.current;
      if (
        !preserveEducationRoute &&
        educationOpen &&
        owner?.presentation &&
        owner.kind === 'exoplanet' &&
        exoplanetFocusRequest.targetId === owner.id &&
        exoplanetFocusRequest.ownsFlight?.() === true
      ) {
        // Ordinary Back keeps the host but must retire a pending quiz approach.
        educationNavigationRevision.current += 1;
        educationNavigationRef.current = null;
        setEducationTarget(null);
        setEducationHomeReset((version) => version + 1);
      }
      setSelectedStellarId(arrivedStellarId);
      setSelectedExoplanetId(null);
      setFocusedExoplanetId(null);
      setSelectedSystemObjectId(null);
      setFocusedSystemObjectId(null);
      setExoplanetFocusRequest((current) => ({
        clearSelectionOnly: true,
        targetId: null,
        sequence: current.sequence + 1,
      }));
      setSystemObjectFocusRequest((current) => ({
        targetId: null,
        sequence: current.sequence + 1,
      }));
    },
    [arrivedStellarId, educationOpen, exoplanetFocusRequest],
  );

  // Explicit dock returns remove the originating button. Keep keyboard focus
  // on the persistent scene disclosure, without changing generic navigation.
  const returnToDestinationSystemFromControl = useCallback(() => {
    returnToDestinationSystem();
    const trigger = destinationInfoToggleRef.current;
    if (
      trigger?.isConnected &&
      !trigger.closest('[hidden], [inert], [aria-hidden="true"]') &&
      trigger.getAttribute('aria-disabled') !== 'true' &&
      trigger.getClientRects().length > 0 &&
      window.getComputedStyle(trigger).visibility === 'visible'
    ) {
      trigger.focus({ preventScroll: true });
    }
  }, [returnToDestinationSystem]);

  const handleDestinationKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (destinationInfoOpen) closeDestinationInformation();
      else returnToDestinationSystem();
    },
    [
      destinationInfoOpen,
      closeDestinationInformation,
      returnToDestinationSystem,
    ],
  );

  const handleExoplanetArrival = useCallback(
    (targetId: string) => {
      if (sceneUnavailable) return;
      setFocusedExoplanetId(targetId);
    },
    [sceneUnavailable],
  );

  const approachSystemObject = useCallback(() => {
    if (!selectedSystemObject || sceneUnavailable) return;
    setSystemObjectFocusRequest((current) => ({
      targetId: selectedSystemObject.id,
      sequence: current.sequence + 1,
    }));
  }, [selectedSystemObject, sceneUnavailable]);

  const handleSystemObjectArrival = useCallback(
    (targetId: string) => {
      if (sceneUnavailable) return;
      setFocusedSystemObjectId(targetId);
    },
    [sceneUnavailable],
  );

  const leaveDestinationSystem = useCallback(() => {
    setFocusedExoplanetId(null);
    setFocusedSystemObjectId(null);
    setStellarTravel(null);
    setNeighborhoodDeparture(true);
    setNeighborhoodRequest((sequence) => sequence + 1);
  }, []);

  const refocusWorld = useCallback(() => {
    setFollowing(true);
    setFocusRequest((current) => ({
      targetId: selectedId,
      sequence: current.sequence + 1,
    }));
  }, [selectedId]);

  const toggleMinimalUi = useCallback(() => {
    if (!minimalUi) {
      hiddenUiFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : destinationInfoToggleRef.current;
    }
    setMinimalUi((open) => {
      if (!open) {
        setDetailOpen(false);
        setCompareOpen(false);
        setDataOpen(false);
        setQuickTravelOpen(false);
      }
      return !open;
    });
  }, [minimalUi]);

  useEffect(() => {
    if (stellarTravel?.status !== 'arrived') return;
    const timer = window.setTimeout(() => setStellarTravel(null), 1400);
    return () => window.clearTimeout(timer);
  }, [stellarTravel?.status]);

  const continuePendingQuizWorld = useCallback(
    (target: EducationTarget) => {
      const owner = educationNavigationRef.current;
      if (
        sceneUnavailable ||
        !owner?.presentation ||
        !owner.pendingSolarFocus ||
        owner.kind !== 'world' ||
        target.kind !== 'world' ||
        owner.id !== target.id ||
        focusRequest.targetId !== target.id ||
        focusRequest.ownsFlight?.() !== true
      )
        return false;
      const world = worlds.find((item) => item.id === target.id);
      if (
        !world ||
        (target.layerIndex !== undefined && !world.layers[target.layerIndex])
      )
        return false;
      if (owner.layerIndex === target.layerIndex) return true;
      const quietTarget = target.compare
        ? { ...target, compare: false }
        : target;
      // Same exterior flight, newest cutaway layer. Replacing the owner also
      // invalidates any queued arrival for the previous question layer.
      educationNavigationRef.current = {
        ...quietTarget,
        presentation: true,
        pendingSolarFocus: true,
      };
      setEducationTarget(quietTarget);
      return true;
    },
    [focusRequest, sceneUnavailable],
  );
  const cancelEducationNavigation = useCallback(
    (nextQuestionTarget?: EducationTarget) => {
      if (nextQuestionTarget && continuePendingQuizWorld(nextQuestionTarget))
        return;
      // Superseding, closing or changing a story must never revive an old pending trip.
      setPendingReadingDestination(null);
      educationNavigationRevision.current += 1;
      const target = educationNavigationRef.current;
      educationNavigationRef.current = null;
      setEducationTarget(null);
      if (target?.presentation) {
        if (target.kind === 'world')
          setTravelTo((current) =>
            current?.id === target.id ? null : current,
          );
        if (authoredStellarIntent.current?.quizOwned) {
          authoredStellarIntent.current = null;
          arrivalSelectionRef.current = null;
          setStellarTravel((current) =>
            current?.status === 'traveling' ? null : current,
          );
        }
      }
      if (target?.kind === 'exoplanet') {
        if (
          arrivalSelectionRef.current?.kind === 'EXOPLANET' &&
          arrivalSelectionRef.current.id === target.id
        )
          arrivalSelectionRef.current = null;
        setExoplanetFocusRequest((current) =>
          current.targetId === target.id
            ? {
                targetId: null,
                sequence: current.sequence + 1,
                clearSelectionOnly: target.presentation || undefined,
              }
            : current,
        );
      }
    },
    [continuePendingQuizWorld],
  );
  const closeEducation = useCallback(() => {
    cancelEducationNavigation();
    setEducationOpen(false);
  }, [cancelEducationNavigation]);

  const returnToOrdinaryHome = useCallback(() => {
    if (educationOpen) {
      // An external Home cancels pending quiz views but keeps the lesson mounted.
      cancelEducationNavigation();
      setEducationHomeReset((version) => version + 1);
    }
    returnToSystem();
  }, [cancelEducationNavigation, educationOpen, returnToSystem]);

  const openLocalNeighborhood = useCallback(() => {
    closeEducation();
    restoreUniverseFocus.current = false;
    setMapOpen(false);
    setQuickTravelOpen(false);
    setCompareOpen(false);
    setDataOpen(false);
    setDetailOpen(false);
    setInteriorMode(false);
    setFocusedId(null);
    setFocusedExoplanetId(null);
    setFocusedSystemObjectId(null);
    setTravelTo(null);
    setStellarTravel(null);
    arrivalSelectionRef.current = null;
    authoredStellarIntent.current = null;
    setExperienceMode('EXPLORE');
    setNeighborhoodDeparture(true);
    setGalaxyDeparture(false);
    setNeighborhoodRequest((sequence) => sequence + 1);
  }, [closeEducation]);

  // Optional named scale routes share the existing bar; free navigation stays independent.
  const navigateScale = (destination: ScaleDestination) => {
    closeEducation();
    setMinimalUi(false);
    setExperienceMode('EXPLORE');
    setMapOpen(false);
    setQuickTravelOpen(false);
    setCompareOpen(false);
    setDataOpen(false);
    setDetailOpen(false);
    if (destination === 'earth' || destination === 'sun') {
      restoreUniverseFocus.current = false;
      setGalaxyRequest((previous) => ({
        sequence: (previous?.sequence ?? 0) + 1,
        action: 'exit',
      }));
      setGalaxyState({ ...galaxyHome });
      travelToWorld(destination);
    } else if (destination === 'solar-system') {
      restoreUniverseFocus.current = false;
      returnToSystem();
    } else if (destination === 'neighborhood') {
      openLocalNeighborhood();
    } else {
      sendGalaxyCommand('visit', destination);
    }
  };

  const navigateEducation = useCallback(
    (authoredTarget: EducationTarget, presentation = false) => {
      const target =
        presentation &&
        authoredTarget.kind === 'world' &&
        authoredTarget.compare
          ? { ...authoredTarget, compare: false }
          : authoredTarget;
      if (presentation && continuePendingQuizWorld(target)) return;
      cancelEducationNavigation();
      const revision = educationNavigationRevision.current;
      const ownsFlight = presentation
        ? () => educationNavigationRevision.current === revision
        : undefined;
      educationNavigationRef.current = presentation
        ? { ...target, presentation: true }
        : target;
      setEducationQuizCamera(presentation);
      if (!presentation) setMinimalUi(false);
      setInteriorMode(false);
      setDetailOpen(false);
      setDataOpen(false);
      setCompareOpen(false);
      if (sceneUnavailable && target.kind !== 'home') {
        setEducationTarget(null);
        return;
      }
      setEducationTarget(target);
      if (target.kind === 'home') {
        returnToSystem();
        if (ownsFlight)
          setFocusRequest((current) => ({ ...current, ownsFlight }));
        setEducationTarget(null);
      } else if (target.kind === 'world') {
        if (focusedId === target.id) {
          if (target.layerIndex !== undefined) {
            setInteriorMode(true);
            setActiveLayer(target.layerIndex);
          }
          if (target.compare) setCompareOpen(true);
          setEducationTarget(null);
        } else {
          travelToWorld(target.id);
          if (ownsFlight) {
            educationNavigationRef.current = {
              ...target,
              presentation: true,
              pendingSolarFocus: true,
            };
            setFocusRequest((current) => ({ ...current, ownsFlight }));
          }
        }
      } else if (target.kind === 'stellar') {
        if (arrivedStellarId === target.id) {
          if (!presentation || selectedExoplanetId || selectedSystemObjectId) {
            returnToDestinationSystem(true);
            if (ownsFlight)
              setSystemObjectFocusRequest((current) => ({
                ...current,
                ownsFlight,
              }));
          }
        } else travelToStellarObject(target.id, undefined, ownsFlight);
        setEducationTarget(null);
      } else {
        const planet = getExoplanet(target.id);
        if (presentation && focusedExoplanetId === target.id)
          setEducationTarget(null);
        else if (planet)
          travelToStellarObject(
            planet.hostStarId,
            {
              kind: 'EXOPLANET',
              id: planet.id,
            },
            ownsFlight,
          );
      }
    },
    [
      cancelEducationNavigation,
      continuePendingQuizWorld,
      returnToSystem,
      returnToDestinationSystem,
      travelToWorld,
      travelToStellarObject,
      focusedId,
      arrivedStellarId,
      selectedExoplanetId,
      selectedSystemObjectId,
      focusedExoplanetId,
      sceneUnavailable,
    ],
  );
  useEffect(() => {
    if (!educationOpen || galaxyState.active || !pendingReadingDestination)
      return;
    // The request is consumed only after the universe exit completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingReadingDestination(null);
    navigateEducation(pendingReadingDestination);
  }, [
    educationOpen,
    galaxyState.active,
    navigateEducation,
    pendingReadingDestination,
  ]);

  const presentEducationQuestionTarget = useCallback(
    (target: EducationTarget) => {
      if (!educationOpen || sceneUnavailable) return;
      if (target.kind === 'world') {
        const world = worlds.find((item) => item.id === target.id);
        if (
          !world ||
          (target.layerIndex !== undefined && !world.layers[target.layerIndex])
        )
          return;
      } else if (target.kind === 'stellar') {
        if (!getStellarObject(target.id)?.renderAtLocalScale) return;
      } else if (target.kind === 'exoplanet') {
        const planet = getExoplanet(target.id);
        if (!planet || !getStellarObject(planet.hostStarId)?.renderAtLocalScale)
          return;
      }
      navigateEducation(target, true);
    },
    [educationOpen, navigateEducation, sceneUnavailable],
  );
  useEffect(() => {
    if (sceneUnavailable || !educationOpen || !educationTarget) return;
    let cancelled = false;
    const revision = educationNavigationRevision.current;
    const owner = educationNavigationRef.current;
    queueMicrotask(() => {
      if (
        cancelled ||
        revision !== educationNavigationRevision.current ||
        owner !== educationNavigationRef.current
      )
        return;
      if (
        educationTarget.kind === 'world' &&
        focusedId === educationTarget.id
      ) {
        if (educationTarget.layerIndex !== undefined) {
          setInteriorMode(true);
          setActiveLayer(educationTarget.layerIndex);
        }
        if (educationTarget.compare) setCompareOpen(true);
        setEducationTarget(null);
      } else if (educationTarget.kind === 'exoplanet') {
        const planet = getExoplanet(educationTarget.id);
        if (
          planet &&
          arrivedStellarId === planet.hostStarId &&
          selectedExoplanetId === planet.id
        ) {
          const ownsFlight = educationNavigationRef.current?.presentation
            ? () => educationNavigationRevision.current === revision
            : undefined;
          setExoplanetFocusRequest((current) => ({
            targetId: planet.id,
            sequence: current.sequence + 1,
            ownsFlight,
          }));
          setEducationTarget(null);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    sceneUnavailable,
    educationOpen,
    educationTarget,
    focusedId,
    arrivedStellarId,
    selectedExoplanetId,
  ]);

  // Hidden HUD owns its restore shortcuts before either camera domain receives
  // Escape. The visible-domain keyboard handlers remain unchanged.
  useEffect(() => {
    if (!minimalUi) return;
    const restoreHiddenHud = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        (event.key !== 'Escape' && event.key.toLowerCase() !== 'm') ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input,textarea,select,[contenteditable="true"],dialog',
          ))
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setMinimalUi(false);
    };
    window.addEventListener('keydown', restoreHiddenHud, { capture: true });
    return () =>
      window.removeEventListener('keydown', restoreHiddenHud, {
        capture: true,
      });
  }, [minimalUi]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      // Catalog handles its own keys. A click in the inert backdrop can leave
      // focus on the document; Escape there must still dismiss just Catalog.
      if (document.querySelector('.galaxy-interface')) {
        if (
          experienceMode === 'CATALOG' &&
          event.key === 'Escape' &&
          !event.isComposing &&
          !event.ctrlKey &&
          !event.altKey &&
          !event.metaKey &&
          !document.querySelector('dialog[open]')
        ) {
          event.preventDefault();
          setExperienceMode('EXPLORE');
        }
        return;
      }
      const target = event.target;
      if (
        event.key === 'Escape' &&
        (detailOpen || quickTravelOpen) &&
        !event.isComposing &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !document.querySelector('dialog[open]')
      ) {
        const element = target instanceof HTMLElement ? target : null;
        if (
          !element?.closest(
            'input,textarea,select,[contenteditable="true"],.education-panel,dialog,.scene-popover-panel',
          )
        ) {
          const control = element?.closest('button,summary,a[href]');
          if (
            detailOpen &&
            (!control ||
              control.closest(
                '.knowledge-drawer, [aria-controls="world-knowledge-drawer"]',
              ))
          ) {
            event.preventDefault();
            closeWorldInformation();
            return;
          }
          if (
            quickTravelOpen &&
            (!control ||
              control.closest(
                '#solar-world-rail, [aria-controls="solar-world-rail"]',
              ))
          ) {
            event.preventDefault();
            closeQuickTravel();
            return;
          }
        }
      }
      if (
        event.key === 'Escape' &&
        destinationInfoOpen &&
        (selectedExoplanetId ||
          selectedSystemObjectId ||
          (arrivedStellarId && selectedStellarId) ||
          focusedId === 'sun') &&
        !(
          target instanceof HTMLElement &&
          target.closest('.education-panel,dialog')
        )
      ) {
        event.preventDefault();
        closeDestinationInformation();
        return;
      }
      const cancelFromStarMarker =
        event.key === 'Escape' &&
        stellarTravel?.status === 'traveling' &&
        target instanceof HTMLElement &&
        Boolean(
          target.closest('.stellar-label-layer button[data-stellar-id]'),
        ) &&
        !document.querySelector('dialog[open]');
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input,textarea,select,button,[contenteditable="true"],.education-panel,dialog',
        ) &&
        !cancelFromStarMarker
      )
        return;
      if (event.key === 'Escape') {
        if (experienceMode === 'CATALOG') {
          setExperienceMode('EXPLORE');
          return;
        }
        if (stellarTravel) {
          returnToOrdinaryHome();
          return;
        }
        if (
          selectedExoplanetId ||
          focusedExoplanetId ||
          selectedSystemObjectId ||
          focusedSystemObjectId
        ) {
          returnToDestinationSystem();
          return;
        }
        if (dataOpen) {
          setDataOpen(false);
          return;
        }
        if (compareOpen) {
          setCompareOpen(false);
          return;
        }
        if (detailOpen) return;
        if (interiorMode) {
          setInteriorMode(false);
          return;
        }
        if (canReadWorld) {
          returnToOrdinaryHome();
          return;
        }
        if (selectedStellarId) {
          setSelectedStellarId(null);
          return;
        }
        if (arrivedStellarId) {
          leaveDestinationSystem();
          return;
        }
        if (quickTravelOpen) return;
        if (minimalUi) {
          setMinimalUi(false);
          return;
        }
      }
      if (event.key.toLowerCase() === 'i' && canReadWorld) {
        if (interiorMode) setInteriorMode(false);
        setDetailOpen((open) => !open);
        return;
      }
      if (event.key.toLowerCase() === 'x' && focusedId) {
        setDetailOpen(false);
        setInteriorMode((open) => {
          if (!open) setActiveLayer(world.layers.length - 1);
          return !open;
        });
        return;
      }
      if (event.key.toLowerCase() === 'm') {
        toggleMinimalUi();
        return;
      }
      // The focused scene owns camera keys; preserve legacy world shortcuts
      // everywhere else, including their existing scale and UI exclusions.
      if (target instanceof HTMLCanvasElement && isLocalCameraKey(event.key))
        return;
      if (spatialScale === 'LOCAL_STELLAR' || spatialScale === 'STELLAR_SYSTEM')
        return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const index = worlds.findIndex((item) => item.id === selectedId);
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      travelToWorld(worlds[(index + delta + worlds.length) % worlds.length].id);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    destinationInfoOpen,
    closeDestinationInformation,
    arrivedStellarId,
    canReadWorld,
    compareOpen,
    dataOpen,
    detailOpen,
    experienceMode,
    focusedExoplanetId,
    focusedId,
    focusedSystemObjectId,
    interiorMode,
    leaveDestinationSystem,
    minimalUi,
    quickTravelOpen,
    returnToDestinationSystem,
    returnToOrdinaryHome,
    selectedExoplanetId,
    selectedId,
    selectedStellarId,
    selectedSystemObjectId,
    spatialScale,
    stellarTravel,
    toggleMinimalUi,
    travelToWorld,
    world.layers.length,
    closeWorldInformation,
    closeQuickTravel,
  ]);

  const showSolarOverview = !(
    canReadWorld ||
    travelTo ||
    spatialScale === 'LOCAL_STELLAR' ||
    spatialScale === 'STELLAR_SYSTEM' ||
    arrivedStellarId ||
    galaxyState.active ||
    minimalUi ||
    educationOpen ||
    experienceMode === 'CATALOG'
  );

  const showAnchorDock =
    (sceneUnavailable ||
      spatialScale === 'LOCAL_STELLAR' ||
      spatialScale === 'STELLAR_SYSTEM') &&
    Boolean(selectedStellarObject) &&
    !selectedExoplanet &&
    !selectedSystemObject;
  // Once a scene star is picked, put its actual controls ahead of generic
  // tools in both reading and keyboard order. The transient pointer hint
  // never owns the selection or the open state of this disclosure.
  const starControlsFirst =
    showAnchorDock || Boolean(selectedSystemObject) || focusedId === 'sun';
  const destinationCopy = destinationSystem
    ? destinationNarrative(destinationSystem)
    : null;
  const destinationNarrativeContent =
    destinationSystem && destinationCopy ? (
      <>
        <span>
          {destinationSystem.name.toUpperCase()} · {destinationCopy.label}
        </span>
        <strong>{destinationCopy.headline}</strong>
        <p>{destinationCopy.guidance}</p>
      </>
    ) : null;

  const contextName =
    selectedSystemObject?.name ??
    selectedExoplanet?.name ??
    selectedStellarObject?.name ??
    (canReadWorld
      ? world.name
      : (arrivedStellarObject?.name ??
        (spatialScale === 'LOCAL_STELLAR'
          ? 'Local neighborhood'
          : 'Home [Our Sun]')));
  const contextQualifier = canReadWorld
    ? world.id === 'sun'
      ? 'Red false-color activity · illustrative'
      : `${world.distance} from our Sun`
    : spatialScale === 'LOCAL_STELLAR'
      ? 'Astrometry-derived positions'
      : 'Scale compressed';

  const inUniverse = galaxyState.active;
  // Universe keeps a saved local selection; it isn't the view being inspected.
  const scienceWorldId =
    inUniverse ||
    selectedExoplanetId ||
    selectedSystemObjectId ||
    selectedStellarId
      ? null
      : focusedId;
  // Use the compact header in narrow windows and on phones in either orientation.
  const [phone, setPhone] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const hubButton = useRef<HTMLButtonElement>(null);
  const focusHubOnLocalReturn = useRef(false);
  useEffect(() => {
    // The local header mounts after Science closes or the Sun approach ends.
    if (!focusHubOnLocalReturn.current || dataOpen || galaxyState.active)
      return;
    focusHubOnLocalReturn.current = false;
    hubButton.current?.focus({ preventScroll: true });
  }, [dataOpen, galaxyState.active]);

  const leaveScienceForScene = () => {
    if (galaxyState.active) sendGalaxyCommand('exit');
    setDataOpen(false);
    if (!phone) return;
    setHubOpen(false);
    if (galaxyState.active) restoreUniverseFocus.current = false;
    // Without WebGL the written world drawer takes focus instead.
    focusHubOnLocalReturn.current = !sceneUnavailable;
  };

  useLayoutEffect(() => {
    const touch = window.matchMedia('(pointer: coarse)');
    const narrow = window.matchMedia('(max-width: 550px)');
    const update = () => {
      // Narrow windows use the phone row too. Keep it in landscape on phones.
      const small =
        narrow.matches ||
        (touch.matches &&
          Math.min(window.screen.width, window.screen.height) <= 550);
      setPhone(small);
      if (!small) setHubOpen(false);
    };
    update();
    touch.addEventListener('change', update);
    // A browser can notify resize before the width query's matches value changes.
    narrow.addEventListener('change', update);
    window.addEventListener('resize', update);
    return () => {
      touch.removeEventListener('change', update);
      narrow.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    if (
      !phone ||
      minimalUi ||
      experienceMode === 'CATALOG' ||
      (!hubOpen && !scienceControlsOpen && !toolbarMenu)
    )
      return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('canvas')) {
        // The first canvas press dismisses the disclosure; it is not a scene gesture.
        // Consume it before either renderer records a press for picking.
        event.preventDefault();
        event.stopPropagation();
        setHubOpen(false);
        setScienceControlsOpen(false);
        setToolbarMenu(null);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        document.querySelector(
          'dialog[open], .galaxy-menu, .galaxy-travel-toggle[aria-expanded=true]',
        ) ||
        (event.target instanceof Element &&
          event.target.closest('select, .education-panel'))
      )
        return;
      const active = document.querySelector<HTMLButtonElement>(
        '[data-phone-hub] :is(.explore-hud, .galaxy-header) .scene-popover > button[aria-expanded="true"]:not([hidden])',
      );
      const trigger =
        active ?? (hubOpen ? hubButton : destinationInfoToggleRef).current;
      if (!trigger?.getClientRects().length || trigger.matches(':disabled'))
        return;
      event.preventDefault();
      if (active) setToolbarMenu(null);
      else {
        setHubOpen(false);
        setScienceControlsOpen(false);
      }
      trigger.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', escape);
    };
  }, [
    phone,
    hubOpen,
    toolbarMenu,
    scienceControlsOpen,
    minimalUi,
    experienceMode,
  ]);

  const controlsMenu = inUniverse ? 'universe-controls' : 'local-controls';
  const cameraReady =
    !sceneUnavailable &&
    (!inUniverse || (!galaxyState.loading && !galaxyState.error));
  const localCameraModeBlocked =
    !cameraReady ||
    !localCameraMode?.available ||
    galaxyDeparture ||
    Boolean(travelTo || stellarTravel?.status === 'traveling');
  const localTurnHint =
    localCameraMode?.mode === 'orbit'
      ? 'orbit the current camera anchor'
      : localCameraMode?.mode === 'free-roam'
        ? 'look around in Free Roam'
        : 'turn the view';
  const turnHint = galaxyState.freeRoam
    ? 'turn in place'
    : 'circle the center of the view';
  const qualityHints = inUniverse
    ? {
        AUTO: 'Adapts galaxy detail to the view and renderer.',
        ULTRA: 'Highest galaxy detail.',
        HIGH: 'Uses the standard desktop galaxy detail budget in any view.',
        BALANCED: 'Lighter galaxy rendering.',
      }
    : {
        AUTO: 'Adapts detail to screen size and CPU.',
        ULTRA: 'Highest detail.',
        HIGH: 'High detail.',
        BALANCED: 'Lighter rendering.',
      };
  const qualityControl = cameraReady ? (
    <label className="toolbar-quality" title={qualityHints[graphicsQuality]}>
      <span>Quality</span>
      <select
        aria-label="Graphics quality"
        aria-describedby="active-quality-hint"
        value={graphicsQuality}
        onChange={(event) => {
          const selected = GRAPHICS_QUALITY_OPTIONS.find(
            (option) => option.value === event.currentTarget.value,
          );
          if (selected) setGraphicsQuality(selected.value);
        }}
      >
        {GRAPHICS_QUALITY_OPTIONS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <span id="active-quality-hint" className="sr-only">
        {qualityHints[graphicsQuality]}
      </span>
    </label>
  ) : null;
  const cameraControls = cameraReady ? (
    <ScenePopover
      label="Controls"
      cameraGuide
      open={toolbarMenu === controlsMenu}
      onOpenChange={(open) => {
        setToolbarMenu(open ? controlsMenu : null);
        if (open) setScienceControlsOpen(false);
      }}
    >
      <h2>{inUniverse ? 'Universe' : 'Solar & local'} controls</h2>
      {inUniverse ? (
        <div
          id="universe-movement-guide"
          className="guide-movement"
          aria-label="Movement controls"
          role="note"
        >
          <p>
            <b>Fly:</b> Click empty space in the 3D view or Tab to it. Hold{' '}
            <kbd>W</kbd> to fly where you’re looking; <kbd>S</kbd> flies
            backward. <kbd>A</kbd> moves left, <kbd>D</kbd> right, <kbd>Q</kbd>{' '}
            down, <kbd>E</kbd> up. Move left and a fixed star slides right on
            screen.
          </p>
          <p>
            <b>Look:</b> Use the arrow keys, left-drag, or drag one finger to{' '}
            {turnHint}. Right-drag or slide two fingers to pan.
          </p>
          <p>
            <b>Zoom:</b> Press or hold <kbd>=</kbd> or <kbd>+</kbd> to zoom in;{' '}
            <kbd>−</kbd> to zoom out. You can also scroll, pinch, or hold the
            wheel and drag up or down.
          </p>
          <p>
            <kbd>Esc</kbd> closes this guide. In the 3D view it cancels a trip
            or goes back.
          </p>
        </div>
      ) : (
        <p className="scene-movement-help">
          Drag / one finger to {localTurnHint}; right-drag or two-finger drag to
          pan. Use the Camera mode control to switch between Orbit and Free
          Roam. Wheel / middle-drag / pinch to approach or back away. Tab to the
          3D view for arrow keys and + / - zoom. In Free Roam,{' '}
          <kbd>W A S D</kbd> move, <kbd>Q E</kbd> move vertically and{' '}
          <kbd>Shift</kbd> accelerates. <kbd>Esc</kbd> closes this panel when
          focused here.
        </p>
      )}
    </ScenePopover>
  ) : null;

  const hideHudControl = (
    <button
      type="button"
      onClick={() => {
        setToolbarMenu(null);
        closeEducation();
        toggleMinimalUi();
      }}
    >
      HIDE HUD
    </button>
  );
  // The Worlds drawer only contains our Solar System. Do not offer an
  // unexpected trip home from the neighborhood, another system or the atlas.
  // Named departures hide it before the renderer publishes the newer scale.
  const showSolarWorlds =
    (spatialScale === 'SYSTEM' || spatialScale === 'PLANETARY') &&
    !arrivedStellarId &&
    !galaxyState.active &&
    !neighborhoodDeparture &&
    !galaxyDeparture &&
    stellarTravel?.status !== 'traveling';
  useEffect(() => {
    if (!showSolarWorlds && quickTravelOpen) {
      // Discard the open state so a return home never opens a stale drawer.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuickTravelOpen(false);
    }
  }, [showSolarWorlds, quickTravelOpen]);

  const commonControls = (
    <section className="scene-common-controls" aria-label="Explorer tools">
      <h2>{galaxyState.active ? 'Explore & sources' : 'Explorer tools'}</h2>
      <div
        className="explorer-utility-controls"
        role="group"
        aria-label="Explorer tools"
      >
        <button
          ref={educationButtonRef}
          className={educationOpen ? 'active' : ''}
          aria-expanded={educationOpen}
          onClick={() => {
            if (educationOpen) closeEducation();
            else setEducationOpen(true);
            if (phone) {
              setHubOpen(false);
              setScienceControlsOpen(false);
            }
            setMinimalUi(false);
            setExperienceMode('EXPLORE');
            setDataOpen(false);
            setDetailOpen(false);
            setQuickTravelOpen(false);
            setCompareOpen(false);
          }}
        >
          EDUCATION
        </button>

        {showSolarWorlds && (
          <button
            aria-expanded={quickTravelOpen}
            aria-controls="solar-world-rail"
            ref={quickTravelButtonRef}
            onClick={() => {
              closeEducation();
              if (phone) setHubOpen(false);
              setQuickTravelOpen((open) => !open);
            }}
          >
            WORLDS
          </button>
        )}
        <button onClick={() => setDataOpen(true)}>
          {galaxyState.active ? 'Science library' : 'SCIENCE'}
        </button>
        {!galaxyState.active && (
          <button
            aria-pressed={pauseAnimations}
            onClick={() => setPauseAnimations((value) => !value)}
          >
            {pauseAnimations ? 'RESUME MOTION' : 'PAUSE MOTION'}
          </button>
        )}
      </div>
    </section>
  );

  const homeButton = (
    <button
      className="brand"
      onClick={() => {
        if (phone) setHubOpen(false);
        returnToOrdinaryHome();
      }}
    >
      <i />
      HELIOS <span>LIVE COSMIC ATLAS</span>
    </button>
  );
  const localTools = (
    <>
      {!inUniverse && cameraControls}
      {!inUniverse && !sceneUnavailable && (
        <CameraModeSwitch
          scope="solar-local"
          mode={localCameraMode?.mode}
          unavailable={localCameraModeBlocked}
          onChange={(mode) => {
            setCameraModeRequest((current) => ({
              sequence: (current?.sequence ?? 0) + 1,
              mode,
            }));
          }}
        />
      )}
      {!inUniverse && qualityControl}
      <button
        aria-controls={inUniverse ? undefined : 'object-catalog'}
        className={experienceMode === 'CATALOG' ? 'active' : ''}
        onClick={() => {
          setToolbarMenu(null);
          if (phone) setHubOpen(false);
          closeEducation();
          setExperienceMode('CATALOG');
        }}
      >
        CATALOG
      </button>
      {!inUniverse && hideHudControl}
    </>
  );

  // Keep these two disclosures next to the existing Travel trigger in the
  // active header. The original tools mount in exactly one place per domain.
  const phoneActions = phone ? (
    <>
      <button
        ref={(node) => {
          destinationInfoToggleRef.current = node;
        }}
        type="button"
        className="phone-info-toggle"
        disabled={!inUniverse && (interiorMode || educationOpen)}
        aria-expanded={scienceControlsOpen}
        aria-controls={
          inUniverse ? 'galaxy-context-details' : 'solar-overview-information'
        }
        onClick={() => {
          setHubOpen(false);
          setQuickTravelOpen(false);
          setToolbarMenu(null);
          setScienceControlsOpen(!scienceControlsOpen);
        }}
      >
        {scienceControlsOpen ? 'Hide Info' : 'Show Info'}
      </button>
      <button
        ref={hubButton}
        type="button"
        className="phone-hub-toggle"
        aria-expanded={hubOpen}
        aria-controls={inUniverse ? 'atlas-tools' : 'local-tools'}
        onClick={() => {
          setToolbarMenu(null);
          setQuickTravelOpen(false);
          setScienceControlsOpen(false);
          setHubOpen(!hubOpen);
        }}
      >
        {hubOpen ? 'Close Controls' : 'All Controls'}
      </button>
    </>
  ) : null;

  return (
    <main
      onClick={(event) => {
        // Read local references over the current scene. Keep the real links
        // available for explicit new tabs, copying and standalone visits.
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          !(event.target instanceof Element)
        )
          return;
        const link = event.target.closest<HTMLAnchorElement>(
          'a[href^="/source-record/"]:not([download])',
        );
        if (!link) return;
        const href = link.getAttribute('href');
        const star = stellarObjects.find(
          (item) =>
            item.astrometry && stellarSourceRecordHref(item.id) === href,
        );
        if (!star) return;
        event.preventDefault();
        link.focus({ preventScroll: true });
        setSourceRecord(star);
      }}
      data-phone-hub={phone ? (hubOpen ? 'open' : 'closed') : undefined}
      className={`app-shell mode-${experienceMode.toLowerCase()} world-${world.id} ${galaxyState.active ? 'galaxy-active' : ''} ${minimalUi ? 'minimal-ui' : ''} ${educationOpen ? 'education-active' : ''} ${interiorMode ? 'interior-active' : ''} ${stellarTravel?.status === 'traveling' ? 'interstellar-active' : ''}`}
      style={
        {
          '--hud-clearance': `${hudClearance}px`,
          '--scene-context-clearance': `${localContextClearance}px`,
          '--world': world.color,
          '--accent': world.accent,
          ...(educationPanelWidth === null
            ? {}
            : { '--education-width': `${educationPanelWidth}px` }),
        } as React.CSSProperties
      }
    >
      <header
        id="local-hub"
        className="explore-hud"
        ref={hudRef}
        aria-hidden={minimalUi || inUniverse || experienceMode === 'CATALOG'}
        inert={minimalUi || inUniverse || experienceMode === 'CATALOG'}
      >
        {!phone && homeButton}
        <div className="explore-location">
          <span>
            {sceneUnavailable
              ? 'INFORMATION ONLY · 3D UNAVAILABLE'
              : arrivedStellarObject
                ? 'DESTINATION FRAME'
                : spatialScale.replace('_', ' ')}
          </span>
          <strong>
            {selectedSystemObject?.name ??
              selectedExoplanet?.name ??
              arrivedStellarObject?.name ??
              contextName}
          </strong>
        </div>
        <nav aria-label="Explorer controls" className="scene-first-toolbar">
          <ScenePopover
            label="Travel"
            inline={!phone && !compactScaleRoutes}
            open={toolbarMenu === 'travel'}
            onOpenChange={(open) => {
              if (open && phone) {
                setQuickTravelOpen(false);
                setHubOpen(false);
                setScienceControlsOpen(false);
              }
              setToolbarMenu(open ? 'travel' : null);
            }}
          >
            <div
              className="scale-route-controls"
              role="group"
              aria-label="Travel by scale"
            >
              {(
                [
                  ['earth', 'EARTH', 'Approach Earth'],
                  ['sun', 'SUN', 'Approach our Sun'],
                  ['solar-system', 'SOLAR SYSTEM', 'Frame our Sun and planets'],
                  [
                    'neighborhood',
                    'LOCAL NEIGHBORHOOD',
                    'Explore nearby stellar systems',
                  ],
                  ['milky-way', 'MILKY WAY', 'Frame our home galaxy'],
                  ['atlas', 'UNIVERSE', 'View the all-galaxy atlas'],
                ] as const
              ).map(([id, label, title]) => (
                <button
                  key={id}
                  id={id === 'atlas' ? 'universe-entry' : undefined}
                  onClick={(event) => {
                    if (id === 'milky-way' || id === 'atlas')
                      universeEntryButtonRef.current =
                        event.currentTarget
                          .closest('.scene-popover')
                          ?.querySelector<HTMLButtonElement>(
                            ':scope > button:not([hidden])',
                          ) ?? event.currentTarget;
                    setToolbarMenu(null);
                    if (phone) setHubOpen(false);
                    navigateScale(id);
                  }}
                  disabled={
                    sceneUnavailable && id !== 'milky-way' && id !== 'atlas'
                  }
                  title={title}
                  className={
                    (id === 'earth' && focusedId === 'earth') ||
                    (id === 'sun' && focusedId === 'sun') ||
                    (id === 'solar-system' &&
                      spatialScale === 'SYSTEM' &&
                      !focusedId &&
                      !arrivedStellarId) ||
                    (id === 'neighborhood' && spatialScale === 'LOCAL_STELLAR')
                      ? 'active'
                      : ''
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </ScenePopover>
          {phone && !inUniverse ? (
            <>
              {phoneActions}
              <div id="local-tools" className="phone-tools" hidden={!hubOpen}>
                {localTools}
                {homeButton}
                {commonControls}
              </div>
            </>
          ) : (
            localTools
          )}
        </nav>
      </header>

      {minimalUi && (
        <>
          <button
            ref={restoreUiRef}
            className="restore-ui"
            onClick={toggleMinimalUi}
          >
            HELIOS · RESTORE HUD
          </button>
          <div className="minimal-context">
            <span>
              {arrivedStellarObject
                ? `DESTINATION · ${arrivedStellarObject.name.toUpperCase()}`
                : 'EXPLORE MODE'}
            </span>
            <strong>
              {selectedSystemObject?.name.toUpperCase() ??
                selectedExoplanet?.name.toUpperCase() ??
                selectedStellarObject?.name.toUpperCase() ??
                (canReadWorld
                  ? world.name.toUpperCase()
                  : spatialScale.replace('_', ' '))}
            </strong>
          </div>
        </>
      )}

      <section
        className={`space-stage ${detailOpen ? 'detail-active' : ''}`}
        data-solar-overview={showSolarOverview}
        inert={inUniverse && experienceMode === 'CATALOG'}
      >
        <SolarSystemScene
          galaxyCommand={galaxyRequest}
          cameraModeRequest={cameraModeRequest}
          onCameraModeChange={setLocalCameraMode}
          neighborhoodRequest={neighborhoodRequest}
          onDestinationFocusRelease={() => {
            setFocusedExoplanetId(null);
            setFocusedSystemObjectId(null);
          }}
          galaxyAutoEnabled={
            !educationOpen &&
            !travelTo &&
            stellarTravel?.status !== 'traveling' &&
            !educationTarget &&
            experienceMode === 'EXPLORE'
          }
          onNeighborhoodReturn={() => {
            // Only transfer focus if it was still on the departing phone hub.
            if (
              phone &&
              galaxyRequest?.action === 'sun' &&
              !hubOpen &&
              document.activeElement === hubButton.current
            )
              focusHubOnLocalReturn.current = true;
            restoreUniverseFocus.current = false;
            returnToNeighborhood();
          }}
          onGalaxyState={(state, labels) => {
            if (state.active) setGalaxyDeparture(false);
            else setGalaxySourcesOpen(false);
            setGalaxyState(state);
            setGalaxyLabels(labels);
          }}
          stellarEpoch={stellarEpoch}
          pauseAnimations={pauseAnimations}
          graphicsQuality={graphicsQuality}
          eventPreview={eventPreview}
          selectedId={selectedId}
          solarInspectionId={focusedId}
          selectedStellarId={selectedStellarId}
          selectedExoplanetId={selectedExoplanetId}
          selectedSystemObjectId={selectedSystemObjectId}
          arrivedStellarId={arrivedStellarId}
          focusRequest={focusRequest}
          stellarTravelRequest={stellarTravelRequest}
          exoplanetFocusRequest={exoplanetFocusRequest}
          systemObjectFocusRequest={systemObjectFocusRequest}
          interiorMode={interiorMode}
          activeLayer={activeLayer}
          interiorNoteRef={interiorNoteRef}
          following={following}
          onSelect={(id) => {
            travelToWorld(id);
            if (id === 'sun') setScienceControlsOpen(true);
          }}
          onSelectStellar={(id) => {
            activateSceneStar(id);
            // A neighborhood tap already starts a trip. Inside a system,
            // selection instead needs to reveal the otherwise closed dock.
            if (arrivedStellarId && stellarTravel?.status !== 'traveling')
              setScienceControlsOpen(true);
          }}
          onSelectExoplanet={selectExoplanet}
          onSelectSystemObject={(id, origin) => {
            selectSystemObject(id);
            if (origin !== 'reentry') setScienceControlsOpen(true);
          }}
          onArrive={handleArrival}
          onUnavailable={handleSceneUnavailable}
          onStellarTravelProgress={handleStellarTravelProgress}
          onStellarArrive={handleStellarArrival}
          onExoplanetArrive={handleExoplanetArrival}
          onSystemObjectArrive={handleSystemObjectArrival}
          onScaleChange={setSpatialScale}
        />

        <details
          className="system-intro solar-overview-science scene-science-controls"
          hidden={
            minimalUi ||
            interiorMode ||
            educationOpen ||
            experienceMode === 'CATALOG' ||
            galaxyState.active
          }
          inert={
            minimalUi ||
            interiorMode ||
            educationOpen ||
            experienceMode === 'CATALOG' ||
            galaxyState.active
          }
          aria-hidden={
            minimalUi ||
            interiorMode ||
            educationOpen ||
            experienceMode === 'CATALOG' ||
            galaxyState.active
          }
          open={scienceControlsOpen}
          onToggle={(event) => setScienceControlsOpen(event.currentTarget.open)}
          onPointerDown={(event) => event.stopPropagation()}
          onWheel={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              if (!event.currentTarget.open) return;
              event.preventDefault();
              event.stopPropagation();
              setScienceControlsOpen(false);
              destinationInfoToggleRef.current?.focus();
            } else event.stopPropagation();
          }}
        >
          <summary
            ref={phone ? undefined : destinationInfoToggleRef}
            hidden={phone}
            className="destination-name-trigger"
            aria-label={`${scienceControlsOpen ? 'Hide' : 'Show'} Info: ${contextName}`}
            aria-controls="solar-overview-information"
          >
            <span className="destination-disclosure-action">
              {scienceControlsOpen ? 'Hide' : 'Show'} Info
              <svg
                className="destination-name-chevron"
                viewBox="0 0 12 12"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m3 4.5 3 3 3-3" />
              </svg>
            </span>
          </summary>
          <div
            className="solar-overview-details scene-context-content"
            id="solar-overview-information"
          >
            <h2 className="scene-disclosure-title">Science and Controls</h2>
            <p className="scene-context-qualifier">{contextQualifier}</p>
            {!phone &&
              !galaxyState.active &&
              !starControlsFirst &&
              commonControls}
            {showSolarOverview && (
              <>
                <p className="solar-overview-kicker">
                  YOU ARE HERE · HOME [OUR SUN]
                </p>
                <h1>A navigable model of our home system.</h1>
                <p>
                  Drag to look around. Scroll to move through space. Select a
                  world directly to travel.
                </p>
                <dl className="solar-overview-stats">
                  <div>
                    <dt>Planets</dt>
                    <dd>8</dd>
                  </div>
                  <div>
                    <dt>Star</dt>
                    <dd>1</dd>
                  </div>
                  <div>
                    <dt>To Neptune</dt>
                    <dd>30.1 AU</dd>
                  </div>
                </dl>
                <p className="solar-overview-scale">
                  <strong>Visual scale: compressed.</strong> Inner orbit ratios
                  follow AU; outer spacing is compressed. Bodies are enlarged.
                  Phases are illustrative, not live positions.
                </p>
              </>
            )}

            {spatialScale === 'LOCAL_STELLAR' && !selectedStellarObject && (
              <section
                className="local-stellar-intro"
                aria-label="Local stellar navigation"
              >
                <span>LOCAL STELLAR SPACE · ICRS</span>
                <strong>A neighborhood of real worlds.</strong>
                <p>
                  {localStellarObjects.length} local anchors ·{' '}
                  {catalogObjects.length} catalog objects. Every bright
                  selectable marker is a real cataloged object at an
                  astrometry-derived 3D direction. Click a star or its name to
                  travel there. Drag to look; use W/A/S/D and Q/E to drift.
                </p>
              </section>
            )}

            {showAnchorDock && selectedStellarObject && (
              <section
                className="stellar-object-dock destination-object-dock anchor-object-dock"
                aria-label={`${selectedStellarObject.name} stellar selection`}
                aria-hidden={minimalUi || experienceMode === 'CATALOG'}
                inert={minimalUi || experienceMode === 'CATALOG'}
              >
                <div>
                  <span>
                    {arrivedStellarId === selectedStellarObject.id
                      ? 'ARRIVED · '
                      : ''}
                    {selectedStellarSystem?.architecture.toUpperCase()} SYSTEM ·{' '}
                    {selectedStellarObject.spectralType}
                  </span>
                  <strong>{selectedStellarObject.name}</strong>
                  <em>
                    {distanceLightYears(selectedStellarObject).toFixed(2)}{' '}
                    REFERENCE LIGHT-YEARS FROM OUR SUN
                  </em>
                </div>
                <div className="stellar-object-actions">
                  {!sceneUnavailable &&
                    selectedStellarObject.id !== 'sol' &&
                    arrivedStellarId !== selectedStellarObject.id &&
                    stellarTravel?.status !== 'traveling' && (
                      <button
                        className="travel-star"
                        onClick={beginStellarTravel}
                      >
                        TAKE ME THERE
                      </button>
                    )}
                  {!sceneUnavailable &&
                    arrivedStellarId === selectedStellarObject.id && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedSystemObjectId(selectedStellarObject.id);
                            setSelectedStellarId(null);
                            setSystemObjectFocusRequest((current) => ({
                              targetId: selectedStellarObject.id,
                              sequence: current.sequence + 1,
                            }));
                          }}
                        >
                          {stellarInspectionLabel(selectedStellarObject)}
                        </button>
                        <button onClick={leaveDestinationSystem}>
                          LEAVE SYSTEM
                        </button>
                      </>
                    )}
                  <button onClick={() => setSelectedStellarId(null)}>
                    RELEASE
                  </button>
                  <button onClick={returnToOrdinaryHome}>HOME</button>
                </div>
                <div className="anchor-science">
                  <p>
                    {selectedStellarObject.stellarType} ·{' '}
                    {selectedStellarObject.designation} · POSITION MEASURED ·{' '}
                    {STELLAR_EPOCH_POLICY.frame}{' '}
                    {STELLAR_EPOCH_POLICY.referenceEpoch} → {stellarEpoch}{' '}
                    LINEAR MOTION · APPEARANCE ILLUSTRATIVE
                    {selectedStarPlanetCount
                      ? ` · ${selectedStarPlanetCount} CONFIRMED PLANETS`
                      : ''}
                  </p>
                  {destinationSystem && (
                    <section
                      className="destination-system-intro destination-system-intro--inline"
                      aria-label={`${destinationSystem.name} destination system`}
                    >
                      {destinationNarrativeContent}
                    </section>
                  )}
                </div>
              </section>
            )}

            {destinationSystem &&
              !selectedExoplanet &&
              !selectedSystemObject &&
              !showAnchorDock && (
                <section
                  className="destination-system-intro"
                  aria-label={`${destinationSystem.name} destination system`}
                  aria-hidden={minimalUi || experienceMode === 'CATALOG'}
                  inert={minimalUi || experienceMode === 'CATALOG'}
                >
                  {destinationNarrativeContent}
                </section>
              )}

            {selectedExoplanet && (
              <section
                className="stellar-object-dock exoplanet-object-dock destination-object-dock"
                aria-label={`${selectedExoplanet.name} exoplanet selection`}
                aria-hidden={minimalUi || experienceMode === 'CATALOG'}
                inert={minimalUi || experienceMode === 'CATALOG'}
                onKeyDown={handleDestinationKeyDown}
              >
                <div className="exoplanet-heading">
                  <span>
                    {selectedExoplanet.status} ·{' '}
                    {selectedExoplanet.discoveryMethod.toUpperCase()} ·{' '}
                    {selectedExoplanet.discoveryYear}
                  </span>
                  <strong>{selectedExoplanet.name}</strong>
                  <em>{selectedExoplanet.likelyClass}</em>
                </div>
                <div className="stellar-object-actions">
                  {!sceneUnavailable &&
                    focusedExoplanetId !== selectedExoplanet.id && (
                      <button
                        className="travel-star"
                        onClick={approachExoplanet}
                      >
                        APPROACH
                      </button>
                    )}
                  <button onClick={returnToDestinationSystemFromControl}>
                    BACK TO SYSTEM
                  </button>
                  <button onClick={returnToOrdinaryHome}>HOME</button>
                </div>
                {scienceControlsOpen && (
                  <div
                    id="destination-object-information"
                    className="destination-information"
                    role="region"
                    aria-label={`${selectedExoplanet.name} information`}
                  >
                    <dl className="exoplanet-metrics">
                      <div>
                        <dt>ORBIT</dt>
                        <dd>
                          {selectedExoplanet.semiMajorAxisAU} AU{' '}
                          <ConfidenceMark level="measured" compact />
                        </dd>
                      </div>
                      <div>
                        <dt>PERIOD</dt>
                        <dd>
                          {selectedExoplanet.orbitalPeriodDays} DAYS{' '}
                          <ConfidenceMark level="measured" compact />
                        </dd>
                      </div>
                      <div>
                        <dt>
                          {selectedExoplanet.massProvenance === 'MASS'
                            ? 'DYNAMICAL MASS'
                            : 'MINIMUM MASS'}
                        </dt>
                        <dd>
                          {selectedExoplanet.massEarth ??
                            selectedExoplanet.minimumMassEarth}{' '}
                          M⊕ <ConfidenceMark level="inferred" compact />
                        </dd>
                      </div>
                      <div>
                        <dt>MODELED RADIUS</dt>
                        <dd>
                          {selectedExoplanet.radiusEarth} R⊕{' '}
                          <ConfidenceMark
                            level={selectedExoplanet.radiusConfidence}
                            compact
                          />
                        </dd>
                      </div>
                      <div>
                        <dt>EQUILIBRIUM TEMP.</dt>
                        <dd>
                          {selectedExoplanet.equilibriumTemperatureK === null
                            ? 'UNKNOWN'
                            : `${selectedExoplanet.equilibriumTemperatureK} K`}{' '}
                          <ConfidenceMark
                            level={
                              selectedExoplanet.equilibriumTemperatureK === null
                                ? 'unknown'
                                : selectedExoplanet.temperatureConfidence
                            }
                            compact
                          />
                        </dd>
                      </div>
                    </dl>
                    <SourceInspector
                      context={{ kind: 'exoplanet', id: selectedExoplanet.id }}
                      label="Evidence for planet properties"
                    />
                    <p>
                      {selectedExoplanet.visualNote} Rotation and weather motion
                      are illustrative, not measured. · APPEARANCE{' '}
                      <ConfidenceMark
                        level={selectedExoplanet.appearanceConfidence}
                        compact
                      />{' '}
                      · NASA EXOPLANET ARCHIVE PSCOMPPARS
                    </p>
                  </div>
                )}
              </section>
            )}

            {selectedSystemObject && (
              <section
                className="stellar-object-dock system-member-dock destination-object-dock"
                aria-label={`${selectedSystemObject.name} system-member selection`}
                aria-hidden={minimalUi || experienceMode === 'CATALOG'}
                inert={minimalUi || experienceMode === 'CATALOG'}
                onKeyDown={handleDestinationKeyDown}
              >
                <div>
                  <span>
                    {selectedSystemObject.objectClass.replace('_', ' ')} ·{' '}
                    {selectedSystemObject.spectralType}
                  </span>
                  <strong>{selectedSystemObject.name}</strong>
                  <em>{selectedSystemObject.designation}</em>
                </div>
                <div className="stellar-object-actions">
                  {!sceneUnavailable &&
                    focusedSystemObjectId !== selectedSystemObject.id && (
                      <button
                        className="travel-star"
                        onClick={approachSystemObject}
                      >
                        APPROACH
                      </button>
                    )}
                  <button onClick={returnToDestinationSystemFromControl}>
                    BACK TO SYSTEM
                  </button>
                  <button onClick={returnToOrdinaryHome}>HOME</button>
                </div>
                {scienceControlsOpen && (
                  <div
                    id="destination-object-information"
                    className="destination-information"
                    role="region"
                    aria-label={`${selectedSystemObject.name} information`}
                  >
                    <dl className="system-member-metrics">
                      <div>
                        <dt>OBJECT CLASS</dt>
                        <dd>{selectedSystemObject.stellarType}</dd>
                      </div>
                      <div>
                        <dt>SYSTEM</dt>
                        <dd>{destinationSystem?.name}</dd>
                      </div>
                      {selectedDestinationOrbit && (
                        <div>
                          <dt>RELATIVE ORBIT</dt>
                          <dd>
                            {selectedDestinationOrbit.scientific.semiMajorAxis.toLocaleString(
                              'en-US',
                              { maximumFractionDigits: 3 },
                            )}{' '}
                            {selectedDestinationOrbit.scientific.unit} · ~
                            {selectedDestinationOrbit.scientific.period}{' '}
                            {selectedDestinationOrbit.scientific.periodUnit.toUpperCase()}
                            {selectedDestinationOrbit.scientific.period === 1
                              ? ''
                              : 'S'}{' '}
                            <ConfidenceMark
                              level={
                                selectedDestinationOrbit.scientific.confidence
                              }
                              compact
                            />
                          </dd>
                        </div>
                      )}
                    </dl>
                    <SourceInspector
                      context={{ kind: 'stellar', id: selectedSystemObject.id }}
                      label="Stellar evidence and dates"
                    />
                    <p>
                      SIMBAD CATALOG OBJECT · SYSTEM GEOMETRY ILLUSTRATIVE
                      UNLESS AN ORBIT IS CITED · DISPLAY COLOR GUIDED BY CATALOG
                      SPECTRAL FAMILY WHERE KNOWN · SURFACE PATTERNS AND
                      ACCELERATED ROTATION / ACTIVITY ARE ILLUSTRATIVE, NOT
                      MEASURED MAPS OR LIVE OBSERVATIONS
                      {selectedSystemObject.objectClass === 'BROWN_DWARF'
                        ? ' · ENHANCED-INFRARED WEATHER INTERPRETATION · NOT VISIBLE-LIGHT IMAGERY · NO SUSTAINED HYDROGEN FUSION'
                        : ' · RADIANCE / CORONA EXAGGERATED FOR VISIBILITY'}
                    </p>
                  </div>
                )}
              </section>
            )}

            {canReadWorld && !travelTo && (
              <section
                className="object-dock compact-object-dock"
                aria-label={`${world.name} exploration controls`}
                aria-hidden={minimalUi || experienceMode === 'CATALOG'}
                inert={minimalUi || experienceMode === 'CATALOG'}
              >
                <div className="scene-object-details">
                  <div className="scene-object-kind">
                    <span>
                      {world.index} · {world.kind}
                    </span>
                  </div>
                  <div className="object-actions">
                    <button
                      ref={worldInfoButtonRef}
                      aria-controls="world-knowledge-drawer"
                      aria-expanded={detailOpen}
                      onClick={() => {
                        setInteriorMode(false);
                        setDetailOpen(true);
                      }}
                    >
                      INFO <kbd>I</kbd>
                    </button>
                    {!sceneUnavailable && (
                      <>
                        <button
                          className={interiorMode ? 'active' : ''}
                          aria-pressed={interiorMode}
                          onClick={() => {
                            setDetailOpen(false);
                            setInteriorMode((open) => {
                              if (!open)
                                setActiveLayer(world.layers.length - 1);
                              return !open;
                            });
                          }}
                        >
                          INTERIOR <kbd>X</kbd>
                        </button>
                        <button
                          className={!following ? 'active' : ''}
                          aria-pressed={!following}
                          onClick={() =>
                            following ? setFollowing(false) : refocusWorld()
                          }
                        >
                          {following ? 'RELEASE' : 'REFOCUS'}
                        </button>
                      </>
                    )}
                    <button onClick={returnToOrdinaryHome}>SYSTEM</button>
                  </div>
                  <p>
                    {sceneUnavailable
                      ? 'WORLD INFORMATION · 3D UNAVAILABLE'
                      : world.id === 'sun'
                        ? 'ENHANCED SOLAR COMPOSITE · RED FALSE-COLOR ACTIVITY VIEW · ILLUSTRATIVE, NOT LIVE'
                        : localCameraMode?.mode === 'free-roam'
                          ? 'FREE ROAM · WASD to move · Q/E vertical · Shift accelerates'
                          : localCameraMode?.mode === 'orbit'
                            ? 'ORBIT · drag to circle · use Camera mode to switch'
                            : 'CAMERA MODE UNAVAILABLE DURING TRAVEL'}
                  </p>
                </div>
              </section>
            )}

            {!phone &&
              !galaxyState.active &&
              starControlsFirst &&
              commonControls}
          </div>
        </details>

        {focusedId &&
          !following &&
          !travelTo &&
          localCameraMode?.mode !== 'orbit' && (
            <div className="drift-status">
              <i />
              <span>FREE DRIFT</span>
              <strong>{world.name} released</strong>
              <em>WASD · Q/E vertical · Shift accelerate</em>
            </div>
          )}

        {focusedId && interiorMode && (
          <aside
            ref={interiorInspectorRef}
            tabIndex={-1}
            className="interior-inspector"
            aria-label={`${world.name} 3D interior layers`}
            aria-hidden={minimalUi || experienceMode === 'CATALOG'}
            inert={minimalUi || experienceMode === 'CATALOG'}
          >
            <div>
              <span>
                {world.id === 'sun'
                  ? 'STELLAR ENERGY REGIONS · HELIOPHYSICS MODEL'
                  : world.kind.toLowerCase().includes('gas giant')
                    ? 'PRESSURE DESCENT · MODEL-DEPENDENT'
                    : world.kind.toLowerCase().includes('ice giant')
                      ? 'VOLATILE-RICH INTERIOR · MODEL-DEPENDENT'
                      : `3D CUTAWAY · ${world.id === 'earth' ? 'STRONGLY CONSTRAINED' : 'MODEL-DEPENDENT'}`}
              </span>
              <strong>{world.name} interior</strong>
              <p>
                {world.id === 'sun'
                  ? 'Translucent plasma regions represent energy transport, not solid shells. Orbit and approach the luminous model.'
                  : world.kind.toLowerCase().includes('gas giant')
                    ? 'There is no solid ground. This 3D section represents fluid pressure regions, not rigid shells. Boundaries and thicknesses are schematic; the core can be diffuse.'
                    : world.kind.toLowerCase().includes('ice giant')
                      ? 'The deep region represents hot, high-pressure water, ammonia and methane mixtures, not ordinary frozen ice. This volumetric section uses schematic boundaries and thicknesses.'
                      : 'Rotate to explore a volumetric quarter-cut. Layer thicknesses and colors are schematic; thin outer regions are widened for clarity. Select a layer without resetting your view.'}
              </p>
            </div>
            <div
              className="interior-layer-buttons"
              onKeyDown={(event) => {
                // Layer buttons keep focus after selection. Evidence is a
                // separate disclosure and retains its own Escape sequence.
                if (
                  event.key !== 'Escape' ||
                  event.defaultPrevented ||
                  event.nativeEvent.isComposing ||
                  event.ctrlKey ||
                  event.altKey ||
                  event.metaKey ||
                  event.shiftKey ||
                  document.querySelector('dialog[open]')
                )
                  return;
                event.preventDefault();
                event.stopPropagation();
                setInteriorMode(false);
              }}
            >
              {world.layers.map((layer, index) => (
                <button
                  key={layer.name}
                  className={activeLayer === index ? 'active' : ''}
                  aria-pressed={activeLayer === index}
                  onClick={() => setActiveLayer(index)}
                >
                  <i style={{ background: layer.color }} />
                  <span>{layer.name}</span>
                  <ConfidenceMark level={layer.confidence} compact />
                </button>
              ))}
            </div>
            <SourceInspector
              context={{ kind: 'layer', id: world.id, index: activeLayer }}
              label="Evidence for selected interior region"
            />
            <article className="active-layer-note" ref={interiorNoteRef}>
              <span>{world.layers[activeLayer]?.confidence.toUpperCase()}</span>
              <strong>{world.layers[activeLayer]?.name}</strong>
              <p>{world.layers[activeLayer]?.note}</p>
            </article>
            <p className="interior-truth">
              {world.id === 'earth'
                ? 'Earth’s major boundaries are constrained primarily by seismic waves, gravity, geomagnetism, and mineral physics.'
                : world.id === 'sun'
                  ? 'Solar regions are constrained by helioseismology, neutrinos, spectroscopy, and stellar physics; this is not a solid cross-section.'
                  : 'Deep structure is inferred from gravity, magnetic fields, spacecraft observations, high-pressure physics, and formation models—not direct photographs.'}
            </p>
            <button
              className="exit-interior"
              onClick={() => setInteriorMode(false)}
            >
              RESTORE EXTERIOR
            </button>
          </aside>
        )}

        <aside
          id="world-knowledge-drawer"
          className={`knowledge-drawer ${detailOpen ? 'open' : ''}`}
          aria-hidden={!detailOpen || minimalUi || experienceMode === 'CATALOG'}
          inert={!detailOpen || minimalUi || experienceMode === 'CATALOG'}
          aria-label={`${world.name} information`}
        >
          <button className="drawer-back" onClick={closeWorldInformation}>
            ← CLOSE INFORMATION
          </button>
          <div className="world-heading">
            <p>
              <span>{world.index}</span>
              {world.kind}
            </p>
            <h1 ref={informationHeadingRef} tabIndex={-1}>
              {world.name}
            </h1>
            <h2>{world.tagline}</h2>
          </div>
          <div className="drawer-actions">
            <button onClick={() => setCompareOpen(true)}>
              COMPARE WITH EARTH
            </button>
            {!sceneUnavailable && (
              <button
                onClick={() => {
                  setDetailOpen(false);
                  setActiveLayer(world.layers.length - 1);
                  setInteriorMode(true);
                }}
              >
                OPEN 3D INTERIOR
              </button>
            )}
            <span>{world.visualLabel}</span>
          </div>
          <div className="view-tabs" aria-label="Information views">
            {(['overview', 'interior', 'environment'] as ViewMode[]).map(
              (tab) => (
                <button
                  key={tab}
                  className={view === tab ? 'active' : ''}
                  onClick={() => setView(tab)}
                  aria-pressed={view === tab}
                >
                  {tab}
                </button>
              ),
            )}
          </div>
          <div className="view-content" key={`${world.id}-${view}`}>
            {view === 'overview' && <Overview world={world} />}
            {view === 'interior' && <Interior world={world} />}
            {view === 'environment' && <Environment world={world} />}
          </div>
        </aside>
      </section>

      <footer
        id="solar-world-rail"
        className={`world-rail quick-rail ${showSolarWorlds && quickTravelOpen ? 'open' : ''}`}
        inert={
          !showSolarWorlds ||
          !quickTravelOpen ||
          minimalUi ||
          experienceMode === 'CATALOG'
        }
        hidden={!showSolarWorlds}
        aria-label="Accessible quick travel"
      >
        <button
          className="rail-arrow"
          onClick={() => {
            const i = worlds.indexOf(world);
            travelToWorld(worlds[(i - 1 + worlds.length) % worlds.length].id);
          }}
          aria-label="Previous world"
        >
          ←
        </button>
        <div className="rail-worlds">
          {worlds.map((item) => (
            <button
              key={item.id}
              aria-label={`Travel to ${item.name}`}
              onClick={() => travelToWorld(item.id)}
              className={item.id === selectedId ? 'active' : ''}
            >
              <i
                style={{
                  background: item.color,
                  transform: `scale(${Math.min(1.4, 0.65 + item.scale / 5)})`,
                }}
              />
              <span>{item.name}</span>
              <em>{item.distance}</em>
            </button>
          ))}
        </div>
        <button
          className="rail-arrow"
          onClick={() => {
            const i = worlds.indexOf(world);
            travelToWorld(worlds[(i + 1) % worlds.length].id);
          }}
          aria-label="Next world"
        >
          →
        </button>
      </footer>

      {stellarTravel && travellingStellarObject && (
        <div
          className={`travel-telemetry ${stellarTravel.status}`}
          role="status"
          aria-live="polite"
        >
          <span>
            {stellarTravel.status === 'arrived'
              ? 'LOCAL FRAME ACQUIRED'
              : 'INTERSTELLAR NAVIGATION · VISUAL MODEL'}
          </span>
          <div>
            <strong>
              {stellarTravel.status === 'arrived'
                ? travellingStellarObject.name
                : `${stellarTravel.remainingLightYears.toFixed(2)} ly`}
            </strong>
            <em>
              {getStellarObject(stellarTravel.sourceId ?? 'sol')?.name ??
                'Home [Our Sun]'}{' '}
              → {travellingStellarObject.name}
            </em>
          </div>
          <p>
            {stellarTravel.status === 'arrived'
              ? `${getStellarSystem(travellingStellarObject.systemId)?.name.toUpperCase()} · DESTINATION GEOMETRY LIVE`
              : `${stellarTravel.totalLightYears.toFixed(2)} LY MODEL LEG · REMAINING DISTANCE DERIVED FROM THE ACTIVE RENDER PATH · 8.4 SEC VISUALIZATION`}
          </p>
        </div>
      )}
      {educationOpen && (
        <EducationPanel
          sceneUnavailable={sceneUnavailable}
          homeResetVersion={educationHomeReset}
          onResize={setEducationPanelWidth}
          onClose={() => {
            closeEducation();
            requestAnimationFrame(() => {
              // Return to the current scene, even after explicit lesson travel.
              if (phone && !hubOpen && (galaxyState.active || !interiorMode)) {
                hubButton.current?.focus({ preventScroll: true });
                return;
              }
              if (galaxyState.active) {
                const trigger = scienceControlsOpen
                  ? educationButtonRef.current
                  : document.querySelector<HTMLButtonElement>(
                      'button[aria-controls="galaxy-context-details"]',
                    );
                trigger?.focus({ preventScroll: true });
                return;
              }
              const unavailable = '[hidden], [inert], [aria-hidden="true"]';
              const summary = destinationInfoToggleRef.current;
              if (summary?.isConnected && !summary.closest(unavailable)) {
                summary.focus();
                return;
              }
              const inspector = interiorInspectorRef.current;
              if (
                document.activeElement === document.body &&
                inspector?.isConnected &&
                !inspector.closest(unavailable) &&
                inspector.getClientRects().length > 0 &&
                window.getComputedStyle(inspector).visibility === 'visible'
              )
                inspector.focus({ preventScroll: true });
            });
          }}
          onNavigate={(target) => {
            if (!galaxyState.active) {
              navigateEducation(target);
              return;
            }
            restoreUniverseFocus.current = false;
            setPendingReadingDestination(target);
            sendGalaxyCommand('exit');
          }}
          onVisitGalaxy={(id) => {
            cancelEducationNavigation();
            setEducationTarget(null);
            setEducationQuizCamera(false);
            setMinimalUi(false);
            sendGalaxyCommand('visit', id);
          }}
          onPresentQuestionTarget={presentEducationQuestionTarget}
          onCancelNavigation={() => {
            setPendingReadingDestination(null);
            cancelEducationNavigation();
          }}
          observed={
            sceneUnavailable || educationQuizCamera
              ? undefined
              : {
                  worldId: focusedId,
                  layerIndex: interiorMode ? activeLayer : null,
                  stellarId: arrivedStellarId,
                  exoplanetId: focusedExoplanetId,
                  compareOpen,
                  interiorMode,
                }
          }
        />
      )}
      <CatalogPanel
        sceneUnavailable={sceneUnavailable}
        epoch={stellarEpoch}
        open={experienceMode === 'CATALOG'}
        selectedId={selectedCatalogId}
        onSelect={setSelectedCatalogId}
        onTravel={(object) => {
          // Only a deliberate travel action leaves the Universe. The scene's
          // exit handler runs before its local flight effects; Home owns its exit.
          if (inUniverse) {
            restoreUniverseFocus.current = false;
            if (object.id !== 'sol') {
              sendGalaxyCommand('exit');
              setGalaxyState({ ...galaxyHome });
              setTravelTo(null); // A stellar route supersedes any suspended Solar flight.
            }
          }
          handleCatalogTravel(object);
        }}
        onClose={() => setExperienceMode('EXPLORE')}
      />
      {travelTo && (
        <div className="spatial-travel">
          <span>TRAVELLING THROUGH SYSTEM SPACE</span>
          <strong>{travelTo.name}</strong>
          <em>
            {travelTo.distance} REAL MEAN ORBIT · 2.1 SEC VISUALIZED TRAVEL
          </em>
          <div>
            <i />
          </div>
        </div>
      )}
      {mapOpen && (
        <SystemMap
          current={world}
          onSelect={travelToWorld}
          onClose={() => setMapOpen(false)}
        />
      )}
      {compareOpen && (
        <ComparePanel world={world} onClose={() => setCompareOpen(false)} />
      )}
      {galaxyState.active && (
        <GalaxyNavigator
          state={galaxyState}
          info={galaxySourcesOpen}
          setInfo={setGalaxySourcesOpen}
          phoneCollapsed={phone && !hubOpen}
          phoneActions={phoneActions}
          onPhoneNavigate={
            phone
              ? () => {
                  setHubOpen(false);
                  setToolbarMenu(null);
                  setScienceControlsOpen(false);
                }
              : undefined
          }
          minimalUi={minimalUi || experienceMode === 'CATALOG'}
          scienceControlsOpen={scienceControlsOpen}
          onScienceControlsOpenChange={setScienceControlsOpen}
          commonControls={commonControls}
          cameraControls={cameraControls}
          qualityControl={qualityControl}
          hideHudControl={hideHudControl}
          onCatalog={() => {
            if (phone) setHubOpen(false);
            setToolbarMenu(null);
            setExperienceMode('CATALOG');
          }}
          labels={galaxyLabels}
          sceneUnavailable={sceneUnavailable}
          command={(action, id) => {
            if (
              phone &&
              (action === 'sun' ||
                (action === 'cancel' && galaxyRequest?.action === 'sun'))
            ) {
              setHubOpen(false);
              hubButton.current?.focus({ preventScroll: true });
            }
            sendGalaxyCommand(action, id);
          }}
          onHome={() => navigateScale('solar-system')}
          onEarth={() => navigateScale('earth')}
          onSun={() => navigateScale('sun')}
          onNeighborhood={() => navigateScale('neighborhood')}
          pauseMotion={pauseAnimations}
          onPause={() => setPauseAnimations((v) => !v)}
        />
      )}
      {dataOpen && (
        <AccessibleDialog
          className="modal science-modal"
          label="Scientific evidence and visualization limits"
          onClose={() => setDataOpen(false)}
        >
          <button className="modal-close" onClick={() => setDataOpen(false)}>
            CLOSE ×
          </button>
          <span className="science-kicker">EPISTEMIC KEY</span>
          <p className="science-lead">
            {scienceWorldId
              ? `${world.name}: J2000 pole, ${getBodyOrientation(world.id)?.obliquityDeg}° obliquity; visual spin accelerated 1080×. Phase and cutaway geometry are illustrative.`
              : 'Scientific positions and distances remain separate from compressed display spacing and exaggerated sizes.'}
          </p>
          {scienceWorldId === 'earth' ? (
            <p className="science-lead">
              Earth’s aurora is illustrative and stays visible without changing
              the camera.
            </p>
          ) : sceneUnavailable ? (
            <p className="science-lead">
              The illustrative solar activity preview is unavailable without 3D
              graphics.
            </p>
          ) : (
            <button
              className="science-preview"
              onClick={() => {
                leaveScienceForScene();
                setEventPreview((n) => n + 1);
              }}
            >
              {galaxyState.active && 'RETURN TO SAVED VIEW AND '}
              PREVIEW ILLUSTRATIVE SOLAR ACTIVITY
            </button>
          )}
          {scienceWorldId === 'saturn' && (
            <p className="science-lead">
              Ring-to-globe intersections use the displayed ring geometry. Ring
              opacity and color are appearance approximations, not a fit to
              measured visible-light optical depth. This is calculated shading,
              not an observed image.{' '}
              <a
                href="https://pds-rings.seti.org/cassini/"
                target="_blank"
                rel="noreferrer"
              >
                Cassini ring observations
              </a>
            </p>
          )}
          <ScienceTools
            sceneUnavailable={sceneUnavailable}
            epoch={stellarEpoch}
            busy={stellarTravel?.status === 'traveling'}
            onEpoch={(value) => {
              returnToSystem();
              setStellarEpoch(checkedStellarEpoch(value));
            }}
            onWorld={(id) => {
              leaveScienceForScene();
              travelToWorld(id);
            }}
            onStar={(id) => {
              leaveScienceForScene();
              travelToStellarObject(id);
            }}
          />
          <h2>What do we actually know?</h2>
          <p className="science-lead">
            The interface separates observation from model, open questions, and
            artwork. A polished picture should never become a false claim.
          </p>
          <div className="confidence-guide">
            {(
              [
                'measured',
                'inferred',
                'uncertain',
                'unknown',
                'illustrative',
              ] as Confidence[]
            ).map((level) => (
              <div key={level}>
                <ConfidenceMark level={level} />
                <p>{confidenceCopy[level]}</p>
              </div>
            ))}
          </div>
          {inUniverse ? (
            <div className="source-inspector">
              <button
                type="button"
                className="source-inspector-summary"
                aria-haspopup="dialog"
                onClick={() => setGalaxySourcesOpen(true)}
              >
                Science &amp; sources:{' '}
                {galaxyById(galaxyState.target ?? galaxyState.view)?.name ??
                  'Intergalactic atlas'}
              </button>
            </div>
          ) : (
            <SourceInspector
              context={
                selectedExoplanetId
                  ? { kind: 'exoplanet', id: selectedExoplanetId }
                  : selectedSystemObjectId
                    ? { kind: 'stellar', id: selectedSystemObjectId }
                    : selectedStellarId
                      ? { kind: 'stellar', id: selectedStellarId }
                      : { kind: 'world', id: world.id }
              }
              label="Evidence for the selected object"
            />
          )}
          <div className="sources">
            <h3>PRIMARY REFERENCES</h3>
            <a
              href="https://science.nasa.gov/solar-system/"
              target="_blank"
              rel="noreferrer"
            >
              NASA Solar System Exploration ↗
            </a>
            <a
              href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/"
              target="_blank"
              rel="noreferrer"
            >
              NASA Planetary Fact Sheet ↗
            </a>
            <a
              href="https://science.nasa.gov/sun/"
              target="_blank"
              rel="noreferrer"
            >
              NASA Sun Science ↗
            </a>
            <a
              href="https://github.com/10th-Dimension/helios-solar-explorer/blob/main/data/simbad-snapshot.json"
              target="_blank"
              rel="noreferrer"
            >
              Preserved SIMBAD source data ↗
            </a>
            <a
              href="https://exoplanetarchive.ipac.caltech.edu/"
              target="_blank"
              rel="noreferrer"
            >
              NASA Exoplanet Archive ↗
            </a>
            <a
              href="https://science.nasa.gov/asset/hubble/the-dog-star-sirius-and-its-tiny-companion/"
              target="_blank"
              rel="noreferrer"
            >
              NASA Hubble · Sirius A/B ↗
            </a>
            <a
              href="https://www.astro.gsu.edu/wds/orb6.html"
              target="_blank"
              rel="noreferrer"
            >
              USNO Visual Binary Orbit Catalog ↗
            </a>
            <p>
              Stellar directions propagate ICRS J2000.0 catalog coordinates to
              the selected Julian epoch {stellarEpoch} with linear tangent
              proper motion. Radial velocity is applied when cataloged; missing
              velocities are held at zero. Binary orbit acceleration is omitted.
              Scientific coordinates remain separate from compressed,
              floating-origin render coordinates. Values are rounded for
              comprehension, and time-sensitive catalogs may change.
            </p>
          </div>
        </AccessibleDialog>
      )}
      {sourceRecord && (
        <AccessibleDialog
          className="helios-source-record helios-source-dialog"
          label={`${sourceRecord.name} source record`}
          onClose={() => setSourceRecord(null)}
        >
          <button
            type="button"
            className="source-record-close"
            onClick={() => setSourceRecord(null)}
          >
            Close <span aria-hidden="true">×</span>
          </button>
          <StellarSnapshot star={sourceRecord} />
        </AccessibleDialog>
      )}
    </main>
  );
}
