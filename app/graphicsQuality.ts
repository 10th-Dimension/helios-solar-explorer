export type GraphicsQuality = 'ULTRA' | 'HIGH' | 'BALANCED';
export type GraphicsQualitySetting = GraphicsQuality | 'AUTO';

export const GRAPHICS_QUALITY_OPTIONS = [
  { value: 'AUTO', label: 'Auto' },
  { value: 'ULTRA', label: 'Ultra' },
  { value: 'HIGH', label: 'High' },
  { value: 'BALANCED', label: 'Balanced' },
] as const satisfies ReadonlyArray<{ value: GraphicsQualitySetting; label: string }>;

// Retain the renderer's internal Detail/Economy names; these are not UI tiers.
const galaxyQualityBySetting = {
  AUTO: 'AUTO',
  ULTRA: 'DETAIL',
  HIGH: 'HIGH',
  BALANCED: 'ECONOMY',
} as const satisfies Record<GraphicsQualitySetting, string>;

export type GalaxyGraphicsQuality =
  (typeof galaxyQualityBySetting)[GraphicsQualitySetting];

export function galaxyGraphicsQuality(setting: GraphicsQualitySetting) {
  return galaxyQualityBySetting[setting];
}
export const GRAPHICS_PROFILES = {
  ULTRA: { pixelRatio: 2, sphereSegments: 112, starCount: 16000, atmosphereDetail: 1, ringSegments: 256, cloudOpacity: .94 },
  HIGH: { pixelRatio: 1.6, sphereSegments: 72, starCount: 9000, atmosphereDetail: .7, ringSegments: 160, cloudOpacity: .9 },
  BALANCED: { pixelRatio: 1, sphereSegments: 40, starCount: 3500, atmosphereDetail: .35, ringSegments: 96, cloudOpacity: .82 },
} as const;

export function automaticGraphicsQuality(width: number, cores: number): GraphicsQuality {
  return width < 760 ? 'BALANCED' : cores >= 8 ? 'ULTRA' : 'HIGH';
}
