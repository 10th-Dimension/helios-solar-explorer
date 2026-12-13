/**
 * Narrow visual interpretations of the cited NASA PHANGS plates.
 * All parameters (including both adopted illustrative population palettes) are
 * art direction, not measured light, star ages, dimensions, or exact sky maps.
 */
export type MorphologyPlate = 0 | 1 | 2 | 3 | 4 | 5;
export const morphologyPlate = (id: string): MorphologyPlate => {
  switch (id) {
    case "ngc-1087":
      return 1; // short bar; broad mottled streams
    case "ngc-1385":
      return 2; // offset inner light and one-sided hooked arcs
    case "ngc-1433":
      return 3; // clean boxlike bar and tenuous arm bridges
    case "ngc-1512":
      return 4; // compact nucleus, diffuse bar and extended oval arms
    case "ngc-3351":
      return 5; // concentrated knotty nuclear ring and interrupted curved outer ridges
    default:
      return 0;
  }
};
const ovalRings = {
  4: [
    [0.105, 0.081, 0.012],
    [0.87, 0.51, 0.038],
  ],
  5: [
    [0.080, 0.063, 0.012],
    [0.197, 0.156, 0.020],
    [0.595, 0.53, 0.035],
  ],
} as const;
const wedge = (a: number) =>
  0.14 + 0.86 * (0.5 + 0.5 * Math.cos(a - 0.52)) ** 2;
export const uniformHooks = [
  [0.34, 0.3, 0.73, 0.024],
  [0.66, 0.62, 0.92, 0.032],
  [0.53, -1.33, 1.05, 0.029],
] as const;

export function comparisonPosition(
  plate: MorphologyPlate,
  phase: number,
  winding: number,
  random: () => number,
  gaussian: () => number,
) {
  let x: number,
    z: number,
    lift = 0.021,
    light = 1,
    group = 0;
  const pick = random(),
    a = random() * Math.PI * 2;
  function oval(axes: readonly [number, number, number], angle = a) {
    const j = gaussian() * axes[2];
    return [
      (axes[0] + j) * Math.cos(angle),
      (axes[1] + j) * Math.sin(angle),
    ] as const;
  }
  function disk(rad: number) {
    return [rad * Math.cos(a), rad * Math.sin(a)] as const;
  }
  if (plate === 1) {
    if (pick < 0.11) {
      x = (random() - 0.5) * 0.37;
      z = gaussian() * 0.041;
      group = 1;
    } else if (pick < 0.77) {
      const r = 0.12 + 0.69 * random() ** 0.81;
      // Three broad, interleaving streams, with bright clumps throughout the disk.
      const t =
        Math.log(r + 0.055) * winding +
        phase +
        Math.floor(random() * 3) * 2.0944 +
        gaussian() * 0.31 +
        Math.sin(22 * r) * 0.16;
      x = r * Math.cos(t);
      z = r * Math.sin(t);
      light = 0.82 + 0.5 * random();
      group = pick > 0.59 ? 2 : 0;
    } else {
      [x, z] = disk(0.86 * random() ** 0.55);
      light = 0.52;
    }
  } else if (plate === 2) {
    if (pick < 0.09) {
      x = 0.043 + gaussian() * 0.073;
      z = -0.024 + gaussian() * 0.055;
      group = 1;
    } else if (pick < 0.69) {
      const h = uniformHooks[pick < 0.32 ? 0 : pick < 0.54 ? 1 : 2];
      const t = random(),
        az = h[1] + (t - 0.5) * h[2] + gaussian() * 0.1,
        r = h[0] + (t - 0.5) * 0.14 + gaussian() * h[3];
      x = Math.cos(az) * r;
      z = Math.sin(az) * r;
      light = 1.04 + 0.48 * random();
      group = 2;
    } else {
      [x, z] = disk(0.91 * random() ** 0.68);
      light = 0.16 + 0.28 * wedge(a);
    }
  } else if (plate === 3) {
    if (pick < 0.33) {
      if (pick < 0.08) {
        x = gaussian() * 0.063;
        z = gaussian() * 0.063;
        lift = 0.032;
      } else {
        x = (random() - 0.5) * 0.84;
        z =
          (random() - 0.5) *
            0.185 *
            Math.sqrt(Math.max(0.36, 1 - (x / 0.43) ** 4)) +
          gaussian() * 0.014;
      }
      group = 1;
    } else if (pick < 0.7) {
      const r = 0.34 + 0.58 * random(),
        t =
          Math.log(r + 0.055) * winding +
          phase +
          (random() < 0.5 ? Math.PI : 0) +
          gaussian() * 0.062;
      x = r * Math.cos(t);
      z = r * Math.sin(t);
      light = 0.54;
    } else {
      [x, z] = disk(0.94 * random() ** 0.64);
      light = 0.22;
    }
  } else if (plate === 4) {
    // A small active center inside a diffuse bar and a much wider oval of arms.
    if (pick < 0.13) {
      [x, z] = oval(ovalRings[4][0]); group = 2; light = 1.05;
    } else if (pick < 0.59) {
      [x, z] = oval(ovalRings[4][1]);
      const ripple = 1 + 0.046 * Math.sin(2*a+0.5) + 0.021 * Math.sin(5*a-0.7);
      x *= ripple; z *= ripple; light = 0.36 + 0.24 * Math.cos(2*a-0.8)**2;
    } else if (pick < 0.80) {
      x = (random()-0.5)*1.03; z = gaussian()*0.09; group = 1; light = 0.45;
    } else {
      [x, z] = disk(0.95*random()**0.56); light = 0.18;
    }
  } else {
    // Starburst ring stays compact; outer arms are curved arcs, not a second neon oval.
    if (pick < 0.44) {
      [x, z] = oval(ovalRings[5][pick < 0.09 ? 0 : 1]);
      group = pick < 0.09 ? 1 : 2;
      const knotPhase = a + 0.20*Math.sin(2*a+0.35);
      light = pick < 0.09 ? 0.88 : 0.55 + 1.12*(0.5+0.5*Math.cos(5*knotPhase))**2;
    } else if (pick < 0.60) {
      x = (random()-0.5)*0.72; z = gaussian()*0.092; group = 1; light = 0.67;
    } else if (pick < 0.88) {
      [x, z] = oval(ovalRings[5][2]);
      const sweep = 1+0.25*Math.sin(2*a-0.28);
      x *= sweep; z *= sweep;
      light = 0.045 + 0.78*Math.abs(Math.cos(a+0.64))**3;
    } else {
      [x, z] = disk(0.91*random()**0.61); light = 0.23;
    }
  }
  return { x, y: gaussian() * lift, z, light, group };
}

