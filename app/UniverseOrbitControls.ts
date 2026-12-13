import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Audited adapter for installed Three r187. OrbitControls caches the up-axis
 * transform in its constructor; updating camera.up alone does not update it.
 * Keep the runtime guard and real-controls tests when upgrading Three. */
type OrbitInternals = {
  _quat: THREE.Quaternion;
  _quatInverse: THREE.Quaternion;
  _sphericalDelta: THREE.Spherical;
  _panOffset: THREE.Vector3;
  _scale: number;
  _performCursorZoom: boolean;
  _lastPosition: THREE.Vector3;
  _lastTargetPosition: THREE.Vector3;
  _pointers: number[];
  _pointerPositions: Record<number, THREE.Vector2 | undefined>;
  _onPointerMove: (event: PointerEvent) => void;
  _onPointerUp: (event: { pointerId: number; pointerType?: string }) => void;
  _onTouchStart: (event: {
    pointerId: number;
    pageX: number;
    pageY: number;
  }) => void;
};
// Native Three r187 methods not exposed by @types/three.
type NativeDollyPan = {
  _handleTouchStartDollyPan(event: PointerEvent): void;
  _handleTouchStartRotate(event: PointerEvent): void;
  _handleTouchMoveRotate(event: PointerEvent): void;
  _handleTouchMoveDollyPan(event: PointerEvent): void;
  _handleTouchMoveDolly(event: PointerEvent): void;
  _handleTouchStartPan(event: PointerEvent): void;
};

