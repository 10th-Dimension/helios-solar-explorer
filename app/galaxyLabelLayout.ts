export type ScreenRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
/** Limit annotation chrome, never rendered galaxies, picking or catalog entries. */
export function atlasAnnotationBudget(width: number, height: number): number {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    return 4;
  return Math.max(4, Math.min(14, Math.floor((width * height) / 85000)));
}
const overlaps = (a: ScreenRect, b: ScreenRect, gap = 6) =>
  a.left < b.right + gap &&
  a.right + gap > b.left &&
  a.top < b.bottom + gap &&
  a.bottom + gap > b.top;
/** Keep labels at their real projected anchors. Cull collisions rather than move a galaxy or block a click. */
export function declutterAtlasLabels<
  T extends { name: string; x: number; y: number },
>(
  candidates: readonly T[],
  width: number,
  height: number,
  blocked: readonly ScreenRect[] = [],
): T[] {
  const occupied: ScreenRect[] = [...blocked];
  const result: T[] = [];
  for (const label of candidates) {
    const w = Math.min(
      width < 700 ? 180 : 260,
      Math.max(84, 32 + label.name.length * 6.7),
    );
    const h = 44;
    const x = (label.x * width) / 100;
    const y = (label.y * height) / 100 + 12;
    const rect = { left: x - w / 2, top: y, right: x + w / 2, bottom: y + h };
    if (
      rect.left < 8 ||
      rect.right > width - 8 ||
      rect.top < 8 ||
      rect.bottom > height - 8 ||
      occupied.some((b) => overlaps(rect, b))
    )
      continue;
    occupied.push(rect);
    result.push(label);
  }
  return result;
}

export type AtlasLabelPlacement = {
  offsetX: number;
  offsetY: number;
  width: number;
  compact: boolean;
  lineX: number;
  lineY: number;
  tooltipX?: number;
  tooltipY?: number;
};
/** Move annotations, never sky anchors. Keep an identity target when no full name fits. */
export function layoutAtlasIdentityLabels<
  T extends { name: string; x: number; y: number },
>(
  candidates: readonly T[],
  width: number,
  height: number,
  blocked: readonly ScreenRect[] = [],
): (T & AtlasLabelPlacement)[] {
  const occupied: ScreenRect[] = [...blocked];
  const centers = candidates.map((l) => ({
    left: (l.x * width) / 100 - 9,
    right: (l.x * width) / 100 + 9,
    top: (l.y * height) / 100 - 9,
    bottom: (l.y * height) / 100 + 9,
  }));
  const result: (T & AtlasLabelPlacement)[] = [];
  const inside = (r: ScreenRect) =>
    r.left >= 8 && r.right <= width - 8 && r.top >= 8 && r.bottom <= height - 8;
  for (let i = 0; i < candidates.length; i++) {
    const label = candidates[i],
      x = (label.x * width) / 100,
      y = (label.y * height) / 100;
    const w = Math.min(
        width < 700 ? 180 : 260,
        Math.max(84, 32 + label.name.length * 6.7),
      ),
      h = 44;
    const placements = [
      [-w / 2, 16],
      [-w / 2, -h - 16],
      [18, -h / 2],
      [-w - 18, -h / 2],
      [-w / 2, 64],
      [-w / 2, -h - 64],
    ];
    let placed = false;
    for (const [offsetX, offsetY] of placements) {
      const rect = {
        left: x + offsetX,
        top: y + offsetY,
        right: x + offsetX + w,
        bottom: y + offsetY + h,
      };
      if (
        !inside(rect) ||
        occupied.some((r) => overlaps(rect, r)) ||
        centers.some((r, j) => j !== i && overlaps(rect, r, 2))
      )
        continue;
      occupied.push(rect);
      result.push({
        ...label,
        offsetX,
        offsetY,
        width: w,
        compact: false,
        lineX: Math.max(offsetX, Math.min(0, offsetX + w)),
        lineY: Math.max(offsetY, Math.min(0, offsetY + h)),
      });
      placed = true;
      break;
    }
    if (!placed) {
      // Search nearest non-overlapping hit targets, keeping the leader at the
      // original galaxy anchor. Dense groups must not stack clickable markers.
      function* nearbyMarkerSpots(): Generator<[number, number]> {
        yield [x, y];
        const rings = Math.ceil(Math.max(width, height) / 34) + 1;
        for (let r = 1; r <= rings; r++) {
          for (let step = -r; step <= r; step++) {
            yield [x + step * 34, y - r * 34];
            yield [x + step * 34, y + r * 34];
          }
          for (let step = -r + 1; step < r; step++) {
            yield [x - r * 34, y + step * 34];
            yield [x + r * 34, y + step * 34];
          }
        }
      }
      for (const [cx, cy] of nearbyMarkerSpots()) {
        const marker = {
          left: cx - 14,
          right: cx + 14,
          top: cy - 14,
          bottom: cy + 14,
        };
        if (
          !inside(marker) ||
          occupied.some((r) => overlaps(marker, r, 3)) ||
          centers.some((r, j) => j !== i && overlaps(marker, r, 0))
        )
          continue;
        occupied.push(marker);
        const offsetX = cx - x - 14,
          offsetY = cy - y - 14;
        result.push({
          ...label,
          offsetX,
          offsetY,
          width: 28,
          compact: true,
          lineX: Math.max(offsetX, Math.min(0, offsetX + 28)),
          lineY: Math.max(offsetY, Math.min(0, offsetY + 28)),
          tooltipX: Math.max(
            8 - (cx - 14),
            Math.min(-116, width - 268 - (cx - 14)),
          ),
          tooltipY: cy > 80 ? -60 : 36,
        });
        break;
      }
    }
  }
  return result;
}
