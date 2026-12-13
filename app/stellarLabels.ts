export type StellarLabelCandidate = {
  id: string;
  name: string;
  x: number;
  y: number;
  depth: number;
  priority: number;
  forced?: boolean;
  resolvedMember?: boolean;
  opacity?: number;
  interactive?: boolean;
};
export type PlacedStellarLabel = StellarLabelCandidate & {
  anchorX: number;
  anchorY: number;
  width: number;
};
export type StellarLabelObstacle = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};
export type StellarLabelLayout = {
  obstacles?: readonly StellarLabelObstacle[];
  labelHeight?: number;
  characterWidth?: number;
  anchorGap?: number;
  hideCrowded?: boolean;
};

export function placeStellarLabels(
  candidates: StellarLabelCandidate[],
  width: number,
  height: number,
  layout: StellarLabelLayout = {},
) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 32 ||
    height < 32
  )
    return [];
  const margin = 8;
  const labelHeight = layout.labelHeight ?? 14;
  const ordered = [...candidates]
    .filter((candidate) =>
      [candidate.x, candidate.y, candidate.depth, candidate.priority].every(
        Number.isFinite,
      ),
    )
    .filter((candidate) => candidate.depth > -1 && candidate.depth < 1)
    .filter(
      (candidate) =>
        candidate.x >= margin &&
        candidate.x <= width - margin &&
        candidate.y >= margin &&
        candidate.y <= height - margin,
    )
    .sort(
      (a, b) =>
        Number(Boolean(b.forced)) - Number(Boolean(a.forced)) ||
        b.priority - a.priority ||
        a.depth - b.depth ||
        a.id.localeCompare(b.id),
    );
  const placed: PlacedStellarLabel[] = [];
  const cells = new Map<string, Set<PlacedStellarLabel>>();
  const cellKeys = (x: number, y: number, w: number) => {
    const keys: string[] = [];
    for (
      let cx = Math.floor((x - 3) / 96);
      cx <= Math.floor((x + w + 3) / 96);
      cx++
    )
      for (
        let cy = Math.floor((y - labelHeight) / 32);
        cy <= Math.floor((y + labelHeight) / 32);
        cy++
      )
        keys.push(`${cx}:${cy}`);
    return keys;
  };
  for (const candidate of ordered) {
    const labelWidth = Math.min(
      width - margin * 2,
      Math.ceil(candidate.name.length * (layout.characterWidth ?? 4.9) + 12),
    );
    const anchorX = Math.round(candidate.x),
      anchorY = Math.round(candidate.y);
    let best = { x: anchorX, y: anchorY, score: Infinity, fits: false };
    // Relocate crowded names; do not impose a desktop or mobile label-count cap.
    const rows = layout.hideCrowded && !candidate.forced && !candidate.resolvedMember
      ? 8 // avoid a long fan of displaced names when the catalog collapses at distance
      : layout.obstacles?.length ? 40 : 18;
    slots: for (let row = 0; row <= rows; row++)
      for (const side of [1, -1]) {
        const offset =
          row === 0 ? 0 : Math.ceil(row / 2) * labelHeight * (row % 2 ? -1 : 1);
        const gap = layout.anchorGap ?? 9;
        const x = Math.round(
          Math.max(
            margin,
            Math.min(
              width - margin - labelWidth,
              side > 0 ? anchorX + gap : anchorX - labelWidth - gap,
            ),
          ),
        );
        const y = Math.round(
          Math.max(
            margin + labelHeight / 2,
            Math.min(height - margin - labelHeight / 2, anchorY + offset),
          ),
        );
        const neighbors = new Set<PlacedStellarLabel>();
        for (const key of cellKeys(x, y, labelWidth))
          for (const label of cells.get(key) ?? []) neighbors.add(label);
        const overlap = [...neighbors].reduce(
          (sum, label) =>
            sum +
            Math.max(
              0,
              Math.min(x + labelWidth, label.x + label.width) -
                Math.max(x, label.x) +
                3,
            ) *
              Math.max(0, labelHeight - Math.abs(y - label.y)),
          0,
        );
        const blocked = (layout.obstacles ?? []).reduce(
          (sum, rect) =>
            sum +
            Math.max(
              0,
              Math.min(x + labelWidth, rect.right) - Math.max(x, rect.left),
            ) *
              Math.max(
                0,
                Math.min(y + labelHeight / 2, rect.bottom) -
                  Math.max(y - labelHeight / 2, rect.top),
              ),
          0,
        );
        const score =
          blocked * 10000 +
          overlap * 100 +
          Math.abs(offset) +
          (side < 0 ? 5 : 0);
        if (score < best.score) best = { x, y, score, fits: overlap === 0 && blocked === 0 };
        if (overlap === 0 && blocked === 0) break slots;
      }
    if (layout.hideCrowded && !best.fits && !candidate.forced && !candidate.resolvedMember) continue;
    const label = {
      ...candidate,
      x: best.x,
      y: best.y,
      anchorX,
      anchorY,
      width: labelWidth,
    };
    placed.push(label);
    for (const key of cellKeys(label.x, label.y, label.width)) {
      if (!cells.has(key)) cells.set(key, new Set());
      cells.get(key)!.add(label);
    }
  }
  return placed;
}
