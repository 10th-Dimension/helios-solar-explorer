'use client';

import { FramePacingWindow } from './framePacing.ts';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { interiorLeaderPath } from './interiorLeader';
import {
  createPlanetInterior,
  isPlanetSectionVisible,
  type PlanetInterior,
} from './PlanetInterior';
import {
  ScaleBridge,
  toGalaxyFrame,
  fromGalaxyFrame,
  localFrameRotation,
} from './ScaleBridge';
import * as THREE from 'three';
import { UniverseOrbitControls } from './UniverseOrbitControls';
import {
  applySharedCameraMode,
  type CameraMode,
  type CameraModeRequest,
  type CameraModeStatus,
} from './cameraModeProtocol';
import { resolveSolarOrbitAnchor } from './solarCameraMode';
import {
  resolveLocalStellarOrbitAnchor,
  usesLocalStellarCamera,
  type LocalOrbitCandidate,
} from './localCameraMode';
import { canResizeCanonicalOverview } from './canonicalOverviewResize';
import {
  applyLocalCameraKey,
  applyLocalZoom,
  isLocalCameraKey,
  LocalZoomHold,
  zoomKeyDirection,
} from './localCameraKeyboard';
import {
  inspectionReleaseRequested,
  releaseInspectionControls,
  inspectionReentryDistance,
  inspectionReentryPoint,
  type ReleasedInspection,
} from './inspectionRelease';
import {
  GRAPHICS_PROFILES,
  automaticGraphicsQuality,
  galaxyGraphicsQuality,
  type GraphicsQuality,
} from './graphicsQuality';
import { astronomicalEvent } from './astronomicalEvents';
import { createGiantTexture } from './giantTexture';
import {
  createStellarSurface,
  createStellarActivity,
  stellarAppearanceProfile,
} from './stellarAppearance';
import {
  PLANET_MAPS,
  createIllustrativeExoplanetMaterial,
} from './planetAppearance';
import {
  createTerrestrialRockMaterial,
  createTerrestrialVenusMaterial,
  createTerrestrialEarthMaterial,
  createTerrestrialCloudMaterial,
} from './terrestrialAppearance';
import {
  createDetailedSaturnMaterial,
  createDetailedGiantRingMaterial,
  createDetailedJupiterMaterial,
  GIANT_SATURN_BANDS,
} from './giantAppearance';
import { createDeepSky } from './deepSky';
import { getBodyOrientation, J2000_OBLIQUITY_DEG } from './bodyOrientation';
import {
  createAtmosphereMaterial,
  updateCelestialMaterial,
} from './celestialMaterials';
import {
  createAuroraCurtainGeometry,
  createAuroraCurtainMaterial,
} from './auroraCurtains';
import {
  createHomeSurface,
  createHomeLoops,
  createHomeCorona,
} from './solarObservatory';
import { shouldRebaseRenderOrigin } from './cosmicCoordinates';
import {
  destinationSystems,
  getDestinationSystemByAnchor,
  type DestinationBodyRecord,
} from './destinationSystems';
import { getExoplanet, type ExoplanetRecord } from './exoplanets';
import { solarSystem, type SpatialEntity } from './spatial';
import { GpuTiming } from './gpuTiming';
import {
  pickSmallPlanet,
  preferResolvedStarHit,
  validSceneHit,
} from './planetPointerPick';
import { canonicalSolarFocusTarget } from './solarFocusTarget';
import {
  solarOverviewFrame,
  solarNavigationEnvelope,
  solarLightingDistanceScale,
  solarOverviewLabels,
} from './solarDisplayScale';
import {
  solarArrivalDirection,
  solarCameraClearance,
  planSolarCameraPath,
  sampleSolarCameraPath,
  constrainSolarCameraStep,
  solarOutsideBodies,
  type SolarCameraObstacle,
} from './solarCameraSafety';
import { rendererPixelRatio, type RenderDomain } from './rendererResolution';
import { siriusRenderPosition } from './siriusOrbit';
import { resolvedArrivalOffset } from './resolvedArrival';
import {
  distanceLightYears,
  getStellarObject,
  getStellarSystem,
  localStellarObjects,
  stellarObjects,
  toStellarRenderPosition,
  type StellarObjectRecord,
} from './stellar';
import type { StellarLabelCandidate } from './stellarLabels';
import {
  createStellarOverview,
  stellarAnchorMarkerBlend,
  stellarPhotosphereBlend,
  stellarSurveyLabelOpacity,
  stellarSystemVisualScale,
} from './stellarOverview';
import { createStellarOverviewLabels } from './stellarOverviewLabels';
import { stellarSurveyHandoffAlpha } from './stellarSurveyHandoff';
import './stellarOverview.css';
import {
  stellarLabelOccluded,
  type StellarLabelOccluder,
} from './stellarLabelOcclusion';
import {
  orbitWheelDelta,
  queueZoom,
  smoothWheelStep,
  wheelPixels,
} from './smoothWheel';
import {
  solarInspectionNavigation,
  solarInspectionArrival,
} from './solarInspection';
import {
  destinationApproachTarget,
  destinationInspectionNavigation,
  destinationSystemNavigation,
} from './destinationNavigation';
import {
  localInspectionArrival,
  localInspectionDockTop,
} from './localInspectionArrival';
import { destinationOrbitGuidesVisible } from './destinationOrbitGuides';
import { worlds, type World } from './worlds';
import { galaxyHome, type GalaxyCommand, type GalaxyState } from './galaxies';
import type { GalaxyDomain, GalaxyLabel } from './GalaxyDomain';

export type FocusRequest = {
  targetId: string | null;
  sequence: number;
  ownsFlight?: () => boolean;
};
export type CosmicScale =
  'PLANETARY' | 'SYSTEM' | 'LOCAL_STELLAR' | 'STELLAR_SYSTEM';
export type StellarTravelRequest = {
  ticket?: symbol;
  ownsFlight?: () => boolean;
  targetId: string | null;
  sourceId: string | null;
  distanceLightYears: number;
  sequence: number;
};
export type ExoplanetFocusRequest = {
  clearSelectionOnly?: boolean;
  ownsFlight?: () => boolean;
  targetId: string | null;
  sequence: number;
};
export type SystemObjectFocusRequest = {
  ownsFlight?: () => boolean;
  targetId: string | null;
  sequence: number;
};

type SceneProps = {
  galaxyCommand?: GalaxyCommand;
  galaxyAutoEnabled?: boolean;
  onNeighborhoodReturn?: () => void;
  neighborhoodRequest?: number;
  onDestinationFocusRelease?: () => void;
  onGalaxyState?: (state: GalaxyState, labels: GalaxyLabel[]) => void;
  stellarEpoch?: number;
  graphicsQuality: GraphicsQuality | 'AUTO';
  eventPreview: number;
  auroraPreview: boolean;
  pauseAnimations?: boolean;
  selectedId: string | null;
  solarInspectionId?: string | null;
  selectedStellarId: string | null;
  selectedExoplanetId: string | null;
  selectedSystemObjectId: string | null;
  arrivedStellarId: string | null;
  focusRequest: FocusRequest;
  stellarTravelRequest: StellarTravelRequest;
  exoplanetFocusRequest: ExoplanetFocusRequest;
  systemObjectFocusRequest: SystemObjectFocusRequest;
  interiorMode: boolean;
  activeLayer: number;
  interiorNoteRef: RefObject<HTMLElement | null>;
  following: boolean;
  onSelect: (id: string) => void;
  onSelectStellar: (id: string) => void;
  onSelectExoplanet: (id: string, intent?: 'approach') => void;
  onSelectSystemObject: (id: string, origin?: 'reentry') => void;
  onArrive: (id: string | null) => void;
  onUnavailable: () => void;
  onStellarTravelProgress: (
    targetId: string,
    progress: number,
    remainingLightYears: number,
  ) => void;
  onStellarArrive: (
    targetId: string,
    authoredTravel?: boolean,
    ticket?: symbol,
  ) => boolean | void;
  onExoplanetArrive: (targetId: string) => void;
  onSystemObjectArrive: (targetId: string) => void;
  onScaleChange?: (scale: CosmicScale) => void;
  cameraModeRequest?: CameraModeRequest;
  onCameraModeChange?: (status: CameraModeStatus | undefined) => void;
};

type SceneRuntime = {
  manualCameraMode?: CameraMode;
  canonicalOverviewResizeEligible: boolean;
  // A viewport resize changes projection, not the scale ownership of a saved pose.
  solarNavigationAspect: number;
  applyQuality: (quality: GraphicsQuality | 'AUTO') => void;
  previewEvents: () => void;
  frameAurora: (enabled: boolean) => void;
  camera: THREE.PerspectiveCamera;
  controls: UniverseOrbitControls;
  bodyGroups: Map<string, THREE.Group>;
  stellarGroups: Map<string, THREE.Group>;
  exoplanetGroups: Map<string, THREE.Group>;
  systemObjectGroups: Map<string, THREE.Group>;
  cosmicRoot: THREE.Group;
  backgroundStars: THREE.Points;
  renderOriginOffset: THREE.Vector3;
  solarGroup: THREE.Group;
  orbitMaterials: THREE.LineBasicMaterial[];
  transition: CameraTransition | null;
  stellarTravel: StellarTravelTransition | null;
  focusedId: string | null;
  focusedExoplanetId: string | null;
  focusedSystemObjectId: string | null;
  releasedDestinationId: string | null;
  releasedInspection: ReleasedInspection | null;
  inspectionBlend: number;
  stellarBlend: number;
  cosmicScale: CosmicScale;
};

type HoveredObject =
  | { kind: 'world'; world: World }
  | { kind: 'stellar'; object: StellarObjectRecord }
  | { kind: 'exoplanet'; object: ExoplanetRecord }
  | { kind: 'system-object'; object: StellarObjectRecord };

type CameraTransition = {
  ownsFlight?: () => boolean;
  startAt: number;
  duration: number;
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  targetId: string | null;
  targetDomain: 'solar' | 'exoplanet' | 'system-object' | 'neighborhood';
  targetRadius: number | null;
  fromFov: number;
  toFov: number;
  solarPath?: THREE.Vector3[];
  solarOverviewAspect?: number;
  inspectionReentry?: boolean;
};

type StellarTravelTransition = {
  ticket?: symbol;
  ownsFlight?: () => boolean;
  startAt: number;
  duration: number;
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  arcDirection: THREE.Vector3;
  targetId: string;
  catalogDistanceLightYears: number;
  arrivalStandOff: number;
  modelStartDistance: number;
  lastProgressAt: number;
  fromFov: number;
};

function systemOverviewCamera(aspect: number) {
  return new THREE.Vector3(0, 57, 122)
    .normalize()
    .multiplyScalar(solarOverviewFrame(aspect).distance);
}
const systemTarget = new THREE.Vector3(0, 0, 0);

function solarCameraObstacles(
  runtime: SceneRuntime,
  canonical: boolean,
  includeRings = false,
  departure?: THREE.Vector3,
) {
  const obstacles: SolarCameraObstacle[] = [];
  runtime.bodyGroups.forEach((group, id) => {
    if (!canonical && !group.visible) return;
    const entity = group.userData.entity as SpatialEntity;
    const center = canonical
      ? canonicalSolarFocusTarget(
          group,
          runtime.solarGroup,
          runtime.cosmicRoot,
          new THREE.Vector3(),
        )
      : group.getWorldPosition(new THREE.Vector3());
    const scale = canonical ? 1 : group.getWorldScale(new THREE.Vector3()).x;
    let radius = solarCameraClearance(
      id,
      entity.renderRadius * scale,
      includeRings,
    );
    // Ring envelopes are conservative, not solid balls. A user already between
    // the rings and globe can depart without a forced outward camera jump.
    if (departure && departure.distanceTo(center) < radius)
      radius = solarCameraClearance(id, entity.renderRadius * scale);
    obstacles.push({ id, center, radius });
  });
  return obstacles;
}

// Selection is conveyed by the HUD and names; decorative rings can resemble physical rings.
const SHOW_SELECTION_RINGS = false;

function makeLabel(world: World) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.font = '600 31px Arial';
  context.textAlign = 'center';
  context.fillStyle = 'rgba(255,255,255,.9)';
  context.fillText(world.name.toUpperCase(), 256, 56);
  const nameWidth = context.measureText(world.name.toUpperCase()).width;
  context.font = '400 17px monospace';
  context.fillStyle = 'rgba(255,255,255,.48)';
  context.fillText(
    world.id === 'sun' ? 'ENHANCED COMPOSITE' : world.distance,
    256,
    89,
  );
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    }),
  );
  sprite.scale.set(12, 3, 1);
  sprite.userData.labelTextFraction =
    Math.max(nameWidth, context.measureText(world.distance).width) / 512;
  return sprite;
}

function makeInteriorLabel(name: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'rgba(3,6,11,.78)';
  context.fillRect(0, 0, 512, 96);
  context.strokeStyle = color;
  context.strokeRect(1, 1, 510, 94);
  context.fillStyle = '#f8fbff';
  context.font = '600 20px monospace';
  context.textAlign = 'center';
  context.fillText(name.toUpperCase(), 256, 58);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.6, 0.49, 1);
  sprite.userData.layerLabel = true;
  return sprite;
}

function bodyClass(world: World) {
  if (world.id === 'sun') return 'star';
  if (world.kind.toLowerCase().includes('gas giant')) return 'gas';
  if (world.kind.toLowerCase().includes('ice giant')) return 'ice';
  return 'rocky';
}

