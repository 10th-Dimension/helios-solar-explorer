import {
  diskPortrait,
  portraitAspect,
  portraitPhase,
  portraitRidge,
  portraitArmWeight,
  portraitInnerRing,
  portraitPatches,
} from './galaxyPortrait.ts';
import {
  morphologyPlate,
  comparisonPosition,
} from './galaxyPortraitRefinement.ts';
import type { GalaxyRecord } from './galaxies';
import { galaxyBarProfile } from './galaxyBarProfile.ts';
import { galaxyArmAngle, usesSharedGalaxyArms } from './galaxyArmField.ts';
import {
  STARBURST_WIND,
  tidalTailFrame,
  tidalTailFade,
  starburstWindRadius,
  starburstWindFade,
} from './galaxyMorphologyDetail.ts';
import { sculptorArmAzimuth, starburstMode } from './starburstPortrait.ts';
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
/** Statistical luminous tracers, NEVER catalog stars. Model-local units; radius is illustrative. */
export function galaxyParticles(
  g: GalaxyRecord,
  count: number,
  layer: 'stars' | 'haze' | 'dust',
) {
  const random = seededRandom(
    g.model.seed + (layer === 'stars' ? 0 : layer === 'haze' ? 1000 : 2000),
  );
  const positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    sizes = new Float32Array(count);
  const { form, radius, bulge, arms } = g.model;
  const burst = starburstMode(g.id);
  const barProfile = galaxyBarProfile(g.id);
  const portrait = diskPortrait(g.id);
  const aspect = portraitAspect(g.id);
  const innerRing = portraitInnerRing(g.id);
  const phase = portrait
    ? portraitPhase(portrait, g.model.phase ?? 0)
    : (barProfile?.phase ?? g.model.phase ?? 0);
  const patches = portrait ? portraitPatches(portrait, phase) : [];
  const plate = morphologyPlate(g.id);
  const sharedArms = usesSharedGalaxyArms(g);
  const gaussian = () =>
    Math.sqrt(-2 * Math.log(Math.max(1e-8, random()))) *
    Math.cos(random() * Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const isBulge = layer !== 'dust' && random() < bulge;
    let comparedGroup = -1;
    let structuralFade = 1,
      wind = false,
      companion = false;
    let r = radius * Math.pow(random(), 0.65),
      theta = random() * Math.PI * 2,
      x: number,
      y: number,
      z: number;
    if (plate && portrait) {
      const s = comparisonPosition(
        plate,
        phase,
        portrait.winding,
        random,
        gaussian,
      );
      x = s.x * radius;
      y = s.y * radius;
      z = s.z * radius;
      structuralFade = s.light;
      comparedGroup = s.group;
    } else if (form === 'interacting') {
      const side = random() < 0.5 ? -1 : 1;
      if (random() < 0.22) {
        const t = random();
        const tail = tidalTailFrame(t, side);
        const spread = 0.012 + t * 0.016;
        const scatteredRadius = Math.max(
          0.26,
          Math.min(0.98, tail.radius + gaussian() * spread),
        );
        const angle = tail.angle + (gaussian() * spread) / tail.radius;
        x = radius * scatteredRadius * Math.cos(angle);
        z = radius * scatteredRadius * Math.sin(angle);
        y = gaussian() * radius * (0.018 + t * 0.008);
        structuralFade = tidalTailFade(t);
      } else {
        const core = isBulge ? 0.07 : 0.2;
        x = side * radius * 0.28 + gaussian() * radius * core;
        z = side * radius * 0.12 + gaussian() * radius * core;
        y = gaussian() * radius * (isBulge ? 0.065 : 0.035);
      }
    } else if (form === 'ring' && !isBulge) {
      r =
        radius *
        (g.id === 'cartwheel' && random() < 0.16
          ? 0.2 + gaussian() * 0.021
          : 0.66 + gaussian() * 0.045);
      x = r * Math.cos(theta);
      z = r * Math.sin(theta);
      y = gaussian() * radius * 0.022;
    } else if (form === 'elliptical' || form === 'dust-elliptical' || isBulge) {
      r =
        radius *
        Math.pow(random(), 1.8) *
        (form === 'elliptical' || form === 'dust-elliptical'
          ? 1
          : form === 'sombrero' || form === 'lenticular'
            ? 0.8
            : 0.35);
      const mu = random() * 2 - 1,
        flat = Math.sqrt(1 - mu * mu);
      x = r * flat * Math.cos(theta);
      z = r * flat * Math.sin(theta);
      y =
        r *
        mu *
        (form === 'elliptical' || form === 'dust-elliptical' ? 0.78 : 0.65);
      if (portrait && portrait.barStart > 0) {
        // A small round nucleus plus an elongated stellar bar. Don't turn the entire bulge into an ellipse.
        if (random() < 0.66) {
          x = radius * portrait.barStart * (random() * 2 - 1);
          z =
            gaussian() *
            radius *
            portrait.barStart *
            0.19 *
            portrait.barWidth *
            Math.sqrt(
              Math.max(0.14, 1 - (x / (radius * portrait.barStart)) ** 2),
            );
          y = gaussian() * radius * 0.021;
        } else {
          x *= 0.58;
          z *= 0.58;
          y *= 0.58;
        }
      } else if (form === 'barred')
        x *= barProfile
          ? 1 + 0.8 * barProfile.length * barProfile.strength
          : 1.8;
    } else if (form === 'irregular') {
      const knot = Math.floor(random() * 5),
        a = knot * 1.7;
      x = Math.cos(a) * radius * 0.35 + gaussian() * radius * 0.26;
      z = Math.sin(a) * radius * 0.3 + gaussian() * radius * 0.16;
      y = gaussian() * radius * 0.1;
      if (random() < 0.4) {
        x = gaussian() * radius * 0.4;
        z = gaussian() * radius * 0.08;
      }
    } else {
      if (
        arms &&
        (layer !== 'stars' ||
          random() < (portrait ? 0.26 + 0.66 * portrait.coherence : 0.56)) &&
        (portrait
          ? r / radius >= portrait.barStart
          : !barProfile || r / radius >= barProfile.armStart)
      ) {
        const armCount = g.id === 'milky-way' ? 4 : arms;
        const pitch = g.id === 'milky-way' ? 11 / 4 : g.id === 'm31' ? 4 : 3;
        theta =
          (Math.floor(random() * armCount) * Math.PI * 2) / armCount +
          (portrait
            ? portraitRidge(r / radius, portrait.winding, 0)
            : sharedArms
              ? galaxyArmAngle(r / radius, 0)
              : Math.log((g.id === 'm33' ? 0.07 : 0.055) + r / radius) *
                pitch) +
          (g.id === 'milky-way' ? -0.6 : 0) +
          gaussian() *
            (portrait
              ? (layer === 'dust' ? 0.045 : 0.07) +
                0.39 * (1 - portrait.coherence)
              : layer === 'dust'
                ? 0.045
                : 0.09);
        if (
          portrait &&
          random() >
            portraitArmWeight(theta + phase, r / radius, portrait.uneven)
        ) {
          // Material on a sparse side disperses instead of becoming a fully populated mirror arm.
          theta = random() * 2 * Math.PI;
          structuralFade *= 0.42;
        }
      }
      if (layer === 'dust') {
        r = Math.max(radius * 0.2, r);
        theta += 0.12;
      }
      if (form === 'sombrero' && layer === 'dust')
        r = radius * (0.65 + random() * 0.2);
      theta += phase;
      if (innerRing && random() < 0.09)
        r = radius * (innerRing + gaussian() * 0.012);
      else if (g.model.ring && random() < 0.2)
        r = radius * (g.model.ring + gaussian() * 0.025);
      x = r * Math.cos(theta);
      z = r * Math.sin(theta);
      y =
        gaussian() *
        radius *
        (layer === 'dust' ? 0.013 : 0.024) *
        (1 + (0.6 * r) / radius);
    }
    if (burst === 2 && !isBulge) {
      // Sculptor"s mottled arms occupy the disk; compact outflow comes from gas only.
      const q = r / radius;
      const armAngle =
        sculptorArmAzimuth(q, phase) + (random() < 0.5 ? Math.PI : 0);
      const a =
        armAngle +
        gaussian() * (layer === 'dust' ? 0.14 : 0.25) +
        (layer === 'dust' ? -0.335 : 0);
      if (random() < (layer === 'dust' ? 0.72 : 0.6)) {
        x = r * Math.cos(a);
        z = r * Math.sin(a);
      }
      y *= layer === 'dust' ? 1.2 : 1.48;
    }
    if (
      form === 'starburst' &&
      burst !== 2 &&
      layer === 'stars' &&
      random() < 0.1
    ) {
      const side = random() < 0.5 ? -1 : 1;
      wind = true;
      const height =
        0.06 + Math.pow(random(), 1.65) * (STARBURST_WIND.endHeight - 0.06);
      const windRadius = Math.max(
        0.01,
        starburstWindRadius(height) + gaussian() * 0.024,
      );
      const angle = random() * Math.PI * 2;
      y = side * radius * height;
      x = radius * windRadius * Math.cos(angle);
      z = radius * windRadius * Math.sin(angle);
      structuralFade =
        starburstWindFade(height) * (0.45 + 0.55 * Math.exp(-height * 3));
    }
    if (
      !plate &&
      portrait &&
      patches.length &&
      !isBulge &&
      r > radius * Math.max(portrait.barStart, 0.16)
    ) {
      const draw = random();
      if (draw < (1 - portrait.coherence) * 0.62) {
        const k = patches[Math.floor(random() * patches.length)],
          major = gaussian() * k.spread * 2.5,
          minor = gaussian() * k.spread;
        x = radius * (k.x + major * k.c - minor * k.s);
        z = radius * (k.z + major * k.s + minor * k.c);
        structuralFade *= 0.83;
      } else {
        // Sparse uniform outer background should not draw a bright circular plate.
        const q = r / radius;
        structuralFade *= 1 - 0.68 * Math.max(0, (q - 0.65) / 0.35);
      }
    }
    if (g.id === 'm51' && !isBulge && random() < 0.065) {
      // Projected companion, not a measured 3-D offset/orbit. Use same
      // illustrative angle in the luminous volume and discrete population.
      const a = portraitRidge(0.82, portrait!.winding, phase);
      x = radius * (0.82 * Math.cos(a) + gaussian() * 0.047);
      z = radius * (0.82 * Math.sin(a) + gaussian() * 0.042);
      y = gaussian() * radius * 0.027;
      companion = true;
    }
    if (g.id === 'smc' && !isBulge && random() < 0.28) {
      const t = random();
      x = (0.13 + 0.7 * t) * radius;
      z = (0.1 + 0.32 * t + 0.12 * gaussian()) * radius;
    }
    if (aspect && !wind) {
      x *= aspect[0];
      y *= aspect[1];
      z *= aspect[2];
    }
    positions.set([x, y, z], i * 3);
    const warm =
      companion ||
      (g.id === 'ngc-1277' && random() < 0.92) ||
      isBulge ||
      form === 'elliptical' ||
      form === 'dust-elliptical' ||
      (form === 'sombrero' && r < radius * 0.6);
    const rose =
      random() < (g.id === 'm33' || g.id === 'lmc' ? 0.02 : 0.002) && !warm;
    const brightness = (0.25 + Math.pow(random(), 2) * 1.35) * structuralFade;
    const c =
      layer === 'dust'
        ? [0.045, 0.027, 0.03]
        : wind && burst === 1
          ? [1, 0.24, 0.13]
          : burst === 2
            ? warm
              ? [1, 0.7, 0.42]
              : rose
                ? [0.92, 0.39, 0.45]
                : [0.76, 0.74, 0.67]
            : comparedGroup >= 0
              ? // Artistic population tracer palette, not measured photometry.
                comparedGroup === 1
                ? [1, 0.78, 0.58]
                : comparedGroup === 2
                  ? [0.58, 0.74, 1]
                  : [0.63, 0.72, 0.91]
              : warm
                ? [1, 0.69, 0.39]
                : rose
                  ? [0.95, 0.3, 0.48]
                  : [0.46, 0.65, 1];
    colors.set(
      c.map((v) => v * brightness),
      i * 3,
    );
    sizes[i] =
      layer === 'stars'
        ? radius * (0.006 + Math.pow(random(), 8) * 0.038)
        : radius * (layer === 'dust' ? 0.025 : 0.16) * (0.5 + random());
  }
  return { positions, colors, sizes };
}

