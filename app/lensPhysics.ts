/** Schwarzschild spatial null-orbit equation, rs=1. Finite observer initialization is approximate.
 * x'' = -1.5 |x × v|² x / |x|⁵; leapfrog integration. Not Kerr or radiative transfer.
 * CPU reference uses the same equation as the shader with smaller steps for convergence tests. */
export function traceNullOrbit(
  origin: number[],
  direction: number[],
  stepFraction = 0.035,
  limit = 1600,
) {
  const p = [...origin],
    v = [...direction];
  const norm = Math.hypot(...v);
  for (let i = 0; i < 3; i++) v[i] /= norm;
  const h = [
    p[1] * v[2] - p[2] * v[1],
    p[2] * v[0] - p[0] * v[2],
    p[0] * v[1] - p[1] * v[0],
  ];
  const h2 = h.reduce((s, x) => s + x * x, 0);
  const crossings: number[][] = [];
  let minRadius = Infinity;
  const acc = (x: number[]) => {
    const r = Math.hypot(...x);
    return x.map((c) => (-1.5 * h2 * c) / Math.pow(r, 5));
  };
  for (let n = 0; n < limit; n++) {
    const r = Math.hypot(...p);
    minRadius = Math.min(minRadius, r);
    if (r < 1.01)
      return { captured: true, direction: v, minRadius, crossings, steps: n };
    if (r > 90 && p.reduce((s, x, i) => s + x * v[i], 0) > 0)
      return { captured: false, direction: v, minRadius, crossings, steps: n };
    const dt = Math.max(0.012, Math.min(2, r * stepFraction)),
      a = acc(p),
      old = [...p];
    for (let i = 0; i < 3; i++) {
      v[i] += a[i] * dt * 0.5;
      p[i] += v[i] * dt;
    }
    const b = acc(p);
    for (let i = 0; i < 3; i++) v[i] += b[i] * dt * 0.5;
    if (old[1] * p[1] < 0) {
      const f = old[1] / (old[1] - p[1]);
      crossings.push(old.map((x, i) => x + (p[i] - x) * f));
    }
  }
  return { captured: false, direction: v, minRadius, crossings, steps: limit };
}