export class UniverseOrbitControls extends OrbitControls<THREE.PerspectiveCamera> {
  /** After inspection ends, drag turns the sightline instead of orbiting the
   * abandoned body. Default dolly/cursor paths remain unchanged unless the
   * caller explicitly enables freeDolly. */
  freeLook = false;
  /** Opt in to centered two-finger dolly for a deliberate orbit lock. */
  keepTouchOrbitPivot?: () => boolean;
  /** Settled nucleus only: separation dollies; midpoint travel orbits the
   * physical nucleus rather than panning or rotating around a stale target. */
  pinchOrbitCenter?: () => THREE.Vector3 | undefined;
  private pinchOrbitStarted = false;
  /** Opt-in for released local inspection and the released Universe atlas.
   * Free look then translates both endpoints for every dolly route. Focused
   * Solar, stellar, galaxy, black-hole and nebula orbit stays unchanged because
   * freeLook is false; callers that do not opt in retain legacy dolly behavior. */
  freeDolly = false;
  /** Coordinate-scale floor, not a physical speed. Local bodies keep 0.5;
   * Universe uses a smaller floor for native-scale nebula/host coordinates. */
  freeDollyMinimumDistance = 0.5;
  /** Measure against real scene features, not the translated free-look pivot.
   * The numeric floor alone is too small for an intergalactic empty sightline. */
  freeDollyReferenceDistance?: () => number;
  /** Allow the scene to choose an existing semantic anchor before native
   * touch/middle-button dolly applies its scale (wheel and touch share it). */
  onNativeZoomIntent?: (direction: number) => void;
  constructor(
    camera: THREE.PerspectiveCamera,
    element: HTMLElement | SVGElement | null = null,
  ) {
    // Connect only after wrapping the installed r187 handlers. Native listener
    // identity remains stable, including its document-level move/up listeners.
    super(camera, null);
    const cache = this.internals();
    if (
      !Array.isArray(cache._pointers) ||
      !cache._pointerPositions ||
      typeof cache._onPointerMove !== 'function' ||
      typeof cache._onPointerUp !== 'function' ||
      typeof cache._onTouchStart !== 'function'
    )
      throw new Error('OrbitControls contact lifecycle requires revalidation.');
    const move = cache._onPointerMove;
    const end = cache._onPointerUp;
    cache._onPointerMove = (event) => {
      // A captured finger can keep generating document moves after ownership
      // transfers. An unrelated touch must not steer still-tracked contacts.
      if (
        event.pointerType === 'touch' &&
        !cache._pointers.includes(event.pointerId)
      )
        return;
      move(event);
    };
    cache._onPointerUp = (event) => {
      const touch = event.pointerType === 'touch';
      if (touch && !cache._pointers.includes(event.pointerId)) return;
      const before = cache._pointers.length;
      end(event);
      if (
        !touch ||
        !this.enabled ||
        before !== 3 ||
        cache._pointers.length !== 2
      )
        return;
      const [first, second] = cache._pointers;
      const a = cache._pointerPositions[first];
      const b = cache._pointerPositions[second];
      if (!a || !b || ![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;
      // Native r187 reseeds 2→1, not 3→2. Use the surviving contacts'
      // last measured coordinates, never the departing finger's coordinates.
      this.pinchOrbitStarted = false;
      this.clearMotion();
      cache._onTouchStart({ pointerId: first, pageX: a.x, pageY: a.y });
    };
    if (element) this.connect(element);
  }
  override connect(element: HTMLElement | SVGElement) {
    super.connect(element);
    element.addEventListener(
      'lostpointercapture',
      this.onLostTouchCapture as EventListener,
    );
  }
  override disconnect() {
    const element = this.domElement;
    if (!element) return;
    element.removeEventListener(
      'lostpointercapture',
      this.onLostTouchCapture as EventListener,
    );
    super.disconnect();
    this.pinchOrbitStarted = false;
  }
  private onLostTouchCapture = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return;
    const cache = this.internals();
    // The normal pointerup/cancel already removed this contact when capture
    // loss is just the browser's implicit end notification.
    if (!cache._pointers.includes(event.pointerId)) return;
    this.pinchOrbitStarted = false;
    this.clearMotion();
    try {
      cache._onPointerUp(event);
    } catch (error) {
      const element = this.domElement;
      // If the browser has already retired the last pointer, its native release
      // can fail before it detaches document handlers. Reconnect only that
      // empty gesture, through public APIs; do not replay pointer events.
      if (
        !element ||
        cache._pointers.length ||
        !(error instanceof DOMException) ||
        error.name !== 'NotFoundError'
      )
        throw error;
      const cursor = this.cursorStyle;
      this.connect(element);
      this.cursorStyle = cursor;
      this.dispatchEvent({ type: 'end' });
    }
  };

  private driftDistance: number | null = null;
  private zoomDirection = 0;
  consumeZoomDirection() {
    const direction = this.zoomDirection;
    this.zoomDirection = 0;
    return direction;
  }
  private internals(): OrbitInternals {
    const cache = this as unknown as OrbitInternals;
    if (
      !cache._quat?.isQuaternion ||
      !cache._quatInverse?.isQuaternion ||
      !cache._panOffset?.isVector3 ||
      !cache._lastPosition?.isVector3 ||
      !cache._lastTargetPosition?.isVector3 ||
      typeof cache._sphericalDelta?.set !== 'function'
    )
      throw new Error(
        'OrbitControls up-axis adapter requires revalidation for this Three version.',
      );
    return cache;
  }
  override update(deltaTime?: number | null) {
    const cache = this.internals();
    cache._quat.setFromUnitVectors(
      this.object.up.clone().normalize(),
      new THREE.Vector3(0, 1, 0),
    );
    cache._quatInverse.copy(cache._quat).invert();
    const scale = cache._scale;
    if (Number.isFinite(scale) && scale > 0 && scale !== 1) {
      this.zoomDirection = Math.sign(scale - 1);
      this.onNativeZoomIntent?.(this.zoomDirection);
    }
    const drifting = this.freeLook && this.freeDolly;
    let drift = 0;
    if (drifting) {
      const minimum = Number.isFinite(this.freeDollyMinimumDistance)
        ? THREE.MathUtils.clamp(this.freeDollyMinimumDistance, 1e-9, 18000)
        : 0.5;
      this.driftDistance ??= Math.max(minimum, this.getDistance());
      if (Number.isFinite(scale) && scale > 0 && scale !== 1) {
        // Keep progressive dolly speed independent of the sightline pivot.
        // A finite speed floor lets inward motion pass the abandoned target;
        // the scene's swept solid-body guard still constrains actual movement.
        const reference = this.freeDollyReferenceDistance?.() ?? 0;
        const floor = Number.isFinite(reference)
          ? Math.max(minimum, reference * 0.5)
          : minimum;
        const speed = THREE.MathUtils.clamp(
          this.driftDistance,
          Math.min(floor, 18000),
          18000,
        );
        drift = speed * (1 - scale);
        this.driftDistance = THREE.MathUtils.clamp(
          speed * scale,
          minimum,
          18000,
        );
      }
      cache._scale = 1;
      cache._performCursorZoom = false;
    } else this.driftDistance = null;
    const rotating =
      this.freeLook &&
      (Math.abs(cache._sphericalDelta.theta) > 0 ||
        Math.abs(cache._sphericalDelta.phi) > 0 ||
        this.autoRotate);
    const before = rotating
      ? this.object.position.clone().sub(this.target)
      : null;
    const changed = super.update(deltaTime);
    if (before && before.lengthSq() > 1e-24) {
      // Subtract only the angular orbit displacement. Translating both endpoints
      // preserves the final orientation, radius, pan and (even off-axis) dolly.
      // With no angular input, release is exactly pose/pivot preserving, so an
      // immediate reverse wheel still retraces the original approach.
      const correction = this.object
        .getWorldDirection(new THREE.Vector3())
        .multiplyScalar(before.length())
        .add(before);
      this.object.position.add(correction);
      this.target.add(correction);
      this.object.updateMatrixWorld();
      // HELIOS has no change-event pose consumers; super emits before correction.
      // Keep its settled-state cache aligned with the corrected camera.
      cache._lastPosition.copy(this.object.position);
      cache._lastTargetPosition.copy(this.target);
    }
    if (drift) {
      const movement = this.object
        .getWorldDirection(new THREE.Vector3())
        .multiplyScalar(drift);
      this.object.position.add(movement);
      this.target.add(movement);
      this.object.updateMatrixWorld();
      cache._lastPosition.copy(this.object.position);
      cache._lastTargetPosition.copy(this.target);
    }
    return changed || drift !== 0;
  }
  reacquirePinchOrbitCenter() {
    const center = !this.freeLook && this.pinchOrbitCenter?.();
    if (!center) return false;
    this.target.copy(center);
    // A previous deliberate pan can still have damping left to apply.
    this.internals()._panOffset.set(0, 0, 0);
    return true;
  }
  _handleTouchStartDollyPan(event: PointerEvent) {
    const native = OrbitControls.prototype as unknown as NativeDollyPan;
    native._handleTouchStartDollyPan.call(this, event);
    this.pinchOrbitStarted = this.reacquirePinchOrbitCenter();
    if (this.pinchOrbitStarted)
      native._handleTouchStartRotate.call(this, event);
  }
  _handleTouchMoveDollyPan(event: PointerEvent) {
    const native = OrbitControls.prototype as unknown as NativeDollyPan;
    const orbitNucleus = this.reacquirePinchOrbitCenter();
    if (this.freeLook || !this.keepTouchOrbitPivot?.()) {
      this.pinchOrbitStarted = false;
      native._handleTouchMoveDollyPan.call(this, event);
      return;
    }
    const cursorZoom = this.zoomToCursor;
    this.zoomToCursor = false;
    this.internals()._performCursorZoom = false;
    try {
      if (this.enableZoom) native._handleTouchMoveDolly.call(this, event);
      if (orbitNucleus && this.enableRotate) {
        if (this.pinchOrbitStarted)
          native._handleTouchMoveRotate.call(this, event);
        else native._handleTouchStartRotate.call(this, event);
      }
      this.pinchOrbitStarted = orbitNucleus;
      // Keep the last midpoint current without applying pan. If this same
      // gesture releases into free drift, it cannot replay the skipped pan.
      native._handleTouchStartPan.call(this, event);
    } finally {
      this.zoomToCursor = cursorZoom;
    }
  }
  /** Finish the current native gesture before a short automatic refocus.
   * Permanent listeners stay in order. Existing fingers/middle drag must lift
   * and start again; their stale distance is never replayed after the handoff. */
  cancelPointerGesture() {
    const cache = this.internals();
    if (
      !Array.isArray(cache._pointers) ||
      typeof cache._onPointerUp !== 'function'
    )
      throw new Error('OrbitControls pointer adapter requires revalidation.');
    for (const pointerId of [...cache._pointers]) {
      cache._onPointerUp({ pointerId });
      if (this.domElement?.hasPointerCapture(pointerId))
        this.domElement.releasePointerCapture(pointerId);
    }
    this.pinchOrbitStarted = false;
    this.clearMotion();
  }
  clearMotion() {
    const cache = this.internals();
    cache._sphericalDelta.set(0, 0, 0);
    cache._panOffset.set(0, 0, 0);
    cache._scale = 1;
    cache._performCursorZoom = false;
    this.zoomDirection = 0;
    this.driftDistance = null;
  }
}
export type CameraFramePose = {
  position: THREE.Vector3;
  target: THREE.Vector3;
  up: THREE.Vector3;
};
export function cameraFrameQuaternion(pose: CameraFramePose) {
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(pose.position, pose.target, pose.up),
  );
}
/** Blend the complete camera frame and focus distance together. Interpolating
 * a distant target independently can swing the sightline across a tiny source
 * nebula in one frame. A quaternion path also handles antipodal up axes without
 * a zero-vector lerp or look-at pole. Exact endpoints preserve saved poses. */