/** Small generated star-forming complexes, spatially anchored to the illustrative arms. */
export function galaxyRegions(g: GalaxyRecord, count: number) {
  const random = seededRandom(g.model.seed + 3100);
  const positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    sizes = new Float32Array(count);
  const anchors: { x: number; y: number; z: number; rose: boolean }[] = [];
  const armCount = g.id === 'milky-way' ? 4 : Math.max(1, g.model.arms);
  for (let i = 0; i < 64; i++) {
    const r = 0.22 + random() * 0.65;
    const a =
      ((i % armCount) * Math.PI * 2) / armCount +
      Math.log(r + 0.055) *
        (g.id === 'milky-way' ? 2.75 : g.id === 'm31' ? 4 : 3) +
      (g.id === 'milky-way' ? -0.6 : 0) +
      (g.model.phase ?? 0);
    anchors.push({
      x: r * Math.cos(a),
      y: (random() - 0.5) * 0.025,
      z: r * Math.sin(a),
      rose: random() < 0.38,
    });
  }
  for (let i = 0; i < count; i++) {
    const a = anchors[i % anchors.length],
      spread = 0.007 + random() * 0.013;
    positions.set(
      [
        (a.x + (random() - 0.5) * spread) * g.model.radius,
        (a.y + (random() - 0.5) * spread * 0.5) * g.model.radius,
        (a.z + (random() - 0.5) * spread) * g.model.radius,
      ],
      i * 3,
    );
    colors.set(a.rose ? [1.5, 0.18, 0.42] : [0.3, 0.8, 1.6], i * 3);
    sizes[i] = g.model.radius * (0.008 + random() * 0.013);
  }
  return { positions, colors, sizes };
}
