import {
  nebulaNavigationRoutes,
  pickNebulaRoute,
  visibleNebulaRoutes,
} from './nebulaNavigation';
import {
  AtlasPickGesture,
  atlasApproachIntent,
  projectedCoreScore,
} from './atlasNavigationIntent.ts';
import * as THREE from 'three';
import {
  queueZoom,
  smoothWheelStep,
  wheelPixels,
  zoomSeconds,
  ZOOM_HELD_LOG_PER_SECOND,
  ZOOM_LOG_PER_PIXEL,
  ZOOM_TAP_LOG,
  ZOOM_TAP_PIXELS,
} from './smoothWheel.ts';
import { galaxyBarProfile, galaxyBarMaskGLSL } from './galaxyBarProfile.ts';
import { diskPortrait, portraitPhase, portraitGLSL } from './galaxyPortrait.ts';
import { galaxyArmFieldGLSL } from './galaxyArmField.ts';
import {
  UniverseOrbitControls,
  interpolateCameraFrame,
  nebulaHostTransition,
} from './UniverseOrbitControls.ts';
import {
  atlasPosition as skyAtlasPosition,
  galaxyById,
  catalogFlightReference,
  galaxyCatalog,
  galaxyHome,
  transitionFraction,
  widerView,
  type GalaxyCommand,
  type GalaxyRecord,
  type GalaxyState,
  type GalaxyFlightReadout,
  type UniverseView,
} from './galaxies';
import { galaxyParticles, galaxyRegions, seededRandom } from './galaxyModel';
import {
  galaxyShaderKind,
  GALAXY_DETAIL_CACHE_LIMIT,
  galaxyAtlasStarCount,
  galaxyDetailStarCount,
} from './galaxyMorphology';
import { galaxyVolume, galaxyNoise } from './GalaxyVolume';
import {
  GALAXY_STAR_PREFIX,
  galaxyStarTailOpacity,
  galaxyStarDrawCount,
  galaxyStarPixelScale,
} from './galaxyStarSampling';
import {
  galaxyFrameUp,
  atlasToGalactic,
  localFrameRotation,
} from './ScaleBridge';
import { UniverseRenderBudget } from './UniverseRenderBudget';
import {
  atlasFrameDistance,
  atlasBrowseDistance,
  ATLAS_EXTENT,
} from './galaxyFraming.ts';
import {
  atlasAnnotationBudget,
  declutterAtlasLabels,
  layoutAtlasIdentityLabels,
  type AtlasLabelPlacement,
} from './galaxyLabelLayout.ts';
import { BlackHoleLens } from './BlackHoleLens';
import { nebulaVolume } from './NebulaVolume';
import {
  nebulaRadius,
  nebulaHostAnchor,
  nebulaOrientation,
  nebulaViewDistance,
  nebulaTransitionPosition,
} from './nebulaScale.ts';
import {
  SUN_ANCHOR,
  BRIDGE_IN,
  BRIDGE_OUT,
  bridgeWeight,
  BLACK_HOLE_HOST_SCALE,
  BLACK_HOLE_ENTER,
  BLACK_HOLE_EXIT,
  blackHoleVisibility,
} from './cosmicJourney';

const vertex = `attribute float size,detailTail; attribute vec3 color; varying vec3 vColor; varying float vDetailOpacity; uniform float pixels,radius,kind,armCount,patternPhase,detailOpacity,armStart;uniform vec3 eye;uniform highp sampler3D noiseField;
${galaxyArmFieldGLSL}
${portraitGLSL}
${galaxyBarMaskGLSL}
void main(){vColor=color;vDetailOpacity=mix(1.,detailOpacity,detailTail);
vec3 q=position/radius;
// Attenuate stars behind the mid-plane: the dust lanes must also obscure tracers.
if(kind<3.5||(kind>4.5&&kind<8.5)||(kind>9.5)){
 if(eye.y*q.y<0.){vec3 hit=mix(eye,q,eye.y/(eye.y-q.y));float r=length(hit.xz),a=atan(hit.z,hit.x);
 float n=texture(noiseField,vec3(hit.x,0.,hit.z)*2.).r;
 float lane=pow(.5+.5*cos(a*4.-log(r+.055)*11.+2.9),12.);
 if(kind>.5&&kind<1.5)lane=exp(-pow((r-.44)*25.,2.))+.5*exp(-pow((r-.7)*28.,2.));
 if(kind>4.5&&kind<5.5)lane=exp(-pow((r-.6)*10.,2.))*2.;
 if(kind>5.5)lane=pow(.5+.5*cos(galaxyArmPhase(a,r,armCount,patternPhase)+.5),12.)*galaxyBarArmMask(r,armStart);
 if(kind>5.5&&kind<7.5)lane=pow(.5+.5*cos(portraitWave(a,r,armCount,patternPhase)+.5),12.)*galaxyBarArmMask(r,armStart)*portraitArmWeight(a,r);
 if(kind>9.5&&kind<10.5)lane*=.05;
 if(kind>13.5)lane=exp(-pow(hit.z*5.,2.))*2.;
 vColor*=exp(-lane*(2.+n*4.)/(.25+abs(normalize(q-eye).y)));
 }}
vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
gl_PointSize=clamp(size*.34*length(modelViewMatrix[0].xyz)*pixels/max(0.00001,-p.z),.65,3.4);}`;
const fragment = `varying vec3 vColor;varying float vDetailOpacity;uniform float opacity;uniform float soft;
void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
float a=exp(-r*r*mix(7.,3.,soft))*(1.-smoothstep(.65,1.,r))*opacity*vDetailOpacity;
gl_FragColor=vec4(vColor,a);
#include <colorspace_fragment>
}`;
function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const m = mesh.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((v) => v.dispose());
  });
  root.removeFromParent();
}
function cloud(
  g: GalaxyRecord,
  count: number,
  layer: 'stars' | 'haze' | 'dust',
  noise: THREE.Data3DTexture,
  regions = false,
) {
  const d = diskPortrait(g.id);
  const p = regions
      ? galaxyRegions(g, count)
      : galaxyParticles(g, count, layer),
    geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(p.colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(p.sizes, 1));
  // One byte per tracer, shared by every LOD view of this stable seeded prefix.
  geometry.setAttribute(
    'detailTail',
    new THREE.BufferAttribute(
      new Uint8Array(count).fill(1, GALAXY_STAR_PREFIX),
      1,
    ),
  );
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      pixels: { value: 900 },
      detailOpacity: { value: 1 },
      radius: { value: g.model.radius },
      armCount: { value: Math.max(1, g.model.arms) },
      patternPhase: {
        value: d
          ? portraitPhase(d, g.model.phase ?? 0)
          : (galaxyBarProfile(g.id)?.phase ?? g.model.phase ?? 0),
      },
      portrait: {
        value: new THREE.Vector4(
          d?.winding ?? 3.1,
          d?.coherence ?? 1,
          d?.uneven ?? 0,
          d?.barWidth ?? 1,
        ),
      },
      armStart: { value: d?.barStart ?? galaxyBarProfile(g.id)?.armStart ?? 0 },
      kind: {
        value: galaxyShaderKind(g),
      },
      eye: { value: new THREE.Vector3() },
      noiseField: { value: noise },
      opacity: {
        value: layer === 'stars' ? 0.48 : layer === 'haze' ? 0.035 : 0.065,
      },
      soft: { value: layer === 'stars' ? 0 : 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: layer === 'dust' ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = layer === 'haze' ? 0 : layer === 'stars' ? 1 : 2;
  const viewport = new THREE.Vector4();
  points.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport);
    material.uniforms.pixels.value = galaxyStarPixelScale(
      viewport.w,
      camera.projectionMatrix.elements[5],
    );
    points.updateWorldMatrix(true, false);
    material.uniforms.eye.value.copy(camera.position);
    points
      .worldToLocal(material.uniforms.eye.value)
      .divideScalar(g.model.radius);
  };
  return points;
}
function atlasPosition(g: GalaxyRecord): [number, number, number] {
  return g.id === 'milky-way'
    ? [0, 0, 0]
    : atlasToGalactic(skyAtlasPosition(g)).toArray();
}
/** Adopted inclination and PA define only a flat reference disk, never a recovered volume. */
function orientation(g: GalaxyRecord) {
  if (!g.orientation) return new THREE.Quaternion();
  const ra = (g.raDeg * Math.PI) / 180,
    d = (g.decDeg * Math.PI) / 180,
    pa = (g.orientation.pa * Math.PI) / 180;
  const east = new THREE.Vector3(-Math.sin(ra), 0, -Math.cos(ra));
  const north = new THREE.Vector3(
    -Math.sin(d) * Math.cos(ra),
    Math.cos(d),
    Math.sin(d) * Math.sin(ra),
  );
  const major = north
    .clone()
    .multiplyScalar(Math.cos(pa))
    .addScaledVector(east, Math.sin(pa));
  const minor = east
    .clone()
    .multiplyScalar(Math.cos(pa))
    .addScaledVector(north, -Math.sin(pa))
    .applyAxisAngle(major, (g.orientation.inclination * Math.PI) / 180);
  const normal = new THREE.Vector3().crossVectors(minor, major).normalize();
  return localFrameRotation
    .clone()
    .multiply(
      new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(major, normal, minor),
      ),
    );
}
function galaxyMesh(
  g: GalaxyRecord,
  detail: boolean,
  compact: boolean,
  noise: THREE.Data3DTexture,
) {
  const root = new THREE.Group(),
    spin = new THREE.Group();
  root.add(spin);
  // Small atlas tracers share stable seeded prefixes with the bounded detailed models.
  const count = detail
    ? galaxyDetailStarCount(compact)
    : galaxyAtlasStarCount(compact);
  spin.add(cloud(g, count, 'stars', noise));
  if (detail && (g.id === 'milky-way' || g.id === 'm31' || g.id === 'm33'))
    spin.add(cloud(g, 2400, 'stars', noise, true));
  spin.add(galaxyVolume(g, compact || !detail, noise));
  root.position.fromArray(atlasPosition(g));
  root.scale.setScalar(6 / g.model.radius);
  root.quaternion.copy(orientation(g));
  if (g.id === 'm104') root.rotation.z = 0.3;
  root.userData.spin = spin;
  root.userData.record = g;
  root.userData.detail = detail;
  return root;
}
export type GalaxyLabel = Partial<AtlasLabelPlacement> & {
  id: UniverseView | 'sun';
  name: string;
  x: number;
  y: number;
};
type CameraMode = 'orbit' | 'free-roam';
type Snapshot = {
  view: UniverseView;
  position: THREE.Vector3;
  target: THREE.Vector3;
  up: THREE.Vector3;
  freeLook?: boolean;
  manualCameraMode?: CameraMode;
  projectionOffsetWeight?: number;
};
// Record the logical action on keydown, but release by physical key. For
// example, releasing Shift before the US + key changes its keyup value to =.
class UniverseHeldKeys extends Set<string> {
  private readonly byPress = new Map<string, string>();
  private action(key: string) {
    if (key === '=') return '+';
    if (/^[wasdqe]$/i.test(key)) return key.toLowerCase();
    return [
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      '+',
      '-',
    ].includes(key)
      ? key
      : null;
  }
  private id(e: KeyboardEvent) {
    return e.code && e.code !== 'Unidentified'
      ? e.code
      : 'key:' + (this.action(e.key) ?? (e.key === '_' ? '-' : e.key));
  }
  press(e: KeyboardEvent) {
    const action = this.action(e.key);
    if (!action) return null;
    const id = this.id(e);
    if (this.byPress.has(id) || e.repeat) return { action, first: false };
    const first = !this.has(action);
    this.byPress.set(id, action);
    this.add(action);
    return { action, first };
  }
  release(e: KeyboardEvent) {
    const id = this.id(e);
    const action = this.byPress.get(id);
    if (!action) return;
    this.byPress.delete(id);
    // The main keyboard and numpad may be holding the same zoom action.
    if (![...this.byPress.values()].includes(action)) this.delete(action);
  }
  override clear() {
    this.byPress.clear();
    super.clear();
  }
}

