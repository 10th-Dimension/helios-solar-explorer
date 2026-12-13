/** Names hand off faster than the scene; this does not drive world geometry. */
export function stellarSurveyHandoffAlpha(
  alpha: number,
  outbound: boolean,
  intervalMs: number,
  reducedMotion = false,
) {
  if (reducedMotion) return outbound ? 0 : 1;
  const elapsed = Math.max(0, intervalMs);
  return outbound
    ? Math.max(0, alpha - elapsed / 70)
    : Math.min(1, alpha + elapsed / 40);
}
