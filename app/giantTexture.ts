import * as THREE from 'three';

// Broad cloud belts in degrees north, characteristic half-width and relative
// shade. These are hand-placed illustration parameters, not measurements.
// Preserve the faint contrast of Uranus and the slightly bluer Neptune.
// https://science.nasa.gov/photojournal/saturn-in-color/
// https://science.nasa.gov/asset/hubble/uranus-and-neptune/
// https://academic.oup.com/mnras/article/527/4/11521/7511973
const weatherBelts: Record<string, [number, number, number][]> = {
  saturn: [
    [0, 11, -0.36],
    [14, 3, 0.22],
    [-17, 5.5, 0.21],
    [22, 4.6, -0.11],
    [-24, 2.8, -0.16],
    [32, 5, 0.22],
    [-37, 3.5, 0.16],
    [48, 6, -0.11],
  ],
  uranus: [
    [18, 2.4, -0.17],
    [42, 6, 0.2],
    [-29, 9, 0.14],
    [-48, 7, -0.09],
  ],
  neptune: [
    [2, 10, -0.16],
    [-13, 6, 0.19],
    [25, 8, 0.16],
    [-34, 4, -0.18],
    [42, 5, -0.12],
    [-53, 9, 0.16],
  ],
};

/**
 * Deterministic illustrative atmospheres, not observation mosaics or current
 * weather. Belt structure, storms, and Saturn's hexagon are visual models.
 * Uranus/Neptune use restrained natural-colour-inspired cyan/blue palettes;
 * the famous saturated Voyager Neptune treatment is deliberately avoided.
 */