export class GalaxyDomain {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.005, 2000);
  readonly controls: UniverseOrbitControls;
  active = false;
  private models = new Map<string, THREE.Group>();
  private detailedModels = new Map<string, number>();
  private nebulaModels = new Map<string, THREE.Group>();
  private cacheTick = 0;
  private preserveCameraUp = false;
  private atlasInView = 0;
  private labelCount = 0;
  private noise = galaxyNoise();
  private budget = new UniverseRenderBudget();
  private lens: BlackHoleLens | null = null;
  private bending = true;
  private nucleusVisibility = 0;
  private nucleusRadius = 0;
  private background!: THREE.Points;
  private pendingWheel = 0;
  private pendingPointerZoom: { x: number; y: number; at: number } | null =
    null;
  private atlasForwardPending = false;
  private lastWheelType: boolean | null = null;
  private lastWheelDirection = 0;
  private lastWheelAt = -Infinity;
  private wheelPoint: { x: number; y: number } | null = null;
  // Remember a focused host only while backing straight out to Atlas. Nearby
  // galaxy groups can overlap from this direction; nearest-ray alone loses
  // which member was just left (e.g. M81/M82).
  private atlasDeparture: {
    id: string;
    heading: THREE.Vector3;
    point: { x: number; y: number } | null;
  } | null = null;
  private scrollEntry = false;
  // An uninterrupted wheel journey out of local space has a destination on
  // reversal: the local pivot we just left, not the galactic nucleus.
  private localWheelPivot: THREE.Vector3 | null = null;
  private sunRoute = false;
  private previousSunDistance = Infinity;
  private frameZoomIntent = 0;
  private previousCenterDistance = Infinity;
  private previousAtlasCamera: THREE.Vector3 | null = null;
  private previousAtlasRadius: number | null = null;
  private projectionOffsetWeight = 1;
  private quality: NonNullable<GalaxyState['quality']> = 'AUTO';
  private state: GalaxyState = { ...galaxyHome, active: true };
  private history: Snapshot[] = [];
  private manualCameraMode?: CameraMode;
  private completedFlightReadout?: GalaxyFlightReadout;
  private transit: {
    flightReadout?: GalaxyFlightReadout;
    namedGalaxyVisit?: boolean;
    from: Snapshot;
    departure: Snapshot;
    to: Snapshot;
    started: number;
    history: Snapshot[];
    localScale: boolean;
    nucleusScale: boolean;
    nebulaScale: boolean;
    targetNucleus: boolean;
    handoffToLocal: boolean;
    atlasDefault: boolean;
    retainAtlasContext?: boolean;
    implicitRefocus?: boolean;
    returnAction?: 'back' | 'wider' | 'sun';
  } | null = null;
  private keys = new UniverseHeldKeys();
  private lastEmit = 0;
  private clock = 0;
  private pacingRawDeltaMs = 0;
  private pacingClockDeltaMs = 0;
  private lastNow = 0;
  private catalogHeldAt: number | null = null;
  private arrived = false;
  private reduced = false;
  private pickGesture = new AtlasPickGesture();
  private releaseCanvas: (() => void) | null = null;
  constructor(
    private canvas: HTMLCanvasElement,
    private compact: boolean,
    private emit: (s: GalaxyState, labels: GalaxyLabel[]) => void,
    private exit: (inward?: boolean, wheel?: number) => void,
    initialQuality: NonNullable<GalaxyState['quality']> = 'AUTO',
  ) {
    this.quality = initialQuality;
    this.state.quality = initialQuality;
    this.scene.background = new THREE.Color(0x02040c);
    for (const g of galaxyCatalog.filter((g) => g.kind === 'galaxy')) {
      const m = galaxyMesh(g, false, compact, this.noise);
      this.scene.add(m);
      this.models.set(g.id, m);
    }
    this.detail('milky-way');
    const random = seededRandom(101),
      positions = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = random() * Math.PI * 2,
        mu = random() * 2 - 1,
        r = 650;
      positions.set(
        [
          r * Math.sqrt(1 - mu * mu) * Math.cos(a),
          r * mu,
          r * Math.sqrt(1 - mu * mu) * Math.sin(a),
        ],
        i * 3,
      );
    }
    const background = new THREE.BufferGeometry();
    background.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );
    this.background = new THREE.Points(
      background,
      new THREE.PointsMaterial({
        color: 0x102033,
        size: 0.32,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.28,
      }),
    );
    this.scene.add(this.background);
    this.controls = new UniverseOrbitControls(this.camera, null);
    // Opt in only matters after freeLook releases an inspected destination.
    // Focused galaxy/BH/nebula orbit paths retain their existing dolly behavior.
    this.controls.freeDolly = true;
    this.controls.keepTouchOrbitPivot = () =>
      this.state.view !== 'atlas' || Boolean(this.localWheelPivot);
    this.controls.pinchOrbitCenter = () =>
      !this.transit && galaxyById(this.state.view)?.kind === 'black-hole'
        ? this.pose(this.state.view).target
        : undefined;
    this.controls.onNativeZoomIntent = (direction) =>
      this.anchorLocalReverse(direction);
    // Nebula/host coordinates can be thousandths of a unit. Preserve their
    // approach speed at release instead of imposing the local-body floor.
    this.controls.freeDollyMinimumDistance = 0.000001;
    this.controls.freeDollyReferenceDistance = () => {
      const eye = this.camera.position;
      if (this.state.view === 'atlas') {
        let nearest = Infinity;
        for (const model of this.models.values())
          nearest = Math.min(nearest, eye.distanceTo(model.position));
        return Number.isFinite(nearest) ? nearest : 0;
      }
      const record = galaxyById(this.state.view);
      let near = eye.distanceTo(this.pose(this.state.view).target);
      if (this.state.view === 'milky-way')
        near = Math.min(
          near,
          eye.distanceTo(
            this.localWheelPivot ?? new THREE.Vector3().fromArray(SUN_ANCHOR),
          ),
        );
      if (record?.kind === 'galaxy')
        for (const child of galaxyCatalog) {
          if (child.kind === 'nebula' && child.parent === record.id)
            near = Math.min(
              near,
              eye.distanceTo(nebulaHostAnchor(child, record)),
            );
        }
      return near;
    };
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.1;
    this.controls.minDistance = 0.00001;
    this.controls.maxDistance = 700;
    this.controls.zoomSpeed = 1.4;
    this.controls.enablePan = true;
    this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    this.controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    this.camera.position.set(3.07, 0.18, 0.38);
    this.controls.target.set(3.07, 0, 0);
    this.controls.update();
  }
  // Unselected or canceled preparations must never claim the live canvas.
  private claimCanvas() {
    if (this.releaseCanvas) return;
    const attributes = Object.fromEntries(
      ['tabindex', 'role', 'aria-label'].map((name) => [
        name,
        this.canvas.getAttribute(name),
      ]),
    );
    const { touchAction, cursor } = this.canvas.style;
    this.controls.connect(this.canvas);
    this.canvas.addEventListener('wheel', this.wheel, {
      capture: true,
      passive: false,
    });
    this.canvas.addEventListener('pointerdown', this.pointerDown);
    this.canvas.addEventListener('pointerup', this.pointerUp);
    this.canvas.addEventListener('pointermove', this.pointerMove);
    this.canvas.addEventListener('pointercancel', this.pointerCancel);
    this.canvas.addEventListener('lostpointercapture', this.pointerCancel);
    window.addEventListener('keydown', this.keyDown, true);
    window.addEventListener('keyup', this.keyUp, true);
    window.addEventListener('blur', this.blur);
    this.releaseCanvas = () => {
      this.controls.cancelPointerGesture();
      this.controls.dispose();
      this.canvas.removeEventListener('wheel', this.wheel, true);
      this.canvas.removeEventListener('pointerdown', this.pointerDown);
      this.canvas.removeEventListener('pointerup', this.pointerUp);
      this.canvas.removeEventListener('pointermove', this.pointerMove);
      this.canvas.removeEventListener('pointercancel', this.pointerCancel);
      this.canvas.removeEventListener('lostpointercapture', this.pointerCancel);
      window.removeEventListener('keydown', this.keyDown, true);
      window.removeEventListener('keyup', this.keyUp, true);
      window.removeEventListener('blur', this.blur);
      for (const [name, value] of Object.entries(attributes)) {
        if (value === null) this.canvas.removeAttribute(name);
        else this.canvas.setAttribute(name, value);
      }
      this.canvas.style.touchAction = touchAction;
      this.canvas.style.cursor = cursor;
    };
  }
  activate(quality = this.quality) {
    this.claimCanvas();
    this.quality = this.state.quality = quality;
    this.active = true;
    this.controls.enabled = true;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute(
      'aria-label',
      '3D Universe navigation. Arrow keys orbit; W A S D and Q E move; plus and minus zoom; Escape goes back.',
    );
  }
  warm(renderer: THREE.WebGLRenderer) {
    const previous = renderer.getRenderTarget(),
      target = new THREE.WebGLRenderTarget(1, 1);
    renderer.setRenderTarget(target);
    const ready = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(previous);
    this.lens ??= new BlackHoleLens();
    return Promise.all([ready, this.lens.warm(renderer)]).finally(() =>
      target.dispose(),
    );
  }
  private pointerDown = (e: PointerEvent) => {
    if (!this.active) return;
    if (
      e.pointerType === 'touch' ||
      (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey)
    )
      this.controls.reacquirePinchOrbitCenter();
    // A two-finger pinch and the following wheel are one navigation path.
    // A mouse orbit/pan remains an explicit change of course.
    if (e.pointerType !== 'touch' && e.button !== 1) {
      this.localWheelPivot = null;
      this.atlasDeparture = null;
    }
    this.pendingWheel = 0;
    this.finishTravelForInput();
    this.pickGesture.start(e);
  };
  private pointerMove = (e: PointerEvent) => this.pickGesture.move(e);
  private pointerCancel = () => this.pickGesture.cancel();
  private pointerUp = (e: PointerEvent) => {
    const click = this.pickGesture.finish(e);
    if (!this.active || !click || this.transit) return;
    const rect = this.canvas.getBoundingClientRect();
    if (galaxyById(this.state.view)?.kind === 'nebula') {
      const id = pickNebulaRoute(
        this.projectNebulaRoutes(),
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width,
        rect.height,
      );
      if (id) this.command({ sequence: 0, action: 'visit', id });
      return;
    }
    if (!['atlas', 'milky-way'].includes(this.state.view)) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      this.camera,
    );
    if (this.state.view === 'milky-way') {
      const hit = ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        new THREE.Vector3(),
      );
      const label = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('[data-galaxy-route]')
        ?.getAttribute('data-galaxy-route');
      if (label === 'sgr-a' || label === 'sun' || (hit && hit.length() < 6.5)) {
        if (
          label === 'sgr-a' ||
          (label !== 'sun' && hit && Math.hypot(hit.x, hit.z) < 0.65)
        ) {
          this.sunRoute = false;
          this.controls.target.set(0, 0, 0);
          this.controls.update();
          this.publish();
        } else this.command({ sequence: 0, action: 'sun' });
      }
      return;
    }
    let selected: string | undefined,
      best = Infinity;
    for (const [id, m] of this.models) {
      const p = new THREE.Vector3();
      if (ray.ray.intersectSphere(new THREE.Sphere(m.position, 7), p)) {
        // Among intersected candidates prefer the visible projected core, not
        // the front surface of overlapping generous world-space hit spheres.
        const core = m.position.clone().project(this.camera);
        const d = projectedCoreScore(
          core,
          e.clientX - rect.left,
          e.clientY - rect.top,
          rect.width,
          rect.height,
        );
        if (d < best) {
          best = d;
          selected = id;
        }
      }
    }
    if (selected)
      this.command({
        sequence: 0,
        action: 'visit',
        id: selected as UniverseView,
      });
  };
  private keyDown = (e: KeyboardEvent) => {
    if (
      !this.active ||
      document.querySelector('dialog[open]') ||
      document.querySelector('.app-shell.mode-catalog')
    )
      return;
    // Let the focused lesson handle Escape, scrolling and keyboard resizing.
    if ((e.target as Element | null)?.closest?.('.education-panel')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    // The hidden HUD restore handler owns Escape, regardless of capture order.
    if (e.key === 'Escape' && document.querySelector('.app-shell.minimal-ui'))
      return;
    if (
      e.key === 'Escape' &&
      (document.querySelector(
        '.galaxy-menu, .galaxy-travel-toggle[aria-expanded="true"]',
      ) ||
        // Let the hub's document listener close it before Back/Cancel.
        // A reading panel can hide the toggle without clearing hub state.
        document
          .querySelector(
            '.app-shell[data-phone-hub] :is(.phone-hub-toggle, .phone-info-toggle)[aria-expanded="true"]',
          )
          ?.getClientRects().length ||
        (e.target as HTMLElement)?.closest(
          '.galaxy-context[data-expanded="true"], .galaxy-disclosure[data-expanded="true"], .camera-guide[data-open="true"], .toolbar-quality select',
        ))
    )
      return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.command({ sequence: 0, action: this.transit ? 'cancel' : 'back' });
      return;
    }
    if (
      (e.target as HTMLElement)?.closest(
        'input,textarea,select,button,summary,a',
      )
    )
      return;
    const press = this.keys.press(e);
    if (press) {
      if (press.action !== '+' && press.action !== '-') {
        this.localWheelPivot = null;
        this.atlasDeparture = null;
        if (
          press.first &&
          this.state.view === 'atlas' &&
          !this.transit &&
          this.manualCameraMode !== 'orbit'
        ) {
          // Ordinary movement is free flight, including after a wheel gesture
          // selected a temporary anchor. Do not replay that gesture's inertia.
          this.pendingWheel = 0;
          this.controls.freeLook = true;
          this.controls.clearMotion();
        }
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (press.first) {
        this.finishTravelForInput();
        // Give a brief tap a visible step without accelerating a long hold.
        // Do not apply the new tap's impulse to a different held axis.
        const key = press.action;
        const step =
          key === '+' || key === '-'
            ? ZOOM_TAP_LOG / ZOOM_HELD_LOG_PER_SECOND
            : key.startsWith('Arrow')
              ? 1 / 60
              : 1 / 30;
        if (this.transit && (key === '+' || key === '-')) {
          this.pendingPointerZoom = null;
          this.pendingWheel = queueZoom(
            this.pendingWheel,
            key === '+' ? -ZOOM_TAP_PIXELS : ZOOM_TAP_PIXELS,
          );
        } else if (!this.transit) this.moveCamera(step, new Set([key]));
        this.controls.update();
        this.publish();
      }
    }
  };
  private moveCamera(
    dt: number,
    keys: Pick<ReadonlySet<string>, 'has'> = this.keys,
    zoomDt = dt,
  ) {
    if (this.transit?.implicitRefocus) return;
    const offset = this.camera.position.clone().sub(this.controls.target),
      distance = offset.length();
    if (keys.has('ArrowLeft') || keys.has('ArrowRight')) {
      offset.applyAxisAngle(
        this.camera.up,
        (keys.has('ArrowLeft') ? 1 : -1) * dt,
      );
      if (this.controls.freeLook)
        this.controls.target.copy(this.camera.position).sub(offset);
      else this.camera.position.copy(this.controls.target).add(offset);
    }
    if (keys.has('ArrowUp') || keys.has('ArrowDown')) {
      const right = new THREE.Vector3().crossVectors(offset, this.camera.up);
      // Clamp before either pole: the transverse axis reverses on the far
      // side and would roll the camera by half a turn on every held frame.
      const tangent = right.length();
      if (tangent > 0) {
        const polar = Math.atan2(tangent, offset.dot(this.camera.up));
        const up = !keys.has('ArrowUp'); // Offset points opposite the camera's sightline.
        const available = up
          ? polar - Math.max(1e-5, this.controls.minPolarAngle)
          : Math.min(Math.PI - 1e-5, this.controls.maxPolarAngle) - polar;
        const pitch = Math.min(dt, Math.max(0, available));
        if (pitch > 0) {
          offset.applyAxisAngle(
            right.divideScalar(tangent),
            up ? pitch : -pitch,
          );
          if (this.controls.freeLook)
            this.controls.target.copy(this.camera.position).sub(offset);
          else this.camera.position.copy(this.controls.target).add(offset);
        }
      }
    }
    if (keys.has('+') || keys.has('-')) {
      const direction = Number(keys.has('-')) - Number(keys.has('+'));
      const logDistance =
        direction * zoomSeconds(zoomDt) * ZOOM_HELD_LOG_PER_SECOND;
      if (this.controls.freeLook)
        this.controls.dollyOut(Math.exp(-logDistance));
      else {
        offset.setLength(
          THREE.MathUtils.clamp(
            distance * Math.exp(logDistance),
            this.controls.minDistance,
            Math.min(this.controls.maxDistance, this.manualDistanceLimit()),
          ),
        );
        this.camera.position.copy(this.controls.target).add(offset);
      }
    }
    const f = new THREE.Vector3();
    this.camera.getWorldDirection(f);
    const right = new THREE.Vector3()
        .crossVectors(f, this.camera.up)
        .normalize(),
      move = new THREE.Vector3();
    if (keys.has('w')) move.add(f);
    if (keys.has('s')) move.sub(f);
    if (keys.has('d')) move.add(right);
    if (keys.has('a')) move.sub(right);
    if (keys.has('q')) move.sub(this.camera.up);
    if (keys.has('e')) move.add(this.camera.up);
    if (move.lengthSq()) {
      const freeLook = this.controls.freeLook;
      const planar =
        keys.has('w') !== keys.has('s') || keys.has('a') !== keys.has('d');
      move
        .normalize()
        .multiplyScalar(
          dt *
            Math.max(0.0001, distance) *
            0.5 *
            (freeLook && planar ? 0.7 : 1),
        );
      if (
        freeLook &&
        this.state.view === 'atlas' &&
        keys.has('w') &&
        !keys.has('s') &&
        !['a', 'd', 'q', 'e', 's'].some((axis) => this.keys.has(axis))
      ) {
        // Consume actual forward movement even if keyup comes before the next frame.
        this.atlasForwardPending = true;
      }
      if (
        !this.controls.freeLook &&
        (this.state.view !== 'atlas' || this.manualCameraMode === 'orbit')
      ) {
        // Named orbit owns its authored pivot. Shift the eye, not the pivot;
        // clamp only inward motion so a close step cannot cross that anchor.
        const towardPivot = this.controls.target
          .clone()
          .sub(this.camera.position);
        const radius = towardPivot.length();
        if (radius > 0) {
          towardPivot.divideScalar(radius);
          const inward = move.dot(towardPivot);
          const available = Math.max(0, radius - this.controls.minDistance);
          if (inward > available)
            move.addScaledVector(towardPivot, available - inward);
        }
      } else this.controls.target.add(move);
      this.camera.position.add(move);
    }
  }
  private keyUp = (e: KeyboardEvent) => {
    this.keys.release(e);
  };
  private blur = () => {
    this.keys.clear();
    this.pickGesture.cancel();
    this.pendingWheel = 0;
    this.pendingPointerZoom = null;
    this.atlasForwardPending = false;
  };
  private snapshot(): Snapshot {
    return {
      view: this.state.view,
      position: this.camera.position.clone(),
      target: this.controls.target.clone(),
      up: this.camera.up.clone(),
      freeLook: this.controls.freeLook,
      manualCameraMode: this.manualCameraMode,
      projectionOffsetWeight: this.projectionOffsetWeight,
    };
  }
  private pose(view: UniverseView): Snapshot {
    const g = galaxyById(view),
      target = g
        ? new THREE.Vector3().fromArray(
            atlasPosition(g.parent ? galaxyById(g.parent)! : g),
          )
        : new THREE.Vector3(0, 0, 0);
    if (g?.kind === 'nebula' && g.parent && g.nebula) {
      const host = galaxyById(g.parent)!;
      target.copy(nebulaHostAnchor(g, host));
      const offset = new THREE.Vector3(
        0,
        0,
        nebulaViewDistance(
          nebulaRadius(g, host),
          this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight),
        ),
      ).applyQuaternion(nebulaOrientation(g));
      return {
        view,
        position: target.clone().add(offset),
        target,
        up:
          g?.kind === 'nebula'
            ? new THREE.Vector3(0, 1, 0).applyQuaternion(nebulaOrientation(g))
            : new THREE.Vector3(0, 1, 0),
      };
    }
    let offset = new THREE.Vector3(14, 12, 19);
    if (view === 'atlas') {
      // Use the same aspect as the projection, not a second DOM sizing source.
      const desiredRadius = atlasBrowseDistance(this.camera.aspect);
      this.canvas.dataset.atlasPoseAspect = String(this.camera.aspect);
      this.canvas.dataset.atlasDesiredRadius = String(desiredRadius);
      offset = new THREE.Vector3(145, 130, 280).setLength(desiredRadius);
    } else if (g?.kind === 'black-hole')
      offset = new THREE.Vector3(16, 4.5, 24).divideScalar(
        g.presentationScale ?? 1,
      );
    else if (g) {
      offset.set(14, 12, 19).applyQuaternion(orientation(g));
      if (
        g.id === 'm104' ||
        ['starburst', 'lenticular', 'dust-elliptical'].includes(g.model.form)
      )
        offset.set(14, 3.5, 23);
    }
    if (this.canvas.clientWidth < 700 && view !== 'atlas')
      offset.multiplyScalar(1.55);
    return {
      view,
      position: target.clone().add(offset),
      target,
      freeLook: view === 'atlas',
      up:
        g?.kind === 'nebula'
          ? new THREE.Vector3(0, 1, 0).applyQuaternion(nebulaOrientation(g))
          : new THREE.Vector3(0, 1, 0),
    };
  }
  private replaceModel(id: string, detail: boolean) {
    const previous = this.models.get(id);
    const record = galaxyById(id as UniverseView);
    if (!previous || !record || record.kind !== 'galaxy') return;
    const next = galaxyMesh(record, detail, this.compact, this.noise);
    next.visible = previous.visible;
    (next.userData.spin as THREE.Group).rotation.copy(
      (previous.userData.spin as THREE.Group).rotation,
    );
    disposeObject(previous);
    this.scene.add(next);
    this.models.set(id, next);
  }
  private nebulaDetail(record: GalaxyRecord) {
    if (!record.nebula || !record.parent) return;
    if (!this.nebulaModels.has(record.id)) {
      const host = galaxyById(record.parent)!;
      const model = new THREE.Group();
      model.add(nebulaVolume(record, this.compact, this.noise));
      model.position.copy(nebulaHostAnchor(record, host));
      model.quaternion.copy(nebulaOrientation(record));
      model.scale.setScalar(nebulaRadius(record, host));
      model.userData.record = record;
      this.nebulaModels.set(record.id, model);
      this.scene.add(model);
    }
    // Only departure and destination may coexist. Revisit regenerates the same seed.
    const keep = new Set([record.id, this.transit?.from.view]);
    for (const [id, model] of this.nebulaModels) {
      if (this.nebulaModels.size <= 2) break;
      if (!keep.has(id as UniverseView)) {
        disposeObject(model);
        this.nebulaModels.delete(id);
      }
    }
  }
  private detail(view: UniverseView) {
    const record = galaxyById(view);
    if (record?.kind === 'nebula') this.nebulaDetail(record);
    if (record?.kind === 'black-hole' && !this.lens)
      this.lens = new BlackHoleLens();
    const id = record?.parent ?? (record?.kind === 'galaxy' ? record.id : null);
    if (!id) return;
    if (!this.models.get(id)?.userData.detail) this.replaceModel(id, true);
    this.detailedModels.set(id, ++this.cacheTick);
    const pinned = new Set(['milky-way']);
    for (const v of [
      this.state.view,
      this.state.target,
      this.transit?.from.view,
      this.transit?.to.view,
      this.transit?.departure.view,
    ]) {
      if (v) {
        const r = galaxyById(v);
        if (r) pinned.add(r.parent ?? r.id);
      }
    }
    for (const [candidate] of [...this.detailedModels.entries()].sort(
      (a, b) => a[1] - b[1],
    )) {
      if (this.detailedModels.size <= GALAXY_DETAIL_CACHE_LIMIT) break;
      if (!pinned.has(candidate) && candidate !== id) {
        this.replaceModel(candidate, false);
        this.detailedModels.delete(candidate);
      }
    }
  }
  /** Scroll entry preserves both pose and direction. No preset camera flight. */
  enterFromLocal(
    position: THREE.Vector3,
    target: THREE.Vector3,
    scroll = true,
    remainingWheel = 0,
    returnAnchor = target,
  ) {
    this.controls.freeLook = false;
    this.manualCameraMode = undefined;
    this.camera.position.copy(position);
    this.controls.target.copy(target);
    this.preserveCameraUp = false;
    this.camera.up.copy(galaxyFrameUp(0));
    this.controls.clearMotion();
    this.controls.update();
    this.pendingWheel = remainingWheel;
    this.pendingPointerZoom = null;
    this.atlasForwardPending = false;
    this.scrollEntry = scroll;
    this.localWheelPivot = scroll ? returnAnchor.clone() : null;
    this.state.entryReturn = scroll;
    this.sunRoute = true;
    this.state.target = 'milky-way';
    this.publish();
  }
  /** Read the already-consumed input direction without changing camera state. */
  bridgeZoomDirection() {
    return this.transit?.handoffToLocal ? -1 : this.frameZoomIntent;
  }
  bridge() {
    const active = this.state.target ?? this.state.view;
    if (active !== 'milky-way') return 1;
    return bridgeWeight(
      this.camera.position.distanceTo(
        new THREE.Vector3().fromArray(SUN_ANCHOR),
      ),
    );
  }
  private manualDistanceLimit() {
    return (this.state.target ?? this.state.view) === 'atlas'
      ? Math.max(700, atlasFrameDistance(this.camera.aspect) * 1.35)
      : 700;
  }
  // Only Auto uses the reduced budget for compact views/renderers.
  // High reuses the existing desktop Auto budget, without changing geometry caps.
  private compactAutoQuality() {
    return this.quality === 'AUTO' && this.compact;
  }
  private resolutionCap() {
    return this.quality === 'DETAIL'
      ? 1920
      : this.quality === 'ECONOMY'
        ? 720
        : this.compactAutoQuality()
          ? 1000
          : 1440;
  }
  render(renderer: THREE.WebGLRenderer) {
    this.nucleusVisibility = 0;
    this.nucleusRadius = 0;
    // One fixed host-frame footprint, shared by both sides of every handoff.
    const active = galaxyById(this.state.target ?? this.state.view);
    const inBlackHoleFrame = active?.kind === 'black-hole';
    // The pending host is not the current render frame. Reserving its lens
    // pass early hides every other galaxy even when the lens is fully invisible.
    // Keep Atlas scenery throughout the authored approach; ordinary destination
    // composition resumes at arrival. Explicit nucleus visits are unchanged.
    const blackHole = inBlackHoleFrame
      ? active
      : this.transit?.retainAtlasContext ||
          (this.transit?.namedGalaxyVisit && !this.transit.localScale)
        ? undefined
        : galaxyCatalog.find(
            (g) => g.kind === 'black-hole' && g.parent === active?.id,
          );
    if (blackHole && !this.lens) this.lens = new BlackHoleLens();
    const renderGalaxy = () => {
      const visibility = [...this.models.values()].map((m) => m.visible),
        background = this.background.visible;
      if (blackHole) {
        for (const [id, m] of this.models) m.visible = id === blackHole.parent;
        this.background.visible = true;
      }
      const cameraPosition = this.camera.position.clone(),
        cameraTarget = this.controls.target.clone();
      if (blackHole && inBlackHoleFrame) {
        const anchor = this.pose(blackHole.id).target;
        const factor = BLACK_HOLE_HOST_SCALE;
        this.camera.position.sub(anchor).multiplyScalar(factor).add(anchor);
        const target = cameraTarget
          .clone()
          .sub(anchor)
          .multiplyScalar(factor)
          .add(anchor);
        this.camera.lookAt(target);
        this.camera.updateMatrixWorld();
      }
      // Dust/emission can use a bounded target; stellar pinpoints render at native
      // canvas resolution afterwards so they are never blurred by upscaling.
      const points: THREE.Points[] = [],
        volumes: THREE.Mesh[] = [];
      const nebulaCompositing = [...this.nebulaModels.values()].some(
        (m) => m.visible,
      );
      const nebulaPoints = new Set<THREE.Points>();
      const nebulaVolumes = new Set<THREE.Mesh>();
      if (nebulaCompositing)
        for (const m of this.nebulaModels.values())
          m.traverse((o) => {
            if (o instanceof THREE.Points) nebulaPoints.add(o);
            else if (o instanceof THREE.Mesh) nebulaVolumes.add(o);
          });
      for (const m of [...this.models.values(), ...this.nebulaModels.values()])
        m.traverse((o) => {
          if (o instanceof THREE.Points) points.push(o);
          else if (o instanceof THREE.Mesh) volumes.push(o);
        });
      // Preserve the legacy host volume/native-star passes. Nebula extinction
      // is a bounded transparent overlay AFTER those stars, never underneath.
      const clear = renderer.autoClear;
      const sceneBackground = this.scene.background;
      const objectVisibility = [...points, ...volumes].map((o) => o.visible);
      try {
        points.forEach((o) => (o.visible = false));
        nebulaVolumes.forEach((o) => (o.visible = false));
        this.budget.render(
          renderer,
          this.scene,
          this.camera,
          this.resolutionCap(),
        );
        points.forEach((o) => (o.visible = !nebulaPoints.has(o)));
        volumes.forEach((o) => (o.visible = false));
        this.background.visible = false;
        this.scene.background = null;
        renderer.autoClear = false;
        renderer.render(this.scene, this.camera);
        if (nebulaCompositing) {
          points.forEach((o) => (o.visible = false));
          nebulaVolumes.forEach((o) => (o.visible = true));
          this.budget.render(
            renderer,
            this.scene,
            this.camera,
            this.resolutionCap(),
            true,
          );
          nebulaVolumes.forEach((o) => (o.visible = false));
          nebulaPoints.forEach((o) => (o.visible = true));
          renderer.render(this.scene, this.camera);
        }
      } finally {
        renderer.autoClear = clear;
        this.scene.background = sceneBackground;
        [...points, ...volumes].forEach(
          (o, i) => (o.visible = objectVisibility[i]),
        );
        this.camera.position.copy(cameraPosition);
        this.camera.lookAt(cameraTarget);
        this.camera.updateMatrixWorld();
        [...this.models.values()].forEach(
          (m, i) => (m.visible = visibility[i]),
        );
        this.background.visible = background;
      }
    };
    if (blackHole && this.lens) {
      const center = this.pose(blackHole.id).target;
      const lensCamera = this.camera.clone();
      if (!inBlackHoleFrame) {
        lensCamera.position
          .sub(center)
          .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
          .add(center);
        const target = this.controls.target
          .clone()
          .sub(center)
          .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
          .add(center);
        lensCamera.lookAt(target);
      }
      const radius = lensCamera.position.distanceTo(center);
      this.nucleusRadius = radius;
      const visibility = blackHoleVisibility(radius);
      this.nucleusVisibility = visibility;
      // No lens pass at galaxy scales: neither a shadow nor a luminous disk can
      // leave an artificial dot in the ordinary host-galaxy view.
      if (visibility <= 0) {
        renderGalaxy();
        return;
      }
      this.lens.render(
        renderer,
        this.scene,
        lensCamera,
        center,
        this.clock,
        this.quality === 'ECONOMY' || this.compactAutoQuality(),
        this.bending,
        // One compositing fade dims this host core and reveals the close-up
        // together, instead of a separate disk and background timing.
        1,
        renderGalaxy,
        visibility,
      );
    } else renderGalaxy();
  }

  private anchorLocalReverse(direction: number) {
    if (this.manualCameraMode === 'free-roam') return;
    if (
      direction < 0 &&
      !this.transit &&
      this.state.view === 'atlas' &&
      this.atlasDeparture
    ) {
      const departure = this.atlasDeparture;
      const model = this.models.get(departure.id);
      if (
        !model ||
        this.camera
          .getWorldDirection(new THREE.Vector3())
          .dot(departure.heading) < 0.998
      ) {
        // A deliberate native-touch orbit changed the return sightline.
        this.atlasDeparture = null;
      } else {
        this.controls.freeLook = false;
        this.controls.target.copy(this.localWheelPivot ?? model.position);
      }
    }
    if (
      this.localWheelPivot &&
      direction < 0 &&
      !this.transit &&
      ((this.state.view === 'atlas' && this.controls.freeLook) ||
        this.state.view === 'milky-way')
    ) {
      this.controls.freeLook = false;
      this.controls.target.copy(this.localWheelPivot);
    }
  }
  private finishTravelForInput() {
    if (this.transit && !this.transit.implicitRefocus)
      this.transit.started = performance.now() - 10000;
  }
  private interrupt() {
    if (!this.transit) return;
    // A brief automatic refocus must finish at the real center, not leave a
    // partially eased empty-space pivot when more wheel input arrives.
    if (this.transit.implicitRefocus) return;
    this.controls.freeLook = this.transit.to.freeLook ?? false;
    this.manualCameraMode = this.transit.to.manualCameraMode;
    this.state.view = this.transit.to.view;
    this.state.target = null;
    this.state.progress = 1;
    this.transit = null;
    this.arrived = true;
    this.controls.enabled = true;
  }
  private deliberateApproach(
    center: THREE.Vector3,
    tolerance: number,
    zoomDirection: number,
  ) {
    if (
      !(
        zoomDirection < 0 ||
        (this.keys.has('w') && !this.keys.has('s')) ||
        this.keys.has('+')
      ) ||
      !this.previousAtlasCamera ||
      this.camera.position.distanceTo(center) >=
        this.previousAtlasCamera.distanceTo(center) - 1e-6
    )
      return false;
    const ray = new THREE.Ray(
      this.camera.position,
      this.camera.getWorldDirection(new THREE.Vector3()),
    );
    return (
      center.clone().sub(ray.origin).dot(ray.direction) > 0 &&
      ray.distanceToPoint(center) < tolerance
    );
  }
  /** Only actual W motion can capture a new Atlas center. Rank the nearby
   * aim corridor first, so a less centered bystander does not steal the entry. */
  private captureAtlasForward(start: THREE.Vector3, now: number) {
    const end = this.camera.position;
    const traveled = end.clone().sub(start);
    const length = traveled.length();
    if (length < 1e-8) return;
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    const motion = traveled.multiplyScalar(1 / length);
    if (motion.dot(direction) < 0.999) return;
    const aim = new THREE.Ray(start, direction);
    const radius = 52;
    let target:
      | { id: string; center: THREE.Vector3; miss: number; depth: number }
      | undefined;
    for (const [id, model] of this.models) {
      const center = model.position;
      const depth = center.clone().sub(start).dot(direction);
      if (depth <= 0 || depth > length + radius + 20) continue;
      const miss = aim.distanceToPoint(center);
      if (miss >= 9) continue;
      if (
        !target ||
        miss < target.miss - 1e-6 ||
        (Math.abs(miss - target.miss) <= 1e-6 &&
          (depth < target.depth || (depth === target.depth && id < target.id)))
      )
        target = { id, center, miss, depth };
    }
    if (!target) return;
    const { id, center, depth } = target;
    if (!(
      end.distanceTo(center) < radius &&
      center.clone().sub(end).dot(direction) > 0
    )) {
      const moveRay = new THREE.Ray(start, motion);
      let step: number;
      if (start.distanceTo(center) < radius) {
        // A frame that crossed the core must retain the safe approaching side.
        step = Math.min(length * 0.01, depth * 0.1);
      } else {
        const hit = moveRay.intersectSphere(
          new THREE.Sphere(center, radius),
          new THREE.Vector3(),
        );
        if (!hit || hit.distanceTo(start) >= length) return;
        const entry = hit.distanceTo(start);
        step = entry + Math.min(1e-5, (length - entry) * 0.5);
      }
      const point = moveRay.at(step, new THREE.Vector3());
      if (
        point.distanceTo(center) >= radius ||
        center.clone().sub(point).dot(direction) <= 0
      )
        return;
      const correction = point.sub(end);
      this.camera.position.add(correction);
      this.controls.target.add(correction);
      this.camera.updateMatrixWorld();
    }
    this.beginRefocus(id as UniverseView, center, now);
    this.publish();
  }

  /** A released host cannot take the camera on a blank wheel or unaligned W.
   * Use the active wheel pointer, or the projected optical axis for keyboard
   * flight (which may differ from viewport center in an offset projection). */
  private releasedPointerAimsAt(
    center: THREE.Vector3,
    point: { x: number; y: number; at: number } | null,
    keyboardForward = false,
    approachOrigin?: THREE.Vector3,
  ) {
    if (!this.controls.freeLook || (!point && !keyboardForward)) return true;
    if (point && performance.now() - point.at > 900) return false;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.camera.updateMatrixWorld();
    const projected = center.clone();
    // A swept W can be beyond the center now; evaluate the approaching view.
    if (keyboardForward && approachOrigin)
      projected.add(this.camera.position).sub(approachOrigin);
    projected.project(this.camera);
    const aim = point
      ? new THREE.Vector2(point.x - rect.left, point.y - rect.top)
      : new THREE.Vector2(
          (1 - this.camera.projectionMatrix.elements[8]) * rect.width * 0.5,
          (1 + this.camera.projectionMatrix.elements[9]) * rect.height * 0.5,
        );
    const score = projectedCoreScore(
      projected,
      aim.x,
      aim.y,
      rect.width,
      rect.height,
    );
    return (
      score <=
      THREE.MathUtils.clamp(Math.min(rect.width, rect.height) * 0.09, 32, 72)
    );
  }

  private catchApproachOvershoot(
    zoomDirection: number,
    pointerZoom: { x: number; y: number; at: number } | null = null,
    keyboardForward = false,
  ) {
    // Atlas WASD translates through space. Only genuine approaching zoom
    // may use the sweep to catch a skipped galaxy boundary.
    if (this.state.view === 'atlas' && zoomDirection >= 0) return;
    const start = this.previousAtlasCamera;
    // W translates both endpoints, so a focused forward step can skip a tiny
    // child entry band at a slow frame cadence. Wheel-only focused orbit never
    // enters this sweep; its approved zoom/transition path stays unchanged.
    const focusedForward =
      !this.controls.freeLook &&
      this.keys.has('w') &&
      !this.keys.has('s') &&
      galaxyById(this.state.view)?.kind === 'galaxy';
    if (
      !start ||
      (!this.controls.freeLook && !focusedForward) ||
      !(zoomDirection < 0 || (this.keys.has('w') && !this.keys.has('s')))
    )
      return;
    const end = this.camera.position,
      delta = end.clone().sub(start),
      lengthSq = delta.lengthSq();
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    if (lengthSq < 1e-16 || delta.dot(direction) <= 0) return;
    const ray = new THREE.Ray(start, direction);
    const crossing = (
      center: THREE.Vector3,
      radius: number,
      tolerance: number,
    ) => {
      if (
        center.clone().sub(start).dot(direction) <= 0 ||
        ray.distanceToPoint(center) >= tolerance
      )
        return null;
      // Endpoint-based entry already handles a move that ends inside the band
      // and still faces the source. Only catch an otherwise skipped passage.
      if (
        end.distanceTo(center) < radius &&
        center.clone().sub(end).dot(direction) > 0 &&
        !(
          focusedForward &&
          radius === BLACK_HOLE_ENTER &&
          end.distanceTo(center) < 14 * BLACK_HOLE_HOST_SCALE
        )
      )
        return null;
      const offset = start.clone().sub(center),
        b = offset.dot(delta),
        c = offset.lengthSq() - radius * radius;
      const discriminant = b * b - lengthSq * c;
      if (discriminant < 0) return null;
      const enter = (-b - Math.sqrt(discriminant)) / lengthSq;
      if (enter > 1 || (c > 0 && enter < 0)) return null;
      const fraction =
        c <= 0
          ? Math.min(
              0.001,
              (start.distanceTo(center) * 0.01) / Math.sqrt(lengthSq),
            )
          : Math.min(1, enter + Math.min(1e-6, (1 - enter) * 0.5));
      return {
        fraction,
        point: start.clone().addScaledVector(delta, fraction),
      };
    };
    const hits: { fraction: number; point: THREE.Vector3; id: string }[] = [];
    if (this.state.view === 'atlas') {
      for (const [id, model] of this.models) {
        const hit = crossing(model.position, 52, 9);
        if (hit) hits.push({ ...hit, id });
      }
    } else if (galaxyById(this.state.view)?.kind === 'galaxy') {
      const host = galaxyById(this.state.view)!,
        center = this.pose(this.state.view).target;
      let aimedNebula = false;
      for (const child of galaxyCatalog.filter(
        (g) => g.parent === this.state.view,
      )) {
        const anchor =
          child.kind === 'nebula' ? nebulaHostAnchor(child, host) : center;
        const r = child.kind === 'nebula' ? nebulaRadius(child, host) : 0;
        if (
          r &&
          anchor.clone().sub(start).dot(direction) > 0 &&
          ray.distanceToPoint(anchor) < r * 1.5 &&
          ray.distanceToPoint(anchor) < ray.distanceToPoint(center) - 1e-6
        )
          aimedNebula = true;
        const hit = this.releasedPointerAimsAt(
          anchor,
          r ? null : pointerZoom,
          keyboardForward,
          start,
        )
          ? crossing(anchor, r ? r * 4.5 : BLACK_HOLE_ENTER, r ? r * 1.5 : 0.3)
          : null;
        if (hit) hits.push({ ...hit, id: child.id });
      }
      if (
        !hits.length &&
        !aimedNebula &&
        this.controls.freeLook &&
        this.manualCameraMode !== 'free-roam'
      ) {
        const hit = this.releasedPointerAimsAt(
          center,
          pointerZoom,
          keyboardForward,
          start,
        )
          ? crossing(center, 52, 9)
          : null;
        if (hit) hits.push({ ...hit, id: this.state.view });
      }
    }
    const hit = hits.sort(
      (a, b) =>
        a.fraction - b.fraction || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )[0];
    if (hit) {
      const correction = hit.point.clone().sub(this.camera.position);
      this.camera.position.copy(hit.point);
      this.controls.target.add(correction);
      this.camera.updateMatrixWorld();
      // Navigation capture only: discard the skipped remainder, never create a
      // solid galaxy/cloud boundary. New input queues through center acquisition.
      this.pendingWheel = 0;
    }
  }
  private beginRefocus(
    view: UniverseView,
    center: THREE.Vector3,
    now: number,
    departure = this.snapshot(),
    recordHistory = false,
  ) {
    if (view !== 'atlas') this.atlasDeparture = null;
    if (view !== 'milky-way') this.localWheelPivot = null;
    const from = this.snapshot(),
      history = [...this.history];
    if (recordHistory) this.history = [...this.history.slice(-15), departure];
    this.pickGesture.cancel();
    this.controls.cancelPointerGesture();
    this.controls.freeLook = false;
    this.manualCameraMode = undefined;
    this.controls.enabled = false;
    this.state.target = view;
    this.state.progress = 0;
    // Existing flight ownership, but a 200 ms look-only handoff. An exact
    // center owns rotation before queued dolly resumes, in the destination's
    // current coordinate frame. No collision sphere or core barrier is added.
    this.transit = {
      from,
      departure,
      to: {
        ...from,
        view,
        target: center.clone(),
        freeLook: false,
        manualCameraMode: undefined,
      },
      started: now,
      history,
      localScale: false,
      nucleusScale: false,
      nebulaScale: false,
      targetNucleus: false,
      handoffToLocal: false,
      atlasDefault: false,
      implicitRefocus: true,
    };
    this.detail(view);
  }
  private wheel = (e: WheelEvent) => {
    if (!this.active || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const pixels = wheelPixels(e.deltaY, e.deltaMode, e.ctrlKey);
    if (!pixels) return;
    // Chromium represents a trackpad pinch as ctrl+wheel: its coordinates
    // are not an orbit pivot. Keep ordinary wheel and deliberate pan intact.
    if (e.ctrlKey) this.controls.reacquirePinchOrbitCenter();
    const direction = Math.sign(pixels),
      now = performance.now();
    const beginning =
      direction !== this.lastWheelDirection || now - this.lastWheelAt > 320;
    if (this.lastWheelType !== e.ctrlKey) this.pendingWheel = 0;
    this.lastWheelType = e.ctrlKey;
    this.lastWheelDirection = direction;
    this.lastWheelAt = now;
    this.wheelPoint = { x: e.clientX, y: e.clientY };
    // Finish an authored trip in its destination frame before applying
    // manual input. A partial nucleus/host pose uses a different scale.
    this.finishTravelForInput();
    if (
      beginning &&
      direction < 0 &&
      this.state.view === 'atlas' &&
      !this.transit &&
      this.manualCameraMode !== 'free-roam'
    ) {
      const hovered = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('[data-galaxy-route]')
        ?.getAttribute('data-galaxy-route');
      const model = hovered && this.models.get(hovered);
      const p = this.atlasDeparture?.point;
      const retarget =
        !this.atlasDeparture ||
        !p ||
        Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8;
      if (model && (retarget || hovered === this.atlasDeparture?.id)) {
        if (retarget) this.atlasDeparture = null;
        if (hovered !== 'milky-way') this.localWheelPivot = null;
        this.controls.freeLook = false;
        this.controls.target.copy(
          (hovered === 'milky-way' && this.localWheelPivot) || model.position,
        );
      }
    }
    this.anchorLocalReverse(direction);
    if (
      !this.localWheelPivot &&
      !this.controls.freeLook &&
      !this.transit?.implicitRefocus &&
      this.state.view === 'milky-way' &&
      e.deltaY < 0 &&
      this.controls.getDistance() > 2 &&
      Math.abs(this.pendingWheel) < 0.1
    ) {
      const rect = this.canvas.getBoundingClientRect(),
        ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((e.clientY - rect.top) / rect.height) * 2,
        ),
        this.camera,
      );
      const hit = ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        new THREE.Vector3(),
      );
      const label = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('[data-galaxy-route]')
        ?.getAttribute('data-galaxy-route');
      if (label === 'sgr-a' || label === 'sun' || (hit && hit.length() < 6.5)) {
        if (
          label === 'sgr-a' ||
          (label !== 'sun' && hit && Math.hypot(hit.x, hit.z) < 0.65)
        ) {
          this.sunRoute = false;
          this.controls.target.set(0, 0, 0);
        } else {
          this.sunRoute = true;
          this.controls.target.fromArray(SUN_ANCHOR);
        }
      }
    }
    this.pendingWheel = queueZoom(this.pendingWheel, pixels);
    this.pendingPointerZoom = this.pendingWheel
      ? { x: e.clientX, y: e.clientY, at: now }
      : null;
  };
  private toggleCameraMode() {
    if (this.transit) return;
    this.keys.clear();
    this.pickGesture.cancel();
    this.controls.cancelPointerGesture();
    this.pendingWheel = 0;
    this.pendingPointerZoom = null;
    this.atlasForwardPending = false;
    this.atlasDeparture = null;
    this.localWheelPivot = null;
    if (!this.controls.freeLook) {
      // A mode switch does not leave the selected view or move either endpoint.
      this.controls.freeLook = true;
      this.manualCameraMode = 'free-roam';
    } else {
      const anchor = this.pose(this.state.view).target;
      this.controls.freeLook = false;
      this.manualCameraMode = 'orbit';
      if (anchor.distanceToSquared(this.camera.position) > 1e-18) {
        // Re-anchor immediately from the current eye, without a flight or zoom.
        this.controls.target.copy(anchor);
        this.camera.lookAt(anchor);
        this.camera.updateMatrixWorld();
      }
    }
    this.publish();
  }
  command(command: GalaxyCommand) {
    if (!this.active) return;
    const { action } = command;
    if (action === 'toggle-orbit') {
      this.toggleCameraMode();
      return;
    }
    if (action === 'quality') {
      this.quality =
        command.quality ??
        (this.quality === 'AUTO'
          ? 'DETAIL'
          : this.quality === 'DETAIL'
            ? 'ECONOMY'
            : 'AUTO');
      this.publish();
      return;
    }
    if (action === 'lensing') {
      this.bending = !this.bending;
      this.publish();
      return;
    }
    if (action !== 'closer' && action !== 'farther') {
      this.localWheelPivot = null;
      this.atlasDeparture = null;
    }
    if (action === 'exit') {
      this.active = false;
      this.exit();
      return;
    }
    // Repeated explicit returns must not restart or reverse the same route.
    if (this.transit?.returnAction === action) return;
    if (action === 'back' && this.transit) {
      this.command({ sequence: 0, action: 'cancel' });
      return;
    }
    if (action === 'cancel') {
      this.pendingWheel = 0;
      this.pendingPointerZoom = null;
      this.atlasForwardPending = false;
      if (this.state.entryReturn && !this.transit) {
        this.active = false;
        this.exit();
        return;
      }
      if (!this.arrived) {
        this.active = false;
        this.exit();
        return;
      }
      if (this.transit) {
        const t = this.transit;
        if (t.implicitRefocus) this.keys.clear();
        this.history = t.history;
        this.state.view = t.departure.view;
        this.camera.position.copy(t.departure.position);
        this.controls.target.copy(t.departure.target);
        this.camera.up.copy(t.departure.up);
        this.controls.freeLook = t.departure.freeLook ?? false;
        this.manualCameraMode = t.departure.manualCameraMode;
        this.projectionOffsetWeight =
          t.departure.projectionOffsetWeight ??
          (t.departure.view === 'atlas' ? 0 : 1);
        this.preserveCameraUp = true;
        this.controls.clearMotion();
        const restored = galaxyById(t.departure.view);
        this.controls.minDistance =
          restored?.kind === 'black-hole'
            ? 14
            : restored?.kind === 'nebula' && restored.parent
              ? Math.max(
                  1e-8,
                  nebulaRadius(restored, galaxyById(restored.parent)!) * 0.08,
                )
              : 0.00001;
        this.state.target = null;
        this.controls.maxDistance = this.manualDistanceLimit();
        this.transit = null;
        this.detail(this.state.view);
      }
      this.state.target = null;
      this.state.progress = 1;
      this.controls.enabled = true;
      this.controls.update();
      this.publish();
      return;
    }
    if (action === 'closer' || action === 'farther') {
      this.finishTravelForInput();
      const step = action === 'closer' ? -ZOOM_TAP_PIXELS : ZOOM_TAP_PIXELS;
      this.pendingPointerZoom = null;
      this.pendingWheel = queueZoom(this.pendingWheel, step);
      return;
    }
    const replacingFlight = Boolean(this.transit);
    const departure = this.transit?.departure ?? this.snapshot();
    this.pendingWheel = 0;
    this.pendingPointerZoom = null;
    this.atlasForwardPending = false;
    this.state.entryReturn = false;
    if (this.transit) {
      this.history = this.transit.history;
      this.interrupt();
    }
    if (action === 'back' && !this.history.length) {
      this.active = false;
      this.exit();
      return;
    }
    const previousHistory = [...this.history],
      from = this.snapshot();
    const view =
      action === 'wider'
        ? widerView(this.state.view)
        : action === 'reset' || action === 'earth-view' || action === 'sun'
          ? this.state.view
          : (command.id ?? 'milky-way');
    const to = action === 'back' ? this.history.pop()! : this.pose(view);
    if (action === 'sun') {
      to.view = 'milky-way';
      to.target.fromArray(SUN_ANCHOR);
      to.up.copy(galaxyFrameUp(0));
      const direction = this.camera.position.clone().sub(to.target).normalize();
      to.position.copy(to.target).addScaledVector(direction, BRIDGE_IN * 0.75);
      this.sunRoute = true;
    }
    if (action === 'earth-view') {
      const g = galaxyById(view);
      if (g?.kind === 'nebula') {
        const pose = this.pose(g.id);
        to.position.copy(pose.position);
        to.target.copy(pose.target);
      } else if (g?.orientation) {
        const ra = (g.raDeg * Math.PI) / 180,
          d = (g.decDeg * Math.PI) / 180;
        to.position
          .copy(to.target)
          .add(
            new THREE.Vector3(
              -Math.cos(d) * Math.cos(ra),
              -Math.sin(d),
              Math.cos(d) * Math.sin(ra),
            )
              .applyQuaternion(localFrameRotation)
              .multiplyScalar(25),
          );
      }
    }
    if (
      action !== 'back' &&
      action !== 'reset' &&
      action !== 'earth-view' &&
      departure.view !== to.view
    )
      this.history = [...this.history.slice(-15), departure];
    const fromHole = galaxyById(from.view)?.kind === 'black-hole';
    const toHole = galaxyById(to.view)?.kind === 'black-hole';
    if (fromHole !== toHole || (fromHole && from.view !== to.view)) {
      if (fromHole) {
        const anchor = this.pose(from.view).target;
        from.position
          .sub(anchor)
          .multiplyScalar(BLACK_HOLE_HOST_SCALE)
          .add(anchor);
        from.target
          .sub(anchor)
          .multiplyScalar(BLACK_HOLE_HOST_SCALE)
          .add(anchor);
      }
      if (toHole) {
        const anchor = this.pose(to.view).target;
        from.position
          .sub(anchor)
          .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
          .add(anchor);
        from.target
          .sub(anchor)
          .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
          .add(anchor);
      }
    }
    this.controls.freeLook = false;
    this.manualCameraMode = undefined;
    this.previousAtlasCamera = null;
    this.previousAtlasRadius = null;
    this.controls.clearMotion();
    if (
      galaxyById(from.view)?.kind === 'nebula' ||
      galaxyById(to.view)?.kind === 'nebula'
    )
      this.preserveCameraUp = true;
    // Nominal catalog anchor, captured once. Camera pose remains untouched.
    const flightOrigin =
      from.view === 'milky-way' &&
      this.sunRoute &&
      from.position.distanceTo(new THREE.Vector3().fromArray(SUN_ANCHOR)) <
        BRIDGE_OUT
        ? 'solar-reference'
        : from.view;
    const flightReadout =
      action === 'visit' && !replacingFlight
        ? catalogFlightReference(flightOrigin, to.view)
        : undefined;
    this.state.target = to.view;
    this.state.progress = 0;
    this.transit = {
      flightReadout,
      namedGalaxyVisit:
        action === 'visit' &&
        from.view !== to.view &&
        (from.view === 'atlas' || galaxyById(from.view)?.kind === 'galaxy') &&
        galaxyById(to.view)?.kind === 'galaxy',
      from,
      departure,
      to,
      started: performance.now(),
      history: previousHistory,
      nucleusScale: Boolean(
        toHole || (fromHole && galaxyById(from.view)?.parent === to.view),
      ),
      targetNucleus: Boolean(toHole),
      nebulaScale:
        galaxyById(from.view)?.kind === 'nebula' ||
        galaxyById(to.view)?.kind === 'nebula',
      handoffToLocal: action === 'sun',
      returnAction:
        action === 'back' || action === 'wider' || action === 'sun'
          ? action
          : undefined,
      atlasDefault: to.view === 'atlas' && action !== 'back',
      retainAtlasContext:
        action === 'visit' &&
        from.view === 'atlas' &&
        galaxyById(to.view)?.kind === 'galaxy',
      localScale:
        action === 'sun' ||
        (to.view === 'milky-way' &&
          from.position.distanceTo(new THREE.Vector3().fromArray(SUN_ANCHOR)) <
            BRIDGE_OUT),
    };
    if (this.transit.atlasDefault) {
      this.canvas.dataset.atlasCommandAspect = String(this.camera.aspect);
      this.canvas.dataset.atlasCommandRadius = String(
        to.position.distanceTo(to.target),
      );
    }
    this.scrollEntry = false;
    this.detail(to.view);
    this.controls.enabled = false;
    this.keys.clear();
    this.publish();
  }
  update(now: number, paused: boolean, width: number, height: number) {
    // Retain the current camera and any flight in place while browsing.
    // Do not change Pause Motion or replay held keys, wheel or drag inertia.
    if (document.querySelector('.app-shell.galaxy-active.mode-catalog')) {
      if (this.catalogHeldAt === null) {
        this.catalogHeldAt = Math.max(
          this.lastNow || now,
          this.transit?.started ?? 0,
        );
        this.blur();
        this.controls.cancelPointerGesture();
        this.controls.enabled = false;
      }
      this.pacingRawDeltaMs = this.pacingClockDeltaMs = 0;
      this.lastNow = now;
      return;
    }
    if (this.catalogHeldAt !== null) {
      if (this.transit && this.transit.started <= this.catalogHeldAt)
        this.transit.started += now - this.catalogHeldAt;
      this.catalogHeldAt = null;
    }
    const pacingBefore = this.clock;
    this.pacingRawDeltaMs = Math.max(0, now - (this.lastNow || now));
    const dt = Math.min(
      0.05,
      Math.max(0, (now - (this.lastNow || now)) / 1000),
    );
    this.lastNow = now;
    this.reduced =
      paused || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!this.reduced && !document.hidden) this.clock += dt;
    this.pacingClockDeltaMs = (this.clock - pacingBefore) * 1000;
    const oldAspect = this.camera.aspect;
    this.camera.aspect = width / Math.max(1, height);
    if (
      !this.transit &&
      this.state.view === 'atlas' &&
      Math.abs(oldAspect - this.camera.aspect) > 1e-6
    ) {
      this.canvas.dataset.atlasResizeOldAspect = String(oldAspect);
      this.canvas.dataset.atlasResizeNewAspect = String(this.camera.aspect);
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.multiplyScalar(
        atlasFrameDistance(this.camera.aspect) / atlasFrameDistance(oldAspect),
      );
      this.camera.position.copy(this.controls.target).add(offset);
    }
    this.camera.far = Math.max(
      2000,
      this.manualDistanceLimit() + ATLAS_EXTENT * 2,
    );
    // Only an explicit flight changes off-axis framing. A distance/LOD handoff
    // keeps the exact projection, including on narrow screens and interruption.
    if (this.transit) {
      const { from, to } = this.transit;
      this.projectionOffsetWeight = THREE.MathUtils.lerp(
        from.projectionOffsetWeight ?? (from.view === 'atlas' ? 0 : 1),
        to.projectionOffsetWeight ?? (to.view === 'atlas' ? 0 : 1),
        this.state.progress,
      );
    }
    const atlasOffsetWeight = this.projectionOffsetWeight;
    if (width < 700 && atlasOffsetWeight > 0)
      this.camera.setViewOffset(
        width,
        height,
        0,
        height * 0.13 * this.bridge() * atlasOffsetWeight,
        width,
        height,
      );
    else this.camera.clearViewOffset();
    this.camera.near = Math.min(
      0.005,
      Math.max(0.0000001, this.controls.getDistance() * 0.001),
    );
    this.camera.updateProjectionMatrix();
    this.controls.enableDamping = !this.reduced;
    // Scripted black-hole approaches use a different display frame, so their
    // legitimate far-away poses must not be clipped by the manual orbit limit.
    this.controls.maxDistance = this.transit
      ? Infinity
      : this.manualDistanceLimit();
    const current = this.state.target ?? this.state.view;
    const currentRecord = galaxyById(current);
    const nebulaSize =
      currentRecord?.kind === 'nebula' && currentRecord.parent
        ? nebulaRadius(currentRecord, galaxyById(currentRecord.parent)!)
        : 0;
    this.controls.minDistance =
      galaxyById(current)?.kind === 'black-hole' && !this.transit
        ? 14
        : nebulaSize
          ? Math.max(1e-8, nebulaSize * 0.08)
          : 0.00001;
    this.frameZoomIntent = 0;
    let manualZoomDirection = 0;
    let pointerZoom: { x: number; y: number; at: number } | null = null;
    if (
      this.pendingWheel !== 0 &&
      !this.transit &&
      !document.querySelector('dialog[open]')
    ) {
      const { applied: step, pending } = smoothWheelStep(
        this.pendingWheel,
        this.pacingRawDeltaMs / 1000,
        this.reduced,
      );
      manualZoomDirection = Math.sign(step);
      if (manualZoomDirection < 0) pointerZoom = this.pendingPointerZoom;
      this.pendingWheel = pending;
      if (!pending) this.pendingPointerZoom = null;
      if (this.controls.freeLook) {
        // Same adapter path as native pinch/middle-dolly and +/- keys. Both
        // endpoints translate, rather than zooming about the abandoned galaxy.
        this.controls.dollyOut(Math.exp(-step * ZOOM_LOG_PER_PIXEL));
      } else {
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.setLength(
          Math.max(
            this.controls.minDistance,
            Math.min(
              this.manualDistanceLimit(),
              offset.length() * Math.exp(step * ZOOM_LOG_PER_PIXEL),
            ),
          ),
        );
        this.camera.position.copy(this.controls.target).add(offset);
      }
    }

    let completedTransit = false;
    if (this.transit) {
      const t = this.transit,
        p = transitionFraction(
          // Explicit returns finish at 480 ms or on the first frame after a stall.
          now - t.started,
          this.reduced,
          t.returnAction
            ? 480
            : t.implicitRefocus
              ? 200
              : t.localScale
                ? 3600
                : t.namedGalaxyVisit
                  ? 5400
                  : 2400,
        ),
        e = p * p * (3 - 2 * p);
      this.camera.position.lerpVectors(t.from.position, t.to.position, e);
      this.controls.target.lerpVectors(t.from.target, t.to.target, e);
      if (t.localScale) {
        const sun = new THREE.Vector3().fromArray(SUN_ANCHOR),
          a = t.from.position.clone().sub(sun),
          b = t.to.position.clone().sub(sun);
        const radius = Math.exp(
          THREE.MathUtils.lerp(
            Math.log(Math.max(0.000000001, a.length())),
            Math.log(Math.max(0.000000001, b.length())),
            e,
          ),
        );
        const direction = a.normalize().lerp(b.normalize(), e).normalize();
        this.camera.position.copy(sun).addScaledVector(direction, radius);
      }
      if (t.nucleusScale || t.nebulaScale) {
        const anchor = this.pose(t.to.view).target,
          a = t.from.position.clone().sub(anchor),
          b = t.to.position.clone().sub(anchor);
        const radius = Math.exp(
          THREE.MathUtils.lerp(
            Math.log(Math.max(0.000000001, a.length())),
            Math.log(Math.max(0.000000001, b.length())),
            p,
          ),
        );
        if (t.targetNucleus || galaxyById(t.to.view)?.kind === 'nebula') {
          const aim = THREE.MathUtils.smoothstep(p, 0, 0.3);
          this.controls.target.lerpVectors(t.from.target, t.to.target, aim);
        }
        this.camera.position
          .copy(anchor)
          .add(
            a
              .normalize()
              .lerp(b.normalize(), e)
              .normalize()
              .multiplyScalar(radius),
          );
      }
      if (t.nebulaScale) {
        this.camera.position.copy(
          nebulaTransitionPosition(
            t.from.position,
            t.to.position,
            t.to.target,
            e,
          ),
        );
      }
      if (
        !t.localScale &&
        !t.nucleusScale &&
        !t.nebulaScale &&
        !(t.returnAction === 'wider' && t.to.view === 'atlas') &&
        t.from.view !== t.to.view
      )
        this.camera.position.y +=
          Math.sin(p * Math.PI) *
          Math.min(20, t.from.position.distanceTo(t.to.position) * 0.12);
      const scenicGalaxyVisit = t.namedGalaxyVisit && !t.localScale;
      if (scenicGalaxyVisit && p > 0 && p < 1) {
        // Aim the real scene early so a long route is an approach, not a
        // prolonged look across the empty midpoint between two targets.
        const arrival = t.to.position.clone().sub(t.to.target);
        const incoming = t.from.position.clone().sub(t.to.target);
        const arrivalRadius = arrival.length();
        const departureRadius = incoming.length();
        const fromRadial =
          departureRadius > 1e-7
            ? incoming.normalize()
            : arrival.clone().normalize();
        const toRadial = arrival.normalize();
        const arc = new THREE.Quaternion().setFromUnitVectors(
          fromRadial,
          toRadial,
        );
        // Dolly first, then arc into the authored arrival side. The radius is
        // always bounded by the endpoints, so a close pair cannot cross the
        // target core and whip around behind it.
        const turn = THREE.MathUtils.smoothstep(p, 0.24, 1);
        const partialArc = new THREE.Quaternion().slerp(arc, turn);
        const cruise = 1 - (1 - e) * (1 - e);
        const radius = Math.exp(
          THREE.MathUtils.lerp(
            Math.log(Math.max(1e-7, departureRadius)),
            Math.log(arrivalRadius),
            cruise,
          ),
        );
        this.camera.position
          .copy(t.to.target)
          .addScaledVector(
            fromRadial.clone().applyQuaternion(partialArc),
            radius,
          );
        const incomingUp = t.to.up.clone().applyQuaternion(arc.invert());
        // Transport the arrival up-axis along the same arc to avoid a world-up
        // pole flip even on routes that pass directly above or below the core.
        const aim = THREE.MathUtils.smoothstep(p, 0, 0.24);
        if (aim < 1) {
          // The desired arrival bearing is constant through this turn. Using
          // the moving eye to recompute it can flip the quaternion's chosen
          // hemisphere when starting exactly opposite to the destination.
          const bearingEye = t.to.target.clone().add(fromRadial);
          const frame = interpolateCameraFrame(
            t.from,
            { position: bearingEye, target: t.to.target, up: incomingUp },
            this.camera.position,
            aim,
          );
          const focusDistance = THREE.MathUtils.lerp(
            t.from.position.distanceTo(t.from.target),
            radius,
            aim,
          );
          this.camera.up.copy(frame.up);
          this.controls.target
            .copy(this.camera.position)
            .addScaledVector(
              frame.target.sub(this.camera.position).normalize(),
              focusDistance,
            );
        } else {
          this.camera.up.copy(incomingUp.applyQuaternion(partialArc));
          this.controls.target.copy(t.to.target);
        }
      } else if (this.preserveCameraUp) {
        const frame = interpolateCameraFrame(
          t.from,
          t.to,
          this.camera.position,
          e,
        );
        this.camera.up.copy(frame.up);
        this.controls.target.copy(frame.target);
      }
      // A host pullback is the exact reverse of its approach, anchored to
      // the cloud on both paths. Do not abandon a tiny source in the first step.
      const fromRecord = galaxyById(t.from.view),
        toRecord = galaxyById(t.to.view);
      const outward =
        fromRecord?.kind === 'nebula' && fromRecord.parent === t.to.view;
      const inward =
        toRecord?.kind === 'nebula' && toRecord.parent === t.from.view;
      if ((outward || inward) && !t.implicitRefocus) {
        const frame = nebulaHostTransition(
          outward ? t.from : t.to,
          outward ? t.to : t.from,
          outward ? e : 1 - e,
        );
        this.camera.position.copy(frame.position);
        this.controls.target.copy(frame.target);
        this.camera.up.copy(frame.up);
      }
      this.state.progress = p;
      if (p === 1) {
        // Explicit default routes revalidate a possibly stale entry viewport.
        // Back restores its saved pose exactly; free user navigation never enters here.
        if (t.atlasDefault) {
          const radius = atlasBrowseDistance(this.camera.aspect);
          this.canvas.dataset.atlasArrivalAspect = String(this.camera.aspect);
          this.canvas.dataset.atlasArrivalExpectedRadius = String(radius);
          this.camera.position
            .copy(t.to.target)
            .add(new THREE.Vector3(145, 130, 280).setLength(radius));
          this.controls.target.copy(t.to.target);
        }
        completedTransit = true;
        this.completedFlightReadout = t.flightReadout;
        this.arrived = true;
        this.controls.freeLook = t.to.freeLook ?? false;
        this.manualCameraMode = t.to.manualCameraMode;
        this.projectionOffsetWeight =
          t.to.projectionOffsetWeight ?? (t.to.view === 'atlas' ? 0 : 1);
        this.state.view = t.to.view;
        this.state.target = null;
        this.transit = null;
        this.controls.enabled = true;
        if (t.handoffToLocal) {
          // A Sun-neighborhood command is a complete route, not a preview that
          // leaves the user just outside the handoff waiting for another scroll.
          this.active = false;
          this.exit(true, this.pendingWheel);
          return;
        }
      }
    } else if (!document.querySelector('dialog[open]')) {
      this.moveCamera(dt, this.keys, this.pacingRawDeltaMs / 1000);
      const zoomDirection =
        this.controls.consumeZoomDirection() || manualZoomDirection;
      this.frameZoomIntent = zoomDirection;
      const keyboardForward =
        zoomDirection === 0 && this.keys.has('w') && !this.keys.has('s');
      const atlasForward = this.atlasForwardPending;
      this.atlasForwardPending = false;
      if (
        atlasForward &&
        !zoomDirection &&
        this.state.view === 'atlas' &&
        this.controls.freeLook &&
        this.previousAtlasCamera
      )
        this.captureAtlasForward(this.previousAtlasCamera, now);
      this.catchApproachOvershoot(zoomDirection, pointerZoom, keyboardForward);
      const anchor = this.pose(this.state.view).target;
      // Enforce the outer atlas boundary in place. A scripted reset can be
      // interrupted before it re-enters the allowed radius, recursively eating
      // every fresh reverse pulse. Keep both sightline endpoints together.
      const limit = Math.max(850, this.manualDistanceLimit() * 1.2);
      const radial = this.camera.position.clone().sub(anchor);
      if (this.state.view === 'atlas' && radial.lengthSq() > limit * limit) {
        const correction = radial
          .setLength(limit)
          .add(anchor)
          .sub(this.camera.position);
        this.camera.position.add(correction);
        this.controls.target.add(correction);
        this.controls.clearMotion();
        if (this.pendingWheel > 0) this.pendingWheel = 0;
      }
      if (
        this.state.view !== 'atlas' &&
        this.camera.position.distanceTo(anchor) >
          (nebulaSize ? nebulaSize * 18 : BLACK_HOLE_EXIT)
      ) {
        const old = this.state.view;
        if (galaxyById(old)?.kind === 'black-hole') {
          this.camera.position
            .sub(anchor)
            .multiplyScalar(BLACK_HOLE_HOST_SCALE)
            .add(anchor);
          this.controls.minDistance = 0.00001;
          this.controls.target
            .sub(anchor)
            .multiplyScalar(BLACK_HOLE_HOST_SCALE)
            .add(anchor);
        }
        this.state.view = widerView(old);
        if (this.state.view === 'atlas') {
          this.atlasDeparture =
            (!this.controls.freeLook || this.localWheelPivot) &&
            this.models.has(old)
              ? {
                  id: old,
                  heading: this.camera.getWorldDirection(new THREE.Vector3()),
                  point: this.wheelPoint,
                }
              : null;
        }
        // A host/atlas label describes context, not a new orbit lock around the
        // abandoned child. Explicit refocus will establish a canonical pivot.
        this.controls.clearMotion();
        this.controls.freeLook = true;
        this.manualCameraMode = undefined;
        this.state.target = null;
        this.state.progress = 1;
        this.state.entryReturn = false;
        this.scrollEntry = false;
        this.sunRoute = false;
        this.detail(this.state.view);
        this.publish();
      } else if (this.state.view === 'atlas' && !this.transit) {
        const sightline = this.controls.freeLook
          ? new THREE.Ray(
              this.camera.position.clone(),
              this.camera.getWorldDirection(new THREE.Vector3()),
            )
          : null;
        const nearest = sightline
          ? [...this.models.entries()]
              .filter(
                ([, model]) =>
                  model.position.distanceTo(this.camera.position) < 52 &&
                  model.position
                    .clone()
                    .sub(sightline.origin)
                    .dot(sightline.direction) > 0 &&
                  sightline.distanceToPoint(model.position) < 9,
              )
              .sort(
                (a, b) =>
                  sightline.distanceToPoint(a[1].position) -
                    sightline.distanceToPoint(b[1].position) ||
                  a[1].position.distanceTo(this.camera.position) -
                    b[1].position.distanceTo(this.camera.position) ||
                  (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
              )[0]
          : [...this.models.entries()].sort(
              (a, b) =>
                a[1].position.distanceTo(this.controls.target) -
                b[1].position.distanceTo(this.controls.target),
            )[0];
        if (
          nearest &&
          zoomDirection < 0 &&
          (sightline ||
            atlasApproachIntent(
              this.previousAtlasRadius,
              this.controls.getDistance(),
              false,
              this.keys.has('+'),
            )) &&
          nearest[1].position.distanceTo(this.camera.position) < 52 &&
          (sightline ||
            nearest[1].position.distanceTo(this.controls.target) < 9) &&
          this.previousAtlasCamera &&
          nearest[1].position.distanceTo(this.camera.position) <
            nearest[1].position.distanceTo(this.previousAtlasCamera) - 1e-6
        ) {
          this.beginRefocus(
            nearest[0] as UniverseView,
            nearest[0] === 'milky-way' && this.localWheelPivot
              ? this.localWheelPivot
              : nearest[1].position,
            now,
          );
          this.publish();
        }
      } else {
        const nearbyNebula = galaxyCatalog.find((g) => {
          if (g.kind !== 'nebula' || g.parent !== this.state.view) return false;
          const host = galaxyById(g.parent)!;
          const center = nebulaHostAnchor(g, host),
            radius = nebulaRadius(g, host);
          return (
            this.camera.position.distanceTo(center) < radius * 4.5 &&
            this.releasedPointerAimsAt(center, null, keyboardForward) &&
            this.deliberateApproach(center, radius * 1.5, zoomDirection)
          );
        });
        if (nearbyNebula) {
          const host = galaxyById(nearbyNebula.parent!)!;
          this.beginRefocus(
            nearbyNebula.id,
            nebulaHostAnchor(nearbyNebula, host),
            now,
            this.snapshot(),
            true,
          );
          this.publish();
        }
        const child = galaxyCatalog.find(
          (g) => g.kind === 'black-hole' && g.parent === this.state.view,
        );
        const distance = this.camera.position.distanceTo(anchor);
        if (
          !this.transit &&
          child &&
          distance < BLACK_HOLE_ENTER &&
          distance < this.previousCenterDistance &&
          this.releasedPointerAimsAt(anchor, pointerZoom, keyboardForward) &&
          this.deliberateApproach(anchor, 0.3, zoomDirection)
        ) {
          const departure = this.snapshot();
          this.camera.position
            .sub(anchor)
            .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
            .add(anchor);
          this.controls.target
            .sub(anchor)
            .multiplyScalar(1 / BLACK_HOLE_HOST_SCALE)
            .add(anchor);
          this.beginRefocus(child.id, anchor, now, departure, true);
          this.controls.minDistance = 14;
          this.publish();
        }
        if (
          !this.transit &&
          this.controls.freeLook &&
          this.manualCameraMode !== 'free-roam' &&
          galaxyById(this.state.view)?.kind === 'galaxy' &&
          distance < 52 &&
          this.releasedPointerAimsAt(anchor, pointerZoom, keyboardForward) &&
          this.deliberateApproach(anchor, 9, zoomDirection)
        ) {
          // A clearly aimed child gets first refusal even outside its entry
          // radius; do not recenter the host and steal a nebula approach.
          const ray = new THREE.Ray(
            this.camera.position,
            this.camera.getWorldDirection(new THREE.Vector3()),
          );
          const hostMiss = ray.distanceToPoint(anchor);
          const aimingAtChild = galaxyCatalog.some((g) => {
            if (g.kind !== 'nebula' || g.parent !== this.state.view)
              return false;
            const host = galaxyById(g.parent)!,
              center = nebulaHostAnchor(g, host);
            return (
              this.deliberateApproach(
                center,
                nebulaRadius(g, host) * 1.5,
                zoomDirection,
              ) && ray.distanceToPoint(center) < hostMiss - 1e-6
            );
          });
          if (!aimingAtChild) {
            this.beginRefocus(this.state.view, anchor, now);
            this.publish();
          }
        }
        this.previousCenterDistance = distance;
      }
    } else this.keys.clear();
    this.controls.enabled =
      !this.transit && !document.querySelector('dialog[open]');
    // Do not let OrbitControls reconstruct or polar-clamp a scripted flight.
    if (!this.transit) this.controls.update();
    this.previousAtlasCamera = this.camera.position.clone();
    this.previousAtlasRadius = this.controls.getDistance();
    const active = this.state.target ?? this.state.view,
      isBH = galaxyById(active)?.kind === 'black-hole';
    if (isBH && !this.transit) {
      const center = this.pose(active).target,
        offset = this.camera.position.clone().sub(center);
      if (offset.length() < 14) {
        if (offset.lengthSq() < 1e-10) offset.set(0, 0, 1);
        const bounded = center.clone().add(offset.setLength(14));
        if (this.controls.freeLook)
          this.controls.target.add(bounded.clone().sub(this.camera.position));
        this.camera.position.copy(bounded);
        this.camera.lookAt(this.controls.target);
      }
    }
    this.background.visible = !isBH;
    const activeRecord = galaxyById(active);
    for (const [id, model] of this.nebulaModels) {
      const record = model.userData.record as GalaxyRecord;
      model.visible =
        !isBH &&
        (id === active ||
          record.parent === active ||
          id === this.transit?.from.view);
      model.traverse((o) => {
        const material = (o as THREE.Mesh).material as
          THREE.ShaderMaterial | undefined;
        if (material?.uniforms?.samples)
          material.uniforms.samples.value =
            this.quality === 'DETAIL'
              ? 112
              : this.quality === 'ECONOMY'
                ? 48
                : this.compactAutoQuality()
                  ? 56
                  : 88;
      });
    }
    const focal = [...this.models.values()].sort(
      (a, b) =>
        a.position.distanceToSquared(this.controls.target) -
        b.position.distanceToSquared(this.controls.target),
    )[0];
    const isolate =
      focal && focal.position.distanceTo(this.controls.target) < 10;
    const context = THREE.MathUtils.smoothstep(
      this.controls.getDistance(),
      50,
      64,
    );

    for (const [id, m] of this.models) {
      const fade = !isolate || m === focal ? 1 : context;
      m.visible = !isBH && fade > 0.001;
      // Sun remains fixed in the adopted Galactic frame. Other galaxies rotate illustratively.
      (m.userData.spin as THREE.Group).rotation.y =
        id === 'milky-way' ? 0 : this.clock * 0.009;
      const distance = this.camera.position.distanceTo(m.position);
      m.traverse((o) => {
        const mat = (o as THREE.Points).material as
          THREE.ShaderMaterial | undefined;
        if (mat?.uniforms?.detailOpacity)
          mat.uniforms.detailOpacity.value = galaxyStarTailOpacity(distance);
        if (mat?.uniforms?.opacity) mat.uniforms.opacity.value = 0.48 * fade;
        if (mat?.uniforms?.fade) mat.uniforms.fade.value = fade;
        if (mat?.uniforms?.samples)
          mat.uniforms.samples.value = !m.userData.detail
            ? this.compact
              ? 16
              : 24
            : this.quality === 'DETAIL'
              ? 72
              : this.quality === 'ECONOMY'
                ? 32
                : this.compactAutoQuality()
                  ? 48
                  : 60;
        if (o instanceof THREE.Points)
          o.geometry.setDrawRange(
            0,
            galaxyStarDrawCount(
              o.geometry.getAttribute('position').count,
              distance,
            ),
          );
      });
    }
    const sunDistance = this.camera.position.distanceTo(
      new THREE.Vector3().fromArray(SUN_ANCHOR),
    );
    if (!this.transit && this.state.view === 'milky-way') {
      if (this.scrollEntry) {
        this.state.progress = this.bridge();
        if (sunDistance > BRIDGE_OUT) {
          this.scrollEntry = false;
          this.arrived = true;
          this.state.target = null;
        }
      }
      // Return at the same nearby-star pivot for an uninterrupted reverse
      // journey. A remote star need not be inside the Sun's own return band.
      // Explicit routes and free flight still use the actual Sun's approach.
      const localReturnPivot =
        this.frameZoomIntent < 0 ? this.localWheelPivot : null;
      if (
        localReturnPivot &&
        this.camera.position.distanceTo(localReturnPivot) < BRIDGE_IN
      ) {
        // A large notch can cross the whole Local Neighborhood in one frame.
        // Stop this notch at the boundary; a fresh wheel event can go deeper.
        this.camera.position
          .sub(localReturnPivot)
          .setLength(BRIDGE_IN)
          .add(localReturnPivot);
        this.active = false;
        this.exit(true, 0);
        return;
      }
      if (
        !this.localWheelPivot &&
        sunDistance < BRIDGE_IN &&
        Number.isFinite(this.previousSunDistance) &&
        sunDistance < this.previousSunDistance * (1 - 1e-6) &&
        (this.sunRoute || this.arrived)
      ) {
        this.active = false;
        this.exit(true, this.pendingWheel);
        return;
      }
    }
    this.previousSunDistance = sunDistance;
    // Keep scripted/saved nebula frames. The existing continuous Solar bridge
    // still owns the up axis when entering the local Milky Way neighborhood.
    if (
      (!this.preserveCameraUp &&
        !this.transit?.nebulaScale &&
        !(this.transit?.namedGalaxyVisit && !this.transit.localScale)) ||
      (!this.transit && active === 'milky-way' && this.bridge() < 1)
    )
      this.camera.up.copy(galaxyFrameUp(this.bridge()));
    this.camera.lookAt(this.controls.target);
    this.camera.updateMatrixWorld();
    this.state.sunDistance = sunDistance;
    this.state.quality = this.quality;
    this.state.lensing = this.bending;
    this.state.radius = this.camera.position.distanceTo(
      this.pose(active).target,
    );
    this.state.rotation =
      active === 'milky-way' || activeRecord?.kind === 'nebula'
        ? 0
        : this.clock * 0.009;
    if (completedTransit || now - this.lastEmit > 120) {
      this.publish();
      this.lastEmit = now;
    }
  }
  private projectNebulaRoutes() {
    this.camera.updateMatrixWorld();
    return nebulaNavigationRoutes(this.state.view).map((route) => {
      const { x, y, z } = this.pose(route.id).target.project(this.camera);
      return { ...route, x, y, z };
    });
  }
  private publish() {
    this.state.freeRoam = this.controls.freeLook;
    this.state.history = this.history.length;
    const labels: GalaxyLabel[] = [];
    if (!this.transit) {
      const anchors =
        this.state.view === 'atlas'
          ? galaxyCatalog
              .filter((g) => g.kind === 'galaxy')
              .map((g) => ({
                id: g.id as UniverseView | 'sun',
                name: g.name,
                p: new THREE.Vector3().fromArray(atlasPosition(g)),
              }))
          : this.state.view === 'milky-way'
            ? [
                {
                  id: 'sun' as const,
                  name: 'Sun · approach local neighborhood',
                  p: new THREE.Vector3().fromArray(SUN_ANCHOR),
                },
                {
                  id: 'sgr-a' as const,
                  name: 'Galactic center · Sagittarius A*',
                  p: new THREE.Vector3(0, 0, 0),
                },
              ]
            : [];
      this.camera.updateMatrixWorld();
      for (const record of galaxyCatalog.filter(
        (g) => g.kind === 'nebula' && g.parent === this.state.view,
      )) {
        anchors.push({
          id: record.id,
          name: record.name,
          p: nebulaHostAnchor(record, galaxyById(record.parent!)!),
        });
      }
      if (galaxyById(this.state.view)?.kind === 'nebula') {
        for (const { id, name, x, y } of visibleNebulaRoutes(
          this.projectNebulaRoutes(),
        )) {
          labels.push({ id, name, x: (x + 1) * 50, y: (1 - y) * 50 });
        }
      }
      for (const a of anchors) {
        const p = a.p.project(this.camera);
        if (p.z > -1 && p.z < 1 && Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.8)
          labels.push({
            id: a.id,
            name: a.name,
            x: (p.x + 1) * 50,
            y: (1 - p.y) * 50,
          });
      }
    }
    // Separate the two Milky Way route annotations, never their sky anchors.
    // Reuse the existing bounded names/markers and leader-line semantics.
    if (this.state.view === 'milky-way') {
      const canvas = this.canvas.getBoundingClientRect();
      const blocked = [
        '.galaxy-header',
        '.galaxy-context',
        '.galaxy-navigation',
        '.galaxy-disclosure',
        '.galaxy-status',
      ].flatMap((selector) => {
        const el = document.querySelector(selector);
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [
          {
            left: r.left - canvas.left,
            right: r.right - canvas.left,
            top: r.top - canvas.top,
            bottom: r.bottom - canvas.top,
          },
        ];
      });
      const routes = layoutAtlasIdentityLabels(
        labels.filter((l) => l.id === 'sun' || l.id === 'sgr-a'),
        canvas.width,
        canvas.height,
        blocked,
      );
      for (const route of routes) {
        const index = labels.findIndex((l) => l.id === route.id);
        labels[index] = route;
      }
    }
    this.atlasInView = this.state.view === 'atlas' ? labels.length : 0;
    if (this.state.view === 'atlas' && labels.length) {
      const canvas = this.canvas.getBoundingClientRect();
      const blocked = [
        '.galaxy-header',
        '.galaxy-context',
        '.galaxy-navigation',
        '.galaxy-disclosure',
        '.galaxy-status',
      ].flatMap((selector) => {
        const el = document.querySelector(selector);
        if (!el) return [];
        const r = el.getBoundingClientRect();
        return [
          {
            left: r.left - canvas.left,
            top: r.top - canvas.top,
            right: r.right - canvas.left,
            bottom: r.bottom - canvas.top,
          },
        ];
      });
      const visible = layoutAtlasIdentityLabels(
        labels.slice(0, atlasAnnotationBudget(canvas.width, canvas.height)),
        canvas.width,
        canvas.height,
        blocked,
      );
      labels.splice(0, labels.length, ...visible);
    }
    if (
      this.state.view !== 'atlas' &&
      labels.some((l) => galaxyById(l.id as UniverseView)?.kind === 'nebula')
    ) {
      const canvas = this.canvas.getBoundingClientRect();
      const fixed = labels.filter(
        (l) => galaxyById(l.id as UniverseView)?.kind !== 'nebula',
      );
      const blocked = fixed.map((l) => {
        const x = (l.x * canvas.width) / 100;
        const y = (l.y * canvas.height) / 100;
        // Nebula annotations must avoid the displayed route, not only its anchor.
        if (
          l.offsetX !== undefined &&
          l.offsetY !== undefined &&
          l.width !== undefined
        )
          return {
            left: x + l.offsetX,
            right: x + l.offsetX + l.width,
            top: y + l.offsetY,
            bottom: y + l.offsetY + (l.compact ? 28 : 44),
          };
        return { left: x - 150, right: x + 150, top: y - 30, bottom: y + 80 };
      });
      for (const selector of [
        '.galaxy-header',
        '.galaxy-context',
        '.galaxy-navigation',
        '.galaxy-disclosure',
        '.galaxy-status',
      ]) {
        const el = document.querySelector(selector);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        blocked.push({
          left: r.left - canvas.left,
          right: r.right - canvas.left,
          top: r.top - canvas.top,
          bottom: r.bottom - canvas.top,
        });
      }
      const visible = declutterAtlasLabels(
        labels.filter(
          (l) => galaxyById(l.id as UniverseView)?.kind === 'nebula',
        ),
        canvas.width,
        canvas.height,
        blocked,
      );
      labels.splice(0, labels.length, ...fixed, ...visible);
    }
    this.labelCount = labels.length;
    this.emit(
      {
        ...this.state,
        quality: this.quality,
        handoffToLocal: this.transit?.handoffToLocal,
        flightReadout:
          this.transit?.flightReadout ?? this.completedFlightReadout,
      },
      labels,
    );
    // Expose the final zero only on the ordinary arrival publication.
    this.completedFlightReadout = undefined;
  }
  diagnostics() {
    const record = galaxyById(this.state.target ?? this.state.view);
    const nebula = record?.kind === 'nebula' ? record : null;
    return {
      animationClockSeconds: this.clock,
      animationClockDeltaMs: this.pacingClockDeltaMs,
      animationRawDeltaMs: this.pacingRawDeltaMs,
      animationActive:
        this.catalogHeldAt === null && !this.reduced && !document.hidden,
      view: this.state.view,
      navigationMode: this.controls.freeLook ? 'FREE_ROAM' : 'ORBIT',
      projectionOffsetWeight: this.projectionOffsetWeight,
      target: this.state.target ?? '',
      radius: this.state.radius.toFixed(3),
      rotation: this.state.rotation.toFixed(5),
      models: this.models.size + (this.lens ? 1 : 0),
      detailedModels: this.detailedModels.size,
      nebulaModels: this.nebulaModels.size,
      nebulaActive: nebula?.id ?? '',
      cameraUp: this.camera.up
        .toArray()
        .map((v) => v.toFixed(9))
        .join(','),
      cameraTarget: this.controls.target
        .toArray()
        .map((v) => v.toFixed(9))
        .join(','),
      nebulaExtentLy: nebula?.nebula?.extentLy ?? 0,
      nebulaHostScale: nebula?.parent
        ? nebulaRadius(nebula, galaxyById(nebula.parent)!)
        : 0,
      nebulaIds: [...this.nebulaModels.keys()].sort().join(','),
      nebulaPhysicalBounds: [...this.nebulaModels]
        .map(([id, m]) => `${id}:${m.scale.x.toPrecision(12)}`)
        .join(','),
      detailIds: [...this.detailedModels.keys()].sort().join(','),
      detailCacheLimit: GALAXY_DETAIL_CACHE_LIMIT,
      atlasInView: this.atlasInView,
      labelCount: this.labelCount,
      history: this.history.length,
      bridge: this.bridge().toFixed(5),
      sunDistance: this.state.sunDistance?.toFixed(6),
      lensing: this.bending,
      nucleusVisibility: this.nucleusVisibility.toFixed(5),
      nucleusRadius: this.nucleusRadius.toFixed(3),
      quality: this.quality,
      camera: this.camera.position
        .toArray()
        .map((v) => v.toFixed(6))
        .join(','),
    };
  }
  dispose() {
    this.active = false;
    this.releaseCanvas?.();
    this.releaseCanvas = null;
    this.lens?.dispose();
    this.noise.dispose();
    this.budget.dispose();
    disposeObject(this.scene);
    this.models.clear();
    this.nebulaModels.clear();
    this.detailedModels.clear();
  }
}