export function interpolateCameraFrame(
  from: CameraFramePose,
  to: CameraFramePose,
  position: THREE.Vector3,
  t: number,
) {
  if (t <= 0) return { up: from.up.clone(), target: from.target.clone() };
  if (t >= 1) return { up: to.up.clone(), target: to.target.clone() };
  const frame = cameraFrameQuaternion(from).slerp(cameraFrameQuaternion(to), t);
  const distance = Math.exp(
    Math.log(Math.max(1e-9, from.position.distanceTo(from.target))) * (1 - t) +
      Math.log(Math.max(1e-9, to.position.distanceTo(to.target))) * t,
  );
  return {
    up: new THREE.Vector3(0, 1, 0).applyQuaternion(frame),
    target: position
      .clone()
      .add(new THREE.Vector3(0, 0, -distance).applyQuaternion(frame)),
  };
}

/** Reversible host/nebula route. Both travel directions use the nebula anchor,
 * so the first pullback step is measured in cloud radii, never galaxy radii.
 * Keep the cloud centered until the retreat physically reveals host context,
 * then smoothly aim at the host while transporting roll with the orbit arc. */
export function nebulaHostTransition(
  near: CameraFramePose,
  far: CameraFramePose,
  outward: number,
): CameraFramePose {
  if (outward <= 0)
    return {
      position: near.position.clone(),
      target: near.target.clone(),
      up: near.up.clone(),
    };
  if (outward >= 1)
    return {
      position: far.position.clone(),
      target: far.target.clone(),
      up: far.up.clone(),
    };
  const anchor = near.target;
  const a = near.position.clone().sub(anchor),
    b = far.position.clone().sub(anchor);
  const ra = Math.max(1e-9, a.length()),
    rb = Math.max(1e-9, b.length());
  if (a.lengthSq() < 1e-18) a.set(0, 0, 1);
  else a.normalize();
  if (b.lengthSq() < 1e-18) b.copy(a);
  else b.normalize();
  const arc = new THREE.Quaternion().slerp(
    new THREE.Quaternion().setFromUnitVectors(a, b),
    outward,
  );
  const radius = Math.exp(
    Math.log(ra) * (1 - outward) + Math.log(rb) * outward,
  );
  const position = anchor
    .clone()
    .add(a.applyQuaternion(arc).multiplyScalar(radius));
  const transportedUp = near.up.clone().applyQuaternion(arc);
  const separation = anchor.distanceTo(far.target);
  const start = Math.min(
    Math.max(separation * 1.1, ra * 3),
    ra + (rb - ra) * 0.35,
  );
  const end = ra + (rb - ra) * 0.85;
  const context =
    rb > ra
      ? THREE.MathUtils.smoothstep(radius, start, end)
      : outward * outward * (3 - 2 * outward);
  const cloudFrame = cameraFrameQuaternion({
    position,
    target: anchor,
    up: transportedUp,
  });
  // Compute one fixed endpoint correction. Slerping toward a moving host
  // look-at frame can switch shortest-rotation hemispheres midway and roll.
  const fullArc = new THREE.Quaternion().setFromUnitVectors(
    near.position.clone().sub(anchor).normalize(),
    b,
  );
  const finalCloud = cameraFrameQuaternion({
    position: far.position,
    target: anchor,
    up: near.up.clone().applyQuaternion(fullArc),
  });
  const correction = finalCloud
    .clone()
    .invert()
    .multiply(cameraFrameQuaternion(far));
  // Spread roll over the whole route, but delay the small heading change until
  // the host is in context. A late combined 180-degree roll is mathematically
  // continuous yet visibly abrupt; swing/twist keeps the cloud centered.
  const axis = new THREE.Vector3(0, 0, 1);
  const swing = new THREE.Quaternion().setFromUnitVectors(
    axis,
    axis.clone().applyQuaternion(correction),
  );
  const twist = swing.clone().invert().multiply(correction);
  const frame = cloudFrame
    .multiply(new THREE.Quaternion().slerp(swing, context))
    .multiply(new THREE.Quaternion().slerp(twist, outward));
  const focus =
    radius *
    THREE.MathUtils.lerp(1, far.position.distanceTo(far.target) / rb, context);
  return {
    position,
    up: new THREE.Vector3(0, 1, 0).applyQuaternion(frame),
    target: position
      .clone()
      .add(new THREE.Vector3(0, 0, -focus).applyQuaternion(frame)),
  };
}
