import type * as THREE from 'three';

/** Presentation parameters, not measured roughness or cloud optical depths.
 * Applies only to the existing unresolved/illustrative exoplanet material. */
export const EXOPLANET_DETAIL_LIMITS = Object.freeze({
  roughnessRadians: 0.62,
  maxNormalSlope: 0.16,
  resolvedFootprint: 0.28,
  unresolvedFootprint: 1.15,
  qualityStart: 0.35,
  qualityFull: 0.7,
  cloudDepthMinimum: 0.55,
  cloudDepthRange: 2.6,
});

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
function smoothstep(low: number, high: number, value: number) {
  const t = clamp01((value - low) / (high - low));
  return t * t * (3 - 2 * t);
}

/** Scalar references for bounded behavior tests; these are not GPU renders. */
export function exoplanetDetailWeight(
  footprint: number,
  quality: number,
  emission: number,
) {
  const p = EXOPLANET_DETAIL_LIMITS;
  return (
    (1 - smoothstep(p.resolvedFootprint, p.unresolvedFootprint, footprint)) *
    smoothstep(p.qualityStart, p.qualityFull, quality) *
    smoothstep(0.03, 0.14, emission)
  );
}

export function exoplanetRoughDiffuse(
  incidence: number,
  emission: number,
  lightViewDot: number,
) {
  const day = clamp01(incidence);
  const view = Math.max(clamp01(emission), 0.04);
  const sigma2 = EXOPLANET_DETAIL_LIMITS.roughnessRadians ** 2;
  const a = 1 - (0.5 * sigma2) / (sigma2 + 0.33);
  const b = (0.45 * sigma2) / (sigma2 + 0.09);
  const azimuth = Math.max(0, lightViewDot - day * view);
  return day * Math.min(1.15, a + (b * azimuth) / Math.max(day, view, 0.09));
}

export function exoplanetCloudResponse(
  density: number,
  incidence: number,
  emission: number,
  forwardCosine: number,
) {
  const p = EXOPLANET_DETAIL_LIMITS;
  const tau = p.cloudDepthMinimum + p.cloudDepthRange * clamp01(density);
  const coverage = 1 - Math.exp(-tau);
  const slantCoverage = 1 - Math.exp(-tau / Math.max(clamp01(emission), 0.12));
  const day = clamp01(incidence);
  return {
    albedoGain: 0.8 + 0.3 * coverage,
    diffuse: day ** 0.78 * (0.72 + 0.3 * coverage),
    forward:
      0.1 *
      clamp01(forwardCosine) ** 4 *
      Math.sqrt(day) *
      (slantCoverage - coverage),
  };
}

/** Fail closed: changing the inherited field contract requires an explicit review.
 * All substitutions are prepared before assigning the final shader. */
export function enhanceIllustrativeExoplanetMaterial(
  material: THREE.ShaderMaterial,
) {
  if (!material.uniforms.uSeedOffset || !material.uniforms.uGiant)
    throw new Error(
      'Exoplanet detail requires the illustrative exoplanet material',
    );
  if (material.userData.exoplanetMaterialDetail)
    throw new Error('Exoplanet detail has already been applied');

  let shader = material.fragmentShader;
  const replace = (anchor: string, replacement: string) => {
    if (shader.split(anchor).length !== 2)
      throw new Error(`Exoplanet shader contract changed: ${anchor}`);
    shader = shader.replace(anchor, replacement);
  };
  const p = EXOPLANET_DETAIL_LIMITS;
  replace(
    'uniform vec3 uSeedOffset;',
    `uniform vec3 uSeedOffset;
    // Rough diffuse scattering; the sigma value is an artistic prior, not data.
    float exoRoughDiffuse(float day,float emission,vec3 L,vec3 V) {
      float sigma2=${p.roughnessRadians}*${p.roughnessRadians};
      float A=1.-.5*sigma2/(sigma2+.33);
      float B=.45*sigma2/(sigma2+.09);
      float azimuth=max(dot(L,V)-day*emission,0.);
      return day*min(1.15,A+B*azimuth/max(max(day,emission),.09));
    }`,
  );
  replace(
    'float mineralHeight=0.;',
    'float mineralHeight=0.;\n      float cloudDensity=.5;',
  );
  replace(
    'albedo*=.91+.14*wisps;',
    `albedo*=.91+.14*wisps;
        cloudDensity=cloud;`,
  );
  replace(
    'N=normalize(abs(det)*N-sign(det)*gradient);',
    `// Limit the inherited illustrative bump, never displace geometry.
        // Stable at a grazing view and when the sphere falls below pixel scale.
        vec3 slope=sign(det)*gradient/max(abs(det),1.e-12);
        slope*=min(1.,${p.maxNormalSlope}/max(length(slope),1.e-6));
        float footprint=max(length(dFdx(n*37.)),length(dFdy(n*37.)));
        float resolved=1.-smoothstep(${p.resolvedFootprint},${p.unresolvedFootprint},footprint);
        float detailWeight=resolved*smoothstep(${p.qualityStart},${p.qualityFull},uQuality)*smoothstep(.03,.14,max(dot(N,V),0.));
        N=normalize(N-slope*detailWeight);`,
  );
  replace(
    'float diffuse=mix(.76*day+.24*day/(day+emission+.09),pow(day,.78),uGiant);',
    `float diffuse;
      float cloudForward=0.;
      if(uGiant<.5) {
        // Broad, matte angular response instead of a fixed lunar-like mixture.
        diffuse=exoRoughDiffuse(day,emission,L,V)*1.15;
      } else {
        // Reuse existing illustrative jets/wisps. No new weather or atmosphere
        // detection is claimed, and this opaque material adds no shell/pass.
        float tau=${p.cloudDepthMinimum}+${p.cloudDepthRange}*clamp(cloudDensity,0.,1.);
        float coverage=1.-exp(-tau);
        float slantCoverage=1.-exp(-tau/max(emission,.12));
        albedo*=.80+.30*coverage;
        diffuse=pow(day,.78)*(.72+.30*coverage);
        float forward=pow(max(dot(-L,V),0.),4.);
        cloudForward=.10*forward*sqrt(day)*(slantCoverage-coverage);
      }`,
  );
  replace(
    'vec3 appearance=albedo*(vec3(.003)+light*diffuse*1.18);',
    `vec3 appearance=albedo*(vec3(.003)+light*diffuse*1.18);
      appearance+=light*cloudForward;`,
  );

  material.fragmentShader = shader;
  material.name += ' / resolved material response';
  material.userData.exoplanetMaterialDetail = {
    version: 1,
    confidence: 'illustrative',
    family:
      material.uniforms.uGiant.value > 0.5
        ? 'cloud-illustration'
        : 'solid-illustration',
  };
  return material;
}
