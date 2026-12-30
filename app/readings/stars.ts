export const stellarLessons = [
  {
    id: 'solar-sound',
    title: 'How deep does the Sun churn?',
    introduction: 'A cutaway shows where the Sun’s hot gas starts to rise. How could anyone locate that boundary without seeing through the Sun?',
    sections: [
      {
        id: 'solar-heat',
        title: 'From the core to daylight',
        paragraphs: [
          'Deep in the core, hydrogen fuses into helium and releases energy. Radiation carries energy outward through the radiative zone. Farther out, hot plasma rises and carries heat toward the visible surface, the photosphere. That movement of material is convection.',
          'Imagine tracing a line from the center to the surface. Where along that line does the convection zone begin?',
        ],
        sources: [
          { label: 'NASA · Sun facts: Structure and Surface', href: 'https://science.nasa.gov/sun/facts/' },
        ],
      },
      {
        id: 'solar-rhythm',
        title: 'A clue at the surface',
        paragraphs: [
          'Sound waves travel through the Sun and leave a pattern of tiny motions at its surface. The Michelson Doppler Imager (MDI) on the SOHO spacecraft mapped those motions. In its velocity image, light and dark patches represent gas moving up and down.',
          'The rhythm of those motions depends on how sound travels inside the Sun. By comparing the observed rhythms with predictions from different solar models, researchers can estimate where the layers meet. This is called helioseismology.',
        ],
        sources: [
          { label: 'NASA/ESA · SOHO surface motion map', href: 'https://soho.nascom.nasa.gov/gallery/Helioseismology/mdi002.html' },
          { label: 'Basu · How the models were tested, sections 2–3 (PDF)', href: 'https://arxiv.org/pdf/astro-ph/9712133' },
        ],
      },
      {
        id: 'solar-depth',
        title: 'Which way are you measuring?',
        paragraphs: [
          'Sarbani Basu combined observations from SOHO and ground-based observatories. On a radius running from 0% at the center to 100% at the surface, the study put the base of the convection zone at 71.35%.',
          'That leaves the outer 28.65% of the radius for the trip from the boundary to the surface. The colors in Helios show the order of the layers. Use the study’s numbers to measure their depth.',
          'Fitting the same observations with a different assumed solar radius gave 71.32%. Both estimates carry a reported uncertainty of 0.05 percentage points, including the effects of model assumptions.',
        ],
        sources: [
          { label: 'Basu (1998) · Solar radius and layer depth, section 3.2 and Table 2 (PDF)', href: 'https://arxiv.org/pdf/astro-ph/9712133#page=6' },
        ],
        scene: { label: 'See the Sun’s convective zone', target: { kind: 'world', id: 'sun', layerIndex: 2 } },
      },
    ],
    questions: [
      {
        id: 'solar-signal',
        tier: 'Foundation',
        sectionId: 'solar-rhythm',
        prompt: 'What could the SOHO team map before fitting a model of the Sun’s interior?',
        options: [
          { id: 'solar-speed', label: 'The speed of sound at the base of the convection zone', feedback: 'The instrument measured motion near the surface. Inferring how fast waves travel deep inside requires a model.' },
          { id: 'solar-thickness', label: 'The distance from the surface to the base of convection', feedback: 'That distance is the result of comparing wave patterns with models, not a measurement read off the surface map.' },
          { id: 'solar-motion', label: 'The up-and-down motion of gas near the visible surface', feedback: 'The motion map records the surface response to waves. Its changing pattern is the clue to what lies underneath.' },
        ],
        correct: 'solar-motion',
      },
      {
        id: 'solar-scale',
        tier: 'Application',
        sectionId: 'solar-depth',
        prompt: 'A scale model has a radius of 20 cm. The boundary lies 71.35% of the way out from the center. How far inward from the surface would you find it?',
        options: [
          { id: 'solar-shell', label: '5.73 cm', feedback: 'The boundary is 20 × 0.7135 = 14.27 cm from the center. The remaining distance is 20 − 14.27 = 5.73 cm.' },
          { id: 'solar-both', label: '11.46 cm', feedback: 'That counts the layer on both sides of the model. This trip starts at one surface and stops at the first boundary.' },
          { id: 'solar-center', label: '14.27 cm', feedback: 'That is the distance from the center. Subtract it from the full radius to measure from the surface instead.' },
        ],
        correct: 'solar-shell',
      },
      {
        id: 'solar-evidence',
        tier: 'Challenge',
        sectionId: 'solar-depth',
        prompt: 'The same observations gave 71.35% and 71.32% with two assumed solar radii. Each estimate has an uncertainty of 0.05 percentage points. What does this comparison support?',
        options: [
          { id: 'solar-time', label: 'The boundary moved inward between the two observations.', feedback: 'There was no second observing period in this comparison. The team changed a model input and reused the observations.' },
          { id: 'solar-shift', label: 'Changing the model shifts the estimate by less than its stated uncertainty.', feedback: 'The difference is 0.03 percentage points. That is smaller than 0.05, and the observations themselves stayed the same.' },
          { id: 'solar-precision', label: 'The estimate closer to the center has greater precision.', feedback: 'A smaller estimated radius does not imply a tighter measurement. Both results have the same quoted uncertainty.' },
        ],
        correct: 'solar-shift',
      },
    ],
  },
  {
    id: 'nearby-parallax',
    title: 'Which star is closer?',
    introduction: 'Barnard’s Star drifts across our sky faster than Proxima Centauri. Would you bet that it’s closer? Hubble measured two kinds of motion that tell different stories.',
    sections: [
      {
        id: 'stellar-viewpoint',
        title: 'One path, two motions',
        paragraphs: [
          'Imagine a nearby fence post and a distant hill. As you step sideways, the post appears to shift much more than the hill. That change in direction as your viewpoint moves is parallax.',
          'Earth’s orbit gives us a changing viewpoint that repeats every year. Against that yearly pattern, a star also drifts across the sky as it moves relative to us. Astronomers call that drift proper motion. It depends on the star’s sideways speed as well as its distance.',
        ],
        sources: [
          { label: 'ESA · How Gaia separates parallax and proper motion', href: 'https://www.esa.int/articles/about-us/directorates/science/gaia/how-does-gaia-study-the-milky-way' },
        ],
      },
      {
        id: 'stellar-hubble',
        title: 'What Hubble found',
        paragraphs: [
          'A team used Hubble’s Fine Guidance Sensor 3 to track both stars. The team reported each parallax as a small angle in milliarcseconds and each drift as an angle per year.',
          'Proxima Centauri: parallax 768.7 ± 0.3 milliarcseconds. Proper motion 3,851.7 ± 0.1 milliarcseconds per year.',
          'Barnard’s Star: parallax 545.4 ± 0.3 milliarcseconds. Proper motion 10,370.0 ± 0.3 milliarcseconds per year.',
          'The ± values give the study’s reported uncertainties. These are the measurements the team published in 1999, so a newer catalog may show slightly different values.',
        ],
        sources: [
          { label: 'Benedict and colleagues (1999) · Hubble measurements, Table 7 (PDF)', href: 'https://arxiv.org/pdf/astro-ph/9905318#page=18' },
        ],
      },
      {
        id: 'stellar-distance',
        title: 'The slower star wins',
        paragraphs: [
          'Barnard’s Star has the faster drift, but Proxima has the larger parallax. With the same change in viewpoint, the nearer object shows the larger shift. Proxima is closer.',
          'For these precise measurements, distance varies inversely with parallax: double the parallax and the distance halves. To compare two distances, divide their parallax angles in the opposite order.',
        ],
        sources: [
          { label: 'NASA/JPL · Distance from parallax, equation 4.6 (PDF)', href: 'https://descanso.jpl.nasa.gov/monograph/series15/Spacecraft-Optical-Navigation.pdf#page=71' },
          { label: 'Hubble · Proxima Centauri and Barnard’s Star measurements', href: 'https://arxiv.org/abs/astro-ph/9905318' },
        ],
        scene: { label: 'See Proxima Centauri', target: { kind: 'stellar', id: 'proxima-centauri' } },
      },
    ],
    questions: [
      {
        id: 'stellar-signal',
        tier: 'Foundation',
        sectionId: 'stellar-viewpoint',
        prompt: 'A star traces a wavy path across the sky. Which part points to a change in our viewpoint?',
        options: [
          { id: 'stellar-cycle', label: 'The offset that repeats as Earth returns to each part of its orbit', feedback: 'The same orbital positions give us the same viewpoints each year. The repeating offset is the parallax signal.' },
          { id: 'stellar-total', label: 'The total shift between the first and last observations', feedback: 'The total can include both effects. It depends on the start and end dates as well as the star’s drift.' },
          { id: 'stellar-drift', label: 'The steady drift between matching dates each year', feedback: 'At matching points in Earth’s orbit, the viewpoint nearly repeats. The remaining drift largely reflects proper motion.' },
        ],
        correct: 'stellar-cycle',
      },
      {
        id: 'stellar-ratio',
        tier: 'Application',
        sectionId: 'stellar-distance',
        prompt: 'Hubble found parallaxes of 768.7 milliarcseconds for Proxima and 545.4 for Barnard’s Star. About how many times as far away as Proxima is Barnard’s Star?',
        options: [
          { id: 'stellar-rate', label: '2.69 times as far', feedback: 'That compares the drift rates, 10,370.0 ÷ 3,851.7. The stars need not have the same sideways speed, so use the parallax angles instead.' },
          { id: 'stellar-direct', label: '0.71 times as far', feedback: '545.4 ÷ 768.7 compares the angles. The distances go in the opposite order: smaller parallax means farther away.' },
          { id: 'stellar-inverse', label: '1.41 times as far', feedback: 'Divide in reverse order: 768.7 ÷ 545.4 ≈ 1.41. The smaller parallax belongs to the more distant star.' },
        ],
        correct: 'stellar-inverse',
      },
      {
        id: 'stellar-design',
        tier: 'Challenge',
        sectionId: 'stellar-viewpoint',
        prompt: 'You have a fixed number of telescope visits. Which schedule best separates annual parallax from a steady drift?',
        options: [
          { id: 'stellar-annual', label: 'Observe once each year at the same point in Earth’s orbit.', feedback: 'That is useful for drift, but sampling the same viewpoint every time hides the rise and fall of the parallax signal.' },
          { id: 'stellar-cluster', label: 'Take closely spaced exposures during one night and average them.', feedback: 'Averaging can sharpen a position estimate, but a single night samples too little of Earth’s orbit to trace the yearly pattern.' },
          { id: 'stellar-seasons', label: 'Observe at several points in Earth’s orbit and repeat across years.', feedback: 'Different viewpoints reveal the annual pattern. Revisiting those same viewpoints in later years also reveals the drift.' },
        ],
        correct: 'stellar-seasons',
      },
    ],
  },
] as const;