function makeProceduralTexture(entity: SpatialEntity, world: World) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext('2d')!;
  context.fillStyle = world.color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  let seed = entity.id
    .split('')
    .reduce((total, char) => total + char.charCodeAt(0), 0);
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  if (['jupiter', 'saturn', 'uranus', 'neptune'].includes(entity.id)) {
    for (let y = 0; y < canvas.height; y += 8 + random() * 18) {
      context.globalAlpha = 0.08 + random() * 0.24;
      context.fillStyle = random() > 0.48 ? world.accent : '#111827';
      context.fillRect(0, y, canvas.width, 3 + random() * 13);
    }
    if (entity.id === 'jupiter') {
      context.globalAlpha = 0.52;
      context.fillStyle = '#9f4029';
      context.beginPath();
      context.ellipse(690, 330, 78, 32, -0.08, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#e6a57d';
      context.lineWidth = 7;
      context.stroke();
    }
  } else if (entity.id === 'venus') {
    context.strokeStyle = world.accent;
    context.lineWidth = 15;
    context.globalAlpha = 0.22;
    for (let y = 30; y < canvas.height; y += 45) {
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(260, y - 50, 690, y + 70, 1024, y - 10);
      context.stroke();
    }
  } else {
    for (let i = 0; i < 420; i++) {
      const radius = 2 + random() * (entity.id === 'mars' ? 25 : 16);
      context.globalAlpha = 0.04 + random() * 0.18;
      context.fillStyle = random() > 0.48 ? world.accent : '#101318';
      context.beginPath();
      context.ellipse(
        random() * 1024,
        random() * 512,
        radius * (1 + random()),
        radius,
        random() * Math.PI,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function makeStellarGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.055, 'rgba(255,255,255,.98)');
  gradient.addColorStop(0.16, 'rgba(255,255,255,.6)');
  gradient.addColorStop(0.42, 'rgba(255,255,255,.12)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function entityPosition(entity: SpatialEntity) {
  const incline = THREE.MathUtils.degToRad(entity.inclination);
  return new THREE.Vector3(
    Math.cos(entity.phase) * entity.renderOrbit,
    Math.sin(entity.phase) * Math.sin(incline) * entity.renderOrbit,
    Math.sin(entity.phase) * entity.renderOrbit,
  );
}

function easeInOutCubic(value: number) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function smoothstep(minimum: number, maximum: number, value: number) {
  const normalized = THREE.MathUtils.clamp(
    (value - minimum) / (maximum - minimum),
    0,
    1,
  );
  return normalized * normalized * (3 - 2 * normalized);
}

export default function SolarSystemScene({
  stellarEpoch = 2026.81,
  galaxyCommand,
  galaxyAutoEnabled = true,
  onGalaxyState,
  onNeighborhoodReturn,
  neighborhoodRequest = 0,
  onDestinationFocusRelease,
  graphicsQuality,
  eventPreview,
  auroraPreview,
  pauseAnimations = false,
  selectedId,
  solarInspectionId,
  selectedStellarId,
  selectedExoplanetId,
  selectedSystemObjectId,
  arrivedStellarId,
  focusRequest,
  stellarTravelRequest,
  exoplanetFocusRequest,
  systemObjectFocusRequest,
  interiorMode,
  activeLayer,
  interiorNoteRef,
  following,
  onSelect,
  onSelectStellar,
  onSelectExoplanet,
  onSelectSystemObject,
  onArrive,
  onUnavailable,
  onStellarTravelProgress,
  onStellarArrive,
  onExoplanetArrive,
  onSystemObjectArrive,
  onScaleChange,
  cameraModeRequest,
  onCameraModeChange,
}: SceneProps) {
  const cameraModeHandlerRef = useRef<
    ((request: CameraModeRequest) => void) | null
  >(null);
  const cameraModeCallbackRef = useRef(onCameraModeChange);
  const consumedCameraModeRequest = useRef(0);
  useEffect(() => {
    cameraModeCallbackRef.current = onCameraModeChange;
  }, [onCameraModeChange]);
  useEffect(() => {
    if (
      !cameraModeRequest ||
      cameraModeRequest.sequence <= consumedCameraModeRequest.current
    )
      return;
    consumedCameraModeRequest.current = cameraModeRequest.sequence;
    // Consume even when unavailable; no stale input can execute after arrival.
    cameraModeHandlerRef.current?.(cameraModeRequest);
  }, [cameraModeRequest]);
  const galaxyHandlerRef = useRef<((c: GalaxyCommand) => void) | null>(null);
  const galaxyCallbackRef = useRef(onGalaxyState);
  const universeQuality = galaxyGraphicsQuality(graphicsQuality);
  const galaxyQualityRef = useRef(universeQuality);
  const neighborhoodReturnRef = useRef(onNeighborhoodReturn);
  const destinationFocusReleaseRef = useRef(onDestinationFocusRelease);
  useEffect(() => {
    destinationFocusReleaseRef.current = onDestinationFocusRelease;
  }, [onDestinationFocusRelease]);
  const galaxyAutoRef = useRef(galaxyAutoEnabled);
  const galaxyCommandRef = useRef(galaxyCommand);
  useEffect(() => {
    galaxyCallbackRef.current = onGalaxyState;
    neighborhoodReturnRef.current = onNeighborhoodReturn;
    galaxyAutoRef.current = galaxyAutoEnabled;
  }, [onGalaxyState, galaxyAutoEnabled, onNeighborhoodReturn]);
  useEffect(() => {
    galaxyCommandRef.current = galaxyCommand;
    if (galaxyCommand) galaxyHandlerRef.current?.(galaxyCommand);
  }, [galaxyCommand]);
  const hostRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<SceneRuntime | null>(null);
  const epochRef = useRef(stellarEpoch);
  useEffect(() => {
    epochRef.current = stellarEpoch;
    runtimeRef.current?.stellarGroups.forEach((group, id) => {
      const record = getStellarObject(id);
      if (record) {
        const p = toStellarRenderPosition(record, stellarEpoch);
        group.position.set(p.x, p.y, p.z);
      }
    });
    const companion = runtimeRef.current?.systemObjectGroups.get('sirius-b');
    companion?.position.set(...siriusRenderPosition(stellarEpoch));
  }, [stellarEpoch]);
  const layerLeaderRef = useRef<SVGSVGElement>(null);
  const layerLeaderPathRef = useRef<SVGPathElement>(null);
  const layerLeaderDotRef = useRef<SVGCircleElement>(null);
  const calloutTargetRef = useRef(interiorNoteRef);
  useEffect(() => {
    calloutTargetRef.current = interiorNoteRef;
  }, [interiorNoteRef]);
  const selectedRef = useRef(selectedId);
  const selectedStellarRef = useRef(selectedStellarId);
  const selectedExoplanetRef = useRef(selectedExoplanetId);
  const selectedSystemObjectRef = useRef(selectedSystemObjectId);
  const arrivedStellarRef = useRef(arrivedStellarId);
  const onSelectRef = useRef(onSelect);
  const onSelectStellarRef = useRef(onSelectStellar);
  const onSelectExoplanetRef = useRef(onSelectExoplanet);
  const onSelectSystemObjectRef = useRef(onSelectSystemObject);
  const onArriveRef = useRef(onArrive);
  const onUnavailableRef = useRef(onUnavailable);
  const onStellarTravelProgressRef = useRef(onStellarTravelProgress);
  const onStellarArriveRef = useRef(onStellarArrive);
  const onExoplanetArriveRef = useRef(onExoplanetArrive);
  const onSystemObjectArriveRef = useRef(onSystemObjectArrive);
  const onScaleChangeRef = useRef(onScaleChange);
  const followingRef = useRef(following);
  const [freeNavigation, setFreeNavigation] = useState(false);
  const [hovered, setHovered] = useState<HoveredObject | null>(null);
  const stellarLabelLayerRef = useRef<HTMLDivElement>(null);
  const [sceneScale, setSceneScale] = useState<CosmicScale>('SYSTEM');
  const [webglError, setWebglError] = useState(false);
  const qualityRef = useRef(graphicsQuality);
  const auroraPreviewRef = useRef(auroraPreview);
  const pauseAnimationsRef = useRef(pauseAnimations);
  useEffect(() => {
    pauseAnimationsRef.current = pauseAnimations;
  }, [pauseAnimations]);
  useEffect(() => {
    auroraPreviewRef.current = auroraPreview;
    runtimeRef.current?.frameAurora(auroraPreview);
  }, [auroraPreview]);
  const hoveredStellarRef = useRef<string | null>(null);
  useEffect(() => {
    qualityRef.current = graphicsQuality;
    runtimeRef.current?.applyQuality(graphicsQuality);
    galaxyQualityRef.current = universeQuality;
    galaxyHandlerRef.current?.({
      sequence: 0,
      action: 'quality',
      quality: universeQuality,
    });
  }, [graphicsQuality, universeQuality]);
  useEffect(() => {
    if (eventPreview) runtimeRef.current?.previewEvents();
  }, [eventPreview]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    onSelectStellarRef.current = onSelectStellar;
  }, [onSelectStellar]);
  useEffect(() => {
    onSelectExoplanetRef.current = onSelectExoplanet;
  }, [onSelectExoplanet]);
  useEffect(() => {
    onSelectSystemObjectRef.current = onSelectSystemObject;
  }, [onSelectSystemObject]);
  useEffect(() => {
    onArriveRef.current = onArrive;
  }, [onArrive]);
  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  }, [onUnavailable]);
  useEffect(() => {
    onStellarTravelProgressRef.current = onStellarTravelProgress;
  }, [onStellarTravelProgress]);
  useEffect(() => {
    onStellarArriveRef.current = onStellarArrive;
  }, [onStellarArrive]);
  useEffect(() => {
    onExoplanetArriveRef.current = onExoplanetArrive;
  }, [onExoplanetArrive]);
  useEffect(() => {
    onSystemObjectArriveRef.current = onSystemObjectArrive;
  }, [onSystemObjectArrive]);
  useEffect(() => {
    onScaleChangeRef.current = onScaleChange;
  }, [onScaleChange]);
  useEffect(() => {
    followingRef.current = following;
    const runtime = runtimeRef.current;
    if (
      !following &&
      runtime &&
      !runtime.transition &&
      !runtime.stellarTravel
    ) {
      releaseInspectionControls(runtime.controls);
      // RELEASE ends ownership now, not only after a later distance crossing.
      // Clearing before the callback also prevents aurora return-pose snapping.
      if (runtime.focusedId) {
        runtime.releasedInspection = { id: runtime.focusedId, domain: 'solar' };
        runtime.focusedId = null;
        onArriveRef.current(null);
      }
      runtime.controls.domElement?.focus();
    }
  }, [following]);

  useEffect(() => {
    selectedRef.current = selectedId;
    runtimeRef.current?.bodyGroups.forEach((group, id) => {
      const mesh = group.userData.bodyMesh as THREE.Mesh | undefined;
      const material = mesh?.material as THREE.MeshStandardMaterial | undefined;
      if (material?.isMeshStandardMaterial && id !== 'sun')
        material.emissiveIntensity = 0.008;
      const selection = group.userData.selection as THREE.Mesh | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS && id !== 'earth' && id === selectedId;
    });
  }, [selectedId]);

  useEffect(() => {
    selectedStellarRef.current = selectedStellarId;
    runtimeRef.current?.stellarGroups.forEach((group, id) => {
      const selection = group.userData.selection as THREE.Mesh | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedStellarId &&
          runtimeRef.current!.stellarBlend > 0.15;
    });
  }, [selectedStellarId]);

  useEffect(() => {
    selectedExoplanetRef.current = selectedExoplanetId;
    runtimeRef.current?.exoplanetGroups.forEach((group, id) => {
      const selection = group.userData.selection as THREE.Mesh | undefined;
      const planet = group.userData.exoplanet as ExoplanetRecord | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedExoplanetId &&
          planet?.hostStarId === arrivedStellarRef.current;
    });
  }, [selectedExoplanetId]);

  useEffect(() => {
    selectedSystemObjectRef.current = selectedSystemObjectId;
    runtimeRef.current?.systemObjectGroups.forEach((group, id) => {
      const selection = group.userData.selection as THREE.Mesh | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedSystemObjectId &&
          Boolean(arrivedStellarRef.current);
    });
  }, [selectedSystemObjectId]);

  useEffect(() => {
    arrivedStellarRef.current = arrivedStellarId;
    runtimeRef.current?.stellarGroups.forEach((group, id) => {
      const systemGroup = group.userData.systemGroup as THREE.Group | undefined;
      if (systemGroup) {
        systemGroup.visible = id === arrivedStellarId;
        // Arrival owns the final destination frame. An immediate reduced-motion
        // companion approach must not sample a half-revealed scaled position.
        if (id === arrivedStellarId) {
          systemGroup.scale.setScalar(1);
          systemGroup.updateWorldMatrix(true, true);
        }
      }
    });
    runtimeRef.current?.exoplanetGroups.forEach((group, id) => {
      const planet = group.userData.exoplanet as ExoplanetRecord | undefined;
      const selection = group.userData.selection as THREE.Mesh | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedExoplanetRef.current &&
          planet?.hostStarId === arrivedStellarId;
    });
    runtimeRef.current?.systemObjectGroups.forEach((group, id) => {
      const selection = group.userData.selection as THREE.Mesh | undefined;
      const anchorId = group.userData.destinationAnchorId as string | undefined;
      if (selection)
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedSystemObjectRef.current &&
          anchorId === arrivedStellarId;
    });
  }, [arrivedStellarId]);

  useEffect(() => {
    runtimeRef.current?.bodyGroups.forEach((group, id) => {
      const exterior = group.userData.bodyMesh as THREE.Mesh | undefined;
      const interior = group.userData.interiorGroup as THREE.Group | undefined;
      const showingInterior = interiorMode && id === selectedId;
      if (exterior) exterior.visible = !showingInterior;
      [
        'atmosphere',
        'clouds',
        'starSurface',
        'prominences',
        'ringShadow',
        'aurora',
        'corona',
        'rings',
      ].forEach((key) => {
        const visual = group.userData[key] as THREE.Object3D | undefined;
        if (visual) visual.visible = !showingInterior;
      });
      if (!interior) return;
      group.userData.activeLayer = activeLayer;
      const wasVisible = interior.visible;
      interior.visible = showingInterior;
      const planetInterior = group.userData.planetInterior as
        PlanetInterior | undefined;
      if (planetInterior) {
        planetInterior.setLayer(activeLayer);
        if (showingInterior && !wasVisible) {
          interior.scale.setScalar(0.94);
          interior.lookAt(runtimeRef.current!.camera.position);
          interior.rotateY(Math.PI - 0.5);
          interior.rotateX(0.12);
        }
        return;
      }
      if (showingInterior) {
        if (!wasVisible) interior.scale.setScalar(0.82);
        interior.lookAt(runtimeRef.current!.camera.position);
        interior.rotateY(Math.PI);
      }
      interior.traverse((object) => {
        const layerMesh = object as THREE.Mesh;
        if (
          !layerMesh.isMesh ||
          typeof layerMesh.userData.layerIndex !== 'number'
        )
          return;
        const layerMaterial = layerMesh.material as THREE.MeshStandardMaterial;
        const isActive = layerMesh.userData.layerIndex === activeLayer;
        layerMaterial.emissiveIntensity = isActive
          ? (layerMaterial.userData.activeEmissive ?? 0.42)
          : (layerMaterial.userData.baseEmissive ?? 0.12);
        layerMaterial.opacity = isActive
          ? (layerMaterial.userData.activeOpacity ?? 1)
          : (layerMaterial.userData.baseOpacity ?? 0.82);
        layerMesh.position.z = isActive ? -0.08 : 0;
      });
      interior.children.forEach((child) => {
        if (child.userData.layerLabel)
          child.visible = child.userData.layerIndex === activeLayer;
      });
    });
  }, [activeLayer, interiorMode, selectedId]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime || focusRequest.ownsFlight?.() === false) return;
    // Solar focus requests take ownership before sampling the departure pose.
    // This also covers Home requests made while a Universe module is loading.
    if (hostRef.current?.dataset.galaxyActive === 'true')
      galaxyHandlerRef.current?.({ sequence: 0, action: 'exit' });
    if (
      !focusRequest.targetId &&
      runtime.transition?.targetDomain === 'solar' &&
      runtime.transition.targetId === null &&
      !runtime.stellarTravel
    )
      return;
    runtime.transition = null;
    runtime.stellarTravel = null;
    runtime.releasedDestinationId = null;
    runtime.releasedInspection = null;
    runtime.focusedId = null;
    runtime.focusedExoplanetId = null;
    runtime.focusedSystemObjectId = null;
    hoveredStellarRef.current = null;
    setHovered(null);
    if (runtime.renderOriginOffset.lengthSq() > 0) {
      runtime.camera.position.add(runtime.renderOriginOffset);
      runtime.controls.target.add(runtime.renderOriginOffset);
      runtime.cosmicRoot.position.set(0, 0, 0);
      runtime.renderOriginOffset.set(0, 0, 0);
    }
    // Drain residual pan/orbit damping before the new route owns the pose.
    const damping = runtime.controls.enableDamping;
    runtime.controls.enableDamping = false;
    runtime.controls.update();
    runtime.controls.enableDamping = damping;
    runtime.controls.minDistance = 0.3;
    runtime.controls.maxDistance = 18000;
    const now = performance.now();
    const fromPosition = runtime.camera.position.clone();
    const fromTarget = runtime.controls.target.clone();
    const overviewAspect = runtime.camera.aspect;
    let toPosition = systemOverviewCamera(overviewAspect);
    let arrivalFov = solarOverviewFrame(overviewAspect).fov;
    const toTarget = systemTarget.clone();
    if (focusRequest.targetId) {
      const group = runtime.bodyGroups.get(focusRequest.targetId);
      const entity = solarSystem.entities.find(
        (item) => item.id === focusRequest.targetId,
      );
      if (!group || !entity) return;
      canonicalSolarFocusTarget(
        group,
        runtime.solarGroup,
        runtime.cosmicRoot,
        toTarget,
      );
      const direction = solarArrivalDirection(
        fromPosition.clone().sub(fromTarget),
        toTarget,
        runtime.cosmicRoot.localToWorld(runtime.solarGroup.position.clone()),
        entity.id,
      );
      const arrival = solarInspectionArrival(
        entity.id,
        entity.renderRadius,
        runtime.camera.aspect,
        34,
      );
      arrivalFov = arrival.fov;
      toPosition = toTarget
        .clone()
        .add(direction.multiplyScalar(arrival.distance));
    }
    const reduced =
      pauseAnimationsRef.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    runtime.controls.freeLook = false;
    runtime.controls.enabled = false;
    const solarPath = planSolarCameraPath(
      fromPosition,
      toPosition,
      solarCameraObstacles(runtime, true, true, fromPosition),
    );
    // A failed route is observable, never an unchecked straight-line fallback.
    if (!solarPath.clear) {
      runtime.controls.enabled = true;
      if (hostRef.current) hostRef.current.dataset.solarRoute = 'blocked';
      return;
    }
    toPosition = solarPath.points[solarPath.points.length - 1].clone();
    if (hostRef.current)
      hostRef.current.dataset.solarRoute =
        solarPath.points.length > 2 ? 'detour' : 'direct';
    const targetRadius = focusRequest.targetId
      ? (solarSystem.entities.find(
          (entity) => entity.id === focusRequest.targetId,
        )?.renderRadius ?? null)
      : null;
    runtime.transition = {
      startAt: now,
      duration: reduced ? 80 : focusRequest.targetId ? 2100 : 480,
      ownsFlight: focusRequest.ownsFlight,
      fromPosition,
      toPosition,
      fromTarget,
      toTarget,
      targetId: focusRequest.targetId,
      targetDomain: 'solar',
      targetRadius,
      fromFov: runtime.camera.fov,
      toFov: arrivalFov,
      solarPath: solarPath.points,
      solarOverviewAspect:
        focusRequest.targetId === null ? overviewAspect : undefined,
    };
  }, [focusRequest]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    const targetId = stellarTravelRequest.targetId;
    if (!runtime || !targetId || stellarTravelRequest.ownsFlight?.() === false)
      return;
    const group = runtime.stellarGroups.get(targetId);
    const object = localStellarObjects.find((item) => item.id === targetId);
    if (!group || !object || !object.astrometry) return;
    const toTarget = new THREE.Vector3();
    group.getWorldPosition(toTarget);
    const fromPosition = runtime.camera.position.clone();
    const fromTarget = runtime.controls.target.clone();
    const arrivalDirection = fromPosition.clone().sub(toTarget);
    if (arrivalDirection.lengthSq() < 0.001)
      arrivalDirection.set(0.52, 0.26, 1);
    arrivalDirection.normalize();
    const destination = getDestinationSystemByAnchor(targetId);
    const arrivalOffset = resolvedArrivalOffset(
      destination,
      arrivalDirection.multiplyScalar(destination?.arrivalStandOff ?? 105),
      runtime.camera.aspect,
      36,
      epochRef.current,
    );
    const arrivalStandOff = arrivalOffset.length();
    const toPosition = toTarget.clone().add(arrivalOffset);
    const pathDirection = toPosition.clone().sub(fromPosition).normalize();
    const arcDirection = new THREE.Vector3()
      .crossVectors(pathDirection, runtime.camera.up)
      .normalize();
    if (arcDirection.lengthSq() < 0.001) arcDirection.set(1, 0, 0);
    const reduced =
      pauseAnimationsRef.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const catalogDistance =
      stellarTravelRequest.distanceLightYears || distanceLightYears(object);
    runtime.transition = null;
    runtime.releasedDestinationId = null;
    runtime.releasedInspection = null;
    runtime.focusedId = null;
    runtime.focusedExoplanetId = null;
    runtime.focusedSystemObjectId = null;
    // Sample the rendered pose above before transferring ownership. Discard
    // dormant orbit inertia so a replacement flight starts from that pose.
    runtime.controls.clearMotion();
    arrivedStellarRef.current = null;
    runtime.controls.freeLook = false;
    runtime.controls.enabled = false;
    runtime.stellarTravel = {
      ticket: stellarTravelRequest.ticket,
      ownsFlight: stellarTravelRequest.ownsFlight,
      startAt: performance.now(),
      duration: reduced ? 120 : 8400,
      fromPosition,
      toPosition,
      fromTarget,
      toTarget,
      arcDirection,
      targetId,
      catalogDistanceLightYears: catalogDistance,
      arrivalStandOff,
      modelStartDistance: Math.max(
        1,
        fromPosition.distanceTo(toTarget) - arrivalStandOff,
      ),
      lastProgressAt: 0,
      fromFov: runtime.camera.fov,
    };
    onStellarTravelProgressRef.current(targetId, 0, catalogDistance);
  }, [stellarTravelRequest]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    const targetId = exoplanetFocusRequest.targetId;
    // Back clears both selections but only the canonical host route moves the camera.
    // An independent Education cancellation still runs its normal local return.
    if (
      !runtime ||
      exoplanetFocusRequest.clearSelectionOnly ||
      exoplanetFocusRequest.ownsFlight?.() === false
    )
      return;
    if (targetId && !runtime.stellarTravel) {
      if (
        runtime.transition?.targetDomain === 'exoplanet' &&
        runtime.transition.targetId === targetId
      )
        return;
      if (!runtime.transition && runtime.focusedExoplanetId === targetId) {
        onExoplanetArriveRef.current(targetId);
        return;
      }
    }
    runtime.controls.minDistance = 0.3;
    runtime.controls.maxDistance = 18000;
    const planet = targetId ? getExoplanet(targetId) : null;
    const group = targetId
      ? runtime.exoplanetGroups.get(targetId)
      : arrivedStellarRef.current
        ? runtime.stellarGroups.get(arrivedStellarRef.current)
        : null;
    if (
      !group ||
      (targetId && (!planet || planet.hostStarId !== arrivedStellarRef.current))
    )
      return;
    const toTarget = destinationApproachTarget(group);
    const fromPosition = runtime.camera.position.clone();
    const fromTarget = runtime.controls.target.clone();
    const direction = fromPosition.clone().sub(fromTarget).normalize();
    if (Math.abs(direction.y) > 0.85)
      direction.set(0.48, 0.24, 0.84).normalize();
    const targetRadius = planet?.renderRadius ?? null;
    const arrival = planet
      ? localInspectionArrival(
          planet.renderRadius,
          'EXOPLANET',
          runtime.camera.aspect,
          window.innerHeight,
          localInspectionDockTop(
            window.innerWidth,
            window.innerHeight,
            document
              .querySelector('.destination-object-dock')
              ?.getBoundingClientRect(),
          ),
        )
      : null;
    if (direction.lengthSq() < 1e-10)
      direction.set(0.48, 0.24, 0.84).normalize();
    const toPosition = toTarget
      .clone()
      .add(direction.multiplyScalar(arrival?.distance ?? 68));
    if (!planet) toPosition.add(new THREE.Vector3(0, 8, 0));
    const reduced =
      pauseAnimationsRef.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    runtime.stellarTravel = null;
    runtime.releasedInspection = null;
    runtime.focusedId = null;
    runtime.focusedSystemObjectId = null;
    runtime.controls.freeLook = false;
    runtime.controls.enabled = false;
    runtime.transition = {
      startAt: performance.now(),
      duration: reduced ? 90 : targetId ? 2200 : 420,
      ownsFlight: exoplanetFocusRequest.ownsFlight,
      fromPosition,
      toPosition,
      fromTarget,
      toTarget,
      targetId,
      targetDomain: 'exoplanet',
      targetRadius,
      fromFov: runtime.camera.fov,
      toFov: arrival?.fov ?? 36,
    };
  }, [exoplanetFocusRequest]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    const targetId = systemObjectFocusRequest.targetId;
    if (!runtime || systemObjectFocusRequest.ownsFlight?.() === false) return;
    if (targetId && !runtime.stellarTravel) {
      if (
        runtime.transition?.targetDomain === 'system-object' &&
        runtime.transition.targetId === targetId
      )
        return;
      if (!runtime.transition && runtime.focusedSystemObjectId === targetId) {
        onSystemObjectArriveRef.current(targetId);
        return;
      }
    }
    if (
      !targetId &&
      runtime.transition?.targetDomain === 'system-object' &&
      !runtime.transition.targetId
    )
      return;
    runtime.controls.minDistance = 0.3;
    runtime.controls.maxDistance = 18000;
    const object = targetId ? getStellarObject(targetId) : null;
    const group = targetId
      ? runtime.systemObjectGroups.get(targetId)
      : arrivedStellarRef.current
        ? runtime.stellarGroups.get(arrivedStellarRef.current)
        : null;
    if (
      !group ||
      (targetId &&
        (!object ||
          group.userData.destinationAnchorId !== arrivedStellarRef.current))
    )
      return;
    const toTarget = destinationApproachTarget(group);
    const fromPosition = runtime.camera.position.clone();
    const fromTarget = runtime.controls.target.clone();
    const direction = fromPosition.clone().sub(fromTarget).normalize();
    if (Math.abs(direction.y) > 0.85)
      direction.set(0.48, 0.24, 0.84).normalize();
    const body = group.userData.destinationBody as
      DestinationBodyRecord | undefined;
    const radius = body?.render.radius ?? 1;
    const arrival = targetId
      ? localInspectionArrival(
          radius,
          body?.kind ?? 'CATALOG_STAR',
          runtime.camera.aspect,
          window.innerHeight,
          localInspectionDockTop(
            window.innerWidth,
            window.innerHeight,
            document
              .querySelector('.destination-object-dock')
              ?.getBoundingClientRect(),
          ),
        )
      : null;
    if (direction.lengthSq() < 1e-10)
      direction.set(0.48, 0.24, 0.84).normalize();
    const toPosition = toTarget
      .clone()
      .add(
        direction.multiplyScalar(
          arrival?.distance ??
            getDestinationSystemByAnchor(arrivedStellarRef.current ?? '')
              ?.arrivalStandOff ??
            85,
        ),
      );
    if (!targetId) {
      toPosition.add(new THREE.Vector3(0, radius * 0.4, 0));
      const overviewOffset = resolvedArrivalOffset(
        getDestinationSystemByAnchor(arrivedStellarRef.current ?? ''),
        toPosition.clone().sub(toTarget),
        runtime.camera.aspect,
        30,
        epochRef.current,
      );
      toPosition.copy(toTarget).add(overviewOffset);
    }
    const reduced =
      pauseAnimationsRef.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    runtime.stellarTravel = null;
    runtime.releasedInspection = null;
    runtime.focusedId = null;
    runtime.focusedExoplanetId = null;
    runtime.controls.freeLook = false;
    runtime.controls.enabled = false;
    runtime.transition = {
      startAt: performance.now(),
      duration: reduced ? 90 : targetId ? 2200 : 420,
      ownsFlight: systemObjectFocusRequest.ownsFlight,
      fromPosition,
      toPosition,
      fromTarget,
      toTarget,
      targetId,
      targetDomain: 'system-object',
      targetRadius: targetId ? radius : null,
      fromFov: runtime.camera.fov,
      toFov: arrival?.fov ?? 30,
    };
  }, [systemObjectFocusRequest]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (
      !runtime ||
      !neighborhoodRequest ||
      runtime.transition?.targetDomain === 'neighborhood'
    )
      return;
    // A dedicated route owns cancellations, even while Universe is loading.
    galaxyHandlerRef.current?.({ sequence: 0, action: 'exit' });
    runtime.stellarTravel = null;
    runtime.transition = null;
    runtime.focusedId = null;
    runtime.focusedExoplanetId = null;
    runtime.focusedSystemObjectId = null;
    runtime.releasedDestinationId = null;
    runtime.releasedInspection = null;
    const { camera, controls } = runtime;
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    controls.minDistance = 0.3;
    controls.maxDistance = 18000;
    const host = arrivedStellarRef.current
      ? runtime.stellarGroups.get(arrivedStellarRef.current)
      : null;
    const target = host
      ? host.getWorldPosition(new THREE.Vector3())
      : runtime.renderOriginOffset.clone().negate();
    const direction = camera.position.clone().sub(controls.target).normalize();
    if (direction.lengthSq() < 0.1) direction.set(0.6, 0.35, 0.8).normalize();
    const neighborhoodRadius = solarNavigationEnvelope(
      runtime.solarNavigationAspect ?? camera.aspect,
    ).neighborhoodDistance;
    let standOff = host ? 1500 : neighborhoodRadius;
    if (host) {
      // Scale classification is Sun-relative even when the backing-out pivot
      // is a rebased remote host. Keep the old standoff when it already fits.
      const fromSun = target.clone().add(runtime.renderOriginOffset);
      const radialSquared = neighborhoodRadius * neighborhoodRadius;
      if (
        fromSun.clone().addScaledVector(direction, standOff).lengthSq() <
        radialSquared
      ) {
        // Outward intersection on this same ray beyond the old endpoint.
        const parallel = fromSun.dot(direction);
        const perpendicularSquared = fromSun.lengthSq() - parallel * parallel;
        standOff =
          Math.sqrt(Math.max(0, radialSquared - perpendicularSquared)) -
          parallel;
      }
    }
    const reduced =
      pauseAnimationsRef.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    runtime.transition = {
      startAt: performance.now(),
      duration: reduced ? 80 : 480,
      fromPosition: camera.position.clone(),
      toPosition: target.clone().addScaledVector(direction, standOff),
      fromTarget: controls.target.clone(),
      toTarget: target,
      targetId: null,
      targetDomain: 'neighborhood',
      targetRadius: null,
      fromFov: camera.fov,
      toFov: 42,
    };
    controls.freeLook = false;
    controls.enabled = false;
    controls.domElement?.focus();
  }, [neighborhoodRequest]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      const errorTimer = window.setTimeout(() => {
        setWebglError(true);
        onUnavailableRef.current();
      }, 0);
      return () => window.clearTimeout(errorTimer);
    }

    const gl = renderer.getContext() as WebGL2RenderingContext;
    const gpuTiming = new GpuTiming(gl);
    const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
    host.dataset.renderer = String(
      gl.getParameter(rendererInfo?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    );
    host.dataset.gpuTiming = 'unavailable';
    let gpuFrame = 0;
    const scene = new THREE.Scene();
    const initialAspect = host.clientWidth / Math.max(1, host.clientHeight);
    const camera = new THREE.PerspectiveCamera(
      solarOverviewFrame(initialAspect).fov,
      initialAspect,
      0.035,
      65000,
    );
    camera.position.copy(systemOverviewCamera(initialAspect));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      'aria-label',
      'Solar System 3D navigation',
    );
    host.insertBefore(renderer.domElement as unknown as Node, host.firstChild);

    const controls = new UniverseOrbitControls(camera, renderer.domElement);
    controls.freeDolly = true;
    const dollyReference = new THREE.Vector3();
    controls.freeDollyReferenceDistance = () => {
      const rt = runtimeRef.current;
      if (!rt) return 0;
      // Use real scene centers rather than free-look's moving virtual target.
      // Calculate only on a dolly step, never per background star or draw.
      let nearest = camera.position.distanceTo(
        dollyReference.copy(rt.renderOriginOffset).negate(),
      );
      const consider = (group: THREE.Group) => {
        if (group.visible && group.parent?.visible)
          nearest = Math.min(
            nearest,
            camera.position.distanceTo(group.getWorldPosition(dollyReference)),
          );
      };
      for (const group of rt.bodyGroups.values()) consider(group);
      if (rt.cosmicScale === 'LOCAL_STELLAR' || rt.releasedDestinationId)
        for (const group of rt.stellarGroups.values()) consider(group);
      if (arrivedStellarRef.current || rt.releasedInspection?.anchorId) {
        for (const group of rt.exoplanetGroups.values()) consider(group);
        for (const group of rt.systemObjectGroups.values()) consider(group);
      }
      return nearest;
    };
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.54;
    controls.zoomSpeed = 0.75;
    controls.panSpeed = 0.42;
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;
    controls.minDistance = 5;
    controls.maxDistance = 18000;
    controls.target.copy(systemTarget);
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    // A settled inspection owns its pivot during native two-finger dolly.
    // Read live focus at gesture time without disabling deliberate mouse pan.
    controls.keepTouchOrbitPivot = () => {
      const runtime = runtimeRef.current;
      return Boolean(
        runtime &&
        !controls.freeLook &&
        !runtime.transition &&
        !runtime.stellarTravel &&
        ((runtime.focusedId && followingRef.current) ||
          runtime.manualCameraMode === 'orbit' ||
          runtime.focusedExoplanetId ||
          runtime.focusedSystemObjectId ||
          arrivedStellarRef.current),
      );
    };
    // Input takes camera ownership before damping or a queued wheel step moves it.
    const invalidateOverviewResize = () => {
      if (runtimeRef.current)
        runtimeRef.current.canonicalOverviewResizeEligible = false;
    };
    renderer.domElement.addEventListener(
      'pointerdown',
      invalidateOverviewResize,
      { capture: true, passive: true },
    );
    renderer.domElement.addEventListener('wheel', invalidateOverviewResize, {
      capture: true,
      passive: true,
    });
    let galaxy: GalaxyDomain | null = null;
    let galaxyLoading = false,
      galaxyGeneration = 0,
      autoGalaxyArmed = true,
      resumeSavedOuterZoom = false,
      galaxyLost = false;
    let controlsBeforeGalaxy = true,
      galaxySession = false;
    let bridge: ScaleBridge | null = null;
    let galaxyModule: Promise<typeof import('./GalaxyDomain')> | null = null;
    let returnPose: {
      position: THREE.Vector3;
      target: THREE.Vector3;
      quaternion: THREE.Quaternion;
    } | null = null;
    // A free-flight controls.target is only a moving sightline. Use the real
    // neighborhood origin (or the host just left), in unre-based coordinates,
    // for BOTH the galaxy thresholds and the return destination.
    const localBridgeAnchor = () => {
      const rt = runtimeRef.current;
      const id = arrivedStellarRef.current ?? rt?.releasedDestinationId;
      const star = id && rt ? rt.stellarGroups.get(id) : null;
      return star && rt
        ? star.getWorldPosition(new THREE.Vector3()).add(rt.renderOriginOffset)
        : new THREE.Vector3();
    };
    const localBridgeRadius = () =>
      camera.position
        .clone()
        .add(runtimeRef.current?.renderOriginOffset ?? new THREE.Vector3())
        .distanceTo(localBridgeAnchor());
    const preloadGalaxy = () => {
      galaxyModule ??= import('./GalaxyDomain').catch((error) => {
        galaxyModule = null;
        throw error;
      });
      return galaxyModule;
    };
    let preparation: Promise<GalaxyDomain> | null = null;
    let preparationEpoch = 0;
    const prepareGalaxy = () => {
      if (preparation) return preparation;
      const epoch = preparationEpoch;
      preparation = preloadGalaxy()
        .then(async ({ GalaxyDomain }) => {
          if (epoch !== preparationEpoch)
            throw new Error('Preparation canceled');
          const domain = new GalaxyDomain(
            renderer.domElement,
            host.clientWidth < 700 ||
              /SwiftShader|llvmpipe/i.test(host.dataset.renderer ?? ''),
            (state, labels) => galaxyCallbackRef.current?.(state, labels),
            leaveGalaxy,
            galaxyQualityRef.current,
          );
          try {
            await domain.warm(renderer);
            if (epoch !== preparationEpoch)
              throw new Error('Preparation canceled');
            return domain;
          } catch (error) {
            domain.dispose();
            throw error;
          }
        })
        .catch((error) => {
          if (epoch === preparationEpoch) preparation = null;
          throw error;
        });
      return preparation;
    };
    const discardPreparation = () => {
      preparationEpoch++;
      if (preparation)
        void preparation.then(
          (domain) => domain.dispose(),
          () => {},
        );
      preparation = null;
    };
    const mapLocalCamera = () => {
      if (!galaxy) return;
      const origin =
        runtimeRef.current?.renderOriginOffset ?? new THREE.Vector3();
      camera.position.copy(fromGalaxyFrame(galaxy.camera.position)).sub(origin);
      controls.target.copy(fromGalaxyFrame(galaxy.controls.target)).sub(origin);
      camera.quaternion
        .copy(localFrameRotation.clone().invert())
        .multiply(galaxy.camera.quaternion);
      const view = galaxy.camera.view;
      if (view?.enabled)
        camera.setViewOffset(
          view.fullWidth,
          view.fullHeight,
          view.offsetX,
          view.offsetY,
          view.width,
          view.height,
        );
      else camera.clearViewOffset();
      camera.updateMatrixWorld();
    };
    const renderLocalOverlap = () => {
      const runtime = runtimeRef.current;
      if (!runtime) return renderer.render(scene, camera);
      runtime.backgroundStars.position.copy(camera.position);
      const envelope = solarNavigationEnvelope(
        runtime.solarNavigationAspect ?? camera.aspect,
      );
      const blend = smoothstep(
        envelope.stellarStart,
        envelope.stellarEnd,
        camera.position.clone().add(runtime.renderOriginOffset).length(),
      );
      // A manual journey may start with the neighborhood hidden. Draw the actual
      // catalog during the overlap, without changing the saved explorer state.
      const restore: (() => void)[] = [];
      const scale = runtime.solarGroup.scale.clone();
      restore.push(() => runtime.solarGroup.scale.copy(scale));
      runtime.solarGroup.scale.setScalar(
        THREE.MathUtils.lerp(1, 0.055, smoothstep(0.08, 1, blend)),
      );
      for (const [id, group] of runtime.bodyGroups) {
        const visible = group.visible;
        restore.push(() => {
          group.visible = visible;
        });
        if (blend > 0.96) group.visible = id === 'sun';
      }
      for (const group of runtime.stellarGroups.values()) {
        const visible = group.visible;
        restore.push(() => {
          group.visible = visible;
        });
        group.visible = blend > 0.01;
        for (const key of ['glowMaterial', 'coreMaterial']) {
          const material = group.userData[key] as THREE.SpriteMaterial;
          const opacity = material.opacity;
          restore.push(() => {
            material.opacity = opacity;
          });
          material.opacity = material.userData.baseOpacity * blend;
        }
      }
      host.dataset.bridgeLocalStars = String(
        [...runtime.stellarGroups.values()].filter((group) => group.visible)
          .length,
      );
      try {
        const revealedHost = arrivedStellarRef.current
          ? runtime.stellarGroups.get(arrivedStellarRef.current)
          : undefined;
        const overviewSubmitted = stellarOverview.withOverlap(
          {
            blend,
            height: host.clientHeight,
            pixelRatio: renderer.getPixelRatio(),
            homeRadius:
              bodyGroups.get('sun')!.userData.entity.renderRadius *
              runtime.solarGroup.scale.x,
            revealedIndex: revealedHost?.userData.glow.visible
              ? revealedHost.userData.overviewIndex
              : undefined,
          },
          () => renderer.render(scene, camera),
        );
        host.dataset.bridgeOverviewSubmitted = String(overviewSubmitted);
      } finally {
        restore.forEach((reset) => reset());
      }
    };
    // This state owns only text/leader presentation across a continuous wheel
    // handoff. The normal world/marker crossfade retains its original weight.
    let surveyHandoff: 'outbound' | 'inbound' | null = null;
    let surveyHandoffAlpha = 1;
    const tickSurveyHandoff = (direction: number, intervalMs: number) => {
      if (surveyHandoff && direction !== 0) {
        surveyHandoff = direction > 0 ? 'outbound' : 'inbound';
      }
      surveyHandoffAlpha = stellarSurveyHandoffAlpha(
        surveyHandoffAlpha,
        surveyHandoff === 'outbound',
        intervalMs,
        prefersReducedMotion,
      );
      return surveyHandoffAlpha;
    };
    const leaveGalaxy = (inward = false, remainingWheel = 0) => {
      surveyHandoff = null;
      const restoringSavedPose = !inward && returnPose !== null;
      // A cold outbound handoff may be canceled before it saves a return pose.
      // Its still-local camera can already be outside the handoff threshold.
      const cancelingOuterLoad =
        !inward && galaxyLoading && localBridgeRadius() >= 12000;
      // Drain dormant OrbitControls damping before installing the return pose.
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      if (inward && galaxy) {
        galaxy.camera.up.set(0, 1, 0).applyQuaternion(localFrameRotation);
        galaxy.camera.lookAt(galaxy.controls.target);
        mapLocalCamera();
        controls.minDistance = 5;
        controls.maxDistance = 18000;
        // A free-dolly session has its own speed. Do not carry its old
        // distance into this new, bounded, catalog-centered local frame.
        controls.clearMotion();
        const before = camera.quaternion.clone();
        controls.update();
        host.dataset.galaxyReturnRollError = String(
          before.angleTo(camera.quaternion),
        );
        pendingWheel = remainingWheel;
        const runtime = runtimeRef.current;
        if (runtime) {
          runtime.focusedId = null;
          runtime.focusedExoplanetId = null;
          runtime.focusedSystemObjectId = null;
          runtime.transition = null;
          runtime.stellarTravel = null;
          runtime.stellarBlend = 1;
          runtime.inspectionBlend = 0;
        }
        neighborhoodReturnRef.current?.();
      } else if (returnPose) {
        camera.clearViewOffset();
        camera.position.copy(returnPose.position);
        controls.target.copy(returnPose.target);
        camera.quaternion.copy(returnPose.quaternion);
      }
      if (restoringSavedPose || cancelingOuterLoad) {
        // Cancel discards old inertia rather than silently re-starting that
        // flight. Only a new outward input can resume at this outer frame.
        pendingWheel = 0;
        controls.clearMotion();
      }
      bridge?.dispose();
      bridge = null;
      returnPose = null;
      discardPreparation();
      galaxyGeneration++;
      galaxyLoading = false;
      galaxy?.dispose();
      galaxy = null;
      // An inward return cancels the dormant Solar transition above. Its controls
      // must become usable even if Universe was opened during that transition.
      if (galaxySession) controls.enabled = inward || controlsBeforeGalaxy;
      autoGalaxyArmed = false;
      resumeSavedOuterZoom =
        (restoringSavedPose || cancelingOuterLoad) &&
        localBridgeRadius() >= 6000;
      galaxySession = false;
      host.dataset.galaxyActive = 'false';
      galaxyCallbackRef.current?.(
        { ...galaxyHome, quality: galaxyQualityRef.current },
        [],
      );
    };
    galaxyHandlerRef.current = (command) => {
      if (
        command.action === 'exit' ||
        (command.action === 'back' && !galaxy) ||
        (command.action === 'cancel' && galaxyLoading)
      ) {
        leaveGalaxy();
        return;
      }
      if (galaxy) {
        galaxy.command(command);
        return;
      }
      if (command.action !== 'visit') return;
      const generation = ++galaxyGeneration;
      if (!galaxySession) controlsBeforeGalaxy = controls.enabled;
      galaxySession = true;
      if (runtimeRef.current) runtimeRef.current.releasedInspection = null;
      galaxyLoading = true;
      surveyHandoff = command.continuous ? 'outbound' : null;
      // The local scene keeps rendering and accepting input while the module is fetched.
      host.dataset.galaxyActive = 'true';
      galaxyCallbackRef.current?.(
        {
          ...galaxyHome,
          quality: galaxyQualityRef.current,
          active: true,
          loading: true,
          target: command.id ?? 'milky-way',
          progress: 0,
        },
        [],
      );
      prepareGalaxy()
        .then((domain) => {
          if (generation !== galaxyGeneration) return;
          if (galaxyLost) throw new Error('context lost');
          galaxyLoading = false;
          if (command.continuous && localBridgeRadius() < 12000) {
            // Loading is asynchronous; a reversed wheel may already be back
            // on the local side. Never hand the camera to a stale outbound trip.
            surveyHandoff = null;
            galaxySession = false;
            host.dataset.galaxyActive = 'false';
            galaxyCallbackRef.current?.(
              { ...galaxyHome, quality: galaxyQualityRef.current },
              [],
            );
            return;
          }
          returnPose = {
            position: camera.position.clone(),
            target: controls.target.clone(),
            quaternion: camera.quaternion.clone(),
          };
          controls.cancelPointerGesture();
          controls.enabled = false;
          bridge = new ScaleBridge(true);
          galaxy = domain;
          preparation = null;
          // The user can change quality after this domain was prewarmed.
          galaxy.activate(galaxyQualityRef.current);
          galaxy.camera.fov = camera.fov;
          const origin =
            runtimeRef.current?.renderOriginOffset ?? new THREE.Vector3();
          galaxy.enterFromLocal(
            toGalaxyFrame(camera.position.clone().add(origin)),
            toGalaxyFrame(controls.target.clone().add(origin)),
            Boolean(command.continuous),
            command.continuous ? pendingWheel : 0,
            toGalaxyFrame(localBridgeAnchor()),
          );
          pendingWheel = 0;
          host.dataset.galaxyEntryRollError = String(
            galaxy.camera.quaternion.angleTo(
              localFrameRotation.clone().multiply(returnPose.quaternion),
            ),
          );
          if (!command.continuous) galaxy.command(command);
        })
        .catch(() => {
          if (generation !== galaxyGeneration) return;
          galaxyLoading = false;
          surveyHandoff = null;
          discardPreparation();
          galaxy?.dispose();
          galaxy = null;
          galaxyCallbackRef.current?.(
            {
              ...galaxyHome,
              quality: galaxyQualityRef.current,
              active: true,
              view: command.id ?? 'milky-way',
              error:
                'The 3D Universe could not load. Retry or return to your explorer.',
            },
            [],
          );
        });
    };
    const galaxyContextLost = (event: Event) => {
      event.preventDefault();
      galaxyLost = true;
      discardPreparation();
      if (galaxy || galaxyLoading) {
        galaxyGeneration++;
        galaxyLoading = false;
        galaxy?.dispose();
        galaxy = null;
        galaxyCallbackRef.current?.(
          {
            ...galaxyHome,
            quality: galaxyQualityRef.current,
            active: true,
            error:
              'The graphics context was lost. Reload the explorer to recover 3D.',
          },
          [],
        );
      }
      setWebglError(true);
      onUnavailableRef.current();
    };
    renderer.domElement.addEventListener('webglcontextlost', galaxyContextLost);
    if (galaxyCommandRef.current)
      galaxyHandlerRef.current(galaxyCommandRef.current);
    let pendingWheel = 0,
      forwardingWheel = false,
      wheelCtrl = false;
    let wheelX = 0,
      wheelY = 0,
      wheelInputPeak = 0,
      wheelAppliedPeak = 0,
      wheelSteps = 0;
    const clearWheel = () => {
      pendingWheel = 0;
    };
    const onSmoothWheel = (event: WheelEvent) => {
      const rt = runtimeRef.current;
      if (
        forwardingWheel ||
        galaxy ||
        galaxyLost ||
        (!controls.enabled && !rt?.transition && !rt?.stellarTravel) ||
        document.hidden ||
        document.querySelector('dialog[open]')
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const pixels = wheelPixels(event.deltaY, event.deltaMode, event.ctrlKey);
      if (!pixels) return;
      // Preserve the most recent zoom until the chosen destination owns its
      // scale and pivot. The ordinary arrival path reconciles all UI state.
      if (rt?.transition && !rt.transition.inspectionReentry)
        rt.transition.duration = 1;
      if (rt?.stellarTravel) rt.stellarTravel.duration = 1;
      if (
        Math.sign(pixels) !== Math.sign(pendingWheel) ||
        wheelCtrl !== event.ctrlKey
      )
        pendingWheel = 0;
      wheelCtrl = event.ctrlKey;
      pendingWheel = queueZoom(pendingWheel, pixels);
      wheelInputPeak = Math.max(wheelInputPeak, Math.abs(pixels));
      wheelX = event.clientX;
      wheelY = event.clientY;
    };
    renderer.domElement.addEventListener('wheel', onSmoothWheel, {
      capture: true,
      passive: false,
    });
    // HTML labels belong to the 3D view. Without this relay a label moving
    // underneath the cursor silently stops an otherwise continuous journey.
    const onLabelWheel = (event: WheelEvent) => {
      if (
        !(event.target instanceof Element) ||
        !event.target.closest(
          '.stellar-label-layer button,.galaxy-labels button',
        ) ||
        document.querySelector('dialog[open]')
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      renderer.domElement.dispatchEvent(
        new WheelEvent('wheel', {
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaZ: event.deltaZ,
          deltaMode: event.deltaMode,
          clientX: event.clientX,
          clientY: event.clientY,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          metaKey: event.metaKey,
          cancelable: true,
        }),
      );
    };
    document.addEventListener('wheel', onLabelWheel, {
      capture: true,
      passive: false,
    });
    renderer.domElement.addEventListener('pointerdown', clearWheel, {
      capture: true,
    });
    window.addEventListener('blur', clearWheel);

    const cosmicRoot = new THREE.Group();
    cosmicRoot.name = 'helios-floating-render-domain';
    scene.add(cosmicRoot);
    const solarGroup = new THREE.Group();
    solarGroup.name = 'helios-solar-domain';
    solarGroup.rotation.x = (J2000_OBLIQUITY_DEG * Math.PI) / 180;
    cosmicRoot.add(solarGroup);
    const bodyGroups = new Map<string, THREE.Group>();
    const stellarGroups = new Map<string, THREE.Group>();
    const exoplanetGroups = new Map<string, THREE.Group>();
    const systemObjectGroups = new Map<string, THREE.Group>();
    const orbitMaterials: THREE.LineBasicMaterial[] = [];

    scene.add(new THREE.AmbientLight(0x8e9bb7, 0.055));
    scene.add(new THREE.HemisphereLight(0xb9d9ff, 0x17100e, 0.12));
    solarGroup.add(new THREE.PointLight(0xfff8ef, 940, 250, 1.45));

    let currentQuality: GraphicsQuality =
      qualityRef.current === 'AUTO'
        ? automaticGraphicsQuality(
            host.clientWidth,
            navigator.hardwareConcurrency || 4,
          )
        : qualityRef.current;
    let profile: (typeof GRAPHICS_PROFILES)[GraphicsQuality] =
      GRAPHICS_PROFILES[currentQuality];
    const backgroundStars = createDeepSky(GRAPHICS_PROFILES.ULTRA.starCount);
    const starGeometry = backgroundStars.geometry;
    const starMaterial = backgroundStars.material;
    scene.add(backgroundStars);
    let eventPreviewUntil = 0;
    let clearedHoverTravelStart = -1;
    const shaderMaterials: THREE.ShaderMaterial[] = [];
    const stellarActivities = new Map<
      string,
      NonNullable<ReturnType<typeof createStellarActivity>>
    >();
    const disposeStellarActivity = (id: string) => {
      const effect = stellarActivities.get(id);
      if (!effect) return;
      effect.group.removeFromParent();
      effect.materials.forEach((material) => material.dispose());
      effect.geometries.forEach((geometry) => geometry.dispose());
      stellarActivities.delete(id);
    };
    const tieredTextures: THREE.Texture[] = [];
    const resizeTexture = (texture: THREE.Texture) => {
      const original = texture.userData.originalImage as
        HTMLImageElement | undefined;
      if (!original) return;
      const width =
        currentQuality === 'ULTRA'
          ? Math.min(5400, original.width)
          : currentQuality === 'HIGH'
            ? Math.min(4096, original.width)
            : Math.min(2048, original.width);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round((width * original.height) / original.width);
      canvas
        .getContext('2d')!
        .drawImage(original, 0, 0, canvas.width, canvas.height);
      texture.image = canvas;
      texture.needsUpdate = true;
    };
    let rendererDomain: RenderDomain = 'LOCAL';
    const applyRendererPixelRatio = () => {
      renderer.setPixelRatio(
        rendererPixelRatio(
          qualityRef.current,
          currentQuality,
          window.devicePixelRatio,
          rendererDomain,
          profile.pixelRatio,
        ),
      );
      starMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
      host.dataset.pixelRatio = renderer.getPixelRatio().toFixed(2);
    };
    const applyQuality = (choice: GraphicsQuality | 'AUTO') => {
      currentQuality =
        choice === 'AUTO'
          ? automaticGraphicsQuality(
              host.clientWidth,
              navigator.hardwareConcurrency || 4,
            )
          : choice;
      profile = GRAPHICS_PROFILES[currentQuality];
      applyRendererPixelRatio();
      starGeometry.setDrawRange(0, profile.starCount);
      shaderMaterials.forEach((material) => {
        if (material.uniforms.uQuality)
          material.uniforms.uQuality.value = profile.atmosphereDetail;
      });
      bodyGroups.forEach((group) => {
        const mesh = group.userData.bodyMesh as THREE.Mesh;
        if (mesh?.userData.lod)
          mesh.geometry = mesh.userData.lod[currentQuality];
      });
      const aurora = bodyGroups.get('earth')?.userData.aurora as
        THREE.Mesh | undefined;
      if (aurora?.userData.lod)
        aurora.geometry = aurora.userData.lod[currentQuality];
      tieredTextures.forEach(resizeTexture);
      host.dataset.quality = currentQuality;
    };
    let auroraReturnView: {
      position: THREE.Vector3;
      target: THREE.Vector3;
      fov: number;
    } | null = null;
    const frameAurora = (enabled: boolean) => {
      const earth = bodyGroups.get('earth');
      const runtime = runtimeRef.current;
      if (!earth || runtime?.focusedId !== 'earth') {
        auroraReturnView = null;
        return;
      }
      scene.updateMatrixWorld(true);
      const center = earth.getWorldPosition(new THREE.Vector3());
      const mesh = earth.userData.bodyMesh as THREE.Mesh;
      const pole = new THREE.Vector3(0.16, 0.98, -0.12)
        .normalize()
        .applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
      const night = center
        .clone()
        .sub(bodyGroups.get('sun')!.getWorldPosition(new THREE.Vector3()))
        .normalize();
      night.addScaledVector(pole, -night.dot(pole)).normalize();
      const direction = night
        .clone()
        .multiplyScalar(0.788)
        .addScaledVector(pole, 0.616)
        .normalize();
      const targetDirection = night
        .multiplyScalar(0.375)
        .addScaledVector(pole, 0.927)
        .normalize();
      const radius =
        (earth.userData.entity as SpatialEntity).renderRadius *
        mesh.getWorldScale(new THREE.Vector3()).x;
      if (!enabled) {
        if (
          auroraReturnView &&
          !runtime.stellarTravel &&
          (!runtime.transition || runtime.transition.targetId === 'earth')
        ) {
          runtime.transition = null;
          controls.enabled = true;
          camera.position.copy(auroraReturnView.position);
          controls.target.copy(auroraReturnView.target);
          camera.fov = auroraReturnView.fov;
          camera.updateProjectionMatrix();
          controls.minDistance = Math.max(0.65, radius * 1.14);
          controls.update();
        }
        auroraReturnView = null;
        return;
      }
      controls.freeLook = false;
      controls.clearMotion();
      auroraReturnView = {
        position: camera.position.clone(),
        target: controls.target.clone(),
        fov: camera.fov,
      };
      controls.enabled = false;
      runtime.transition = {
        startAt: performance.now(),
        duration:
          pauseAnimationsRef.current ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 80
            : 1600,
        fromPosition: camera.position.clone(),
        toPosition: center.clone().addScaledVector(direction, radius * 1.35),
        fromTarget: controls.target.clone(),
        toTarget: center
          .clone()
          .addScaledVector(targetDirection, radius * 1.026),
        targetId: 'earth',
        targetDomain: 'solar',
        targetRadius: radius,
        fromFov: camera.fov,
        toFov: 43,
      };
    };
    runtimeRef.current = {
      canonicalOverviewResizeEligible: true,
      solarNavigationAspect: initialAspect,
      applyQuality,
      frameAurora,
      previewEvents: () => {
        eventPreviewUntil = performance.now() + 16000;
      },
      camera,
      controls,
      bodyGroups,
      stellarGroups,
      exoplanetGroups,
      systemObjectGroups,
      cosmicRoot,
      backgroundStars,
      renderOriginOffset: new THREE.Vector3(),
      solarGroup,
      orbitMaterials,
      transition: null,
      stellarTravel: null,
      focusedId: null,
      focusedExoplanetId: null,
      focusedSystemObjectId: null,
      releasedDestinationId: null,
      releasedInspection: null,
      inspectionBlend: 0,
      stellarBlend: 0,
      cosmicScale: 'SYSTEM',
    };

    const planetPickTargets: THREE.Object3D[] = [];
    const stellarPickTargets: THREE.Object3D[] = [];
    const exoplanetPickTargets: THREE.Object3D[] = [];
    const systemObjectPickTargets: THREE.Object3D[] = [];
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const disposables: Array<{ dispose: () => void }> = [
      starGeometry,
      starMaterial,
    ];
    const stellarGlowTexture = makeStellarGlowTexture();
    disposables.push(stellarGlowTexture);
    const stellarOverview = createStellarOverview(localStellarObjects);
    cosmicRoot.add(stellarOverview.points);
    const acceptStellarTap = (id: string) => {
      const runtime = runtimeRef.current;
      if (
        !runtime ||
        galaxy ||
        galaxyLoading ||
        runtime.transition ||
        runtime.stellarTravel?.targetId === id ||
        document.querySelector('dialog[open]')
      )
        return;
      onSelectStellarRef.current(id);
    };
    const overviewLabels = createStellarOverviewLabels(
      stellarLabelLayerRef.current!,
      stellarObjects,
      (id, event) => {
        // Keyboard/assistive activation uses a zero-detail click. A pointing
        // device must finish a primary tap on that same label, not an orbit.
        if (event.detail !== 0 && clickTarget !== event.currentTarget) return;
        clickTarget = null;
        const member = systemObjectGroups.get(id);
        if (
          arrivedStellarRef.current &&
          member?.userData.destinationAnchorId === arrivedStellarRef.current
        ) {
          if (
            !runtimeRef.current?.transition &&
            !runtimeRef.current?.stellarTravel &&
            !galaxy &&
            !galaxyLoading &&
            !document.querySelector('dialog[open]')
          )
            onSelectSystemObjectRef.current(id);
        } else {
          acceptStellarTap(id);
        }
      },
    );
    disposables.push(stellarOverview, overviewLabels);

    localStellarObjects.forEach((object, overviewIndex) => {
      const renderPosition = toStellarRenderPosition(object, epochRef.current);
      const group = new THREE.Group();
      group.name = `catalog-star-${object.id}`;
      group.position.set(renderPosition.x, renderPosition.y, renderPosition.z);
      group.userData.stellarObject = object;
      group.userData.overviewIndex = overviewIndex;
      group.userData.stellarAppearance = stellarAppearanceProfile(object);
      group.visible = false;
      cosmicRoot.add(group);
      stellarGroups.set(object.id, group);

      const glowMaterial = new THREE.SpriteMaterial({
        map: stellarGlowTexture,
        color: stellarAppearanceProfile(object).tint,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      glowMaterial.userData.baseOpacity = 0.5;
      const glow = new THREE.Sprite(glowMaterial);
      glow.scale.setScalar(30 * object.visual.glowScale);
      group.add(glow);
      group.userData.glowMaterial = glowMaterial;
      group.userData.glow = glow;

      const coreMaterial = new THREE.SpriteMaterial({
        map: stellarGlowTexture,
        color: stellarAppearanceProfile(object).tint,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      coreMaterial.userData.baseOpacity = 1;
      const core = new THREE.Sprite(coreMaterial);
      core.scale.setScalar(9 * object.visual.coreScale);
      group.add(core);
      group.userData.coreMaterial = coreMaterial;
      group.userData.core = core;

      const hitGeometry = new THREE.SphereGeometry(
        Math.max(12, 16 * object.visual.glowScale),
        12,
        8,
      );
      const hitMaterial = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      });
      const hitMesh = new THREE.Mesh(hitGeometry, hitMaterial);
      // Raycasting uses the mesh, not material visibility. Never submit an
      // entirely invisible picking sphere as a transparent GPU draw.
      hitMaterial.visible = false;
      hitMesh.userData.stellarId = object.id;
      group.add(hitMesh);
      stellarPickTargets.push(hitMesh);

      const selectionGeometry = new THREE.TorusGeometry(
        13 * object.visual.glowScale,
        0.24,
        8,
        72,
      );
      const selectionMaterial = new THREE.MeshBasicMaterial({
        color: stellarAppearanceProfile(object).tint,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        fog: false,
      });
      const selection = new THREE.Mesh(selectionGeometry, selectionMaterial);
      selection.visible = false;
      group.add(selection);
      group.userData.selection = selection;
      disposables.push(
        glowMaterial,
        coreMaterial,
        hitGeometry,
        hitMaterial,
        selectionGeometry,
        selectionMaterial,
      );
    });

    destinationSystems.forEach((destination) => {
      const anchorGroup = stellarGroups.get(destination.anchorObjectId);
      const anchor = getStellarObject(destination.anchorObjectId);
      if (!anchorGroup || !anchor) return;
      const systemGroup = new THREE.Group();
      systemGroup.name = `destination-system-${destination.id}`;
      systemGroup.visible = false;
      systemGroup.rotation.set(...destination.orientation);
      systemGroup.userData.destinationSystem = destination;
      const orbitGuides = new THREE.Group();
      systemGroup.add(orbitGuides);
      systemGroup.userData.orbitGuides = orbitGuides;
      anchorGroup.add(systemGroup);
      anchorGroup.userData.systemGroup = systemGroup;
      anchorGroup.userData.destinationSystem = destination;
      systemGroup.add(
        new THREE.PointLight(
          anchor.visual.color,
          destination.kind === 'PLANETARY_SYSTEM' ? 235 : 390,
          110,
          1.35,
        ),
      );
      const hostBody = destination.bodies.find(
        (body) => body.role === 'ANCHOR',
      );
      if (hostBody) {
        const hostGeometry = new THREE.SphereGeometry(
          hostBody.render.radius,
          64,
          40,
        );
        const hostMaterial = createStellarSurface(anchor);
        hostMaterial.userData.destinationRenderGroup = systemGroup;
        shaderMaterials.push(hostMaterial);
        const hostMesh = new THREE.Mesh(hostGeometry, hostMaterial);
        const hostGroup = new THREE.Group();
        hostMesh.userData.systemObjectId = anchor.id;
        systemObjectPickTargets.push(hostMesh);
        hostGroup.add(hostMesh);
        systemGroup.add(hostGroup);
        const selection = new THREE.Mesh(
          new THREE.TorusGeometry(hostBody.render.radius * 1.5, 0.04, 8, 64),
          new THREE.MeshBasicMaterial({
            color: anchor.visual.color,
            transparent: true,
            opacity: 0.5,
          }),
        );
        selection.visible = false;
        hostGroup.add(selection);
        hostGroup.userData = {
          destinationBody: hostBody,
          destinationAnchorId: anchor.id,
          stellarObject: anchor,
          bodyMesh: hostMesh,
          selection,
        };
        systemObjectGroups.set(anchor.id, hostGroup);
        disposables.push(selection.geometry, selection.material);
        disposables.push(hostGeometry, hostMaterial);
      }

      destination.orbits.forEach((orbit) => {
        const orbitPoints: THREE.Vector3[] = [];
        const incline = THREE.MathUtils.degToRad(orbit.render.inclinationDeg);
        for (let pointIndex = 0; pointIndex <= 160; pointIndex++) {
          const angle = (pointIndex / 160) * Math.PI * 2;
          if (destination.id === 'sirius-destination') {
            orbitPoints.push(
              new THREE.Vector3(
                ...siriusRenderPosition(2000 + (pointIndex / 160) * 50.1284),
              ),
            );
            continue;
          }
          orbitPoints.push(
            new THREE.Vector3(
              Math.cos(angle) * orbit.render.radius,
              Math.sin(angle) * Math.sin(incline) * orbit.render.radius,
              Math.sin(angle) * orbit.render.radius,
            ),
          );
        }
        const orbitGeometry = new THREE.BufferGeometry().setFromPoints(
          orbitPoints,
        );
        const orbitMaterial = new THREE.LineBasicMaterial({
          color:
            destination.kind === 'BINARY_STELLAR_SYSTEM' ? 0x9db9e4 : 0x8eb1c8,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });
        orbitGuides.add(new THREE.LineLoop(orbitGeometry, orbitMaterial));
        disposables.push(orbitGeometry, orbitMaterial);
      });

      destination.bodies
        .filter((body) => body.role !== 'ANCHOR')
        .forEach((body) => {
          const bodyGroup = new THREE.Group();
          bodyGroup.position.set(
            ...(body.objectId === 'sirius-b'
              ? siriusRenderPosition(epochRef.current)
              : body.render.position),
          );
          bodyGroup.userData.destinationBody = body;
          bodyGroup.userData.destinationAnchorId = destination.anchorObjectId;
          systemGroup.add(bodyGroup);

          if (body.kind === 'EXOPLANET') {
            const planet = getExoplanet(body.objectId);
            if (!planet) return;
            bodyGroup.userData.exoplanet = planet;
            exoplanetGroups.set(planet.id, bodyGroup);
            const planetGeometry = new THREE.SphereGeometry(
              body.render.radius,
              64,
              48,
            );
            const planetMaterial = createIllustrativeExoplanetMaterial(
              body.render.color,
              `#${stellarAppearanceProfile(anchor).tint.getHexString()}`,
              planet.id
                .split('')
                .reduce((v, c) => (v * 31 + c.charCodeAt(0)) >>> 0, 0),
              /giant|jupiter|neptune/i.test(planet.likelyClass),
            );
            planetMaterial.userData.hostId = anchor.id;
            planetMaterial.userData.destinationRenderGroup = systemGroup;
            shaderMaterials.push(planetMaterial);
            const planetMesh = new THREE.Mesh(planetGeometry, planetMaterial);
            planetMesh.userData.exoplanetId = planet.id;
            bodyGroup.add(planetMesh);
            bodyGroup.userData.planetMesh = planetMesh;
            planetMesh.userData.planetAimRadius = body.render.radius;
            exoplanetPickTargets.push(planetMesh);
            const selectionGeometry = new THREE.TorusGeometry(
              body.render.radius * 1.55,
              Math.max(0.035, body.render.radius * 0.035),
              8,
              64,
            );
            const selectionMaterial = new THREE.MeshBasicMaterial({
              color: body.render.accent,
              transparent: true,
              opacity: 0.7,
              depthWrite: false,
              fog: false,
            });
            const selection = new THREE.Mesh(
              selectionGeometry,
              selectionMaterial,
            );
            selection.visible = false;
            bodyGroup.add(selection);
            bodyGroup.userData.selection = selection;
            disposables.push(
              planetGeometry,
              planetMaterial,
              selectionGeometry,
              selectionMaterial,
            );
            return;
          }

          const object = getStellarObject(body.objectId);
          if (!object) return;
          bodyGroup.userData.stellarObject = object;
          systemObjectGroups.set(object.id, bodyGroup);
          const sphereGeometry = new THREE.SphereGeometry(
            body.render.radius,
            64,
            48,
          );
          const sphereMaterial = createStellarSurface(object);
          sphereMaterial.userData.destinationRenderGroup = systemGroup;
          shaderMaterials.push(sphereMaterial);
          const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
          bodyGroup.add(sphere);
          bodyGroup.userData.bodyMesh = sphere;
          const glowMaterial = new THREE.SpriteMaterial({
            map: stellarGlowTexture,
            color: stellarAppearanceProfile(object).tint,
            transparent: true,
            opacity: stellarAppearanceProfile(object).glowOpacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            fog: false,
          });
          const glow = new THREE.Sprite(glowMaterial);
          glow.scale.setScalar(
            body.render.radius * stellarAppearanceProfile(object).glowScale,
          );
          bodyGroup.add(glow);
          bodyGroup.userData.glow = glow;
          bodyGroup.userData.baseGlowScale =
            body.render.radius * stellarAppearanceProfile(object).glowScale;
          const hitGeometry = new THREE.SphereGeometry(
            Math.max(3.2, body.render.radius * 3),
            12,
            8,
          );
          const hitMaterial = new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            colorWrite: false,
          });
          const hitMesh = new THREE.Mesh(hitGeometry, hitMaterial);
          hitMesh.userData.systemObjectId = object.id;
          bodyGroup.add(hitMesh);
          systemObjectPickTargets.push(hitMesh);
          const selectionGeometry = new THREE.TorusGeometry(
            body.render.radius * 2.2,
            Math.max(0.05, body.render.radius * 0.08),
            8,
            64,
          );
          const selectionMaterial = new THREE.MeshBasicMaterial({
            color: body.render.accent,
            transparent: true,
            opacity: 0.76,
            depthWrite: false,
            fog: false,
          });
          const selection = new THREE.Mesh(
            selectionGeometry,
            selectionMaterial,
          );
          selection.visible = false;
          bodyGroup.add(selection);
          bodyGroup.userData.selection = selection;
          disposables.push(
            sphereGeometry,
            sphereMaterial,
            glowMaterial,
            hitGeometry,
            hitMaterial,
            selectionGeometry,
            selectionMaterial,
          );
        });
    });

    const loadEarthTexture = (url: string) =>
      new THREE.TextureLoader().load(url, (texture) => {
        texture.userData.originalImage = texture.image;
        resizeTexture(texture);
      });
    const earthTexture = loadEarthTexture('/earth-day-nasa-200407-5400.jpg');
    earthTexture.colorSpace = THREE.SRGBColorSpace;
    earthTexture.wrapS = THREE.RepeatWrapping;
    disposables.push(earthTexture);
    const earthNightTexture = loadEarthTexture(
      '/earth-night-nasa-2016-3600.jpg',
    );
    earthNightTexture.colorSpace = THREE.SRGBColorSpace;
    const earthCloudTexture = loadEarthTexture('/earth-clouds-nasa-2048.jpg');
    earthCloudTexture.colorSpace = THREE.SRGBColorSpace;
    [earthTexture, earthNightTexture, earthCloudTexture].forEach((texture) => {
      texture.wrapS = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(
        12,
        renderer.capabilities.getMaxAnisotropy(),
      );
    });
    disposables.push(earthNightTexture, earthCloudTexture);
    tieredTextures.push(earthTexture, earthNightTexture, earthCloudTexture);

    solarSystem.entities.forEach((entity, index) => {
      const world = worlds.find((item) => item.id === entity.id)!;
      if (entity.renderOrbit > 0) {
        const points: THREE.Vector3[] = [];
        const incline = THREE.MathUtils.degToRad(entity.inclination);
        for (let p = 0; p <= 192; p++) {
          const angle = (p / 192) * Math.PI * 2;
          points.push(
            new THREE.Vector3(
              Math.cos(angle) * entity.renderOrbit,
              Math.sin(angle) * Math.sin(incline) * entity.renderOrbit,
              Math.sin(angle) * entity.renderOrbit,
            ),
          );
        }
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const material = new THREE.LineBasicMaterial({
          color: 0x617087,
          transparent: true,
          opacity: 0.34,
        });
        solarGroup.add(new THREE.LineLoop(geometry, material));
        orbitMaterials.push(material);
        disposables.push(geometry, material);
      }

      const group = new THREE.Group();
      group.position.copy(entityPosition(entity));
      group.userData.entity = entity;
      solarGroup.add(group);
      bodyGroups.set(entity.id, group);

      const segments = GRAPHICS_PROFILES.ULTRA.sphereSegments;
      const axisFrame = new THREE.Group();
      const orientation = getBodyOrientation(entity.id)!;
      axisFrame.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...orientation.northPoleRender),
      );
      group.add(axisFrame);
      group.userData.axisFrame = axisFrame;
      group.userData.orientation = orientation;
      const geometry = new THREE.SphereGeometry(
        entity.renderRadius,
        segments,
        segments / 2,
      );
      const bodyTexture =
        entity.id === 'earth'
          ? earthTexture
          : entity.id === 'sun' || entity.id === 'venus'
            ? null
            : PLANET_MAPS[entity.id]
              ? loadEarthTexture(PLANET_MAPS[entity.id])
              : ['jupiter', 'saturn', 'uranus', 'neptune'].includes(entity.id)
                ? createGiantTexture(entity.id, world.color, world.accent)
                : makeProceduralTexture(entity, world);
      if (bodyTexture && bodyTexture !== earthTexture) {
        bodyTexture.colorSpace = THREE.SRGBColorSpace;
        bodyTexture.wrapS = THREE.RepeatWrapping;
        bodyTexture.anisotropy = Math.min(
          8,
          renderer.capabilities.getMaxAnisotropy(),
        );
        disposables.push(bodyTexture);
        if (PLANET_MAPS[entity.id]) tieredTextures.push(bodyTexture);
      }
      const material =
        entity.id === 'earth'
          ? createTerrestrialEarthMaterial(earthTexture, earthNightTexture)
          : entity.id === 'sun'
            ? createHomeSurface()
            : entity.id === 'venus'
              ? createTerrestrialVenusMaterial()
              : entity.id === 'jupiter'
                ? createDetailedJupiterMaterial(
                    bodyTexture!,
                    renderer.capabilities.getMaxAnisotropy(),
                  )
                : ['mercury', 'mars'].includes(entity.id)
                  ? createTerrestrialRockMaterial(bodyTexture!, entity.id)
                  : entity.id === 'saturn'
                    ? createDetailedSaturnMaterial(bodyTexture!)
                    : new THREE.MeshStandardMaterial({
                        color: '#ffffff',
                        roughness: index < 5 ? 0.88 : 0.7,
                        metalness: 0,
                        emissive: new THREE.Color(world.accent),
                        emissiveIntensity: 0.008,
                        map: bodyTexture,
                      });
      if (
        material instanceof THREE.MeshStandardMaterial &&
        ['uranus', 'neptune'].includes(entity.id)
      ) {
        const lightDistanceScale = solarLightingDistanceScale(
          entity.id,
          entity.renderOrbit,
        );
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <lights_pars_begin>',
            THREE.ShaderChunk.lights_pars_begin.replace(
              'getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay )',
              `getDistanceAttenuation( lightDistance * ${lightDistanceScale.toPrecision(12)}, pointLight.distance, pointLight.decay )`,
            ),
          );
        };
        material.customProgramCacheKey = () =>
          `solar-display-exposure-${entity.id}-${lightDistanceScale}`;
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.lod = {
        ULTRA: geometry,
        HIGH: new THREE.SphereGeometry(entity.renderRadius, 72, 36),
        BALANCED: new THREE.SphereGeometry(entity.renderRadius, 40, 20),
      };
      disposables.push(mesh.userData.lod.HIGH, mesh.userData.lod.BALANCED);
      mesh.userData.worldId = entity.id;
      mesh.userData.planetAimRadius = entity.renderRadius;
      planetPickTargets.push(mesh);
      axisFrame.add(mesh);
      group.userData.bodyMesh = mesh;
      if (material instanceof THREE.ShaderMaterial)
        shaderMaterials.push(material);
      disposables.push(geometry, material);

      const classification = bodyClass(world);
      group.userData.classification = classification;
      if (
        entity.id !== 'mercury' &&
        entity.id !== 'sun' &&
        entity.id !== 'earth'
      ) {
        const shellScale =
          entity.id === 'earth'
            ? 1.018
            : entity.id === 'mars'
              ? 1.008
              : entity.id === 'venus'
                ? 1.025
                : 1.012;
        const atmosphereGeometry = new THREE.SphereGeometry(
          entity.renderRadius * shellScale,
          96,
          48,
        );
        const atmosphereMaterial = createAtmosphereMaterial(entity.id);
        const atmosphere = new THREE.Mesh(
          atmosphereGeometry,
          atmosphereMaterial,
        );
        axisFrame.add(atmosphere);
        group.userData.atmosphere = atmosphere;
        shaderMaterials.push(atmosphereMaterial);
        disposables.push(atmosphereGeometry, atmosphereMaterial);
      }
      if (entity.id === 'earth') {
        const cloudGeometry = new THREE.SphereGeometry(
          entity.renderRadius * 1.002,
          96,
          48,
        );
        const cloudMaterial = createTerrestrialCloudMaterial(earthCloudTexture);
        const clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
        axisFrame.add(clouds);
        group.userData.clouds = clouds;
        const auroraGeometry = createAuroraCurtainGeometry(
          entity.renderRadius,
          320,
          12,
        );
        const auroraMaterial = createAuroraCurtainMaterial(entity.renderRadius);
        const aurora = new THREE.Mesh(auroraGeometry, auroraMaterial);
        aurora.userData.lod = {
          ULTRA: auroraGeometry,
          HIGH: createAuroraCurtainGeometry(entity.renderRadius, 224, 10),
          BALANCED: createAuroraCurtainGeometry(entity.renderRadius, 128, 8),
        };
        axisFrame.add(aurora);
        group.userData.aurora = aurora;
        shaderMaterials.push(cloudMaterial, auroraMaterial);
        disposables.push(
          cloudGeometry,
          cloudMaterial,
          auroraGeometry,
          auroraMaterial,
        );
        disposables.push(
          aurora.userData.lod.HIGH,
          aurora.userData.lod.BALANCED,
        );
      }
      if (classification === 'star') {
        const plasma = createHomeLoops(entity.renderRadius, true);
        axisFrame.add(plasma.group);
        group.userData.plasmaLoops = plasma.group;
        shaderMaterials.push(...plasma.materials);
        disposables.push(...plasma.materials, ...plasma.geometries);
        const coronaGeometry = new THREE.SphereGeometry(
          entity.renderRadius * 1.24,
          96,
          48,
        );
        const coronaMaterial = createHomeCorona(entity.renderRadius);
        const corona = new THREE.Mesh(coronaGeometry, coronaMaterial);
        axisFrame.add(corona);
        group.userData.corona = corona;
        shaderMaterials.push(coronaMaterial);
        disposables.push(coronaGeometry, coronaMaterial);
      }

      if (entity.id !== 'sun') {
        const interior = createPlanetInterior(
          world,
          entity.renderRadius,
          bodyTexture,
        );
        interior.group.visible = false;
        group.add(interior.group);
        group.userData.interiorGroup = interior.group;
        group.userData.planetInterior = interior;
        disposables.push(...interior.resources);
      } else {
        const interiorGroup = new THREE.Group();
        interiorGroup.visible = false;
        interiorGroup.rotation.set(-0.08, 0.16, 0);
        group.add(interiorGroup);
        group.userData.interiorGroup = interiorGroup;
        const layerCount = Math.max(1, world.layers.length);
        world.layers.forEach((layer, layerIndex) => {
          const layerStep = layerCount === 1 ? 0 : 0.72 / (layerCount - 1);
          const outerRadius =
            entity.renderRadius * (0.28 + layerIndex * layerStep);
          const innerRadius =
            layerIndex === 0
              ? 0
              : entity.renderRadius * (0.28 + (layerIndex - 1) * layerStep);
          const layerColor = new THREE.Color(layer.color);
          const fluidInterior =
            classification === 'gas' || classification === 'star';
          const shellGeometry = new THREE.SphereGeometry(
            outerRadius,
            classification === 'star' ? 24 : 48,
            classification === 'star' ? 16 : 30,
            0,
            fluidInterior ? Math.PI * 2 : Math.PI,
          );
          const baseOpacity =
            classification === 'star'
              ? 0.045 + layerIndex * 0.015
              : classification === 'gas'
                ? 0.12 + layerIndex * 0.035
                : classification === 'ice'
                  ? 0.52
                  : 0.82;
          const shellMaterial = new THREE.MeshStandardMaterial({
            color: layerColor,
            roughness: classification === 'rocky' ? 0.72 : 0.32,
            metalness:
              layer.name.toLowerCase().includes('metal') ||
              layer.name.toLowerCase().includes('core')
                ? 0.3
                : 0.02,
            emissive: layerColor,
            emissiveIntensity: classification === 'star' ? 0.52 : 0.12,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: baseOpacity,
            depthWrite: classification === 'rocky',
          });
          shellMaterial.wireframe = classification === 'star' && layerIndex > 0;
          shellMaterial.blending =
            classification === 'star'
              ? THREE.AdditiveBlending
              : THREE.NormalBlending;
          shellMaterial.userData.baseOpacity = baseOpacity;
          shellMaterial.userData.activeOpacity =
            classification === 'star'
              ? 0.18
              : classification === 'gas'
                ? 0.42
                : classification === 'ice'
                  ? 0.8
                  : 1;
          shellMaterial.userData.baseEmissive =
            classification === 'star' ? 0.52 : 0.12;
          shellMaterial.userData.activeEmissive =
            classification === 'star' ? 1.1 : 0.42;
          const shell = new THREE.Mesh(shellGeometry, shellMaterial);
          shell.userData.layerIndex = layerIndex;
          interiorGroup.add(shell);
          disposables.push(shellGeometry, shellMaterial);

          if (!fluidInterior) {
            const faceGeometry =
              innerRadius > 0.01
                ? new THREE.RingGeometry(innerRadius, outerRadius, 72)
                : new THREE.CircleGeometry(outerRadius, 72);
            const faceOpacity = classification === 'ice' ? 0.58 : 0.9;
            const faceMaterial = new THREE.MeshStandardMaterial({
              color: layerColor.clone().multiplyScalar(1.08),
              roughness: classification === 'ice' ? 0.35 : 0.78,
              metalness: layer.name.toLowerCase().includes('core')
                ? 0.28
                : 0.01,
              emissive: layerColor,
              emissiveIntensity: 0.12,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: faceOpacity,
              depthWrite: classification === 'rocky',
            });
            faceMaterial.userData.baseOpacity = faceOpacity;
            faceMaterial.userData.activeOpacity =
              classification === 'ice' ? 0.88 : 1;
            const face = new THREE.Mesh(faceGeometry, faceMaterial);
            face.position.z = -0.004 * layerIndex;
            face.userData.layerIndex = layerIndex;
            interiorGroup.add(face);
            disposables.push(faceGeometry, faceMaterial);
          }

          if (classification === 'star') {
            const layerLabel = makeInteriorLabel(layer.name, layer.color);
            layerLabel.position.set(
              outerRadius * 0.12,
              outerRadius * 0.9,
              -0.04,
            );
            layerLabel.userData.layerIndex = layerIndex;
            layerLabel.visible = false;
            interiorGroup.add(layerLabel);
            const labelMaterial = layerLabel.material as THREE.SpriteMaterial;
            if (labelMaterial.map) disposables.push(labelMaterial.map);
            disposables.push(labelMaterial);
          } else {
            // A geometry anchor only: planetary text stays in the side inspector.
            const anchor = new THREE.Object3D();
            const midRadius =
              layerIndex === 0 ? 0 : (outerRadius + innerRadius) / 2;
            anchor.position.set(
              midRadius * Math.SQRT1_2,
              midRadius * Math.SQRT1_2,
              -0.08,
            );
            anchor.userData.layerCalloutAnchor = true;
            anchor.userData.layerIndex = layerIndex;
            interiorGroup.add(anchor);
          }
        });
      }

      const selectionGeometry = new THREE.TorusGeometry(
        entity.renderRadius * 1.34,
        Math.max(0.045, entity.renderRadius * 0.014),
        10,
        80,
      );
      const selectionMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(world.accent),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const selection = new THREE.Mesh(selectionGeometry, selectionMaterial);
      selection.rotation.x = Math.PI * 0.5;
      selection.visible =
        SHOW_SELECTION_RINGS && entity.id === selectedRef.current;
      group.add(selection);
      group.userData.selection = selection;
      disposables.push(selectionGeometry, selectionMaterial);

      if (entity.id === 'saturn' || entity.id === 'uranus') {
        const ringGroup = new THREE.Group();
        const bands =
          entity.id === 'saturn'
            ? GIANT_SATURN_BANDS
            : [
                [1.48, 1.52, 0.22, 0x79b9c0],
                [1.71, 1.75, 0.18, 0x8bcbd0],
                [1.94, 1.98, 0.15, 0x6ca9b1],
              ];
        bands.forEach(([inner, outer, opacity, color]) => {
          const ringGeometry = new THREE.RingGeometry(
            entity.renderRadius * inner,
            entity.renderRadius * outer,
            160,
          );
          const ringMaterial = createDetailedGiantRingMaterial(
            entity.id,
            entity.renderRadius * inner,
            entity.renderRadius * outer,
            entity.renderRadius,
          );
          ringMaterial.opacity = opacity;
          ringMaterial.uniforms.uRingColor.value.setHex(color);
          shaderMaterials.push(ringMaterial);
          const ring = new THREE.Mesh(ringGeometry, ringMaterial);
          ring.userData.worldId = entity.id;
          planetPickTargets.push(ring);
          ringGroup.add(ring);
          disposables.push(ringGeometry, ringMaterial);
        });
        ringGroup.rotation.x = Math.PI * 0.5;
        axisFrame.add(ringGroup);
        group.userData.rings = ringGroup;
      }

      const label = makeLabel(world);
      label.userData.worldId = entity.id;
      planetPickTargets.push(label);
      label.position.set(0, entity.renderRadius + 2.8, 0);
      group.add(label);
      group.userData.label = label;
      const labelMaterial = label.material as THREE.SpriteMaterial;
      if (labelMaterial.map) disposables.push(labelMaterial.map);
      disposables.push(labelMaterial);
      const leaderGeometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const leaderMaterial = new THREE.LineBasicMaterial({
        color: 0x8293ac,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const leader = new THREE.Line(leaderGeometry, leaderMaterial);
      leader.frustumCulled = false;
      leader.visible = false;
      group.add(leader);
      group.userData.overviewLeader = leader;
      disposables.push(leaderGeometry, leaderMaterial);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const hitAt = (event: PointerEvent, traveling = false) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const stellarDomain = (runtimeRef.current?.stellarBlend ?? 0) > 0.18;
      const targets = traveling
        ? stellarPickTargets
        : stellarDomain
          ? [
              ...planetPickTargets,
              ...stellarPickTargets,
              ...(arrivedStellarRef.current
                ? [...exoplanetPickTargets, ...systemObjectPickTargets]
                : []),
            ]
          : planetPickTargets;
      const visibleTargets = targets.filter((object) => {
        // Once inside a destination, pick its real host disk rather than the
        // much wider star-map proxy that can cover another resolved member.
        if (
          !traveling &&
          arrivedStellarRef.current &&
          object.userData.stellarId === arrivedStellarRef.current
        )
          return false;
        let node: THREE.Object3D | null = object;
        while (node) {
          if (!node.visible) return false;
          node = node.parent;
        }
        return true;
      });
      const hits = raycaster.intersectObjects(visibleTargets, false);
      if (traveling) {
        // An invisible picking sphere is larger than its glowing point.
        // Mid-flight, require the pointer to be over the actual projected
        // stellar marker, not over empty canvas inside the generous sphere.
        const tolerance = event.pointerType === 'touch' ? 20 : 12;
        let best = tolerance;
        let choice: (typeof hits)[number] | undefined;
        const projected = new THREE.Vector3();
        for (const hit of hits) {
          hit.object.getWorldPosition(projected).project(camera);
          if (projected.z <= -1 || projected.z >= 1) continue;
          const offset = Math.hypot(
            (projected.x - pointer.x) * rect.width * 0.5,
            (projected.y - pointer.y) * rect.height * 0.5,
          );
          if (offset < best) {
            best = offset;
            choice = hit;
          }
        }
        return choice;
      }
      const direct = hits.find((hit) => validSceneHit(hit, camera));
      // Never inflate a nearby globe into the empty sky around its limb.
      // Real surfaces and drawn ring bands win first, in ray depth order.
      // Only a miss can use a tiny visible planet's screen-space tap target.
      return (
        preferResolvedStarHit(
          hits,
          camera,
          direct,
          arrivedStellarRef.current,
        ) ??
        pickSmallPlanet(
          visibleTargets,
          camera,
          pointer,
          rect.width,
          rect.height,
          event.pointerType === 'touch' ? 12 : 7,
        )
      );
    };
    const onPointerMove = (event: PointerEvent) => {
      if (galaxy || galaxyLoading) return;
      if (runtimeRef.current?.stellarTravel || runtimeRef.current?.transition) {
        hoveredStellarRef.current = null;
        setHovered(null);
        renderer.domElement.style.cursor = 'wait';
        return;
      }
      const hit = hitAt(event);
      const world = hit?.object.userData.worldId
        ? worlds.find((item) => item.id === hit.object.userData.worldId)
        : null;
      const stellar = hit?.object.userData.stellarId
        ? localStellarObjects.find(
            (item) => item.id === hit.object.userData.stellarId,
          )
        : null;
      const exoplanet = hit?.object.userData.exoplanetId
        ? getExoplanet(hit.object.userData.exoplanetId)
        : null;
      const systemObject = hit?.object.userData.systemObjectId
        ? getStellarObject(hit.object.userData.systemObjectId)
        : null;
      const next: HoveredObject | null = world
        ? { kind: 'world', world }
        : exoplanet
          ? { kind: 'exoplanet', object: exoplanet }
          : systemObject
            ? { kind: 'system-object', object: systemObject }
            : stellar
              ? { kind: 'stellar', object: stellar }
              : null;
      hoveredStellarRef.current = stellar?.id ?? null;
      renderer.domElement.style.cursor = next
        ? 'pointer'
        : controls.enabled
          ? 'grab'
          : 'wait';
      setHovered((current) => {
        const currentId =
          current?.kind === 'world' ? current.world.id : current?.object.id;
        const nextId = next?.kind === 'world' ? next.world.id : next?.object.id;
        return current?.kind === next?.kind && currentId === nextId
          ? current
          : next;
      });
    };
    let pointerStart: {
      x: number;
      y: number;
      id: number;
      target: EventTarget | null;
      flight: StellarTravelTransition | null;
      starAtPress: string | null;
    } | null = null;
    let clickTarget: EventTarget | null = null;
    let clickStellarId: string | null = null;
    const localTapAllowed = (target: EventTarget | null) => {
      const runtime = runtimeRef.current;
      if (
        !runtime ||
        galaxy ||
        galaxyLoading ||
        runtime.transition ||
        document.querySelector('dialog[open]')
      )
        return false;
      if (!runtime.stellarTravel) return controls.enabled;
      // A scripted flight still owns all camera controls. Only scene
      // canvas/marker taps may request another local star from that pose.
      return (
        target === renderer.domElement ||
        (target instanceof Element &&
          Boolean(
            target.closest('.stellar-label-layer button[data-stellar-id]'),
          ))
      );
    };
    const onPointerDown = (event: PointerEvent) => {
      clickTarget = null;
      clickStellarId = null;
      pointerStart = null;
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        !localTapAllowed(event.target)
      )
        return;
      const flight = runtimeRef.current?.stellarTravel ?? null;
      pointerStart = {
        x: event.clientX,
        y: event.clientY,
        id: event.pointerId,
        target: event.target,
        flight,
        starAtPress:
          flight && event.target === renderer.domElement
            ? (hitAt(event, true)?.object.userData.stellarId ?? null)
            : null,
      };
    };
    const trackPressMovement = (event: PointerEvent) => {
      if (
        pointerStart &&
        pointerStart.id === event.pointerId &&
        Math.hypot(
          event.clientX - pointerStart.x,
          event.clientY - pointerStart.y,
        ) > 6
      )
        pointerStart = null;
    };
    const cancelPress = () => {
      pointerStart = null;
      clickTarget = null;
      clickStellarId = null;
    };
    const completePress = (event: PointerEvent) => {
      trackPressMovement(event);
      const accepted =
        event.isPrimary &&
        event.button === 0 &&
        pointerStart?.id === event.pointerId &&
        pointerStart.target === event.target &&
        pointerStart.flight === (runtimeRef.current?.stellarTravel ?? null) &&
        localTapAllowed(event.target);
      clickTarget = accepted ? event.target : null;
      clickStellarId = accepted ? (pointerStart?.starAtPress ?? null) : null;
      pointerStart = null;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (clickTarget !== renderer.domElement || runtimeRef.current?.transition)
        return;
      clickTarget = null;
      if (runtimeRef.current?.stellarTravel) {
        const starAtPress = clickStellarId;
        clickStellarId = null;
        // Both endpoints of a tap must resolve to the same real marker.
        // A star drifting under a blank pointer is not a travel command.
        if (
          starAtPress &&
          hitAt(event, true)?.object.userData.stellarId === starAtPress
        )
          acceptStellarTap(starAtPress);
        return;
      }
      const hit = hitAt(event);
      if (hit?.object.userData.worldId)
        onSelectRef.current(hit.object.userData.worldId);
      if (hit?.object.userData.stellarId)
        onSelectStellarRef.current(hit.object.userData.stellarId);
      if (hit?.object.userData.exoplanetId)
        onSelectExoplanetRef.current(
          hit.object.userData.exoplanetId,
          'approach',
        );
      if (hit?.object.userData.systemObjectId)
        onSelectSystemObjectRef.current(hit.object.userData.systemObjectId);
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    host.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', trackPressMovement, true);
    window.addEventListener('pointerup', completePress, true);
    window.addEventListener('pointercancel', cancelPress, true);
    window.addEventListener('blur', cancelPress);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      const nextAspect = host.clientWidth / host.clientHeight;
      const runtime = runtimeRef.current;
      if (
        runtime &&
        nextAspect !== camera.aspect &&
        canResizeCanonicalOverview(
          {
            eligible: runtime.canonicalOverviewResizeEligible,
            localSystem: runtime.cosmicScale === 'SYSTEM',
            enabled: controls.enabled,
            following: followingRef.current,
            freeLook: controls.freeLook,
            galaxyOwned: Boolean(galaxy || galaxyLoading || galaxyLost),
            traveling: Boolean(runtime.transition || runtime.stellarTravel),
            focused: Boolean(
              runtime.focusedId ||
              runtime.focusedExoplanetId ||
              runtime.focusedSystemObjectId,
            ),
            arrived: Boolean(arrivedStellarRef.current),
            released: Boolean(
              runtime.releasedInspection || runtime.releasedDestinationId,
            ),
            interiorVisible: [...bodyGroups.values()].some((group) =>
              Boolean(group.userData.interiorGroup?.visible),
            ),
            auroraPreview: auroraPreviewRef.current,
            originOffset: runtime.renderOriginOffset,
          },
          camera.position,
          controls.target,
          camera.up,
          systemOverviewCamera(camera.aspect),
          camera.fov,
          solarOverviewFrame(camera.aspect).fov,
        )
      ) {
        camera.position.copy(systemOverviewCamera(nextAspect));
        camera.fov = solarOverviewFrame(nextAspect).fov;
        runtime.solarNavigationAspect = nextAspect;
      }
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
      applyQuality(qualityRef.current);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(host);
    onResize();

    const pressed = new Set<string>();
    const cameraKeys: string[] = [];
    const heldZoom = new LocalZoomHold();
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        galaxy ||
        document.querySelector('dialog[open]')
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, button, [contenteditable="true"], .education-panel, dialog',
        )
      )
        return;
      if (target === renderer.domElement && isLocalCameraKey(event.key)) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        event.preventDefault();
        invalidateOverviewResize();
        const runtime = runtimeRef.current;
        if (
          controls.enabled &&
          !galaxyLoading &&
          !runtime?.transition &&
          !runtime?.stellarTravel &&
          (!zoomKeyDirection(event.key) || heldZoom.press(event))
        )
          cameraKeys.push(event.key);
        return;
      }
      if (/^[wasdqe]$/i.test(event.key)) invalidateOverviewResize();
      pressed.add(event.key.toLowerCase());
    };
    const cancelInspectionReentry = (event: KeyboardEvent) => {
      const runtime = runtimeRef.current;
      const transition = runtime?.transition;
      if (event.key !== 'Escape' || galaxy || !transition?.inspectionReentry)
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      camera.position.copy(transition.fromPosition);
      controls.target.copy(transition.fromTarget);
      camera.fov = transition.fromFov;
      camera.updateProjectionMatrix();
      runtime!.transition = null;
      releaseInspectionControls(controls);
      controls.enabled = true;
      camera.lookAt(controls.target);
      pendingWheel = 0;
      pressed.clear();
    };
    window.addEventListener('keydown', cancelInspectionReentry, {
      capture: true,
    });
    const onKeyUp = (event: KeyboardEvent) => {
      heldZoom.release(event);
      pressed.delete(event.key.toLowerCase());
    };
    const onBlur = () => {
      heldZoom.clear();
      pressed.clear();
      cameraKeys.length = 0;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const canChangeCameraMode = () => {
      const rt = runtimeRef.current;
      return Boolean(
        rt &&
        !rt.transition &&
        !rt.stellarTravel &&
        !galaxy &&
        !galaxyLoading &&
        !galaxyLost &&
        controls.enabled &&
        !document.hidden &&
        !document.querySelector('dialog[open]'),
      );
    };
    let reportedCameraMode: CameraModeStatus | undefined;
    const publishCameraMode = () => {
      if (!runtimeRef.current) return;
      const mode: CameraMode = controls.freeLook ? 'free-roam' : 'orbit';
      const available = canChangeCameraMode();
      if (
        reportedCameraMode?.mode === mode &&
        reportedCameraMode.available === available
      )
        return;
      reportedCameraMode = { mode, available };
      setFreeNavigation(mode === 'free-roam');
      host.dataset.navigationMode =
        mode === 'free-roam' ? 'FREE_ROAM' : 'ORBIT';
      cameraModeCallbackRef.current?.(reportedCameraMode);
    };
    const resolveSharedCameraOrbitAnchor = (rt: SceneRuntime) => {
      const arrived = arrivedStellarRef.current;
      const focusedId = rt.focusedSystemObjectId ?? rt.focusedExoplanetId;
      if (
        !usesLocalStellarCamera(
          rt.cosmicScale,
          Boolean(arrived),
          Boolean(focusedId),
        )
      ) {
        const released =
          rt.releasedInspection?.domain === 'solar'
            ? rt.releasedInspection.id
            : null;
        return resolveSolarOrbitAnchor(
          camera.position,
          bodyGroups,
          rt.focusedId,
          released,
          auroraPreviewRef.current,
        );
      }
      const visibleInScene = (group: THREE.Object3D) => {
        let object: THREE.Object3D | null = group;
        while (object?.visible) object = object.parent;
        return object === null;
      };
      const stellarCandidate = (
        id: string | null,
      ): LocalOrbitCandidate | undefined => {
        const group = id ? stellarGroups.get(id) : undefined;
        return group && id
          ? {
              id,
              center: group.getWorldPosition(new THREE.Vector3()),
              visible: visibleInScene(group),
            }
          : undefined;
      };
      const remembered = rt.releasedInspection;
      const releasedMember =
        !focusedId &&
        rt.manualCameraMode === 'free-roam' &&
        arrived &&
        remembered?.anchorId === arrived &&
        remembered.domain !== 'solar'
          ? remembered
          : null;
      const requestedGroup = focusedId
        ? (systemObjectGroups.get(focusedId) ?? exoplanetGroups.get(focusedId))
        : releasedMember
          ? (releasedMember.domain === 'exoplanet'
              ? exoplanetGroups
              : systemObjectGroups
            ).get(releasedMember.id)
          : undefined;
      // Natural drift can release inspection before leaving a system. Keep
      // the true child as an Orbit candidate while its own live host still owns
      // the scene; never treat a remembered body from another system as focus.
      const rememberedGroup =
        releasedMember &&
        requestedGroup?.userData.destinationAnchorId === arrived
          ? requestedGroup
          : undefined;
      const group = focusedId ? requestedGroup : rememberedGroup;
      const orbitMemberId =
        focusedId ??
        (rememberedGroup && releasedMember ? releasedMember.id : null);
      const released = stellarCandidate(rt.releasedDestinationId);
      if (released) {
        const system = getDestinationSystemByAnchor(released.id);
        released.maxDistance = system
          ? destinationSystemNavigation(
              system,
              camera.position.distanceTo(released.center),
            ).exitDistance
          : 0;
      }
      const catalog = function* () {
        for (const id of stellarGroups.keys()) {
          const candidate = stellarCandidate(id);
          if (candidate) yield candidate;
        }
      };
      camera.updateMatrixWorld();
      const candidate =
        group && orbitMemberId
          ? {
              id: orbitMemberId,
              center: focusedId
                ? destinationApproachTarget(group)
                : group.getWorldPosition(new THREE.Vector3()),
              visible: visibleInScene(group),
            }
          : undefined;
      const arrivedCandidate = stellarCandidate(arrived);
      const center = resolveLocalStellarOrbitAnchor(camera, controls.target, {
        focused: candidate,
        arrived: arrivedCandidate,
        released,
        catalog: catalog(),
      });
      if (!center) return null;
      const radius = group?.userData.destinationBody?.render.radius;
      let minDistance =
        arrivedCandidate?.visible && center.equals(arrivedCandidate.center)
          ? 34
          : 5;
      if (candidate && center.equals(candidate.center)) {
        const isPlanet =
          Boolean(rt.focusedExoplanetId) ||
          (!focusedId && releasedMember?.domain === 'exoplanet');
        minDistance = Math.max(
          isPlanet ? 0.6 : 0.45,
          typeof radius === 'number' && Number.isFinite(radius)
            ? radius * (isPlanet ? 1.18 : 1.28)
            : 0,
        );
      }
      return { center, minDistance };
    };
    cameraModeHandlerRef.current = ({ mode }) => {
      const rt = runtimeRef.current;
      if (!rt || !canChangeCameraMode()) return;
      if (controls.freeLook === (mode === 'free-roam')) return;
      const anchor =
        mode === 'orbit' ? resolveSharedCameraOrbitAnchor(rt) : null;
      if (mode === 'orbit' && !anchor) return;
      controls.cancelPointerGesture();
      pressed.clear();
      heldZoom.clear();
      cameraKeys.length = 0;
      pendingWheel = 0;
      wheelCtrl = false;
      pointerStart = null;
      clickTarget = null;
      clickStellarId = null;
      if (!applySharedCameraMode(camera, controls, mode, anchor)) return;
      rt.manualCameraMode = mode;
      invalidateOverviewResize();
      publishCameraMode();
    };
    const calloutPoint = new THREE.Vector3();
    let frame = 0;
    let lastScale: CosmicScale = 'SYSTEM';
    let lastFrameAt = performance.now();
    let visualSeconds = 0,
      sampleFrames = 0,
      sampleCpu = 0,
      sampleWorst = 0;
    let sampleStartedAt = lastFrameAt;
    const motionPreference = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    );
    let overviewLabelCpu = 0;
    let overviewLayoutCpu = 0;
    const pacingWindow = new FramePacingWindow();
    let telemetryDomain: 'LOCAL' | 'GALACTIC' | null = null;
    const resetFrameTelemetry = (now: number) => {
      pacingWindow.reset();
      host.dataset.framePacingSummary = JSON.stringify(pacingWindow.snapshot());
      host.dataset.frameTelemetryAt = 'unavailable';
      host.dataset.frameMeanCpuMs = 'unavailable';
      host.dataset.frameWorstIntervalMs = 'unavailable';
      host.dataset.overviewLabelCpuMs = 'unavailable';
      host.dataset.overviewLayoutCpuMs = 'unavailable';
      host.dataset.sampleFrames = '0';
      sampleFrames = sampleCpu = sampleWorst = 0;
      overviewLabelCpu = overviewLayoutCpu = 0;
      sampleStartedAt = now;
      host.dataset.frameSampleWindowMs = 'unavailable';
      host.dataset.frameFps = 'unavailable';
    };
    const resetTelemetryVisibility = () => {
      const now = performance.now();
      resetFrameTelemetry(now);
      lastFrameAt = now;
    };
    document.addEventListener('visibilitychange', resetTelemetryVisibility);
    const startTelemetryDomain = (
      domain: 'LOCAL' | 'GALACTIC',
      now: number,
    ) => {
      if (telemetryDomain === domain) return;
      telemetryDomain = domain;
      rendererDomain = domain;
      applyRendererPixelRatio();
      gpuTiming.reset();
      host.dataset.gpuTiming = 'unavailable';
      host.dataset.gpuTimingDomain = domain;
      host.dataset.gpuSampleSequence = String(gpuTiming.sampleSequence);
      host.dataset.frameTelemetryDomain = domain;
      resetFrameTelemetry(now);
    };
    const measureGpuRender = (draw: () => void) => {
      gpuTiming.poll();
      const sampled = gpuFrame++ % 30 === 0 && gpuTiming.begin();
      try {
        draw();
      } finally {
        if (sampled) gpuTiming.end();
      }
      host.dataset.gpuTiming =
        gpuTiming.milliseconds === null
          ? 'unavailable'
          : gpuTiming.milliseconds.toFixed(3);
      host.dataset.gpuSampleSequence = String(gpuTiming.sampleSequence);
    };
    const finishFrameTelemetry = (
      now: number,
      frameStartedAt: number,
      frameInterval: number,
      motionPaused: boolean,
    ) => {
      const pacingAnimated =
        telemetryDomain === 'GALACTIC'
          ? host.dataset.galaxyAnimationActive === 'true'
          : !motionPaused && !motionPreference.matches;
      const pacingKey = [
        telemetryDomain,
        telemetryDomain === 'GALACTIC' ? host.dataset.galaxyView : lastScale,
        host.dataset.galaxyTarget,
        host.dataset.galaxyQuality,
        host.dataset.pixelRatio,
        host.dataset.galaxyNavigationMode,
        pacingAnimated ? 'ANIMATED' : 'PAUSED',
      ].join('|');
      pacingWindow.add(
        now,
        frameInterval,
        pacingKey,
        !document.hidden,
        telemetryDomain === 'GALACTIC'
          ? {
              rawMs: Number(host.dataset.galaxyAnimationRawDeltaMs),
              deltaMs: Number(host.dataset.galaxyAnimationClockDeltaMs),
              active: pacingAnimated,
            }
          : undefined,
      );
      // A frame exactly at a reset boundary has no elapsed sample interval.
      if (!document.hidden && now > sampleStartedAt) {
        sampleFrames++;
        sampleCpu += performance.now() - frameStartedAt;
        sampleWorst = Math.max(sampleWorst, frameInterval);
      }
      const sampleWindowMs = now - sampleStartedAt;
      if (!document.hidden && sampleWindowMs >= 1000) {
        host.dataset.framePacingSummary = JSON.stringify(
          pacingWindow.snapshot(),
        );
        host.dataset.frameSampleWindowMs = sampleWindowMs.toFixed(3);
        host.dataset.frameFps = (
          (sampleFrames * 1000) /
          sampleWindowMs
        ).toFixed(2);
        host.dataset.frameTelemetryAt = now.toFixed(3);
        host.dataset.frameMeanCpuMs = (
          sampleCpu / Math.max(1, sampleFrames)
        ).toFixed(2);
        host.dataset.frameWorstIntervalMs = sampleWorst.toFixed(2);
        host.dataset.overviewLabelCpuMs = (
          overviewLabelCpu / Math.max(1, sampleFrames)
        ).toFixed(3);
        host.dataset.overviewLayoutCpuMs = (
          overviewLayoutCpu / Math.max(1, sampleFrames)
        ).toFixed(3);
        host.dataset.overviewMarkers = String(localStellarObjects.length);
        host.dataset.overviewLabels =
          stellarLabelLayerRef.current?.dataset.visibleCount ?? '0';
        host.dataset.pixelRatio = renderer.getPixelRatio().toFixed(2);
        overviewLabelCpu = 0;
        overviewLayoutCpu = 0;
        host.dataset.sampleFrames = String(sampleFrames);
        host.dataset.motion = motionPaused ? 'PAUSED' : 'ANIMATED';
        host.dataset.visualSeconds = visualSeconds.toFixed(3);
        sampleFrames = 0;
        sampleCpu = 0;
        sampleWorst = 0;
        sampleStartedAt = now;
      }
    };
    const updateProjectedStellarLabels = (
      now: number,
      surveyOpacity: number,
      scale: CosmicScale | 'BRIDGE',
    ) => {
      const runtime = runtimeRef.current;
      const labelStartedAt = performance.now();
      camera.updateMatrixWorld();
      const bridge = scale === 'BRIDGE';
      const surveyInteractive =
        scale === 'LOCAL_STELLAR' ||
        scale === 'STELLAR_SYSTEM' ||
        Boolean(runtime?.stellarTravel);
      const currentAnchor = bridge ? null : arrivedStellarRef.current;
      const travelTarget = bridge ? null : runtime?.stellarTravel?.targetId;
      const labelOccluders: StellarLabelOccluder[] = [];
      if (currentAnchor) {
        for (const [id, group] of [...systemObjectGroups, ...exoplanetGroups]) {
          if (group.userData.destinationAnchorId !== currentAnchor) continue;
          const mesh = (group.userData.bodyMesh ??
            group.userData.planetMesh) as THREE.Mesh | undefined;
          if (!mesh) continue;
          let visible = true;
          for (
            let node: THREE.Object3D | null = mesh;
            node;
            node = node.parent
          ) {
            if (!node.visible) {
              visible = false;
              break;
            }
          }
          if (!visible) continue;
          const worldScale = mesh.getWorldScale(new THREE.Vector3());
          labelOccluders.push({
            id,
            center: mesh.getWorldPosition(new THREE.Vector3()),
            radius:
              group.userData.destinationBody.render.radius *
              Math.max(
                Math.abs(worldScale.x),
                Math.abs(worldScale.y),
                Math.abs(worldScale.z),
              ),
          });
        }
      }
      // Companions deliberately have no separate survey marker. At a resolved
      // destination they have their own physical mesh, projected name and pick.
      const resolvedCompanions = currentAnchor
        ? (getDestinationSystemByAnchor(currentAnchor)?.bodies ?? [])
            .filter((body) => body.role === 'COMPANION')
            .flatMap((body) => getStellarObject(body.objectId) ?? [])
        : [];
      const labels: StellarLabelCandidate[] =
        surveyOpacity > 0.002 || currentAnchor || travelTarget
          ? [...localStellarObjects, ...resolvedCompanions].flatMap(
              (object) => {
                const member = systemObjectGroups.get(object.id);
                const inSystem = Boolean(
                  currentAnchor &&
                  member?.userData.destinationAnchorId === currentAnchor,
                );
                const group = inSystem ? member : stellarGroups.get(object.id);
                const opacity = inSystem
                  ? 1
                  : object.id === travelTarget
                    ? Math.max(0.65, surveyOpacity)
                    : surveyOpacity;
                if (
                  !group ||
                  opacity <= 0.002 ||
                  (!bridge && !group.visible) ||
                  (inSystem &&
                    (!group.parent?.visible ||
                      !group.parent.parent?.visible)) ||
                  (!inSystem && runtime?.focusedSystemObjectId === object.id)
                )
                  return [];
                const worldPosition = new THREE.Vector3();
                group.getWorldPosition(worldPosition);
                if (
                  stellarLabelOccluded(
                    camera.position,
                    worldPosition,
                    object.id,
                    labelOccluders,
                  )
                )
                  return [];
                const projected = worldPosition.clone().project(camera);
                const forced =
                  inSystem ||
                  object.id === selectedStellarRef.current ||
                  object.id === runtime?.stellarTravel?.targetId ||
                  object.id === hoveredStellarRef.current;
                return [
                  {
                    id: object.id,
                    name: object.name.replace(/\s*\(unresolved.*\)$/i, ''),
                    x: (projected.x * 0.5 + 0.5) * host.clientWidth,
                    y: (-projected.y * 0.5 + 0.5) * host.clientHeight,
                    depth: projected.z,
                    priority: forced
                      ? 1000
                      : object.id === 'sirius-a' ||
                          object.id === 'alpha-centauri-a' ||
                          object.id === 'proxima-centauri'
                        ? 40
                        : 20,
                    forced,
                    resolvedMember: inSystem,
                    opacity,
                    interactive:
                      !bridge &&
                      !galaxyLoading &&
                      (inSystem || surveyInteractive),
                  },
                ];
              },
            )
          : [];
      const labelResult = overviewLabels.update(
        labels,
        now,
        host.clientWidth,
        host.clientHeight,
        scale === 'LOCAL_STELLAR',
        bridge || galaxyLoading,
      );
      overviewLabelCpu += performance.now() - labelStartedAt;
      overviewLayoutCpu += labelResult.layoutMs;
    };
    // Canonical previous-frame pose includes native wheel/pinch updates that
    // happen between RAFs. A post-input snapshot misses a through-body step.
    let solarGuardPreviousPosition: THREE.Vector3 | null = null;
    const render = (now: number) => {
      const frameStartedAt = performance.now();
      const frameInterval = Math.max(0, now - lastFrameAt);
      const delta = Math.min(0.05, frameInterval / 1000);
      lastFrameAt = now;
      publishCameraMode();
      if (galaxy || galaxyLost) {
        invalidateOverviewResize();
        solarGuardPreviousPosition = null;
        startTelemetryDomain('GALACTIC', now);
        heldZoom.clear();
        pendingWheel = 0;
        pressed.clear();
        cameraKeys.length = 0;
        if (galaxy && !document.hidden && !galaxyLost) {
          galaxy.update(
            now,
            pauseAnimationsRef.current,
            host.clientWidth,
            host.clientHeight,
          );
          // Returning during update can dispose this domain; resume the original frame next RAF.
          if (galaxy) {
            renderer.info.autoReset = false;
            renderer.info.reset();
            const weight = galaxy.bridge();
            const surveyAlpha = tickSurveyHandoff(
              galaxy.bridgeZoomDirection(),
              frameInterval,
            );
            if (weight < 1) {
              mapLocalCamera();
              const origin =
                runtimeRef.current?.renderOriginOffset ?? new THREE.Vector3();
              const distance = camera.position.clone().add(origin).length();
              const envelope = solarNavigationEnvelope(
                runtimeRef.current?.solarNavigationAspect ?? camera.aspect,
              );
              const localBlend = smoothstep(
                envelope.stellarStart,
                envelope.stellarEnd,
                distance,
              );
              const alpha =
                stellarSurveyLabelOpacity(localBlend, weight) * surveyAlpha;
              if (alpha > 0.002)
                updateProjectedStellarLabels(now, alpha, 'BRIDGE');
              else overviewLabels.hide();
            } else overviewLabels.hide();
            const currentGalaxy = galaxy;
            measureGpuRender(() =>
              bridge?.render(
                renderer,
                renderLocalOverlap,
                () => currentGalaxy.render(renderer),
                weight,
              ),
            );
            renderer.info.autoReset = true;
            host.dataset.drawCalls = String(renderer.info.render.calls);
            host.dataset.geometries = String(renderer.info.memory.geometries);
            host.dataset.textures = String(renderer.info.memory.textures);
            host.dataset.scale = 'GALACTIC';
            host.dataset.galaxyFrameCpuMs = (
              performance.now() - frameStartedAt
            ).toFixed(2);
            for (const [key, value] of Object.entries(galaxy.diagnostics()))
              host.dataset['galaxy' + key[0].toUpperCase() + key.slice(1)] =
                String(value);
          }
        }
        // A natural return can dispose Galaxy in update without painting Solar
        // until the next RAF. Keep the inert bridge labels with the retained
        // canvas frame instead of blanking them between the two renders.
        if (document.hidden || galaxyLost) overviewLabels.hide();
        if (galaxy && !document.hidden && !galaxyLost)
          finishFrameTelemetry(
            now,
            frameStartedAt,
            frameInterval,
            pauseAnimationsRef.current,
          );
        frame = requestAnimationFrame(render);
        return;
      }
      startTelemetryDomain('LOCAL', now);
      const motionPaused =
        pauseAnimationsRef.current || motionPreference.matches;
      if (!motionPaused && !document.hidden) visualSeconds += delta;
      const elapsed = visualSeconds;
      const runtime = runtimeRef.current;
      const solarMotionStart = solarGuardPreviousPosition
        ? solarGuardPreviousPosition
            .clone()
            .sub(runtime?.renderOriginOffset ?? new THREE.Vector3())
        : camera.position.clone();
      if (runtime?.transition || runtime?.stellarTravel) {
        invalidateOverviewResize();
        runtime.manualCameraMode = undefined;
      }
      const solarTransitionRunning = Boolean(runtime?.transition);
      const stellarTravelRunning = Boolean(runtime?.stellarTravel);
      const solarEnvelope = solarNavigationEnvelope(
        runtime?.solarNavigationAspect ?? camera.aspect,
      );
      let manualTranslation = false;
      if (
        runtime?.transition &&
        clearedHoverTravelStart !== runtime.transition.startAt
      ) {
        clearedHoverTravelStart = runtime.transition.startAt;
        hoveredStellarRef.current = null;
        setHovered(null);
        renderer.domElement.style.cursor = 'wait';
      }
      if (
        (!controls.enabled &&
          !runtime?.transition &&
          !runtime?.stellarTravel) ||
        document.hidden
      )
        pendingWheel = 0;
      const explicitlyOrbiting =
        runtime?.manualCameraMode === 'orbit' && !controls.freeLook;
      const lockedSolarInspection =
        !controls.freeLook &&
        Boolean(
          (runtime?.focusedId && followingRef.current) ||
          runtime?.focusedExoplanetId ||
          runtime?.focusedSystemObjectId ||
          explicitlyOrbiting,
        );
      controls.enablePan = !lockedSolarInspection;
      controls.zoomToCursor =
        !controls.freeLook &&
        !lockedSolarInspection &&
        !arrivedStellarRef.current &&
        camera.position.distanceTo(controls.target) < 260;
      // Discrete keyboard input runs in the collision-checked frame, never in
      // the global world-selection shortcut handler or the wheel queue.
      if (
        !galaxy &&
        !galaxyLoading &&
        document.activeElement === renderer.domElement &&
        controls.enabled &&
        !runtime?.transition &&
        !runtime?.stellarTravel &&
        !document.hidden &&
        !document.querySelector('dialog[open]')
      ) {
        for (const key of cameraKeys) applyLocalCameraKey(controls, key);
        if (heldZoom.active) applyLocalZoom(controls, heldZoom.sample(now));
      } else heldZoom.clear();
      cameraKeys.length = 0;
      if (pendingWheel && !runtime?.transition && !runtime?.stellarTravel) {
        const step = smoothWheelStep(
          pendingWheel,
          frameInterval / 1000,
          motionPaused,
        );
        pendingWheel = step.pending;
        if (step.applied) {
          forwardingWheel = true;
          // Reuse OrbitControls' public wheel path: retain cursor anchoring and distance limits.
          renderer.domElement.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: orbitWheelDelta(step.applied, controls.zoomSpeed),
              clientX: wheelX,
              clientY: wheelY,
              ctrlKey: false,
              cancelable: true,
            }),
          );
          forwardingWheel = false;
          wheelSteps++;
          wheelAppliedPeak = Math.max(wheelAppliedPeak, Math.abs(step.applied));
        }
      }
      const activeFocus = runtime?.transition
        ? runtime.transition.targetDomain === 'solar'
          ? runtime.transition.targetId
          : null
        : (runtime?.focusedId ?? null);
      if (runtime) {
        runtime.backgroundStars.position.copy(camera.position);
        const focusEntity = activeFocus
          ? solarSystem.entities.find((entity) => entity.id === activeFocus)
          : null;
        const focusDistance = focusEntity
          ? camera.position.distanceTo(
              bodyGroups
                .get(focusEntity.id)!
                .getWorldPosition(new THREE.Vector3()),
            )
          : Infinity;
        const desiredBlend = focusEntity
          ? solarInspectionNavigation(focusEntity.renderRadius, focusDistance)
              .blend
          : 0;
        runtime.inspectionBlend = THREE.MathUtils.damp(
          runtime.inspectionBlend,
          desiredBlend,
          3.8,
          delta,
        );
        const radialDistanceFromSol = camera.position
          .clone()
          .add(runtime.renderOriginOffset)
          .length();
        const destinationDomain = Boolean(
          arrivedStellarRef.current ||
          runtime.focusedExoplanetId ||
          runtime.focusedSystemObjectId ||
          runtime.transition?.targetDomain === 'exoplanet' ||
          runtime.transition?.targetDomain === 'system-object',
        );
        const desiredStellarBlend =
          runtime.stellarTravel || destinationDomain
            ? 1
            : activeFocus
              ? 0
              : smoothstep(
                  solarEnvelope.stellarStart,
                  solarEnvelope.stellarEnd,
                  radialDistanceFromSol,
                );
        runtime.stellarBlend = THREE.MathUtils.damp(
          runtime.stellarBlend,
          desiredStellarBlend,
          4.2,
          delta,
        );
        const solarDomainScale = THREE.MathUtils.lerp(
          1,
          0.055,
          smoothstep(0.08, 1, runtime.stellarBlend),
        );
        runtime.solarGroup.scale.setScalar(solarDomainScale);
        runtime.orbitMaterials.forEach((orbitMaterial) => {
          orbitMaterial.opacity =
            0.34 *
            (1 - runtime.inspectionBlend * 0.94) *
            (1 - runtime.stellarBlend);
        });
      }
      bodyGroups.forEach((group, id) => {
        const mesh = group.userData.bodyMesh as THREE.Mesh;
        const entity = group.userData.entity as SpatialEntity;
        const groupWorldPosition = new THREE.Vector3();
        group.getWorldPosition(groupWorldPosition);
        const distanceToCamera = camera.position.distanceTo(groupWorldPosition);
        const orientation = getBodyOrientation(id)!;
        if (mesh.visible)
          mesh.rotation.y = elapsed * orientation.visualRadiansPerSecond;
        const clouds = group.userData.clouds as THREE.Mesh | undefined;
        if (clouds?.visible)
          clouds.rotation.y =
            elapsed * (orientation.visualRadiansPerSecond + 0.0025);
        const aurora = group.userData.aurora as THREE.Mesh | undefined;
        if (aurora) aurora.rotation.y = mesh.rotation.y;
        const interior = group.userData.interiorGroup as
          THREE.Group | undefined;
        if (interior?.visible) {
          const cutaway = group.userData.planetInterior as
            PlanetInterior | undefined;
          cutaway?.update(delta, elapsed, prefersReducedMotion);
          const nextScale = THREE.MathUtils.damp(
            interior.scale.x,
            1,
            5.5,
            delta,
          );
          interior.scale.setScalar(nextScale);
        }
        const selection = group.userData.selection as THREE.Mesh;
        selection.rotation.z = elapsed * 0.14;
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id !== 'earth' &&
          id === selectedRef.current &&
          distanceToCamera > entity.renderRadius * 5.5 &&
          (runtime?.stellarBlend ?? 0) < 0.64;
        const label = group.userData.label as THREE.Sprite;
        (group.userData.overviewLeader as THREE.Line).visible = false;
        label.visible =
          !activeFocus &&
          distanceToCamera > entity.renderRadius * 6.5 &&
          (runtime?.stellarBlend ?? 0) < 0.58;
        // Inspection is part of the same Solar System, not an isolated stage.
        // Keep real scene depth/occlusion and the existing schematic scale; never
        // pin a replacement Sun or planet to the camera as background decoration.
        if (runtime)
          group.visible = id === 'sun' || runtime.stellarBlend < 0.96;
      });
      let carriedStellarMarker = false;
      stellarGroups.forEach((group, id) => {
        const object = group.userData.stellarObject as StellarObjectRecord;
        const glowMaterial = group.userData
          .glowMaterial as THREE.SpriteMaterial;
        const coreMaterial = group.userData
          .coreMaterial as THREE.SpriteMaterial;
        const glow = group.userData.glow as THREE.Sprite;
        const core = group.userData.core as THREE.Sprite;
        const blend = runtime?.stellarBlend ?? 0;
        const isArrivedHost = id === arrivedStellarRef.current;
        const isRecentHost = id === runtime?.releasedDestinationId;
        const destination = getDestinationSystemByAnchor(id);
        const hostDistance = camera.position.distanceTo(
          group.getWorldPosition(new THREE.Vector3()),
        );
        const ownedAnchor =
          isArrivedHost ||
          isRecentHost ||
          runtime?.stellarTravel?.targetId === id;
        const systemGroup = group.userData.systemGroup as
          THREE.Group | undefined;
        const navigation =
          destination && (ownedAnchor || group.userData.presentedStellarHost)
            ? destinationSystemNavigation(destination, hostDistance)
            : null;
        // Let a departing visible star fade by distance, not the instant its
        // selection is cleared. Make no additional systems visible by proximity.
        const systemReveal = navigation?.reveal ?? 0;
        group.userData.presentedStellarHost = systemReveal > 0.001;
        const markerBlend = stellarAnchorMarkerBlend(
          blend,
          ownedAnchor,
          hostDistance,
          navigation?.fadeStart ?? 0,
        );
        carriedStellarMarker ||= markerBlend > blend && markerBlend > 0.01;
        group.visible = markerBlend > 0.01;
        if (systemGroup) {
          systemGroup.scale.setScalar(
            stellarSystemVisualScale(
              systemReveal,
              systemGroup.scale.x,
              delta,
              runtime?.stellarTravel?.targetId === id,
            ),
          );
        }
        const markerReveal = stellarPhotosphereBlend(
          systemReveal,
          systemReveal > 0
            ? (destination?.bodies.find((body) => body.role === 'ANCHOR')
                ?.render.radius ?? 0)
            : 0,
          systemGroup?.scale.x ?? 0,
          hostDistance,
          camera.projectionMatrix.elements[5],
          host.clientHeight,
        );
        stellarOverview.set(
          group.userData.overviewIndex,
          group.position,
          markerBlend * (1 - markerReveal),
        );
        // The approved close-range sprites are retained unchanged at full reveal.
        glow.visible = systemReveal > 0.001;
        core.visible = systemReveal > 0.001;
        glowMaterial.opacity = THREE.MathUtils.damp(
          glowMaterial.opacity,
          THREE.MathUtils.lerp(
            glowMaterial.userData.baseOpacity as number,
            group.userData.stellarAppearance.glowOpacity * 0.38,
            systemReveal,
          ) *
            markerBlend *
            systemReveal,
          6,
          delta,
        );
        coreMaterial.opacity =
          (coreMaterial.userData.baseOpacity as number) *
          markerBlend *
          systemReveal;
        const glowScale =
          THREE.MathUtils.lerp(23, 7, systemReveal) * object.visual.glowScale;
        const coreScale =
          THREE.MathUtils.lerp(7, 0.3, systemReveal) * object.visual.coreScale;
        glow.scale.setScalar(
          THREE.MathUtils.damp(glow.scale.x, glowScale, 4.5, delta),
        );
        core.scale.setScalar(
          THREE.MathUtils.damp(core.scale.x, coreScale, 4.5, delta),
        );
        const selection = group.userData.selection as THREE.Mesh;
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedStellarRef.current &&
          blend > 0.15;
        if (selection.visible) {
          const groupWorldPosition = new THREE.Vector3();
          group.getWorldPosition(groupWorldPosition);
          selection.scale.setScalar(
            THREE.MathUtils.clamp(
              camera.position.distanceTo(groupWorldPosition) / 650,
              0.22,
              1.15,
            ),
          );
          selection.lookAt(camera.position);
          selection.rotation.z = elapsed * 0.12;
          (selection.material as THREE.MeshBasicMaterial).opacity =
            0.36 + Math.sin(elapsed * 2.2) * 0.12;
        }
        if (systemGroup) {
          systemGroup.visible = systemReveal > 0.001;
          const orbitGuides = systemGroup.userData.orbitGuides as
            THREE.Group | undefined;
          if (orbitGuides)
            orbitGuides.visible = destinationOrbitGuidesVisible(
              id === arrivedStellarRef.current,
              Boolean(
                runtime?.focusedExoplanetId || runtime?.focusedSystemObjectId,
              ),
              runtime?.transition,
            );
        }
      });
      stellarOverview.update(
        host.clientHeight,
        renderer.getPixelRatio(),
        carriedStellarMarker || (runtime?.stellarBlend ?? 0) > 0.01,
        bodyGroups.get('sun')!.userData.entity.renderRadius *
          solarGroup.scale.x,
      );
      exoplanetGroups.forEach((group, id) => {
        // Hidden destination surfaces use absolute visual time when revealed.
        if (!group.parent?.visible || !group.parent.parent?.visible) return;
        const planet = group.userData.exoplanet as ExoplanetRecord;
        const mesh = group.userData.planetMesh as THREE.Mesh;
        const selection = group.userData.selection as THREE.Mesh;
        mesh.rotation.y = elapsed * 0.12 + planet.phase;
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedExoplanetRef.current &&
          planet.hostStarId === arrivedStellarRef.current &&
          runtime?.focusedExoplanetId !== id;
        if (selection.visible) {
          selection.lookAt(camera.position);
          selection.rotation.z = elapsed * 0.18;
          (selection.material as THREE.MeshBasicMaterial).opacity =
            0.42 + Math.sin(elapsed * 2.6) * 0.14;
        }
      });
      systemObjectGroups.forEach((group, id) => {
        const mesh = group.userData.bodyMesh as THREE.Mesh | undefined;
        const glow = group.userData.glow as THREE.Sprite | undefined;
        const selection = group.userData.selection as THREE.Mesh;
        const activeSystem =
          group.userData.destinationAnchorId === arrivedStellarRef.current;
        if (activeSystem && mesh && !group.userData.activityAttempted) {
          group.userData.activityAttempted = true;
          const object = group.userData.stellarObject as StellarObjectRecord;
          const effect = createStellarActivity(
            object,
            group.userData.destinationBody.render.radius,
          );
          if (effect) {
            mesh.add(effect.group);
            stellarActivities.set(id, effect);
          }
        } else if (!activeSystem && group.userData.activityAttempted) {
          disposeStellarActivity(id);
          group.userData.activityAttempted = false;
        }
        if (!group.parent?.visible || !group.parent.parent?.visible) return;
        if (mesh) mesh.rotation.y = elapsed * 0.035;
        const effect = stellarActivities.get(id);
        if (effect)
          effect.materials.forEach((material) =>
            updateCelestialMaterial(
              material,
              elapsed,
              controls.target,
              0,
              profile.atmosphereDetail,
            ),
          );
        const worldPosition = new THREE.Vector3();
        group.getWorldPosition(worldPosition);
        if (glow) {
          const baseGlowScale = group.userData.baseGlowScale as number;
          const glowScale =
            baseGlowScale *
            THREE.MathUtils.clamp(
              camera.position.distanceTo(worldPosition) / 105,
              0.075,
              1,
            );
          glow.scale.setScalar(
            THREE.MathUtils.damp(glow.scale.x, glowScale, 6, delta),
          );
        }
        selection.visible =
          SHOW_SELECTION_RINGS &&
          id === selectedSystemObjectRef.current &&
          group.userData.destinationAnchorId === arrivedStellarRef.current &&
          runtime?.focusedSystemObjectId !== id;
        if (selection.visible) {
          selection.lookAt(camera.position);
          selection.rotation.z = elapsed * 0.16;
          (selection.material as THREE.MeshBasicMaterial).opacity =
            0.46 + Math.sin(elapsed * 2.5) * 0.14;
        }
      });
      // A newer UI action owns the camera immediately, even in the narrow
      // interval before React delivers that action's scene effect.
      if (runtime?.transition?.ownsFlight?.() === false) {
        runtime.transition = null;
        controls.enabled = true;
      }
      if (runtime?.stellarTravel?.ownsFlight?.() === false) {
        runtime.stellarTravel = null;
        controls.enabled = true;
      }
      if (runtime?.stellarTravel) {
        const travel = runtime.stellarTravel;
        if (clearedHoverTravelStart !== travel.startAt) {
          clearedHoverTravelStart = travel.startAt;
          hoveredStellarRef.current = null;
          setHovered(null);
        }
        const raw = Math.min(1, (now - travel.startAt) / travel.duration);
        const eased = easeInOutCubic(raw);
        const arcHeight =
          Math.sin(raw * Math.PI) *
          Math.min(
            46,
            travel.fromPosition.distanceTo(travel.toPosition) * 0.055,
          );
        camera.position
          .lerpVectors(travel.fromPosition, travel.toPosition, eased)
          .addScaledVector(travel.arcDirection, arcHeight);
        controls.target.lerpVectors(travel.fromTarget, travel.toTarget, eased);
        camera.fov = THREE.MathUtils.lerp(travel.fromFov, 36, eased);
        camera.updateProjectionMatrix();
        if (now - travel.lastProgressAt > 90 || raw >= 1) {
          travel.lastProgressAt = now;
          const renderDistanceRemaining = Math.max(
            0,
            camera.position.distanceTo(travel.toTarget) -
              travel.arrivalStandOff,
          );
          const remainingRatio = THREE.MathUtils.clamp(
            renderDistanceRemaining / travel.modelStartDistance,
            0,
            1,
          );
          onStellarTravelProgressRef.current(
            travel.targetId,
            1 - remainingRatio,
            travel.catalogDistanceLightYears * remainingRatio,
          );
        }
        if (raw >= 1) {
          runtime.stellarTravel = null;
          runtime.cosmicScale = 'LOCAL_STELLAR';
          controls.enabled = true;
          controls.minDistance = 34;
          controls.maxDistance = 18000;
          controls.target.copy(travel.toTarget);
          if (shouldRebaseRenderOrigin(controls.target)) {
            const shift = controls.target.clone();
            runtime.cosmicRoot.position.sub(shift);
            camera.position.sub(shift);
            controls.target.sub(shift);
            runtime.renderOriginOffset.add(shift);
          }
          if (
            onStellarArriveRef.current(travel.targetId, true, travel.ticket) !==
            false
          )
            arrivedStellarRef.current = travel.targetId;
        }
      } else if (runtime?.transition) {
        const transition = runtime.transition;
        const raw = Math.min(
          1,
          (now - transition.startAt) / transition.duration,
        );
        const eased = easeInOutCubic(raw);
        if (transition.solarPath)
          sampleSolarCameraPath(transition.solarPath, eased, camera.position);
        else
          camera.position.lerpVectors(
            transition.fromPosition,
            transition.toPosition,
            eased,
          );
        controls.target.lerpVectors(
          transition.fromTarget,
          transition.toTarget,
          eased,
        );
        camera.fov = THREE.MathUtils.lerp(
          transition.fromFov,
          transition.toFov,
          eased,
        );
        camera.updateProjectionMatrix();
        if (raw >= 1) {
          runtime.transition = null;
          controls.enabled = true;
          runtime.canonicalOverviewResizeEligible =
            transition.targetDomain === 'solar' && transition.targetId === null;
          if (
            runtime.canonicalOverviewResizeEligible &&
            transition.solarOverviewAspect !== undefined
          )
            runtime.solarNavigationAspect = transition.solarOverviewAspect;
          if (transition.inspectionReentry) {
            runtime.releasedInspection = null;
            if (transition.targetDomain === 'exoplanet')
              onSelectExoplanetRef.current(transition.targetId!);
            else if (transition.targetDomain === 'system-object')
              onSelectSystemObjectRef.current(transition.targetId!, 'reentry');
          }
          renderer.domElement.style.cursor = 'grab';
          if (transition.targetDomain === 'neighborhood') {
            runtime.focusedId = null;
            runtime.focusedExoplanetId = null;
            runtime.focusedSystemObjectId = null;
            runtime.releasedDestinationId = arrivedStellarRef.current;
            arrivedStellarRef.current = null;
            controls.minDistance = 5;
            controls.maxDistance = 18000;
            controls.freeLook = true;
            neighborhoodReturnRef.current?.();
          } else if (transition.targetDomain === 'exoplanet') {
            runtime.focusedId = null;
            runtime.focusedExoplanetId = transition.targetId;
            runtime.focusedSystemObjectId = null;
            controls.minDistance = transition.targetRadius
              ? Math.max(0.6, transition.targetRadius * 1.18)
              : 0.6;
            controls.maxDistance = 18000;
            if (transition.targetId)
              onExoplanetArriveRef.current(transition.targetId);
          } else if (transition.targetDomain === 'system-object') {
            runtime.focusedId = null;
            runtime.focusedExoplanetId = null;
            runtime.focusedSystemObjectId = transition.targetId;
            controls.minDistance = transition.targetRadius
              ? Math.max(0.45, transition.targetRadius * 1.28)
              : 0.45;
            controls.maxDistance = 18000;
            if (transition.targetId)
              onSystemObjectArriveRef.current(transition.targetId);
          } else {
            runtime.focusedExoplanetId = null;
            runtime.focusedSystemObjectId = null;
            runtime.focusedId = transition.targetId;
            const targetEntity = transition.targetId
              ? solarSystem.entities.find(
                  (entity) => entity.id === transition.targetId,
                )
              : null;
            controls.minDistance = targetEntity
              ? Math.max(
                  0.3,
                  targetEntity.renderRadius *
                    (auroraPreviewRef.current && targetEntity.id === 'earth'
                      ? 0.12
                      : 1.14),
                )
              : 5;
            // A finite inspection cap used to trap every approached world.
            // The distance-based handoff below releases focus, not the camera.
            controls.maxDistance = 18000;
            onArriveRef.current(transition.targetId);
          }
          if (transition.inspectionReentry)
            controls.minDistance = Math.min(
              controls.minDistance,
              controls.getDistance(),
            );
        }
      }
      // A dialog may open after a movement key was pressed in the scene.
      if (document.querySelector('dialog[open]')) pressed.clear();
      if (
        runtime &&
        !runtime.transition &&
        !runtime.stellarTravel &&
        (controls.freeLook ||
          (!followingRef.current && runtime.focusedId) ||
          (!runtime.focusedId &&
            !runtime.focusedExoplanetId &&
            !runtime.focusedSystemObjectId &&
            !arrivedStellarRef.current) ||
          runtime.cosmicScale === 'LOCAL_STELLAR' ||
          runtime.cosmicScale === 'STELLAR_SYSTEM') &&
        pressed.size
      ) {
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        const right = new THREE.Vector3()
          .crossVectors(forward, camera.up)
          .normalize();
        const up = camera.up.clone().normalize();
        const movement = new THREE.Vector3();
        if (pressed.has('w')) movement.add(forward);
        if (pressed.has('s')) movement.sub(forward);
        if (pressed.has('d')) movement.add(right);
        if (pressed.has('a')) movement.sub(right);
        if (pressed.has('e')) movement.add(up);
        if (pressed.has('q')) movement.sub(up);
        if (movement.lengthSq()) {
          const localStellarSpeed = THREE.MathUtils.clamp(
            camera.position.length() * 0.5,
            85,
            360,
          );
          const speedPerSecond =
            runtime.cosmicScale === 'LOCAL_STELLAR' ||
            runtime.cosmicScale === 'STELLAR_SYSTEM'
              ? localStellarSpeed
              : Math.max(
                  0.8,
                  camera.position.distanceTo(controls.target) * 0.62,
                );
          const speed =
            speedPerSecond * delta * (pressed.has('shift') ? 2.4 : 1);
          movement.normalize().multiplyScalar(speed);
          const lockedStellarOrbit =
            !controls.freeLook &&
            Boolean(
              explicitlyOrbiting ||
              stellarTravelRunning ||
              arrivedStellarRef.current ||
              runtime.focusedSystemObjectId ||
              runtime.focusedExoplanetId,
            );
          if (lockedStellarOrbit) {
            // Tracking owns the real object pivot. Move only the camera, and
            // stop an inward step at the minimum instead of crossing the star.
            const inward = movement.dot(forward);
            const available = Math.max(
              0,
              controls.getDistance() - controls.minDistance,
            );
            if (inward > available)
              movement.addScaledVector(forward, available - inward);
          } else controls.target.add(movement);
          manualTranslation = movement.lengthSq() > 0;
          camera.position.add(movement);
        }
      }
      if (
        runtime &&
        !runtime.transition &&
        !runtime.stellarTravel &&
        shouldRebaseRenderOrigin(controls.target)
      ) {
        const shift = controls.target.clone();
        runtime.cosmicRoot.position.sub(shift);
        camera.position.sub(shift);
        controls.target.sub(shift);
        runtime.renderOriginOffset.add(shift);
        solarMotionStart.sub(shift);
      }
      const solarFocus = runtime?.focusedId;
      const solarFocusGroup = solarFocus ? bodyGroups.get(solarFocus) : null;
      const lockSolarOrbit = Boolean(
        solarFocusGroup &&
        !controls.freeLook &&
        (followingRef.current || explicitlyOrbiting) &&
        !runtime?.transition &&
        !runtime?.stellarTravel,
      );
      // Wheel and pinch share the body-centred inspection frame. After release,
      // dolly translates the sightline and two-finger/right-button pan is enabled;
      // neither route reuses a cursor/body anchor while in free drift.
      const lockDestinationOrbit =
        !controls.freeLook &&
        Boolean(runtime?.focusedExoplanetId || runtime?.focusedSystemObjectId);
      controls.enablePan =
        !lockSolarOrbit && !lockDestinationOrbit && !explicitlyOrbiting;
      controls.zoomToCursor =
        !controls.freeLook &&
        !lockSolarOrbit &&
        !lockDestinationOrbit &&
        !explicitlyOrbiting &&
        !arrivedStellarRef.current &&
        camera.position.distanceTo(controls.target) < 260;
      controls.update();
      const zoomDirection = controls.consumeZoomDirection();
      if (runtime && runtime.stellarBlend < 0.98 && !runtime.stellarTravel) {
        const obstacles = solarCameraObstacles(runtime, false);
        const safePosition = solarTransitionRunning
          ? solarOutsideBodies(camera.position, obstacles)
          : constrainSolarCameraStep(
              solarMotionStart,
              camera.position,
              obstacles,
              lockSolarOrbit ? (runtime.focusedId ?? undefined) : undefined,
            );
        const correction = safePosition.clone().sub(camera.position);
        if (correction.lengthSq() > 1e-14) {
          camera.position.copy(safePosition);
          // Free drift retains view direction; locked inspection retains its body pivot.
          if (!lockSolarOrbit && !runtime.transition)
            controls.target.add(correction);
          controls.clearMotion();
          camera.lookAt(controls.target);
          camera.updateMatrixWorld();
        }
      }
      if (runtime && !activeFocus && runtime.stellarBlend < 0.58) {
        camera.updateMatrixWorld();
        const width = host.clientWidth,
          height = host.clientHeight;
        const labelPixels = Math.min(160, width * 0.38);
        const projected = new Map<
          string,
          { ndc: THREE.Vector3; pixelWorld: number }
        >();
        const candidates = [...bodyGroups].flatMap(([id, group]) => {
          const label = group.userData.label as THREE.Sprite;
          if (!label.visible) return [];
          const center = group.getWorldPosition(new THREE.Vector3());
          const ndc = center.clone().project(camera);
          if (ndc.z < -1 || ndc.z > 1) {
            label.visible = false;
            return [];
          }
          const depth = -center.clone().applyMatrix4(camera.matrixWorldInverse)
            .z;
          const pixelWorld =
            (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
            height;
          projected.set(id, { ndc, pixelWorld });
          const radius =
            ((group.userData.entity as SpatialEntity).renderRadius *
              group.getWorldScale(new THREE.Vector3()).x) /
            pixelWorld;
          return [
            {
              id,
              x: ((ndc.x + 1) * width) / 2,
              y: ((1 - ndc.y) * height) / 2,
              width: labelPixels * label.userData.labelTextFraction + 12,
              radius,
            },
          ];
        });
        bodyGroups.forEach((group) => {
          (group.userData.label as THREE.Sprite).visible = false;
        });
        for (const entry of solarOverviewLabels(candidates, width, height)) {
          const group = bodyGroups.get(entry.id)!;
          const label = group.userData.label as THREE.Sprite;
          const { ndc, pixelWorld } = projected.get(entry.id)!;
          const labelWorld = new THREE.Vector3(
            (entry.labelX / width) * 2 - 1,
            1 - (entry.labelY / height) * 2,
            ndc.z,
          ).unproject(camera);
          label.position.copy(group.worldToLocal(labelWorld));
          const size =
            (labelPixels * pixelWorld) /
            group.getWorldScale(new THREE.Vector3()).x;
          label.scale.set(size, size / 4, 1);
          label.visible = true;
          const leader = group.userData.overviewLeader as THREE.Line;
          leader.visible =
            Math.hypot(entry.labelX - entry.x, entry.labelY - entry.y) >
            entry.radius + 30;
          if (leader.visible) {
            const positions = leader.geometry.getAttribute(
              'position',
            ) as THREE.BufferAttribute;
            const lineEndY = entry.labelY + (entry.labelY < entry.y ? 12 : -12);
            const lineEnd = group.worldToLocal(
              new THREE.Vector3(
                (entry.labelX / width) * 2 - 1,
                1 - (lineEndY / height) * 2,
                ndc.z,
              ).unproject(camera),
            );
            positions.setXYZ(1, lineEnd.x, lineEnd.y, lineEnd.z);
            positions.needsUpdate = true;
          }
        }
      }
      if (
        solarFocusGroup &&
        runtime &&
        !runtime.transition &&
        !runtime.stellarTravel
      ) {
        const entity = solarFocusGroup.userData.entity as SpatialEntity;
        const bodyCenter = solarFocusGroup.getWorldPosition(
          new THREE.Vector3(),
        );
        const distanceFromBody = camera.position.distanceTo(bodyCenter);
        if (
          inspectionReleaseRequested(
            distanceFromBody,
            solarInspectionNavigation(entity.renderRadius, distanceFromBody)
              .exitDistance,
            zoomDirection > 0 ||
              (manualTranslation &&
                distanceFromBody > solarMotionStart.distanceTo(bodyCenter))
              ? 1
              : 0,
            solarTransitionRunning,
          )
        ) {
          runtime.releasedInspection = {
            id: runtime.focusedId!,
            domain: 'solar',
          };
          runtime.focusedId = null;
          releaseInspectionControls(controls);
          // Keep position, orientation and pivot unchanged at the boundary.
          // Clearing only inspection state avoids a Home flight or camera snap.
          onArriveRef.current(null);
        }
      }
      if (
        auroraPreviewRef.current &&
        runtime?.focusedId === 'earth' &&
        !runtime.transition
      ) {
        const earth = bodyGroups.get('earth')!;
        const center = earth.getWorldPosition(new THREE.Vector3());
        const radius =
          (earth.userData.entity as SpatialEntity).renderRadius *
          earth.getWorldScale(new THREE.Vector3()).x;
        const offset = camera.position.clone().sub(center);
        if (offset.length() < radius * 1.035)
          camera.position
            .copy(center)
            .add(offset.normalize().multiplyScalar(radius * 1.035));
      }
      if (runtime && !runtime.transition && !runtime.stellarTravel) {
        const focusId =
          runtime.focusedSystemObjectId ?? runtime.focusedExoplanetId;
        const focusGroup = focusId
          ? (systemObjectGroups.get(focusId) ?? exoplanetGroups.get(focusId))
          : null;
        if (focusGroup) {
          const body = focusGroup.userData
            .destinationBody as DestinationBodyRecord;
          const bodyCenter = focusGroup.getWorldPosition(new THREE.Vector3());
          const distance = camera.position.distanceTo(bodyCenter);
          if (
            inspectionReleaseRequested(
              distance,
              destinationInspectionNavigation(body.render.radius, distance)
                .exitDistance,
              zoomDirection > 0 ||
                (manualTranslation &&
                  distance > solarMotionStart.distanceTo(bodyCenter))
                ? 1
                : 0,
              solarTransitionRunning,
            )
          ) {
            runtime.releasedInspection = {
              id: focusId!,
              domain: runtime.focusedExoplanetId
                ? 'exoplanet'
                : 'system-object',
              anchorId: focusGroup.userData.destinationAnchorId,
            };
            runtime.focusedExoplanetId = null;
            runtime.focusedSystemObjectId = null;
            releaseInspectionControls(controls);
            destinationFocusReleaseRef.current?.();
          }
        }
        const anchorId =
          arrivedStellarRef.current ?? runtime.releasedDestinationId;
        const anchor = anchorId ? stellarGroups.get(anchorId) : null;
        const destination = anchorId
          ? getDestinationSystemByAnchor(anchorId)
          : null;
        if (anchor && destination) {
          const distance = camera.position.distanceTo(
            anchor.getWorldPosition(new THREE.Vector3()),
          );
          const nav = destinationSystemNavigation(destination, distance);
          if (arrivedStellarRef.current && nav.released) {
            runtime.releasedDestinationId = anchorId;
            arrivedStellarRef.current = null;
            controls.freeLook = true;
            runtime.focusedExoplanetId = null;
            runtime.focusedSystemObjectId = null;
            controls.maxDistance = 18000;
            neighborhoodReturnRef.current?.();
          } else if (
            !arrivedStellarRef.current &&
            runtime.releasedDestinationId &&
            distance < nav.fadeStart * 0.95 &&
            !runtime.focusedId
          ) {
            arrivedStellarRef.current = runtime.releasedDestinationId;
            runtime.releasedDestinationId = null;
            onStellarArriveRef.current(anchorId!);
          }
        }
      }
      if (
        runtime?.releasedInspection &&
        runtime.manualCameraMode !== 'free-roam' &&
        controls.freeLook &&
        !runtime.transition &&
        !runtime.stellarTravel
      ) {
        const candidate = runtime.releasedInspection;
        const group =
          candidate.domain === 'solar'
            ? bodyGroups.get(candidate.id)
            : candidate.domain === 'exoplanet'
              ? exoplanetGroups.get(candidate.id)
              : systemObjectGroups.get(candidate.id);
        const domainReady =
          candidate.domain === 'solar' ||
          candidate.anchorId === arrivedStellarRef.current ||
          candidate.anchorId === runtime.releasedDestinationId;
        if (group && domainReady) {
          const entity =
            candidate.domain === 'solar'
              ? (group.userData.entity as SpatialEntity)
              : null;
          const body = group.userData.destinationBody as
            DestinationBodyRecord | undefined;
          const radius = entity?.renderRadius ?? body!.render.radius;
          const center = entity
            ? canonicalSolarFocusTarget(
                group,
                runtime.solarGroup,
                runtime.cosmicRoot,
                new THREE.Vector3(),
              )
            : destinationApproachTarget(group);
          const arrival = entity
            ? solarInspectionArrival(
                entity.id,
                radius,
                camera.aspect,
                camera.fov,
              )
            : localInspectionArrival(
                radius,
                body!.kind,
                camera.aspect,
                host.clientHeight,
              );
          const exitDistance = entity
            ? solarInspectionNavigation(radius, 0).exitDistance
            : destinationInspectionNavigation(radius, 0).exitDistance;
          const reentryPoint = inspectionReentryPoint(
            camera.position,
            solarMotionStart,
            camera.getWorldDirection(new THREE.Vector3()),
            center,
            radius,
            arrival.extent,
            inspectionReentryDistance(exitDistance, arrival.distance),
            zoomDirection < 0 ||
              (manualTranslation && pressed.has('w') && !pressed.has('s')),
          );
          if (reentryPoint) {
            if (entity) {
              runtime.stellarBlend = 0;
              runtime.solarGroup.scale.setScalar(1);
              reentryPoint.copy(
                solarOutsideBodies(
                  reentryPoint,
                  solarCameraObstacles(runtime, false),
                ),
              );
            } else if (arrivedStellarRef.current !== candidate.anchorId) {
              arrivedStellarRef.current = candidate.anchorId!;
              runtime.releasedDestinationId = null;
              onStellarArriveRef.current(candidate.anchorId!);
            }
            const correction = reentryPoint.clone().sub(camera.position);
            if (correction.lengthSq() > 1e-12) pendingWheel = 0;
            camera.position.copy(reentryPoint);
            controls.target.add(correction);
            // A resolved same-host approach owns full-scale body coordinates,
            // not a temporarily shrinking overview LOD pivot.
            if (!entity) group.parent?.scale.setScalar(1);
            pointerStart = null;
            controls.cancelPointerGesture();
            controls.freeLook = false;
            controls.enabled = false;
            runtime.transition = {
              startAt: now,
              duration:
                pauseAnimationsRef.current || prefersReducedMotion ? 1 : 200,
              fromPosition: camera.position.clone(),
              toPosition: camera.position.clone(),
              fromTarget: controls.target.clone(),
              toTarget: center,
              targetId: candidate.id,
              targetDomain: candidate.domain,
              targetRadius: radius,
              fromFov: camera.fov,
              toFov: camera.fov,
              inspectionReentry: true,
            };
          }
        }
      }
      solarGuardPreviousPosition = camera.position
        .clone()
        .add(runtime?.renderOriginOffset ?? new THREE.Vector3());
      const distance = camera.position.distanceTo(controls.target);
      const scale: CosmicScale = runtime?.stellarTravel
        ? 'LOCAL_STELLAR'
        : runtime?.focusedExoplanetId ||
            runtime?.transition?.targetDomain === 'exoplanet'
          ? 'PLANETARY'
          : arrivedStellarRef.current
            ? 'STELLAR_SYSTEM'
            : !activeFocus &&
                camera.position
                  .clone()
                  .add(runtime?.renderOriginOffset ?? new THREE.Vector3())
                  .length() > solarEnvelope.stellarClassification
              ? 'LOCAL_STELLAR'
              : (activeFocus
                    ? distance
                    : camera.position
                        .clone()
                        .add(runtime?.renderOriginOffset ?? new THREE.Vector3())
                        .length()) < 30
                ? 'PLANETARY'
                : 'SYSTEM';
      if (runtime) runtime.cosmicScale = scale;
      // Released navigation translates its sightline; locked inspection keeps
      // its body pivot, and large-scale neighborhood transitions stay separate.
      const galacticBoundaryDistance = localBridgeRadius();
      // A natural trip can save a Local pose already past the outer threshold.
      // Restoring it must not immediately bounce back into the galaxy, but the
      // next deliberate outward wheel, pinch or zoom key must arm a new trip.
      if (
        galacticBoundaryDistance < 6000 ||
        (resumeSavedOuterZoom &&
          zoomDirection > 0 &&
          !runtime?.transition &&
          !runtime?.stellarTravel)
      ) {
        autoGalaxyArmed = true;
        resumeSavedOuterZoom = false;
      }
      if (galacticBoundaryDistance < 2000 && preparation && !galaxyLoading)
        discardPreparation();
      if (
        galacticBoundaryDistance > 2500 &&
        autoGalaxyArmed &&
        !preparation &&
        !galaxyLoading &&
        galaxyAutoRef.current
      )
        void prepareGalaxy().catch(() => {});
      if (
        autoGalaxyArmed &&
        !galaxyLoading &&
        galaxyAutoRef.current &&
        galacticBoundaryDistance > 12000 &&
        !runtime?.transition &&
        !runtime?.stellarTravel &&
        !document.querySelector('dialog[open]')
      ) {
        galaxyHandlerRef.current?.({
          sequence: 0,
          action: 'visit',
          id: 'milky-way',
          continuous: true,
        });
      }
      if (scale !== lastScale) {
        lastScale = scale;
        setHovered((current) => {
          if (
            (scale === 'SYSTEM' ||
              (scale === 'PLANETARY' && !arrivedStellarRef.current)) &&
            current?.kind !== 'world'
          )
            return null;
          if (
            (scale === 'LOCAL_STELLAR' || scale === 'STELLAR_SYSTEM') &&
            current?.kind === 'world'
          )
            return null;
          return current;
        });
        setSceneScale(scale);
        onScaleChangeRef.current?.(scale);
      }
      updateProjectedStellarLabels(
        now,
        stellarSurveyLabelOpacity(runtime?.stellarBlend ?? 0) *
          tickSurveyHandoff(zoomDirection, frameInterval),
        scale,
      );
      scene.updateMatrixWorld(true);
      const sunPosition = new THREE.Vector3();
      bodyGroups.get('sun')?.getWorldPosition(sunPosition);
      const solarEvent = astronomicalEvent(
        'SOLAR_ACTIVE_REGION',
        elapsed,
        31,
        now < eventPreviewUntil,
      );
      const auroralEvent = astronomicalEvent(
        'AURORAL_OVAL',
        elapsed,
        64,
        now < eventPreviewUntil || auroraPreviewRef.current,
      );
      const previewDirection = bodyGroups
        .get('sun')!
        .userData.bodyMesh.worldToLocal(camera.position.clone())
        .normalize();
      shaderMaterials.forEach((material) => {
        const destinationRenderGroup = material.userData
          .destinationRenderGroup as THREE.Group | undefined;
        if (
          destinationRenderGroup &&
          (!destinationRenderGroup.visible ||
            !destinationRenderGroup.parent?.visible)
        )
          return;
        const activity = material.userData.catalogHost
          ? 0
          : material.name.includes('auroral')
            ? auroralEvent.intensity
            : solarEvent.intensity;
        const hostGroup = material.userData.hostId
          ? stellarGroups.get(material.userData.hostId)
          : null;
        const lightingPosition = hostGroup
          ? hostGroup.getWorldPosition(new THREE.Vector3())
          : sunPosition;
        updateCelestialMaterial(
          material,
          elapsed,
          lightingPosition,
          activity,
          profile.atmosphereDetail,
        );
        if (material.uniforms.uUvView) {
          material.uniforms.uUvView.value = 1;
        }
        if (material.uniforms.uEventDirection) {
          if (now < eventPreviewUntil)
            material.uniforms.uEventDirection.value.copy(previewDirection);
          else
            material.uniforms.uEventDirection.value
              .set(
                Math.sin(solarEvent.cycle * 2.4),
                0.2 + 0.3 * Math.sin(solarEvent.cycle),
                Math.cos(solarEvent.cycle * 2.4),
              )
              .normalize();
        }
      });
      bodyGroups.forEach((group) => {
        const rings = group.userData.rings as THREE.Group | undefined;
        if (group.userData.plasmaLoops) {
          group.userData.plasmaLoops.visible =
            group.userData.bodyMesh.visible &&
            !group.userData.interiorGroup?.visible;
          group.userData.plasmaLoops.rotation.y =
            group.userData.bodyMesh.rotation.y;
        }
        const globeMaterial = (group.userData.bodyMesh as THREE.Mesh)
          .material as THREE.ShaderMaterial;
        if (globeMaterial.uniforms?.uRingCenter) {
          group.getWorldPosition(globeMaterial.uniforms.uRingCenter.value);
          globeMaterial.uniforms.uRingNormal.value
            .set(0, 1, 0)
            .applyQuaternion(
              group.userData.axisFrame.getWorldQuaternion(
                new THREE.Quaternion(),
              ),
            )
            .normalize();
          globeMaterial.uniforms.uGlobeRadius.value =
            group.userData.entity.renderRadius *
            group.getWorldScale(new THREE.Vector3()).x;
        }
        if (!rings) return;
        const center = new THREE.Vector3();
        group.getWorldPosition(center);
        const scale = new THREE.Vector3();
        group.getWorldScale(scale);
        rings.children.forEach((child) => {
          const material = (child as THREE.Mesh)
            .material as THREE.ShaderMaterial;
          material.uniforms.uPlanetCenter.value.copy(center);
          material.uniforms.uPlanetRadius.value =
            group.userData.entity.renderRadius * scale.x;
        });
      });
      // Sampling follows wall time, not the clamped animation step: a slow
      // frame or a resumed tab can span second boundaries outside that step.
      if (Math.floor(now / 1000) !== Math.floor((now - frameInterval) / 1000)) {
        host.dataset.solarActivity = solarEvent.intensity.toFixed(3);
        host.dataset.auroraActivity = auroralEvent.intensity.toFixed(3);
        host.dataset.auroraMode = auroraPreviewRef.current
          ? 'STRONG_PREVIEW'
          : 'PROCEDURAL_CYCLE';
        host.dataset.earthOutline = 'NONE';
        host.dataset.wheelInputPeak = wheelInputPeak.toFixed(1);
        host.dataset.wheelAppliedPeak = wheelAppliedPeak.toFixed(1);
        host.dataset.wheelSteps = String(wheelSteps);
        host.dataset.wheelPending = pendingWheel.toFixed(2);
        host.dataset.drawCalls = String(renderer.info.render.calls);
        host.dataset.geometries = String(renderer.info.memory.geometries);
        host.dataset.textures = String(renderer.info.memory.textures);
        host.dataset.scale = scale;
        host.dataset.localCamera = camera.position
          .clone()
          .add(runtime?.renderOriginOffset ?? new THREE.Vector3())
          .toArray()
          .map((v) => v.toFixed(4))
          .join(',');
        host.dataset.localTarget = controls.target
          .clone()
          .add(runtime?.renderOriginOffset ?? new THREE.Vector3())
          .toArray()
          .map((v) => v.toFixed(4))
          .join(',');
        host.dataset.localTravel =
          runtime?.transition || runtime?.stellarTravel ? 'true' : 'false';
        host.dataset.solarFocus = runtime?.focusedId ?? '';
        const destinationFocusId =
          runtime?.focusedSystemObjectId ?? runtime?.focusedExoplanetId;
        const destinationFocusGroup = destinationFocusId
          ? (systemObjectGroups.get(destinationFocusId) ??
            exoplanetGroups.get(destinationFocusId))
          : undefined;
        host.dataset.destinationFocus = destinationFocusId ?? '';
        const anchorId =
          arrivedStellarRef.current ?? runtime?.releasedDestinationId;
        const anchor = anchorId ? stellarGroups.get(anchorId) : null;
        const destination = anchorId
          ? getDestinationSystemByAnchor(anchorId)
          : null;
        const anchorDistance = anchor
          ? camera.position.distanceTo(
              anchor.getWorldPosition(new THREE.Vector3()),
            )
          : 0;
        const navigation = destination
          ? destinationSystemNavigation(destination, anchorDistance)
          : null;
        host.dataset.destinationAnchor = arrivedStellarRef.current ?? '';
        host.dataset.destinationDistance = anchorDistance.toFixed(4);
        host.dataset.destinationReveal = navigation?.reveal.toFixed(4) ?? '0';
        host.dataset.destinationExitDistance =
          navigation?.exitDistance.toFixed(4) ?? '0';
        host.dataset.maxDistance = String(controls.maxDistance);
        host.dataset.destinationFocusOffset = destinationFocusGroup
          ? (
              destinationFocusGroup
                .getWorldPosition(new THREE.Vector3())
                .distanceTo(controls.target) /
              destinationFocusGroup.userData.destinationBody.render.radius
            ).toFixed(4)
          : '';
        host.dataset.solarVisible = [...bodyGroups]
          .filter(([, group]) => group.visible)
          .map(([id]) => id)
          .join(',');
        const currentInterior = runtime?.focusedId
          ? (bodyGroups.get(runtime.focusedId)?.userData.interiorGroup as
              THREE.Group | undefined)
          : undefined;
        host.dataset.interiorModel = currentInterior?.visible
          ? currentInterior.userData.planetCutaway
            ? 'VOLUMETRIC_QUARTER_CUT'
            : 'STELLAR_PLASMA'
          : 'NONE';
        host.dataset.interiorOrientation = currentInterior?.visible
          ? currentInterior.quaternion
              .toArray()
              .map((v) => v.toFixed(5))
              .join(',')
          : '';
        host.dataset.interiorWeights =
          currentInterior?.visible && currentInterior.userData.planetCutaway
            ? currentInterior.children
                .filter(
                  (child) =>
                    child instanceof THREE.Mesh &&
                    child.name.endsWith('curved volume'),
                )
                .map((child) =>
                  (
                    (child as THREE.Mesh).material as THREE.ShaderMaterial
                  ).uniforms.uActive.value.toFixed(4),
                )
                .join(',')
            : '';
        publishCameraMode();
        host.dataset.inspectionReturnCandidate =
          runtime?.releasedInspection?.id ?? '';
        host.dataset.inspectionReentry = String(
          Boolean(runtime?.transition?.inspectionReentry),
        );
        host.dataset.localZoomMode = controls.freeLook
          ? 'FREE_DRIFT'
          : 'ORBIT_DOLLY';
        host.dataset.inspectionExitDistance = runtime?.focusedId
          ? String(
              solarInspectionNavigation(
                (
                  bodyGroups.get(runtime.focusedId)!.userData
                    .entity as SpatialEntity
                ).renderRadius,
                0,
              ).exitDistance,
            )
          : destinationFocusGroup
            ? String(
                destinationInspectionNavigation(
                  destinationFocusGroup.userData.destinationBody.render.radius,
                  0,
                ).exitDistance,
              )
            : '';
        host.dataset.solarPan = String(controls.enablePan);
        host.dataset.solarCursorZoom = String(controls.zoomToCursor);
        host.dataset.solarInspectionBlend = (
          runtime?.inspectionBlend ?? 0
        ).toFixed(4);
        host.dataset.solarFocusOffset = runtime?.focusedId
          ? controls.target
              .distanceTo(
                bodyGroups
                  .get(runtime.focusedId)!
                  .getWorldPosition(new THREE.Vector3()),
              )
              .toFixed(6)
          : '';
        const earth = bodyGroups.get('earth')!;
        const earthAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(
          earth.userData.axisFrame.quaternion,
        );
        host.dataset.earthObliquity = THREE.MathUtils.radToDeg(
          earthAxis.angleTo(new THREE.Vector3(0, 1, 0)),
        ).toFixed(6);
        host.dataset.venusSpin =
          getBodyOrientation('venus')!.visualRadiansPerSecond.toFixed(8);
        host.dataset.uranusSpin =
          getBodyOrientation('uranus')!.visualRadiansPerSecond.toFixed(8);
        host.dataset.starCount = String(profile.starCount);
      }
      if (!document.hidden) {
        measureGpuRender(() => renderer.render(scene, camera));
      }
      const leader = layerLeaderRef.current;
      if (leader) {
        leader.dataset.visible = 'false';
        const group =
          selectedRef.current && selectedRef.current !== 'sun'
            ? bodyGroups.get(selectedRef.current)
            : undefined;
        const interior = group?.userData.interiorGroup as
          THREE.Group | undefined;
        const note = calloutTargetRef.current?.current;
        const panel = note?.closest('aside');
        const panelStyle = panel ? getComputedStyle(panel) : null;
        const anchor = interior?.visible
          ? interior.children.find(
              (child) =>
                child.userData.layerCalloutAnchor &&
                child.userData.layerIndex === group?.userData.activeLayer,
            )
          : undefined;
        const sectionVisible =
          !interior?.userData.planetCutaway ||
          (anchor &&
            isPlanetSectionVisible(
              interior.worldToLocal(camera.position.clone()),
              anchor.position,
              (group!.userData.entity as SpatialEntity).renderRadius,
            ));
        if (
          !document.hidden &&
          sectionVisible &&
          anchor &&
          note &&
          panel &&
          panelStyle?.visibility !== 'hidden' &&
          Number(panelStyle?.opacity) > 0
        ) {
          const hostBox = host.getBoundingClientRect(),
            noteBox = note.getBoundingClientRect(),
            panelBox = panel.getBoundingClientRect();
          anchor.getWorldPosition(calloutPoint).project(camera);
          const result = interiorLeaderPath(
            {
              x: ((calloutPoint.x + 1) * hostBox.width) / 2,
              y: ((1 - calloutPoint.y) * hostBox.height) / 2,
              z: calloutPoint.z,
            },
            {
              left: Math.max(noteBox.left, panelBox.left) - hostBox.left,
              right: Math.min(noteBox.right, panelBox.right) - hostBox.left,
              top: Math.max(noteBox.top, panelBox.top) - hostBox.top,
              bottom: Math.min(noteBox.bottom, panelBox.bottom) - hostBox.top,
            },
            { width: hostBox.width, height: hostBox.height },
          );
          if (result) {
            leader.setAttribute(
              'viewBox',
              '0 0 ' + hostBox.width + ' ' + hostBox.height,
            );
            leader.style.color =
              worlds.find((world) => world.id === selectedRef.current)?.layers[
                group?.userData.activeLayer
              ]?.color ?? '#e6bd68';
            layerLeaderPathRef.current?.setAttribute('d', result.path);
            layerLeaderDotRef.current?.setAttribute('cx', String(result.x));
            layerLeaderDotRef.current?.setAttribute('cy', String(result.y));
            leader.dataset.visible = 'true';
          }
        }
      }
      finishFrameTelemetry(now, frameStartedAt, frameInterval, motionPaused);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener(
        'visibilitychange',
        resetTelemetryVisibility,
      );
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', trackPressMovement, true);
      window.removeEventListener('pointerup', completePress, true);
      window.removeEventListener('pointercancel', cancelPress, true);
      window.removeEventListener('blur', cancelPress);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener(
        'pointerdown',
        invalidateOverviewResize,
        { capture: true },
      );
      renderer.domElement.removeEventListener(
        'wheel',
        invalidateOverviewResize,
        { capture: true },
      );
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('keydown', cancelInspectionReentry, {
        capture: true,
      });
      window.removeEventListener('blur', onBlur);
      galaxyGeneration++;
      discardPreparation();
      galaxy?.dispose();
      bridge?.dispose();
      galaxyHandlerRef.current = null;
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        galaxyContextLost,
      );
      controls.dispose();
      renderer.domElement.removeEventListener('wheel', onSmoothWheel, true);
      document.removeEventListener('wheel', onLabelWheel, true);
      renderer.domElement.removeEventListener('pointerdown', clearWheel, true);
      window.removeEventListener('blur', clearWheel);
      for (const id of stellarActivities.keys()) disposeStellarActivity(id);
      disposables.forEach((item) => item.dispose());
      gpuTiming.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      bodyGroups.clear();
      stellarGroups.clear();
      exoplanetGroups.clear();
      systemObjectGroups.clear();
      cameraModeHandlerRef.current = null;
      cameraModeCallbackRef.current?.(undefined);
      runtimeRef.current = null;
    };
  }, []);

  const stellarNavigation = sceneScale === 'LOCAL_STELLAR';
  const destinationSystem =
    sceneScale === 'STELLAR_SYSTEM' || Boolean(arrivedStellarId);
  const exoplanetInspection =
    sceneScale === 'PLANETARY' && Boolean(arrivedStellarId);
  const destinationDefinition = getDestinationSystemByAnchor(arrivedStellarId);
  const destinationInstruction =
    destinationDefinition?.kind === 'PLANETARY_SYSTEM'
      ? 'SELECT A CONFIRMED PLANET'
      : destinationDefinition?.bodies.some((body) => body.role === 'COMPANION')
        ? 'SELECT A STELLAR COMPANION'
        : 'INSPECT THE CATALOG OBJECT';

  return (
    <div
      className="solar-scene"
      ref={hostRef}
      aria-label="Interactive 3D atlas of the Solar System and nearby stellar space"
    >
      <svg
        className="planetary-layer-leader"
        ref={layerLeaderRef}
        aria-hidden="true"
      >
        <path ref={layerLeaderPathRef} />
        <circle ref={layerLeaderDotRef} r="4" />
      </svg>
      {!webglError && (
        <div className="scene-instructions">
          <span>
            {stellarNavigation
              ? 'DRAG TO LOOK · WASD / Q E TO DRIFT'
              : freeNavigation
                ? 'FREE ROAM · DRAG TO LOOK'
                : 'DRAG TO ORBIT'}
          </span>
          <i />
          <span>
            {exoplanetInspection
              ? 'CATALOG BODY · ILLUSTRATIVE APPEARANCE'
              : destinationSystem
                ? destinationInstruction
                : stellarNavigation
                  ? 'SCROLL TO CHANGE VIEW DEPTH'
                  : solarInspectionId && following && !freeNavigation
                    ? 'SCROLL / PINCH OUT TO SYSTEM'
                    : 'SCROLL / PINCH TO APPROACH'}
          </span>
          <i />
          <span>
            {stellarNavigation
              ? 'SHIFT ACCELERATES'
              : exoplanetInspection
                ? 'SCROLL TO CHANGE ORBIT'
                : destinationSystem
                  ? 'SCROLL TO CHANGE DEPTH'
                  : solarInspectionId && following && !freeNavigation
                    ? 'RELEASE FOR FREE DRIFT'
                    : 'RIGHT-DRAG / WASD TO DRIFT'}
          </span>
        </div>
      )}
      <div
        className={`scene-scale ${stellarNavigation || destinationSystem ? 'stellar' : ''}`}
      >
        <span>
          {exoplanetInspection
            ? 'EXOPLANET RENDER DOMAIN'
            : destinationSystem
              ? 'DESTINATION SYSTEM'
              : stellarNavigation
                ? 'STELLAR RENDER DOMAIN'
                : 'VISUAL SCALE'}
        </span>
        <strong>
          {exoplanetInspection
            ? 'CATALOG ORBIT · ILLUSTRATIVE BODY'
            : destinationSystem
              ? 'CATALOG SYSTEM · COMPRESSED'
              : stellarNavigation
                ? 'ICRS-DERIVED · COMPRESSED'
                : 'COMPRESSED'}
        </strong>
        <p>
          {exoplanetInspection
            ? 'Measured and inferred properties remain labeled separately. No direct surface image exists.'
            : destinationDefinition?.kind === 'BINARY_STELLAR_SYSTEM'
              ? 'Sirius B−A follows a published J2000 sky-plane fit at the selected epoch. This projected path supplies no 3D depth or barycentric motion; body sizes and spacing are compressed.'
              : destinationSystem
                ? destinationDefinition?.kind === 'PLANETARY_SYSTEM'
                  ? 'Confirmed planets use archive orbital parameters; sizes and separations are transformed for navigation.'
                  : 'Catalog object and companions, where present. Sizes and system layout are illustrative; no planetary system is invented.'
                : stellarNavigation
                  ? 'Catalog directions and light-year separations use a separate scale. Marker glow and size are enhanced display aids; brown dwarfs use enhanced-infrared colors, not naked-eye brightness. The uncertain Oort Cloud (~2,000–100,000 AU) overlaps interstellar distances; it is not a hard boundary. Keep scrolling outward toward the Milky Way.'
                  : 'Inner orbit ratios follow AU; outer spacing is compressed. Bodies are enlarged. Phases are illustrative, not live positions.'}
        </p>
      </div>
      {(stellarNavigation || destinationSystem) && (
        <div className="stellar-domain-key">
          <span>
            <i />
            REAL CATALOG OBJECT · SELECTABLE
          </span>
          <span>
            <i />
            DISTANT FIELD · ILLUSTRATIVE
          </span>
        </div>
      )}
      <div className="stellar-label-layer" ref={stellarLabelLayerRef} />
      {hovered?.kind === 'world' && (
        <div className="scene-hover">
          <span>{hovered.world.index}</span>
          <div>
            <strong>{hovered.world.name}</strong>
            <em>
              {hovered.world.kind} · {hovered.world.distance}
            </em>
          </div>
          <b>TRAVEL ↗</b>
        </div>
      )}
      {hovered?.kind === 'stellar' && (
        <div className="scene-hover stellar-hover">
          <span>✦</span>
          <div>
            <strong>{hovered.object.name}</strong>
            <em>
              {hovered.object.stellarType} ·{' '}
              {distanceLightYears(hovered.object).toFixed(2)} LY
            </em>
            <small>{getStellarSystem(hovered.object.systemId)?.name}</small>
          </div>
          <b>
            {stellarNavigation
              ? 'CLICK STAR TO TRAVEL'
              : 'CLICK STAR TO SELECT'}
          </b>
        </div>
      )}
      {hovered?.kind === 'exoplanet' && (
        <div className="scene-hover stellar-hover">
          <span>◉</span>
          <div>
            <strong>{hovered.object.name}</strong>
            <em>
              {hovered.object.status} · {hovered.object.semiMajorAxisAU} AU
            </em>
            <small>{hovered.object.likelyClass}</small>
          </div>
          <b>INSPECT ↗</b>
        </div>
      )}
      {hovered?.kind === 'system-object' && (
        <div className="scene-hover stellar-hover">
          <span>✦</span>
          <div>
            <strong>{hovered.object.name}</strong>
            <em>
              {hovered.object.stellarType} · {hovered.object.spectralType}
            </em>
            <small>DESTINATION-SYSTEM MEMBER</small>
          </div>
          <b>CLICK STAR TO INSPECT</b>
        </div>
      )}
      {webglError && (
        <div className="webgl-fallback" role="status">
          <strong>3D rendering is unavailable.</strong>
          <p>
            Browse the Catalog, or choose a Solar System world in the planet
            rail, to read its information without the 3D view.
          </p>
        </div>
      )}
    </div>
  );
}
