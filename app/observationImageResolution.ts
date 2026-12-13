/** Observation delivery is independent of AUTO/ULTRA 3D graphics quality. */
export function observationDisplayWidth(
  viewportWidth: number,
  zoom: number,
): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return 0;
  const safeZoom = Number.isFinite(zoom) ? Math.min(3, Math.max(1, zoom)) : 1;
  return Math.ceil(viewportWidth * safeZoom);
}

export function observationSourceSet(
  preview: string,
  previewWidth: number,
  highResolution: string,
  highResolutionWidth: number,
): string {
  return `${preview} ${previewWidth}w, ${highResolution} ${highResolutionWidth}w`;
}

export function isHighResolutionSource(
  currentSource: string,
  highResolutionPath: string,
): boolean {
  if (!currentSource || !highResolutionPath.startsWith('/')) return false;
  try {
    return (
      new URL(currentSource, 'https://helios.invalid').pathname ===
      highResolutionPath
    );
  } catch {
    return false;
  }
}
