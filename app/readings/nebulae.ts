// Existing optional images: pillars-of-creation (NIRCam + MIRI), cosmic-cliffs (NIRCam).
// Use the credits and reuse terms for the chosen asset size. The jets view is a
// separate rendering from NASA, not the local cosmic-cliffs image.
export const nebulaLessons = [
  {
    id: 'nebulae-hidden-stars',
    title: 'Can you find a newborn star without seeing it?',
    introduction:
      'A newborn star can be buried in dust while the gas it flings out lights up far away. Two stellar nurseries in Webb’s images show how astronomers follow that trail.',
    sections: [
      {
        id: 'nebulae-pillars',
        title: 'A ripple in the Pillars',
        scene: { label: 'Fly to the Pillars of Creation', target: { kind: 'galaxy', id: 'pillars-of-creation' } },
        paragraphs: [
          'In the Eagle Nebula, three columns of gas and dust stretch diagonally across a field of stars. Near the tip of the second column, a thin ripple breaks the smooth outline. Webb’s view combines near-infrared light, which reveals many stars, with mid-infrared light, which brings out layers of dust.',
          'Inside a cloud, gravity can pull a dense knot of gas and dust together. As the knot shrinks, it heats up and a star begins to form. Some of the gas shoots back out in fast, narrow jets. A jet plowing into surrounding gas can make a curved shock wave, like the bow wave of a boat. The ripple is a clue to ejected gas, not a picture of the star itself.',
        ],
        sources: [
          { label: 'ESA/Webb: the Pillars in near- and mid-infrared light', href: 'https://esawebb.org/images/pillarsofcreation_composite/' },
          { label: 'NASA: jets and shock waves along the Pillars', href: 'https://science.nasa.gov/asset/webb/pillars-of-creation-nircam-image/' },
        ],
      },
      {
        id: 'nebulae-color-key',
        title: 'One signal, two colors',
        scene: { label: 'Fly to the Cosmic Cliffs', target: { kind: 'galaxy', id: 'cosmic-cliffs' } },
        paragraphs: [
          'In another nursery, the Cosmic Cliffs in Carina, a jagged ridge borders a huge cavity. Webb’s Near-Infrared Camera, or NIRCam, captured the ridge through several filters. Each lets through a different range of wavelengths. To make that invisible light visible, image makers assign each filter a color.',
          'One narrow filter, F470N, records light around 4.7 micrometers, including a signal from molecular hydrogen. The original Cliffs portrait shows that filter in yellow and the wider F444W filter in red. In a second view made to highlight jets, the team used red for F470N and green for F444W. Both views use the same observations.',
        ],
        sources: [
          { label: 'NASA: original Cosmic Cliffs image and filter key', href: 'https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-compass-image/' },
          { label: 'NASA: the same Cliffs data processed to reveal jets', href: 'https://science.nasa.gov/asset/webb/carina-nebula-jets-nircam-narrowband-filters/' },
        ],
      },
      {
        id: 'nebulae-outflows',
        title: 'What did the team actually count?',
        paragraphs: [
          'The narrow filter picks up a broader background glow along with the hydrogen signal. Megan Reiter’s team used the wide filter to estimate that glow and subtract it. Chains of bright knots stood out against the cloud, tracing gas streaming away from young stars. Astronomers call these streams outflows.',
          'The team reported 24 previously unknown outflows in the Cliffs. For 17, they could readily pick out a star likely to be driving the flow. When several streams overlap in the image, a knot can seem to belong to more than one. Measuring which way it moves in later images could help settle the question.',
        ],
        sources: [
          { label: 'Reiter et al. (2022): identifying outflows and their likely sources, §4 (PDF)', href: 'https://arxiv.org/pdf/2210.01101#page=5' },
          { label: 'Reiter et al.: how motion can separate overlapping flows, p. 15 (PDF)', href: 'https://arxiv.org/pdf/2210.01101#page=15' },
        ],
      },
    ],
    questions: [
      {
        id: 'nebulae-shock',
        tier: 'Foundation',
        sectionId: 'nebulae-pillars',
        prompt: 'Why might Webb detect a curved shock at a pillar’s edge while the young star responsible remains hidden?',
        options: [
          { id: 'a', label: 'Dust at the edge reflects the hidden star’s light in an arc.', feedback: 'A reflection could brighten the rim, but a shock requires material to collide. Reflected light alone does not explain that collision.' },
          { id: 'b', label: 'A jet from the star strikes gas outside the dense knot.', feedback: 'The ejected gas can travel beyond the dust hiding the star. The shock marks where that gas hits its surroundings.' },
          { id: 'c', label: 'The entire pillar contracts toward the star, pulling the jet inward.', feedback: 'Gas falls inward as the star forms, but the jet moves outward. The shock traces what happens along that outward path.' },
        ],
        correct: 'b',
      },
      {
        id: 'nebulae-filter',
        tier: 'Application',
        sectionId: 'nebulae-color-key',
        prompt: 'A red knot stands out in the Cliffs jets view. Which data from the original portrait would you use to study the same wavelength band?',
        options: [
          { id: 'a', label: 'The F444W exposure, mapped to red in the portrait.', feedback: 'The color matches, but the filter does not. F444W measures a wider range and helped estimate the background glow.' },
          { id: 'c', label: 'The F470N exposure, mapped to yellow in the portrait.', feedback: 'The filter identifies the wavelength range. F470N measured the same band even though the two images assign it different colors.' },
          { id: 'b', label: 'The red and yellow parts of the finished portrait blended together.', feedback: 'Combining display colors would mix contributions from different filters. You need the original measurement in one band.' },
        ],
        correct: 'c',
      },
      {
        id: 'nebulae-overlap',
        tier: 'Challenge',
        sectionId: 'nebulae-outflows',
        prompt: 'Two outflows cross in the image. A bright knot lies at the crossing. Which follow-up would best distinguish which flow the knot belongs to?',
        options: [
          { id: 'a', label: 'Compare aligned images taken years apart and trace the knot’s direction of motion.', feedback: 'Its motion can show which stream it follows. This is why a single still image may reveal an outflow without identifying the star that launched it.' },
          { id: 'b', label: 'Compare the brightness of the two candidate stars and select the brighter one.', feedback: 'Brightness does not establish which way the gas traveled. Even a heavily obscured source can drive a jet.' },
          { id: 'c', label: 'Measure the knot’s distance from each star on the image and choose the nearer one.', feedback: 'Two objects can line up on the sky without being close in space. Projected separation alone cannot assign a knot to either flow.' },
        ],
        correct: 'a',
      },
    ],
  },
] as const;
