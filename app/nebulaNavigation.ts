import { galaxyById, galaxyCatalog, type UniverseView } from './galaxies.ts';
import { projectedCoreScore } from './atlasNavigationIntent.ts';

export type NebulaRoute = { id: UniverseView; name: string };

/** Close-up navigation goes to real, cataloged objects in the same host. */
export function nebulaNavigationRoutes(view: UniverseView): NebulaRoute[] {
  const record = galaxyById(view);
  if (record?.kind !== 'nebula' || !record.parent) return [];
  const host = galaxyById(record.parent);
  if (!host) return [];
  const core = galaxyCatalog.find((row) => row.kind === 'black-hole' && row.parent === host.id);
  return [
    core
      ? { id: core.id, name: 'Galactic center · ' + core.name }
      : { id: host.id, name: 'Host galaxy center · ' + host.name },
    ...galaxyCatalog
      .filter((row) => row.kind === 'nebula' && row.parent === host.id && row.id !== view)
      .map(({id, name}) => ({id, name})),
  ];
}

type Projected = NebulaRoute & { x: number; y: number; z: number };
export function visibleNebulaRoutes(routes: Projected[]) {
  return routes.filter(({x, y, z}) =>
    Number.isFinite(z) && z > -1 && z < 1 && Math.abs(x) < .94 && Math.abs(y) < .8);
}

export function pickNebulaRoute(
  routes: Projected[], x: number, y: number, width: number, height: number,
): UniverseView | undefined {
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return;
  let best = 18;
  let selected: UniverseView | undefined;
  for (const route of visibleNebulaRoutes(routes)) {
    const score = projectedCoreScore(route, x, y, width, height);
    if (score < best) { best = score; selected = route.id; }
  }
  return selected;
}
