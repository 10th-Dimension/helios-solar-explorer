// The upstream NASA links remain intact in the source snapshot. Open the
// verified author copies for references that are currently hard to access.
const openPaperByAdsPath = new Map<string, string>([
  ['/abs/2024ApJ...973L...8X/abstract', 'https://arxiv.org/abs/2408.13340'],
  ['/abs/2026A&A...709A.165W/abstract', 'https://arxiv.org/abs/2604.07447'],
  ['/abs/2018A&A...618A.142B/abstract', 'https://arxiv.org/abs/1806.03870'],
  ['/abs/2021PSJ.....2....1A/abstract', 'https://arxiv.org/abs/2010.01074'],
]);

/** Upstream reference strings are data. Never render their HTML as executable markup. */
export function scholarlyReference(value: string | null) {
  const raw = value?.match(/href=["']?([^\s"'>]+)/)?.[1];
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && url.hostname === 'ui.adsabs.harvard.edu'
      ? openPaperByAdsPath.get(url.pathname) ?? url.href
      : null;
  } catch {
    return null;
  }
}
export function formatCatalogError(
  value: number | null,
  plus: number | null,
  minus: number | null,
  unit: string,
) {
  if (value === null) return 'Not cataloged';
  return `${value} ${unit}${plus === null || minus === null ? ' · reported uncertainty unavailable' : ` (+${Math.abs(plus)} / −${Math.abs(minus)})`}`;
}