export const comparisonPortraitGLSL = `
#ifdef GALAXY_COMPARISON_PORTRAIT
#if GALAXY_COMPARISON_PORTRAIT == 4 || GALAXY_COMPARISON_PORTRAIT == 5
float comparedOval(vec2 q, vec2 radius, float sharpness) {
  float f=(length(q/radius)-1.)*sharpness;
  return exp(-f*f);
}
#endif
#if GALAXY_COMPARISON_PORTRAIT == 2
float comparedHook(float r,float a,float middle,float theta,float width,float blur){
  float span=(a-theta)/width+.5;
  float v=(r-middle-(span-.5)*.14)/blur;
  return exp(-v*v)*smoothstep(0.,.18,span)*(1.-smoothstep(.82,1.,span));
}
#endif
#endif
`;

export const comparisonDensityGLSL = `
#if GALAXY_COMPARISON_PORTRAIT == 1
  disk*=.76+1.2*spiral+3.05*knots;
  dust*=.58+1.6*knots;
  bulge=bulge*.56+bar*.47;
#elif GALAXY_COMPARISON_PORTRAIT == 2
  float hooks=comparedHook(r,a,.34,.30,.73,.032)+comparedHook(r,a,.66,.62,.92,.038)+comparedHook(r,a,.53,-1.33,1.05,.035);
  disk=disk*.16*side+exp(-y*65.)*hooks*(.26+.77*knots);
  bulge=exp(-length((p-vec3(.043,0.,-.024))*vec3(1.,1.5,1.))*18.)*.30;
  dust=dust*.28+hooks*exp(-y*95.)*(.26+.52*n);
#elif GALAXY_COMPARISON_PORTRAIT == 3
  vec2 q=abs(p.xz);
  // A boxy, smooth bar. No bright circular ridge in this interpretation.
  float box=max(q.x/.42,q.y/.108);
  float body=(1.-smoothstep(.70,1.14,box))*exp(-y*72.);
  bulge=bulge*.87+body*.18;
  disk*=.12+1.32*spiral+knots*.55;
  dust*=smoothstep(.31,.47,r)*.56;
#elif GALAXY_COMPARISON_PORTRAIT == 4
  float phi=atan(p.z/.51,p.x/.87), ripple=1.+.046*sin(2.*phi+.5)+.021*sin(5.*phi-.7);
  float outer=comparedOval(p.xz/ripple,vec2(.87,.51),15.), nucleus=comparedOval(p.xz,vec2(.105,.081),10.);
  disk=disk*.17+exp(-y*72.)*(outer*(.19+.48*knots)+nucleus*.83);
  dust=dust*.29+exp(-y*105.)*(outer*.46+nucleus*.60)*n;
  bulge*=.68;
#elif GALAXY_COMPARISON_PORTRAIT == 5
  float phi=atan(p.z/.53,p.x/.595), sweep=1.+.25*sin(2.*phi-.28);
  float outer=comparedOval(p.xz/sweep,vec2(.595,.53),14.)*(.045+.78*pow(abs(cos(phi+.64)),3.));
  float alpha=atan(p.z/.156,p.x/.197), knotPhase=alpha+.20*sin(2.*alpha+.35);
  float beads=.55+1.12*pow(.5+.5*cos(5.*knotPhase),2.);
  float nests=comparedOval(p.xz,vec2(.080,.063),10.)*.50+comparedOval(p.xz,vec2(.197,.156),10.)*beads;
  float cross=(p.z-.38*p.x)*29.;
  disk=disk*.34+exp(-y*65.)*(outer*.72+nests*.92);
  dust=dust*.52+exp(-y*95.)*(outer*.50+nests*.68+exp(-cross*cross)*exp(-r*7.)*1.2)*n;
  bulge+=bar*.16;
#endif
`;
