import type { CameraMode } from './cameraModeProtocol';

type CameraModeSwitchProps = {
  scope: 'universe' | 'solar-local';
  mode?: CameraMode;
  unavailable: boolean;
  onChange: (mode: CameraMode) => void;
};

export default function CameraModeSwitch({ scope, mode, unavailable, onChange }: CameraModeSwitchProps) {
  const known = mode !== undefined;
  const freeRoam = mode === 'free-roam';
  const blocked = !known || unavailable;
  const statusId = scope === 'universe' ? 'universe-camera-mode-status' : 'solar-local-camera-mode-status';
  const canvasSelector = scope === 'universe'
    ? 'canvas[role="application"][aria-label^="3D Universe navigation"]'
    : 'canvas[aria-label="Solar System 3D navigation"]';
  const status = !known
    ? 'The current camera mode is unavailable.'
    : freeRoam ? 'Current mode: Free Roam.' : 'Current mode: Orbit.';
  const hint = blocked
    ? 'Camera mode cannot be changed right now.'
    : freeRoam ? 'Switch to Orbit.' : 'Switch to Free Roam.';
  return (
    <div className="galaxy-camera-mode-control">
      <button
        type="button"
        className="galaxy-camera-mode"
        aria-label="Camera mode: Orbit / Free Roam"
        aria-pressed={known ? freeRoam : undefined}
        aria-describedby={statusId}
        title={hint}
        disabled={blocked}
        onClick={(event) => {
          if (blocked) return;
          onChange(freeRoam ? 'orbit' : 'free-roam');
          // Pointer users can steer immediately. Keyboard and assistive
          // technology users retain focus on the mode control.
          if (event.detail > 0) {
            event.currentTarget.ownerDocument
              .querySelector<HTMLCanvasElement>(canvasSelector)
              ?.focus({ preventScroll: true });
          }
        }}
      >
        <span className="galaxy-camera-mode-caption">Camera mode</span>
        <span className="galaxy-camera-mode-options" data-mode={mode} aria-hidden="true">
          <span data-current={known && !freeRoam}>
            {known && !freeRoam && <b>✓</b>}Orbit
          </span>
          <span data-current={known && freeRoam}>
            {known && freeRoam && <b>✓</b>}Free Roam
          </span>
        </span>
      </button>
      <span id={statusId} className="galaxy-camera-mode-status">
        {status} {hint}
      </span>
    </div>
  );
}
