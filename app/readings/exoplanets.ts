export const exoplanetLessons = [
  {
    "id": "weighing-exoplanets",
    "title": "How do you weigh a planet you can’t see?",
    "introduction": "A telescope never saw Kepler-10 b’s surface. It caught something more useful for finding the planet: a tiny, repeating shadow. A second telescope measured the star’s wobble. Together, those clues answer different questions about a world no camera could resolve.",
    "sections": [
      {
        "id": "the-shadow",
        "title": "The shadow tells us its size",
        "paragraphs": [
          "In the 2011 discovery analysis, NASA’s Kepler spacecraft recorded a 152 ± 4 parts-per-million dip in the star’s brightness, or about 0.0152%. It lasted about 1.81 hours and returned every 0.837495 days (about 20.1 hours). The time from the center of one dip to the center of the next is the planet’s orbital period. It’s the length of its year, not the time it takes to cross the star.",
          "If the star’s disk is evenly bright, the whole planet crosses in front of it, and there’s no extra light from another source, the depth is approximately the fraction of the disk the planet covers. Area grows with the square of radius, so the planet-to-star radius ratio is approximately the square root of the fractional dip. To turn that ratio into a size in kilometres or Earth radii, we also need the star’s radius. Transit depth alone doesn’t tell us how heavy the planet is."
        ],
        "sources": [
          {
            "label": "Kepler-10 b discovery paper, abstract and Table 7",
            "href": "https://arxiv.org/pdf/1102.0605"
          },
          {
            "label": "NASA: reading a transit light curve",
            "href": "https://science.nasa.gov/resource/light-curve-of-a-planet-transiting-its-star/"
          },
          {
            "label": "NASA Exoplanet Archive: how transit depth and radial velocity are calculated",
            "href": "https://exoplanetarchive.ipac.caltech.edu/docs/poet_calculations.html"
          }
        ]
      },
      {
        "id": "the-wobble",
        "title": "The wobble tells us its mass",
        "paragraphs": [
          "The team pointed the Keck telescope at the star. The planet and star pull on each other, so as the planet orbits, the star moves slightly toward and away from us. That motion shifts lines in the star’s spectrum. Keck’s measurements gave a stellar velocity swing of 3.3 m/s from the midpoint to one extreme, with an uncertainty of +0.8/−1.0 m/s. That is the star’s motion along our line of sight, not the planet’s speed.",
          "The star’s velocity, its mass, and the orbit’s timing, shape and tilt go into the planet’s mass estimate. The transit constrains the tilt. In the 2011 discovery fit, Kepler-10 b had an estimated radius of 1.416 Earth radii (+0.033/−0.036) and a mass of 4.56 Earth masses (+1.17/−1.29). The velocity swing, radius and mass uncertainties here are the team’s 68.3% credible intervals. Later analyses report different values; keep all the numbers from this discovery fit together.",
          "Mass and size together give an estimate of average density. The team’s result points to a dense, rocky planet. It’s not a picture of its surface, an exact recipe for its interior or a measurement of what’s in its atmosphere."
        ],
        "sources": [
          {
            "label": "Kepler-10 b discovery paper, uncertainty discussion, Figure 16 and Table 7",
            "href": "https://arxiv.org/pdf/1102.0605"
          },
          {
            "label": "NASA: Kepler’s discovery and Keck follow-up",
            "href": "https://science.nasa.gov/resource/kepler-mission-discovers-its-first-rocky-planet/"
          },
          {
            "label": "NASA Exoplanet Archive: Kepler-10 b measurements from different studies",
            "href": "https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-10"
          },
          {
            "label": "NASA Exoplanet Archive: radial velocity model",
            "href": "https://exoplanetarchive.ipac.caltech.edu/docs/poet_calculations.html"
          }
        ]
      },
      {
        "id": "a-planet-without-a-shadow",
        "title": "What if there’s no shadow?",
        "scene": { "label": "Visit Proxima Centauri b", "target": { "kind": "exoplanet", "id": "proxima-centauri-b" } },
        "paragraphs": [
          "Compare Kepler-10 b with Proxima Centauri b, a planet in the Helios Catalog. A 2022 analysis of ESPRESSO spectra found a repeating signal about every 11.19 days and estimated a minimum mass of 1.07 ± 0.06 Earth masses. A separate study found no transit in three sectors of NASA’s TESS data. The planet can still tug on the star even if its orbit doesn’t take it across the star’s disk from here.",
          "Without the orbit’s tilt, the star’s repeated velocity measurements give us a minimum mass, not the actual mass. The actual mass can be higher. And without a measured transit depth, this method gives us no radius. Missing evidence is not a measurement of zero."
        ],
        "sources": [
          {
            "label": "ESPRESSO observations, Faria et al. (2022), Table C.1, Proxima b template-matched fit",
            "href": "https://www.eso.org/public/archives/releases/sciencepapers/eso2202/eso2202a.pdf"
          },
          {
            "label": "Gilbert et al.: no Proxima Centauri planet transits in the TESS observations",
            "href": "https://arxiv.org/abs/2110.10702"
          },
          {
            "label": "NASA Exoplanet Archive: definitions of measured mass and minimum mass",
            "href": "https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html"
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "what-sets-the-scale",
        "tier": "Foundation",
        "prompt": "You have the transit depth. What else turns that into the planet’s radius in kilometres?",
        "options": [
          {
            "id": "period",
            "label": "The time between dips",
            "feedback": "That sets the orbital period, not the size of the star behind the shadow."
          },
          {
            "id": "star-radius",
            "label": "The star’s radius",
            "feedback": "Right. The dip tells us about relative area. The star’s radius supplies the scale."
          },
          {
            "id": "velocity",
            "label": "The size of the star’s velocity swing",
            "feedback": "That helps estimate mass. Two planets the same size can have different masses."
          }
        ],
        "correct": "star-radius",
        "sectionId": "the-shadow"
      },
      {
        "id": "deeper-or-shallower",
        "tier": "Application",
        "prompt": "In a simple model, Kepler-10 b produces a 152 ppm dip. Move the same planet to a star with twice the radius. Assume both disks are evenly bright, the whole planet crosses in front of the star, and there is no extra light. How deep is the new dip?",
        "options": [
          {
            "id": "quarter",
            "label": "38 parts per million",
            "feedback": "Right. Double the star’s radius and its disk has four times the area. The planet covers one-quarter as large a fraction: 152 ÷ 4 = 38."
          },
          {
            "id": "half",
            "label": "76 parts per million",
            "feedback": "That halves the dip, as if depth scaled with radius. The depth scales with the fraction of the star’s area covered, so halving the radius ratio quarters the dip."
          },
          {
            "id": "same",
            "label": "152 parts per million",
            "feedback": "The planet covers the same area as before, but that area is a smaller fraction of the larger star’s disk."
          }
        ],
        "correct": "quarter",
        "sectionId": "the-shadow"
      },
      {
        "id": "where-to-spend-telescope-time",
        "tier": "Challenge",
        "prompt": "In the 2011 fit, the radius was known within a few percent, the orbital period within about half a second, and the star’s 3.3 m/s wobble to roughly 1 m/s. Which improvement would most directly narrow the estimate of the planet’s mass?",
        "options": [
          {
            "id": "star-radius",
            "label": "Measure the star’s radius more precisely",
            "feedback": "That mainly improves the planet’s radius estimate, which already had a much smaller relative uncertainty than its mass estimate."
          },
          {
            "id": "time",
            "label": "Time the next transits more precisely",
            "feedback": "A precise period helps, but this one was already known to about half a second out of 20 hours. That was not the main source of uncertainty in the mass."
          },
          {
            "id": "star-velocity",
            "label": "Measure the star’s velocity more precisely",
            "feedback": "Right. The velocity uncertainty is a substantial fraction of the wobble itself. The discovery team identified this as the main limit on how precisely it could infer the mass."
          }
        ],
        "correct": "star-velocity",
        "sectionId": "the-wobble"
      }
    ]
  }
] as const;
