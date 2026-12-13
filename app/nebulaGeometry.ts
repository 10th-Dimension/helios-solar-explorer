/** Stable tracers are illustrative stars, not a recovered stellar census. */
export function nebulaTracers(seed: number, count: number) {
  const positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    sizes = new Float32Array(count);
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2,
      mu = random() * 2 - 1,
      r = Math.pow(random(), 0.65) * 0.95;
    positions.set(
      [
        r * Math.sqrt(1 - mu * mu) * Math.cos(angle),
        r * mu,
        r * Math.sqrt(1 - mu * mu) * Math.sin(angle),
      ],
      i * 3,
    );
    const warm = random();
    colors.set([0.66 + warm * 0.34, 0.76 + warm * 0.15, 1 - warm * 0.3], i * 3);
    sizes[i] = 0.7 + Math.pow(random(), 7) * 2.8;
  }
  return { positions, colors, sizes };
}
