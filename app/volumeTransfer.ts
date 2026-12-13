/** Mean transmission through one homogeneous ray segment. This corrects the
 * integration, not the illustrative density or the physical scale of a model. */
export function segmentEmissionFactor(opticalDepth: number) {
  if (!Number.isFinite(opticalDepth) || opticalDepth < 0)
    throw new RangeError('Optical depth must be finite and nonnegative');
  return opticalDepth < 0.001
    ? 1 - opticalDepth * 0.5 + (opticalDepth * opticalDepth) / 6
    : -Math.expm1(-opticalDepth) / opticalDepth;
}

/** Reuse the attenuation already computed for the segment: no extra exp, noise
 * fetches, samples, or resources. The small-depth series avoids cancellation. */
export const volumeTransferGLSL = `
float segmentEmissionFactor(float opticalDepth,float attenuation){
 return opticalDepth<.001?1.-opticalDepth*.5+opticalDepth*opticalDepth/6.:(1.-attenuation)/opticalDepth;
}
`;
