/** Cheap between-layout check against the boxes that will actually be painted.
 * Anchors follow the camera every frame; the expensive placement search need not.
 * Focused/resolved labels get first claim and are never made unselectable by a
 * background survey name. No DOM measurement, timer, camera or input state. */
export type LiveLabelBox = { left: number; right: number; top: number; bottom: number };

export function retainLiveLabel(
  placed: LiveLabelBox[], x: number, y: number, width: number, keep: boolean,
) {
  // The overview CSS uses 12px line height + 2px padding per side.
  // Match its actual 16px painted band. The cached
  // layout width is also a CSS max-width rather than a lower bound.
  const box = { left: x, right: x + width, top: y - 8, bottom: y + 8 };
  if (!keep && placed.some(
    // Subpixel rounding at two adjacent 16px label rows isn't text overlap.
    other => box.left + 1 < other.right && other.left + 1 < box.right &&
      box.top + 1 < other.bottom && other.top + 1 < box.bottom,
  )) return false;
  placed.push(box);
  return true;
}