export function createGiantTexture(
  id: string,
  worldColor: string,
  accent: string,
) {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  const pixels = image.data;
  const tau = Math.PI * 2;
  let seed = 5381;
  for (let i = 0; i < id.length; i++)
    seed = ((seed << 5) + seed) ^ id.charCodeAt(i);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  // A tileable low-frequency random field amortizes noise work over 2M pixels.
  const fieldWidth = 128;
  const fieldHeight = 128;
  const field = new Float32Array(fieldWidth * fieldHeight);
  for (let i = 0; i < field.length; i++) field[i] = random();
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const noise = (
    u: number,
    v: number,
    frequency: number,
    period = fieldWidth,
  ) => {
    const x = (((u * frequency) % period) + period) % period;
    const y = (((v * frequency) % fieldHeight) + fieldHeight) % fieldHeight;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const tx = smooth(x - ix);
    const ty = smooth(y - iy);
    const nx = (ix + 1) % period;
    const ny = (iy + 1) % fieldHeight;
    return mix(
      mix(field[iy * fieldWidth + ix], field[iy * fieldWidth + nx], tx),
      mix(field[ny * fieldWidth + ix], field[ny * fieldWidth + nx], tx),
      ty,
    );
  };
  const rgb = (css: string) => {
    const hex = new THREE.Color(css).getHex();
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  };
  const palettes: Record<
    string,
    { light: number[]; dark: number[]; turbulence: number; contrast: number }
  > = {
    jupiter: {
      light: [227, 214, 187],
      dark: [145, 108, 85],
      turbulence: 0.013,
      contrast: 1,
    },
    saturn: {
      light: [241, 228, 196],
      dark: [177, 148, 113],
      turbulence: 0.003,
      contrast: 0.34,
    },
    uranus: {
      light: [171, 209, 213],
      dark: [132, 176, 190],
      turbulence: 0.002,
      contrast: 0.18,
    },
    neptune: {
      light: [163, 205, 217],
      dark: [113, 157, 184],
      turbulence: 0.004,
      contrast: 0.28,
    },
  };
  const palette = palettes[id] ?? {
    light: rgb(worldColor),
    dark: rgb(accent),
    turbulence: 0.008,
    contrast: 0.3,
  };
  const periodicDifference = (u: number, center: number) => {
    const d = u - center;
    return d - Math.round(d);
  };
  // Longitude functions repeat exactly at u=0/1, eliminating a vertical seam.
  const longitude = new Float64Array(width);
  const waveA = new Float64Array(width);
  const waveB = new Float64Array(width);
  const waveC = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    const angle = (x / width) * tau;
    longitude[x] = angle;
    waveA[x] = Math.sin(angle * 7 + Math.sin(angle * 3) * 0.8);
    waveB[x] = Math.sin(angle * 17 + Math.sin(angle * 5) * 1.8);
    waveC[x] = Math.sin(angle * 39 + Math.sin(angle * 11) * 0.5);
  }
  // Bake the irregular latitude profile once per row. Sample it continuously
  // at the warped latitude rather than painting rings on exact pixel rows.
  const belts = weatherBelts[id];
  const shades = new Float32Array(height);
  if (belts) {
    for (let i = 0; i < height; i++) {
      const degrees = 90 - (i / (height - 1)) * 180;
      for (const [center, width, amount] of belts)
        shades[i] += amount * Math.exp(-(((degrees - center) / width) ** 2));
    }
  }
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const latitude = (0.5 - v) * Math.PI;
    const poleDamping = Math.cos(latitude);
    // A pole is one point: fade longitude detail before the axis.
    const polarDetail = smooth(clamp(poleDamping * 4));
    const highLatitude = smooth(clamp((Math.abs(latitude) - 0.55) / 0.88));
    const shear = Math.sin(v * 67) * 3;
    const hood = smooth(clamp((0.284 - v) / 0.15));
    for (let x = 0; x < width; x++) {
      const u = x / width;
      // Wind stretches structures along parallels. Use different integer
      // wrap periods so the fields don't share a grid or break at longitude 0.
      const n0 = mix(
        0.5,
        belts ? noise(u, v * 6, 16, 16) : noise(u * 4, v * 2, 32),
        polarDetail,
      );
      const n1 = mix(
        0.5,
        belts
          ? noise(u * 3 + 0.375, v * 14 + n0 * 0.13, 16, 48)
          : noise(u * 8 + 0.375, v * 5 + 0.21, 16),
        polarDetail,
      );
      const n2 = mix(
        0.5,
        belts
          ? noise(u * 16 + 0.75, v * 50 + n1 * 0.21, 8)
          : noise(u * 16 + 0.75, v * 12, 8),
        polarDetail,
      );
      let displacement =
        (waveA[x] * 0.46 +
          waveB[x] * 0.22 +
          waveC[x] * 0.08 +
          (n0 - 0.5) * 0.8 +
          (n1 - 0.5) * 0.22) *
        palette.turbulence *
        poleDamping;
      let stormRadius = 10;
      let stormAngle = 0;
      if (id === 'jupiter') {
        const sx = periodicDifference(u, 0.68) / 0.051;
        const sy = (v - (0.5 + 22 / 180)) / 0.035;
        stormRadius = Math.sqrt(sx * sx + sy * sy);
        stormAngle = Math.atan2(sy, sx);
        if (stormRadius < 2.4) {
          displacement +=
            Math.sin(stormAngle + stormRadius * 3) *
            0.013 *
            Math.exp(-stormRadius * stormRadius * 0.5);
        }
      }
      // Latitude-conditioned filament shear: not isotropic surface noise.
      if (id === 'saturn') {
        displacement +=
          Math.sin(longitude[x] * 23 + shear + n1 * 2) * 0.0009 * poleDamping;
      }
      const warpedV = v + displacement;
      const broad = Math.sin(warpedV * Math.PI * 17 + n0 * 0.9);
      const narrow = Math.sin(warpedV * Math.PI * 47 + n1 * 1.6);
      const fine = Math.sin(
        warpedV * Math.PI * 127 + waveB[x] * 0.4 * polarDetail,
      );
      let darkness = clamp(
        0.46 + (broad * 0.29 + narrow * 0.13 + fine * 0.035) * palette.contrast,
      );
      if (belts) {
        const row = clamp(warpedV) * (height - 1);
        const i = Math.min(height - 2, Math.floor(row));
        darkness = clamp(darkness + mix(shades[i], shades[i + 1], row - i));
      }
      if (id === 'jupiter') {
        const latDegrees = (Math.abs(latitude) * 180) / Math.PI;
        // Warm main belts flank the pale equatorial zone.
        const mainBelts = Math.exp(-Math.pow((latDegrees - 14) / 5.2, 2));
        darkness = clamp(darkness * 0.6 + mainBelts * 0.43 + (n1 - 0.5) * 0.14);
      }
      let red = mix(palette.light[0], palette.dark[0], darkness);
      let green = mix(palette.light[1], palette.dark[1], darkness);
      let blue = mix(palette.light[2], palette.dark[2], darkness);
      const textureDetail =
        (n2 - 0.5) * (id === 'jupiter' ? 13 : id === 'saturn' ? 5 : 1.8);
      red += textureDetail;
      green += textureDetail;
      blue += textureDetail;
      if (id === 'jupiter' && stormRadius < 1.48) {
        const edge = clamp((1.48 - stormRadius) * 2.5);
        const swirl = clamp(
          0.5 +
            Math.sin(stormAngle * 2 + stormRadius * 7 + n1 * 4.5) * 0.26 +
            (n2 - 0.5) * 0.46,
        );
        const core = Math.exp(-stormRadius * stormRadius * 2.5);
        red = mix(red, 167 + swirl * 37 + core * 8, edge * 0.82);
        green = mix(green, 104 + swirl * 32 + core * 14, edge * 0.82);
        blue = mix(blue, 74 + swirl * 20 + core * 10, edge * 0.82);
      }
      if (id === 'jupiter') {
        for (let oval = 0; oval < 3; oval++) {
          const sx =
            periodicDifference(u, 0.12 + oval * 0.19) / (0.014 + oval * 0.002);
          const sy = (v - 0.69 - oval * 0.007) / 0.01;
          const r2 = sx * sx + sy * sy;
          if (r2 < 3) {
            const alpha = Math.exp(-r2 * 1.7) * 0.45;
            red = mix(red, 233, alpha);
            green = mix(green, 220, alpha);
            blue = mix(blue, 197, alpha);
          }
        }
      } else if (id === 'saturn') {
        const filaments =
          Math.sin(warpedV * Math.PI * 283 + waveC[x] * 0.5 * poleDamping) *
          0.8 *
          polarDetail;
        // Honey tones around the equator give way to a cooler polar haze.
        red += filaments - 39 * highLatitude;
        green += filaments - 20 * highLatitude;
        blue += filaments + 4 * highLatitude;
        // Short, broken streaks swept along the jets.
        for (let i = 0; i < 4; i++) {
          const dy = (v + displacement * 0.4 - (0.31 + i * 0.093)) / 0.005;
          if (Math.abs(dy) > 3) continue;
          const dx = periodicDifference(u, 0.13 + i * 0.217) / 0.032;
          const cloud = Math.exp(-(dx * dx + dy * dy)) * (0.09 + 0.21 * n1);
          red = mix(red, 240, cloud);
          green = mix(green, 226, cloud);
          blue = mix(blue, 196, cloud);
        }
        if (v < 0.1) {
          const sector =
            ((longitude[x] + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6;
          const hexagonRadius =
            0.065 / Math.cos(sector) + 0.0007 * Math.sin(longitude[x] * 18);
          const cap = smooth(clamp((hexagonRadius - v + 0.004) / 0.012));
          red = mix(red, 145, cap * 0.24);
          green = mix(green, 163, cap * 0.24);
          blue = mix(blue, 157, cap * 0.24);
          const rim =
            Math.exp(-Math.pow((v - hexagonRadius) / 0.0042, 2)) * 0.045;
          red *= 1 - rim;
          green *= 1 - rim;
          blue *= 1 - rim;
          const eye = Math.exp(-Math.pow(v / 0.009, 2));
          red = mix(red, 117, eye * 0.35);
          green = mix(green, 140, eye * 0.35);
          blue = mix(blue, 141, eye * 0.35);
        }
      } else if (id === 'uranus') {
        const polarHood = hood * (0.62 + 0.14 * (n0 - 0.5));
        red = mix(red, 199, polarHood);
        green = mix(green, 218, polarHood);
        blue = mix(blue, 214, polarHood);
        if (v > 0.22 && v < 0.32) {
          const cx = periodicDifference(u, 0.38) / 0.025;
          const cy = (warpedV - 0.27) / 0.008;
          const cloud = Math.exp(-(cx * cx + cy * cy)) * (0.2 + 0.3 * n1);
          red = mix(red, 216, cloud);
          green = mix(green, 230, cloud);
          blue = mix(blue, 226, cloud);
        }
      } else if (id === 'neptune') {
        // Faint belts behind an illustrative dark vortex and separate
        // methane-ice companion clouds. No claim of present-day positions.
        if (v > 0.55 && v < 0.73) {
          const sx = periodicDifference(u, 0.24) / 0.034;
          const sy = (warpedV - 0.64 + 0.003 * sx) / 0.022;
          const r2 = sx * sx + sy * sy;
          const darkStorm =
            (1 - smooth(clamp((r2 - 0.08) / 1.18))) * (0.34 + 0.16 * n0);
          red = mix(red, 64, darkStorm);
          green = mix(green, 104, darkStorm);
          blue = mix(blue, 135, darkStorm);
        }
        if (v > 0.32 && v < 0.7) {
          const companion = v > 0.5;
          const cx =
            periodicDifference(u, companion ? 0.275 : 0.63) /
            (companion ? 0.032 : 0.063);
          if (Math.abs(cx) < 3) {
            const cy =
              (v +
                displacement * 0.55 -
                (companion ? 0.617 : 0.37) -
                (companion ? 0.003 * cx * cx : 0.0015 * waveB[x])) /
              0.005;
            const plume = Math.exp(-(cx * cx + cy * cy));
            const trace = Math.exp(-(cx * cx * 0.6 + (cy + 2) ** 2 * 3)) * 0.45;
            const cloud =
              (plume + trace) * (0.24 + 0.7 * n1) * (companion ? 1 : 0.7);
            red = mix(red, 219, cloud);
            green = mix(green, 235, cloud);
            blue = mix(blue, 240, cloud);
          }
        }
      }
      // Fine deterministic grain breaks perfect smoothness without noisy pixels.
      const grain =
        (random() - 0.5) * (id === 'jupiter' ? 2.5 : 0.7) * polarDetail;
      const offset = (y * width + x) * 4;
      pixels[offset] = red + grain;
      pixels[offset + 1] = green + grain;
      pixels[offset + 2] = blue + grain;
      pixels[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.name = `Helios illustrative ${id} atmosphere 2048x1024`;
  return texture;
}
