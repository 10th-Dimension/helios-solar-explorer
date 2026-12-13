import type { StellarObjectRecord } from './stellar';
import {
  placeStellarLabels,
  type StellarLabelCandidate,
  type StellarLabelObstacle,
} from './stellarLabels.ts';
import { stellarOverviewStyle } from './stellarOverview.ts';
import { retainLiveLabel, type LiveLabelBox } from './stellarLiveLabelClearance.ts';

type LabelNodes = {
  button: HTMLButtonElement;
  line: SVGLineElement;
  x: number;
  y: number;
  width: number;
  visible: boolean;
  transform: string;
  lineGeometry: string;
  opacity: string;
  interactive: boolean;
  select: (event: MouseEvent) => void;
};
const covered = (
  x: number,
  y: number,
  obstacles: readonly StellarLabelObstacle[],
) =>
  obstacles.some(
    (rect) =>
      x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
  );

/** Persistent labels keep their projected anchor attached on every rendered frame.
 * Collision decisions are cached separately; they never throttle anchor motion.
 * No per-frame React reconciliation or recreated listeners/DOM nodes. */
export function createStellarOverviewLabels(
  layer: HTMLDivElement,
  objects: readonly StellarObjectRecord[],
  onSelect: (id: string, event: MouseEvent) => void,
) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  layer.appendChild(svg);
  const nodes = new Map<string, LabelNodes>();
  for (const object of objects) {
    const tint = stellarOverviewStyle(object).labelColor;
    const line = document.createElementNS(
      svg.namespaceURI,
      'line',
    ) as SVGLineElement;
    line.style.stroke = tint;
    line.dataset.stellarId = object.id;
    line.style.display = 'none';
    svg.appendChild(line);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = object.name.replace(/\s*\(unresolved.*\)$/i, '');
    button.setAttribute('aria-label', `Select ${button.textContent}`);
    button.dataset.stellarId = object.id;
    button.style.setProperty('--marker-tint', tint);
    button.style.display = 'none';
    const select = (event: MouseEvent) => { if (!button.inert) onSelect(object.id, event); };
    button.addEventListener('click', select);
    layer.appendChild(button);
    nodes.set(object.id, {
      button,
      line,
      x: 0,
      y: 0,
      width: 0,
      visible: false,
      transform: '',
      lineGeometry: '',
      opacity: '',
      interactive: true,
      select,
    });
  }
  layer.classList.add('stellar-overview-labels');
  let lastLayoutAt = -Infinity;
  let lastSignature = '';
  let obstacles: StellarLabelObstacle[] = [];
  let lastObstaclesAt = -Infinity;
  let hadGalaxyHud = false;
  let disposed = false;
  let directTravelLabels = false;
  let placedIds = new Set<string>();
  const hideNode = (node: LabelNodes) => {
    if (!node.visible) return;
    node.button.style.display = 'none';
    node.line.style.display = 'none';
    node.visible = false;
  };
  return {
    hide() {
      if (layer.hidden) return;
      layer.hidden = true;
      layer.dataset.visibleCount = '0';
    },
    update(
      candidates: StellarLabelCandidate[],
      now: number,
      width: number,
      height: number,
      directTravel = false,
      galaxyHud = false,
    ) {
      if (disposed) return { count: 0, layoutMs: 0 };
      if (directTravelLabels !== directTravel) {
        directTravelLabels = directTravel;
        for (const { button } of nodes.values()) {
          const action = (directTravel ? 'Travel to ' : 'Select ') + button.textContent;
          button.setAttribute('aria-label', action);
        }
      }
      layer.hidden = false;
      if (galaxyHud !== hadGalaxyHud || now - lastObstaclesAt >= 240) {
        hadGalaxyHud = galaxyHud;
        lastObstaclesAt = now;
        const bounds = layer.getBoundingClientRect();
        obstacles = [];
        const selectors =
          '.explore-hud,.local-stellar-intro,.destination-system-intro,.stellar-object-dock,.interior-inspector,.catalog-panel.open,.scene-scale,.scene-instructions,.stellar-domain-key,.scene-science-controls > summary,.scene-science-controls[open] > .scene-context-content' +
          (galaxyHud ? ',.galaxy-header,.galaxy-toolbar,.galaxy-context,.galaxy-status,.galaxy-travel,.galaxy-navigation' : '');
        for (const element of document.querySelectorAll<HTMLElement>(
          selectors,
        )) {
          // Chromium can report nonempty bounds for unpainted details content.
          // Only the summary may occupy the scene when a disclosure is closed.
          const closedDetails = element.closest('details:not([open])');
          if (closedDetails &&
              element.closest('summary')?.parentElement !== closedDetails)
            continue;
          const style = getComputedStyle(element);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            Number(style.opacity) < 0.5
          )
            continue;
          const rect = element.getBoundingClientRect();
          if (rect.width && rect.height)
            obstacles.push({
              left: rect.left - bounds.left - 5,
              right: rect.right - bounds.left + 5,
              top: rect.top - bounds.top - 5,
              bottom: rect.bottom - bounds.top + 5,
            });
        }
      }
      const visible = candidates.filter(
        (candidate) =>
          candidate.depth > -1 &&
          candidate.depth < 1 &&
          candidate.x >= 8 &&
          candidate.x <= width - 8 &&
          candidate.y >= 8 &&
          candidate.y <= height - 8 &&
          (candidate.resolvedMember ||
            !covered(candidate.x, candidate.y, obstacles)),
      );
      const signature = `${width}:${height}|${visible.map((candidate) => `${candidate.id}:${Boolean(candidate.forced)}:${Boolean(candidate.resolvedMember)}:${Math.round(candidate.x / 2)}:${Math.round(candidate.y / 2)}`).join('|')}|${obstacles.map((rect) => Object.values(rect).map(Math.round).join(',')).join(';')}`;
      let layoutMs = 0;
      if (signature !== lastSignature && now - lastLayoutAt >= 100) {
        const started = performance.now();
        lastLayoutAt = now;
        lastSignature = signature;
        const placed = placeStellarLabels(visible, width, height, {
          obstacles,
          labelHeight: 16,
          characterWidth: 5.45,
          anchorGap: 14,
          hideCrowded: true,
        });
        placedIds = new Set(placed.map(label => label.id));
        for (const label of placed) {
          const node = nodes.get(label.id)!;
          node.x = label.x - label.anchorX;
          node.y = label.y - label.anchorY;
          node.width = label.width;
          node.button.style.maxWidth = `${label.width}px`;
          node.button.classList.toggle('priority', Boolean(label.forced));
          node.line.classList.toggle('priority', Boolean(label.forced));
        }
        layoutMs = performance.now() - started;
      }
      const shown = new Set<string>();
      const paintedBoxes: LiveLabelBox[] = [];
      // Reserve the resolved/selected members and high-priority local anchors
      // first. The usual 100ms layout cache cannot see an intervening rapid
      // camera reversal; keep the live boxes readable without redoing the
      // expensive offset search or moving the physical markers/click targets.
      const paintOrder = visible.sort((a, b) =>
        Number(Boolean(b.forced || b.resolvedMember)) - Number(Boolean(a.forced || a.resolvedMember)) ||
        b.priority - a.priority);
      for (const candidate of paintOrder) {
        const node = nodes.get(candidate.id);
        if (!node || !placedIds.has(candidate.id)) continue;
        const x = Math.max(8, Math.min(width - 8 - node.width, candidate.x + node.x));
        const y = Math.max(16, Math.min(height - 16, candidate.y + node.y));
        if (!retainLiveLabel(paintedBoxes, x, y, node.width,
          Boolean(candidate.forced || candidate.resolvedMember))) continue;
        const opacity = (candidate.opacity ?? 1).toFixed(3);
        if (node.opacity !== opacity) {
          node.button.style.opacity = opacity;
          node.line.style.opacity = opacity;
          node.opacity = opacity;
        }
        const interactive = candidate.interactive !== false;
        if (node.interactive !== interactive) {
          // The visual continuation of a Local marker must not intercept a
          // Galactic/Solar canvas gesture or get a keyboard tab stop.
          node.button.inert = !interactive;
          node.button.style.pointerEvents = interactive ? '' : 'none';
          node.interactive = interactive;
        }
        shown.add(candidate.id);
        const transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translateY(-50%)`;
        if (node.transform !== transform) {
          node.button.style.transform = transform;
          node.transform = transform;
        }
        const endX = x > candidate.x ? x : x + node.width;
        const lineGeometry = [candidate.x, candidate.y, endX, y]
          .map((n) => n.toFixed(2))
          .join(',');
        if (node.lineGeometry !== lineGeometry) {
          node.line.setAttribute('x1', candidate.x.toFixed(2));
          node.line.setAttribute('y1', candidate.y.toFixed(2));
          node.line.setAttribute('x2', endX.toFixed(2));
          node.line.setAttribute('y2', y.toFixed(2));
          node.lineGeometry = lineGeometry;
        }
        if (!node.visible) {
          node.button.style.display = 'block';
          node.line.style.display = '';
          node.visible = true;
        }
      }
      for (const [id, node] of nodes) if (!shown.has(id)) hideNode(node);
      layer.dataset.visibleCount = String(shown.size);
      return { count: shown.size, layoutMs };
    },
    dispose() {
      disposed = true;
      for (const node of nodes.values())
        node.button.removeEventListener('click', node.select);
      layer.replaceChildren();
      layer.classList.remove('stellar-overview-labels');
      nodes.clear();
    },
  };
}
