export const planetLessons = [
  {
    id: 'mars-pressure',
    title: 'The weight of the Martian sky',
    introduction:
      'How could Curiosity tell that a distant polar cap was shrinking without ever leaving Gale Crater?',
    sections: [
      {
        id: 'mars-barometer',
        title: 'Two days at the same crater',
        paragraphs: [
          'Curiosity’s weather station measures surface pressure in pascals (Pa). Imagine a column of air stretching from one square meter of ground to the top of the atmosphere. The heavier that column is, the higher the pressure below it.',
          'On two Martian days, or sols, Curiosity recorded the same striking pattern. On sols 31 and 93, pressure swung by about 10% over the day. Both times it peaked near 7 a.m. and bottomed out near 4 p.m. local time. Yet the whole pressure curve sat higher on sol 93.',
        ],
        sources: [
          {
            label: 'NASA · Curiosity pressure readings, Sept 6 and Nov 7, 2012',
            href: 'https://science.nasa.gov/resource/pressure-cycles-on-mars/',
          },
        ],
      },
      {
        id: 'mars-tides',
        title: 'Why the morning reading matters',
        paragraphs: [
          'Sunlight heats the surface and the air above it. The air expands upward, then spreads sideways, leaving less air pressing on the ground below. This daily pressure wave is a thermal tide.',
          'Compare a morning high with an afternoon low and you can mistake part of that daily rhythm for a longer trend. Even the timing of the peaks can shift with dust and terrain.',
        ],
        sources: [
          {
            label: 'NASA · How thermal tides work on Mars, 2012',
            href: 'https://science.nasa.gov/resource/thermal-tides-at-mars/',
          },
        ],
      },
      {
        id: 'mars-frost',
        title: 'Where did the extra air come from?',
        paragraphs: [
          'Curiosity tracked daily highs and lows from August 2012 to February 2013. Both climbed, peaked and began to fall. Unlike the daily tide, this shift lasted for months.',
          'In southern spring, sunlight turns frozen carbon dioxide on the south polar cap directly into gas, adding mass to the atmosphere. Later, carbon dioxide freezes out in the north and pressure falls. Curiosity measured the pressure at one site. The seasonal exchange with the poles explains the pattern, but the rover didn’t weigh the ice itself.',
        ],
        sources: [
          {
            label: 'NASA · Seasonal pressure at Gale Crater, 2013',
            href: 'https://science.nasa.gov/resource/seasonal-pressure-curve-peaks-at-gale-crater/',
          },
        ],
        scene: { label: 'View Mars', target: { kind: 'world', id: 'mars' } },
      },
    ],
    questions: [
      {
        id: 'mars-seasonal-rise',
        tier: 'Foundation',
        sectionId: 'mars-frost',
        prompt:
          'Which change would push both the daily highs and the daily lows upward over many sols?',
        options: [
          {
            id: 'b',
            label: 'Southern polar frost turning back into gas.',
            feedback:
              'Carbon dioxide returns to the atmosphere. The extra mass raises the pressure around which the daily tide rises and falls.',
          },
          {
            id: 'a',
            label: 'A stronger daily tide around the same average.',
            feedback:
              'A wider swing around the same average would raise the highs but lower the lows.',
          },
          {
            id: 'c',
            label: 'A growing northern ice cap trapping more gas.',
            feedback:
              'Freezing carbon dioxide removes mass from the air, so this favors a pressure drop.',
          },
        ],
        correct: 'b',
      },
      {
        id: 'mars-matched-hours',
        tier: 'Application',
        sectionId: 'mars-barometer',
        prompt:
          'A teammate compares 7 a.m. on sol 31 with 4 p.m. on sol 93. How does that bias the estimate of the seasonal rise compared with using daily averages?',
        options: [
          {
            id: 'c',
            label:
              'It understates the rise by comparing an earlier high with a later low.',
            feedback:
              'The first reading starts unusually high and the second ends unusually low. Full-day averages make the comparison fairer.',
          },
          {
            id: 'b',
            label:
              'It cancels the daily swing because both days had similar tides.',
            feedback:
              'Similar tides help if you compare matching hours. These readings are near opposite ends of the cycle.',
          },
          {
            id: 'a',
            label: 'It exaggerates the rise by sampling the later high.',
            feedback:
              'The later reading comes near the afternoon low. Swapping the times would exaggerate the rise.',
          },
        ],
        correct: 'c',
      },
      {
        id: 'mars-polar-test',
        tier: 'Challenge',
        sectionId: 'mars-frost',
        prompt:
          'Which follow-up would best test whether polar carbon dioxide drives the seasonal change, rather than just confirming that pressure varies at Gale?',
        options: [
          {
            id: 'c',
            label:
              'Repeat the same pressure measurements at Gale over several more Martian years.',
            feedback:
              'A repeating cycle strengthens the case for seasonality, but does not independently identify the source of the gas.',
          },
          {
            id: 'b',
            label:
              'Track pressure, temperature and dust at Gale every minute for one complete sol.',
            feedback:
              'That would reveal details of the daily tide, but one sol cannot capture a seasonal exchange.',
          },
          {
            id: 'a',
            label:
              'Compare pressure across several sites with the growth and retreat of polar carbon dioxide ice.',
            feedback:
              'This checks both predictions: a widespread pressure change and a rise as polar ice turns to gas.',
          },
        ],
        correct: 'a',
      },
    ],
  },
  {
    id: 'jupiter-jets',
    title: 'Beneath Jupiter’s stripes',
    introduction:
      'How did Juno trace a jet stream 3,000 km below Jupiter’s clouds without flying through it?',
    sections: [
      {
        id: 'jupiter-tracking',
        title: 'A tiny change in speed',
        paragraphs: [
          'As Juno swept past Jupiter, antennas on Earth tracked its radio signal. The team could detect changes as small as 0.01 millimeter per second in the spacecraft’s speed. That number describes the sensitivity of the tracking, not how fast the wind blew.',
          'Tiny differences in Jupiter’s gravitational pull changed Juno’s motion. The radio signal gave scientists a way to probe what lay beneath the clouds.',
        ],
        sources: [
          {
            label: 'NASA/JPL · Tracking Juno by radio, 2023',
            href: 'https://www.jpl.nasa.gov/news/nasas-juno-finds-jupiters-winds-penetrate-in-cylindrical-layers/',
          },
        ],
      },
      {
        id: 'jupiter-mass',
        title: 'Same stripes, different depths',
        paragraphs: [
          'Jupiter’s east-west jets don’t form a perfect mirror image north and south of the equator. Juno found a north-south difference in gravity, too.',
          'Imagine two models that match the same cloud patterns. In one, the jets fade just below the clouds. In the other, they run much deeper. Deeper jets involve more mass, so with other factors held equal they leave a stronger gravity signal. The team could compare those predictions with the signal Juno recorded.',
        ],
        sources: [
          {
            label: 'NASA/JPL · How jet depth affects gravity, 2018',
            href: 'https://www.jpl.nasa.gov/news/nasa-juno-finds-jupiters-jet-streams-are-unearthly/',
          },
        ],
      },
      {
        id: 'jupiter-cylinder',
        title: 'Where the fastest wind goes',
        paragraphs: [
          'Follow the fastest part of a jet inward. A straight line toward the planet’s center would stay at the same latitude. In the team’s reconstruction, one jet peaks near 21° north at cloud level but near 13° north about 3,000 km below the clouds.',
          'Imagine a cylinder wrapped around Jupiter’s spin axis. The jet’s structure follows the wall of that cylinder, even as the winds blow east or west around it. Those two latitudes describe one jet at different depths, not a single parcel of gas moving south.',
        ],
        sources: [
          {
            label: 'NASA/JPL · One jet at two depths, PIA26076, 2023',
            href: 'https://www.jpl.nasa.gov/images/pia26076-cylindrical-orientation-of-jupiters-east-west-jet-streams/',
          },
        ],
        scene: {
          label: 'View Jupiter',
          target: { kind: 'world', id: 'jupiter' },
        },
      },
    ],
    questions: [
      {
        id: 'jupiter-depth',
        tier: 'Foundation',
        sectionId: 'jupiter-mass',
        prompt:
          'Two models reproduce the same winds at cloud level. What makes Juno’s radio tracking useful for telling them apart?',
        options: [
          {
            id: 'a',
            label:
              'The signal bounces off the clouds and reveals the wind speed at each depth.',
            feedback:
              'The tracked signal came from the spacecraft. It records Juno’s motion rather than an echo from each layer.',
          },
          {
            id: 'b',
            label:
              'The cloud stripes fix the jets’ depth, so tracking only needs to establish direction.',
            feedback:
              'Two different depth profiles can give the same visible pattern. The gravity data add the missing evidence.',
          },
          {
            id: 'c',
            label:
              'Deeper jets involve more mass and can produce a stronger tug on the spacecraft.',
            feedback:
              'Tracking captures changes in Juno’s motion. Comparing the gravity signals predicted by the models helps distinguish their depths.',
          },
        ],
        correct: 'c',
      },
      {
        id: 'jupiter-latitude',
        tier: 'Application',
        sectionId: 'jupiter-cylinder',
        prompt:
          'A jet peaks at 21° north at the clouds and 13° north at depth. Compared with a line toward the center, where is the deeper peak?',
        options: [
          {
            id: 'b',
            label: 'Eight degrees closer to the north pole.',
            feedback:
              'Moving poleward would increase northern latitude. Here it decreases from 21° to 13°.',
          },
          {
            id: 'a',
            label: 'Eight degrees closer to the equator.',
            feedback:
              'The line would stay at 21° north. The deeper peak is at 13° north, eight degrees closer to zero latitude.',
          },
          {
            id: 'c',
            label: 'At the same latitude, closer to the center.',
            feedback:
              'That’s what the straight-line model predicts. It misses the change in the latitude of the peak.',
          },
        ],
        correct: 'a',
      },
      {
        id: 'jupiter-discriminate',
        tier: 'Challenge',
        sectionId: 'jupiter-mass',
        prompt:
          'Two models fit the cloud winds and all existing radio data but give different jet depths. Which test would best distinguish them?',
        options: [
          {
            id: 'a',
            label:
              'Take sharper pictures of the same cloud features where both models agree.',
            feedback:
              'Sharper images can refine the shared cloud pattern, but agreement there does not distinguish the two depths.',
          },
          {
            id: 'b',
            label:
              'Track a pass where the predicted pulls differ by more than the measurement uncertainty.',
            feedback:
              'A difference large enough to measure gives each model a chance to fail a test it wasn’t fitted to.',
          },
          {
            id: 'c',
            label:
              'Compare each model with a cutaway drawn from the first model’s depth estimates.',
            feedback:
              'The cutaway would inherit the first model’s assumptions. It isn’t an independent observation.',
          },
        ],
        correct: 'b',
      },
    ],
  },
] as const;
