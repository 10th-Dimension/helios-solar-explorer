import type { ReadingLesson } from './readingLessons';

export const solarLesson = {
  id: 'solar-scales',
  title: 'Our Solar System',
  introduction: 'If the Sun were ten metres from Earth, how big would Earth be? And why is the closest planet not the hottest?',
  sections: [
    {
      id: 'scale',
      title: 'A planet smaller than a pinhead',
      paragraphs: [
        'Imagine a model with the Sun at the centre. One astronomical unit (AU), about the distance from Earth to the Sun, becomes ten metres. On that same scale, Earth is only about 0.85 millimetres across.',
        'Here is the calculation: Earth’s mean diameter is about 12,742 km. Divide that by the 149.6 million km in an AU, then multiply by the 10,000 millimetres in our model.',
        'Now picture two circular tracks around the Sun. Earth’s has a radius of 10 metres and Jupiter’s, at about 5.2 AU, has a radius of 52 metres. These are simplified orbits. Helios enlarges planets and changes the gaps between them so you can see both. Use the recorded distances, not the pixels, as your ruler.',
      ],
      sources: [
        { label: 'NASA · Planet distances', href: 'https://science.nasa.gov/learning-resources/how-big-is-the-solar-system/' },
        { label: 'JPL · Earth’s mean radius', href: 'https://ssd.jpl.nasa.gov/planets/phys_par.html' },
        { label: 'JPL · The astronomical unit', href: 'https://ssd.jpl.nasa.gov/astro_par.html' },
      ],
      scene: { label: 'See Jupiter in 3D', target: { kind: 'world', id: 'jupiter' } },
    },
    {
      id: 'orbit',
      title: 'What sets the length of a year?',
      paragraphs: [
        'Moving a planet onto a larger orbit around the Sun lengthens its year. But double the size of the orbit and its year more than doubles. What matters is the size of the whole orbit, not the planet’s distance from the Sun on one date.',
        'For a small body orbiting the Sun, Kepler’s third law gives a close estimate: the period in Earth years squared equals the orbit’s size in AU cubed. That size is called the semimajor axis. It is half the longest diameter of the orbital ellipse, or the radius for a circle.',
        'For example, at 2 AU, multiply 2 × 2 × 2 to get 8. The square root of 8 is about 2.8, so the year lasts about 2.8 Earth years.',
      ],
      sources: [{ label: 'NASA · Kepler’s laws of motion', href: 'https://science.nasa.gov/solar-system/orbits-and-keplers-laws/' }],
    },
    {
      id: 'heat',
      title: 'Why is Venus hotter than Mercury?',
      paragraphs: [
        'Mercury is closer to the Sun, so sunlight is more intense there. Venus is farther out, yet its surface is hotter. An orbit tells us about the sunlight arriving at a planet, but not how much gets reflected or how readily heat escapes.',
        'Mercury has only a thin layer of particles called an exosphere. Venus has a dense atmosphere rich in carbon dioxide, which absorbs and re-emits infrared radiation from below. This greenhouse effect keeps the surface much hotter than it would be without that atmosphere.',
      ],
      sources: [
        { label: 'NASA · Mercury’s exosphere', href: 'https://science.nasa.gov/mercury/facts/' },
        { label: 'NASA · Venus’s atmosphere', href: 'https://science.nasa.gov/venus/venus-facts/' },
        { label: 'NASA · How planets shed heat', href: 'https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/' },
      ],
      scene: { label: 'See Venus in 3D', target: { kind: 'world', id: 'venus' } },
    },
  ],
  questions: [
    {
      id: 'closest',
      tier: 'Foundation',
      sectionId: 'scale',
      prompt: 'On the circular tracks with radii of 10 and 52 metres, how close can Earth and Jupiter get to each other?',
      options: [
        { id: 'radius', label: '52 metres', feedback: 'That measures from the Sun to Jupiter. Earth is also ten metres from the Sun.' },
        { id: 'difference', label: '42 metres', feedback: 'Line both planets up on the same side of the Sun. The gap is the difference between the radii: 52 − 10 = 42 metres.' },
        { id: 'sum', label: '62 metres', feedback: 'That places the planets on opposite sides of the Sun, as far apart as they can get in this model.' },
      ],
      correct: 'difference',
    },
    {
      id: 'period',
      tier: 'Application',
      sectionId: 'orbit',
      prompt: 'A small object follows a circular orbit of radius 4 AU around the Sun. About how long is its year?',
      options: [
        { id: 'linear', label: '4 Earth years', feedback: 'That assumes the period grows in direct proportion to the radius. Kepler’s rule increases it faster.' },
        { id: 'square', label: '16 Earth years', feedback: 'That squares the radius. Instead, cube the radius and take the square root of the result.' },
        { id: 'kepler', label: '8 Earth years', feedback: 'Four cubed is 64. A period of 8 years works because 8 × 8 = 64.' },
      ],
      correct: 'kepler',
    },
    {
      id: 'energy',
      tier: 'Challenge',
      sectionId: 'heat',
      prompt: 'Two rocky planets absorb the same amount of sunlight per square metre on average. One has a hotter surface. Which additional observation would most directly support a stronger greenhouse effect there?',
      options: [
        { id: 'infrared', label: 'Its atmosphere absorbs more of the infrared radiation from below.', feedback: 'The incoming energy is matched. Absorbing more of the outgoing heat is evidence for the mechanism that keeps the surface warmer.' },
        { id: 'reflect', label: 'Its clouds reflect a greater fraction of the incoming sunlight.', feedback: 'Reflection affects how much sunlight is absorbed. That amount is already the same here. Reflection alone does not show how heat escapes.' },
        { id: 'orbit', label: 'Its orbit brings it closer to its star for part of each year.', feedback: 'That could change seasonal heating. It does not show whether the atmosphere slows the escape of infrared radiation.' },
      ],
      correct: 'infrared',
    },
  ],
} as const satisfies ReadingLesson;
