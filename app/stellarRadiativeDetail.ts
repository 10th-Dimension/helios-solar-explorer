/** Bounded presentation priors, NOT fitted stellar-atmosphere coefficients.
 * Spectral color, catalog values and the inherited procedural fields stay separate.
 * These parameters give the existing fields a class-aware center-to-limb response.
 */
export type StellarRadiativeProfile = {
  limbLinear: number;
  limbQuadratic: number;
  limbChroma: number;
  detailContrast: number;
  faculaLimbGain: number;
  evolutionRate: number;
  windowDepth: number;
};

export function stellarRadiativeProfile(family: {
  brown: boolean;
  brownBand: number;
  remnant: boolean;
  known: boolean;
  hot: boolean;
  spectralFamily: string;
}): StellarRadiativeProfile {
  if (family.brown)
    return {
      limbLinear: 0.34,
      limbQuadratic: 0.12,
      limbChroma: 0.025,
      detailContrast: 1,
      faculaLimbGain: 0,
      evolutionRate: 1,
      windowDepth: [0.18, 0.25, 0.32][family.brownBand] ?? 0.18,
    };
  if (family.remnant)
    return {
      limbLinear: 0.2,
      limbQuadratic: 0.08,
      limbChroma: 0.012,
      detailContrast: 0.34,
      faculaLimbGain: 0,
      evolutionRate: 0.18,
      windowDepth: 0,
    };
  if (!family.known)
    return {
      limbLinear: 0.3,
      limbQuadratic: 0.1,
      limbChroma: 0,
      detailContrast: 0.48,
      faculaLimbGain: 0,
      evolutionRate: 0.32,
      windowDepth: 0,
    };
  if (family.hot)
    return {
      limbLinear: 0.26,
      limbQuadratic: 0.12,
      limbChroma: 0.025,
      detailContrast: 0.8,
      faculaLimbGain: 0,
      evolutionRate: 0.55,
      windowDepth: 0,
    };
  const band = Math.max(0, 'FGKM'.indexOf(family.spectralFamily));
  return {
    limbLinear: [0.36, 0.41, 0.44, 0.47][band],
    limbQuadratic: [0.17, 0.16, 0.15, 0.14][band],
    limbChroma: [0.04, 0.055, 0.06, 0.065][band],
    detailContrast: 1,
    faculaLimbGain: 0.78,
    evolutionRate: [0.9, 0.82, 0.74, 0.66][band],
    windowDepth: 0,
  };
}

export const STELLAR_DETAIL_LIMITS = Object.freeze({
  resolvedFootprint: 0.45,
  unresolvedFootprint: 1.45,
  minimumQualityContrast: 0.55,
  minimumWindowTransmission: 0.18,
  slantFloor: 0.22,
});

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Scalar references for the shader bounds, not rendered-pixel verification. */
export function stellarDetailResolution(footprint: number) {
  const p = STELLAR_DETAIL_LIMITS;
  const t = clamp01(
    (footprint - p.resolvedFootprint) /
      (p.unresolvedFootprint - p.resolvedFootprint),
  );
  return 1 - t * t * (3 - 2 * t);
}

export function stellarQualityContrast(quality: number) {
  const minimum = STELLAR_DETAIL_LIMITS.minimumQualityContrast;
  return minimum + (1 - minimum) * clamp01(quality);
}

export function stellarLimbResponse(
  p: StellarRadiativeProfile,
  emission: number,
) {
  const edge = 1 - clamp01(emission);
  const luminance = 1 - p.limbLinear * edge - p.limbQuadratic * edge * edge;
  return [
    luminance,
    luminance * (1 - p.limbChroma * 0.45 * edge),
    luminance * (1 - p.limbChroma * edge),
  ];
}

export function stellarWindowTransmission(
  p: StellarRadiativeProfile,
  emission: number,
) {
  const mu = clamp01(emission);
  return Math.max(
    STELLAR_DETAIL_LIMITS.minimumWindowTransmission,
    Math.exp(
      (-p.windowDepth * (1 - mu)) / (mu + STELLAR_DETAIL_LIMITS.slantFloor),
    ),
  );
}

export function stellarFaculaResponse(
  p: StellarRadiativeProfile,
  emission: number,
) {
  return p.faculaLimbGain > 0
    ? 0.55 + p.faculaLimbGain * (1 - clamp01(emission))
    : 0;
}

/** No extra noise octaves, textures or render passes. Every frequency is removed
 * before its nonlinear contrast is used when its pixel footprint is unresolved.
 */
export const STELLAR_RADIATIVE_GLSL = /* glsl */ `
  uniform vec3 uLimbCoefficients;
  uniform float uDetailContrast; uniform float uFaculaLimbGain;
  uniform float uEvolutionRate; uniform float uWindowDepth;
  float stellarResolution(vec3 p) {
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    return 1.-smoothstep(${STELLAR_DETAIL_LIMITS.resolvedFootprint},${STELLAR_DETAIL_LIMITS.unresolvedFootprint},footprint);
  }
  float stellarNoise(vec3 p,out float resolved) {
    resolved=stellarResolution(p);
    return mix(.5,noise3(p),resolved);
  }
  float stellarFbm(vec3 p) {
    return filteredNoise(p)*.57+filteredNoise(p*2.03+11.7)*.28+filteredNoise(p*4.11-4.2)*.15;
  }
  vec3 stellarLimb(float mu) {
    float edge=1.-clamp(mu,0.,1.);
    float luminance=1.-uLimbCoefficients.x*edge-uLimbCoefficients.y*edge*edge;
    return luminance*(vec3(1.)-uLimbCoefficients.z*vec3(0.,.45,1.)*edge);
  }
  float stellarWindow(float mu) {
    return max(${STELLAR_DETAIL_LIMITS.minimumWindowTransmission},exp(-uWindowDepth*(1.-mu)/(mu+${STELLAR_DETAIL_LIMITS.slantFloor})));
  }
  float stellarFacula(float mu) {
    return uFaculaLimbGain>0. ? .55+uFaculaLimbGain*(1.-mu) : 0.;
  }
  float stellarQuality(float quality) {
    return mix(${STELLAR_DETAIL_LIMITS.minimumQualityContrast},1.,clamp(quality,0.,1.));
  }
`;
