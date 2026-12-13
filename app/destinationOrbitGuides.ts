/** Decorative paths only; body and picking visibility are unchanged. */
export function destinationOrbitGuidesVisible(
  isArrivedSystem: boolean,
  hasFocusedBody: boolean,
  transition?: { targetId: string | null; targetDomain: string } | null,
) {
  const approachingBody = Boolean(transition?.targetId &&
    (transition.targetDomain === 'exoplanet' || transition.targetDomain === 'system-object'));
  return !(isArrivedSystem && (hasFocusedBody || approachingBody));
}
