/** Shared illustrative geometry, not measured tidal or outflow trajectories.
 * Both render layers must agree before adding independent small-scale scatter. */
export const TIDAL_TAIL = Object.freeze({
  rootRadius: Math.hypot(0.28, 0.12),
  rootAngle: Math.atan2(0.12, 0.28),
  endRadius: 0.94,
  turn: 2.35,
  fadeStart: 0.68,
});
export const STARBURST_WIND = Object.freeze({
  baseRadius: 0.04,
  flare: 0.28,
  fadeStart: 0.32,
  endHeight: 0.78,
});

function smoothstep(a: number, b: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function tidalTailFrame(t: number, side: number) {
  const radius =
    TIDAL_TAIL.rootRadius + (TIDAL_TAIL.endRadius - TIDAL_TAIL.rootRadius) * t;
  const angle =
    TIDAL_TAIL.rootAngle + TIDAL_TAIL.turn * t + (side < 0 ? Math.PI : 0);
  return {
    radius,
    angle,
    x: radius * Math.cos(angle),
    z: radius * Math.sin(angle),
  };
}
export function tidalTailFade(t: number) {
  return 1 - smoothstep(TIDAL_TAIL.fadeStart, 1, t);
}
export function starburstWindRadius(height: number) {
  return STARBURST_WIND.baseRadius + Math.abs(height) * STARBURST_WIND.flare;
}
export function starburstWindFade(height: number) {
  return (
    1 -
    smoothstep(
      STARBURST_WIND.fadeStart,
      STARBURST_WIND.endHeight,
      Math.abs(height),
    )
  );
}

export const galaxyMorphologyDetailGLSL = `
float tidalTailDensity(vec3 p){
 float r=length(p.xz);
 float t=(r-${TIDAL_TAIL.rootRadius})/${TIDAL_TAIL.endRadius - TIDAL_TAIL.rootRadius};
 float angle=${TIDAL_TAIL.rootAngle}+${TIDAL_TAIL.turn}*t;
 // sin has two zeroes, one for each of the opposite outward tails.
 float across=sin(atan(p.z,p.x)-angle)*r;
 float width=.055+.035*clamp(t,0.,1.);
 float taper=smoothstep(-.08,.08,t)*(1.-smoothstep(${TIDAL_TAIL.fadeStart},1.,t));
 return exp(-pow(across/width,2.)-pow(p.y/.035,2.))*taper;
}
float starburstWindDensity(vec3 p){
 float h=abs(p.y),r=length(p.xz);
 float rim=${STARBURST_WIND.baseRadius}+h*${STARBURST_WIND.flare};
 float taper=1.-smoothstep(${STARBURST_WIND.fadeStart},${STARBURST_WIND.endHeight},h);
 return exp(-pow((r-rim)*17.,2.))*exp(-h*5.)*(1.-exp(-h*20.))*taper;
}
`;
