import type { ReadingLesson } from './readingLessons';
import { solarLesson } from './readingSolar.ts';
import { planetLessons } from './readings/planets.ts';
import { stellarLessons } from './readings/stars.ts';
import { exoplanetLessons } from './readings/exoplanets.ts';
import { nebulaLessons } from './readings/nebulae.ts';
import { galaxyLessons } from './readings/galaxies.ts';

// Order the collection by scale, not by prerequisites.
export const readingTopics = [
  { title: 'Solar System', lessons: [solarLesson] },
  { title: 'Planets', lessons: planetLessons },
  { title: 'Stars', lessons: stellarLessons },
  { title: 'Exoplanets', lessons: exoplanetLessons },
  { title: 'Nebulae', lessons: nebulaLessons },
  { title: 'Galaxies & black holes', lessons: galaxyLessons },
] as const satisfies readonly {
  readonly title: string;
  readonly lessons: readonly ReadingLesson[];
}[];
