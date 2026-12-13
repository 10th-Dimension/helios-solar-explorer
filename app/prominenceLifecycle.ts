/** Accelerated illustrative activity, not a measured eruption rate or clock.
 * Most cycles stay anchored and fade; a minority expand and disperse gently. */
export const PROMINENCE_LIFECYCLE = Object.freeze({
  period: 23,
  regionOffset: 3.37,
  strandOffset: 0.12,
  birthStart: 0.04,
  birthEnd: 0.2,
  fadeStart: 0.56,
  fadeEnd: 0.94,
  riseStart: 0.18,
  riseEnd: 0.6,
  releaseStart: 0.54,
  releaseEnd: 0.9,
  dispersalEvery: 4,
});
export const PROMINENCE_STYLE = Object.freeze({
  solar: Object.freeze({ lift: 0.065, wobble: 0.006, dispersal: 0.045 }),
  stellar: Object.freeze({ lift: 0.16, wobble: 0.014, dispersal: 0.06 }),
});
const smooth = (a: number, b: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function prominenceLifecycle(
  time: number,
  region: number,
  strand: number,
  timeOffset = 0,
) {
  const p = PROMINENCE_LIFECYCLE;
  const clock =
    (time + timeOffset + region * p.regionOffset + strand * p.strandOffset) /
    p.period;
  const epoch = Math.floor(clock),
    phase = clock - epoch;
  const selected =
    (((epoch + region) % p.dispersalEvery) + p.dispersalEvery) %
      p.dispersalEvery ===
    0;
  const release = smooth(p.releaseStart, p.releaseEnd, phase);
  return {
    epoch,
    phase,
    selected,
    life:
      smooth(p.birthStart, p.birthEnd, phase) *
      (1 - smooth(p.fadeStart, p.fadeEnd, phase)),
    rise: smooth(p.riseStart, p.riseEnd, phase),
    release,
    dispersal: selected ? release : 0,
  };
}

const p = PROMINENCE_LIFECYCLE;
export const prominenceLifecycleGLSL = /* glsl */ `
vec4 prominenceLifecycle(float time,float offset,float region,float strand){
 float clock=(time+offset+region*${p.regionOffset}+strand*${p.strandOffset})/${p.period}.;
 float epoch=floor(clock),phase=fract(clock);
 float selected=1.-step(.5,mod(epoch+region,${p.dispersalEvery}.));
 float birth=smoothstep(${p.birthStart},${p.birthEnd},phase);
 float life=birth*(1.-smoothstep(${p.fadeStart},${p.fadeEnd},phase));
 float rise=smoothstep(${p.riseStart},${p.riseEnd},phase);
 float release=smoothstep(${p.releaseStart},${p.releaseEnd},phase);
 return vec4(life,rise,release,selected*release);
}
`;
export const prominenceDissolveGLSL = /* glsl */ `
varying float vLoopLife;
varying float vLoopDispersal;
float prominenceDissolve(vec2 loopUv,float strandPhase){
 // Smooth thinning along existing threads, never extra particles or a hard cut.
 float arch=max(0.,sin(loopUv.x*3.141593));
 float roots=mix(1.,smoothstep(.02,.30,arch),vLoopDispersal);
 float wisps=1.-vLoopDispersal*.72*(.5+.5*sin(loopUv.x*19.+strandPhase*4.));
 return roots*wisps;
}
`;
