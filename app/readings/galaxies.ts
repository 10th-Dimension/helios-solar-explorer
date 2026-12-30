/* Helios Education: source-reviewed lesson content. */
export const galaxyLessons = [
  {
    "id": "andromeda-cepheid-distance",
    "title": "The star that put Andromeda beyond the Milky Way",
    "introduction": "A faint star could be close and dim or far away and powerful. In Andromeda, a star called V1 helped astronomers tell those possibilities apart.",
    "sections": [
      {
        "id": "v1-light-curve",
        "title": "One star keeps time",
        "scene": { "label": "Visit the Andromeda Galaxy", "target": { "kind": "galaxy", "id": "m31" } },
        "paragraphs": [
          "V1 brightens, fades, and repeats about every 31.4 days. A graph that tracks a star’s brightness over time is called a light curve.",
          "V1 is a Cepheid, a type of pulsating star. Astronomers have calibrated a pattern across Cepheids: longer cycles generally go with greater light output. The period gives you an estimate of how much light the star emits, not just how bright it looks from Earth."
        ],
        "sources": [
          {
            "label": "NASA and STScI: V1’s light curve",
            "href": "https://science.nasa.gov/asset/hubble/light-curve-of-cepheid-variable-star-v1/"
          },
          {
            "label": "NASA Webb: How Cepheids reveal distance",
            "href": "https://science.nasa.gov/blogs/webb/2023/09/12/webb-confirms-accuracy-of-universes-expansion-rate-measured-by-hubble-deepens-mystery-of-hubble-constant-tension/"
          }
        ]
      },
      {
        "id": "v1-distance",
        "title": "Turn brightness into distance",
        "paragraphs": [
          "Once you estimate the star’s light output, compare it with the light reaching Earth. At twice the distance, the same light spreads across four times the area, so a telescope collects one quarter as much. Once you account for dimming from dust, a fainter view of the same star means it’s farther away.",
          "V1 helped Edwin Hubble show that Andromeda was outside the Milky Way. Today we put Andromeda about 2.5 million light-years away. That’s a modern estimate, not the number Hubble originally calculated."
        ],
        "sources": [
          {
            "label": "NASA Goddard: Brightness and distance",
            "href": "https://imagine.gsfc.nasa.gov/features/yba/M31_velocity/lightcurve/more.html"
          },
          {
            "label": "NASA Hubble: V1 and Andromeda",
            "href": "https://science.nasa.gov/asset/hubble/m31-cepheid-variable-star-v1/"
          }
        ]
      },
      {
        "id": "v1-neighbor",
        "title": "What if two stars look like one?",
        "paragraphs": [
          "In a crowded image, light from a neighboring star can blend with a Cepheid. If you count both stars’ light as the Cepheid’s, it looks brighter than it really is. A sharper image can help separate them."
        ],
        "sources": [
          {
            "label": "NASA Webb: Separating Cepheids from their neighbors",
            "href": "https://science.nasa.gov/asset/webb/uncrowding-cepheids-in-the-near-infrared/"
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "v1-what-period-tells-you",
        "tier": "Foundation",
        "prompt": "You know how bright V1 looks from Earth. What does timing its pulses add?",
        "options": [
          {
            "id": "output",
            "label": "An estimate of how much light the star emits",
            "feedback": "A calibrated link between a Cepheid’s cycle length and light output lets astronomers estimate how much light it emits."
          },
          {
            "id": "speed",
            "label": "An estimate of how fast the star is moving away",
            "feedback": "Astronomers can use shifts in the light’s wavelength to measure that motion. The cycle length tells us something else."
          },
          {
            "id": "dust",
            "label": "An estimate of how much dust is dimming its light",
            "feedback": "Dust can dim our view, but timing the pulses by itself does not measure that dimming."
          }
        ],
        "correct": "output",
        "sectionId": "v1-light-curve"
      },
      {
        "id": "v1-flux-distance",
        "tier": "Application",
        "prompt": "Two Cepheids emit the same amount of light on average. After correcting for dust, star B delivers one ninth as much light to us as star A. How far away is B compared with A?",
        "options": [
          {
            "id": "nine",
            "label": "Nine times as far",
            "feedback": "Brightness does not fall in direct proportion to distance. At nine times the distance, the same star would look one eighty-first as bright."
          },
          {
            "id": "third",
            "label": "One third as far",
            "feedback": "A nearer star with the same light output would look brighter, not fainter."
          },
          {
            "id": "three",
            "label": "Three times as far",
            "feedback": "At three times the distance, the same light spreads across nine times the area. That leaves one ninth the light per square meter."
          }
        ],
        "correct": "three",
        "sectionId": "v1-distance"
      },
      {
        "id": "v1-blended-light",
        "tier": "Challenge",
        "prompt": "Imagine a sharper image separates a steady neighbor from V1. Its light had been counted as V1’s. If V1’s measured period and the dust correction stay the same, how should the distance estimate change?",
        "options": [
          {
            "id": "same",
            "label": "The estimated distance stays the same",
            "feedback": "The expected light output stays the same, but the light we attribute to V1 decreases. The distance estimate depends on both."
          },
          {
            "id": "farther",
            "label": "The estimated distance increases",
            "feedback": "V1 alone looks fainter than the blend. The period predicts the same light output as before, so the lower apparent brightness places it farther away."
          },
          {
            "id": "nearer",
            "label": "The estimated distance decreases",
            "feedback": "Removing the neighbor’s light makes V1 look dimmer. With the same output, dimmer means farther, not closer."
          }
        ],
        "correct": "farther",
        "sectionId": "v1-neighbor"
      }
    ]
  },
  {
    "id": "eht-nearer-harder-to-image",
    "title": "Why the nearer black hole was harder to image",
    "introduction": "Sagittarius A* is the black hole at the center of the Milky Way. It’s much closer than M87*, yet it was the harder of the two to image. The difference comes down to what changed while the telescopes watched.",
    "sections": [
      {
        "id": "eht-apparent-size",
        "title": "Two rings, almost the same apparent size",
        "paragraphs": [
          "The bright rings around Sagittarius A* and M87* span about the same angle in our sky. Yet Sagittarius A* is roughly 27,000 light-years away, and M87* about 55 million. For the farther ring to look about as wide, it has to be physically much larger.",
          "The angle tells you how much of your view an object covers, not its width in kilometers. For tiny angles like these, doubling the distance to the same object cuts its apparent width in half."
        ],
        "sources": [
          {
            "label": "ESO and EHT: The two images side by side",
            "href": "https://www.eso.org/public/images/eso2208-eht-mwd/"
          },
          {
            "label": "ESO and EHT: Sagittarius A* observations",
            "href": "https://www.eso.org/public/news/eso2208-eht-mw/"
          },
          {
            "label": "NASA Fermi: Apparent width and distance",
            "href": "https://imagine.gsfc.nasa.gov/educators/programs/fermi/classroom/agn_guide.html"
          }
        ]
      },
      {
        "id": "eht-changing-gas",
        "title": "The target changed while the telescopes watched",
        "scene": { "label": "Visit Sagittarius A*", "target": { "kind": "galaxy", "id": "sgr-a" } },
        "paragraphs": [
          "In 2017, the Event Horizon Telescope combined radio measurements from eight observatories. The telescopes collected observations over hours. Gas near M87* can take days to weeks to go around it. Near Sagittarius A*, it can circle in minutes. That means the pattern around Sagittarius A* could change as the telescopes gathered the data for one image."
        ],
        "sources": [
          {
            "label": "ESO and EHT: Why Sagittarius A* was harder to image",
            "href": "https://www.eso.org/public/news/eso2208-eht-mw/"
          }
        ]
      },
      {
        "id": "eht-shadow-evidence",
        "title": "What the image shows, and what it doesn’t",
        "scene": { "label": "Visit the black hole M87*", "target": { "kind": "galaxy", "id": "m87-bh" } },
        "paragraphs": [
          "The familiar Sagittarius A* image averages different images reconstructed from the radio data. Most reconstructions show a bright ring and darker middle, but they don’t all agree on which part of the ring is brightest.",
          "The radio light comes from hot gas, and gravity bends its path. The dark center is consistent with the expected shadow of a black hole. The ring is not a view of the event horizon itself, and the bright patches are not a map of where individual clouds were at one moment."
        ],
        "sources": [
          {
            "label": "ESO and EHT: How the Sagittarius A* image was made",
            "href": "https://www.eso.org/public/news/eso2208-eht-mw/"
          },
          {
            "label": "EHT Collaboration: First Sagittarius A* Results, Paper III",
            "href": "https://arxiv.org/abs/2311.09479"
          }
        ]
      }
    ],
    "questions": [
      {
        "id": "eht-proximity",
        "tier": "Foundation",
        "prompt": "Why didn’t being closer make Sagittarius A* easier for the Event Horizon Telescope to image?",
        "options": [
          {
            "id": "smaller-angle",
            "label": "Its ring covered much less of our sky",
            "feedback": "Its ring and M87*’s ring looked about as wide from Earth. The bigger difference was how fast the pattern changed."
          },
          {
            "id": "longer-travel",
            "label": "Its radio light took longer to reach Earth",
            "feedback": "Sagittarius A* is the nearer of the two, so its light travels for less time. The imaging challenge was the changing pattern during the observation."
          },
          {
            "id": "changes",
            "label": "Its brightness pattern could change within one set of observations",
            "feedback": "The telescopes gathered data over hours, but gas near Sagittarius A* can orbit in minutes. That makes it harder to combine the data into one image."
          }
        ],
        "correct": "changes",
        "sectionId": "eht-changing-gas"
      },
      {
        "id": "eht-half-width",
        "tier": "Application",
        "prompt": "Imagine moving the same ring twice as far away. How wide would it appear in our sky?",
        "options": [
          {
            "id": "quarter",
            "label": "About one quarter as wide",
            "feedback": "The apparent area would shrink to about one quarter, but the width would shrink to about one half."
          },
          {
            "id": "half",
            "label": "About half as wide",
            "feedback": "For these tiny angles, apparent width is inversely proportional to distance. Twice the distance means half the apparent width."
          },
          {
            "id": "same",
            "label": "About the same width",
            "feedback": "The ring’s physical width would stay the same, but it would cover a smaller angle in our sky."
          }
        ],
        "correct": "half",
        "sectionId": "eht-apparent-size"
      },
      {
        "id": "eht-ring-vs-brightest-point",
        "tier": "Challenge",
        "prompt": "Several reconstructions from the same data show a ring but put its brightest patch in different places. Which conclusion does that agreement support most strongly?",
        "options": [
          {
            "id": "ring",
            "label": "There is evidence for a ring, but the brightest location is less certain",
            "feedback": "The ring appears across the reconstructions. The location of the brightest patch is not as consistent, so it’s a less secure result."
          },
          {
            "id": "one-orbit",
            "label": "The bright patch moved around the ring between reconstructions",
            "feedback": "These are different reconstructions of the same observations, not sequential frames of a movie."
          },
          {
            "id": "brightest-average",
            "label": "The average image pinpoints the patch at every moment",
            "feedback": "Averaging helps show features the reconstructions share. It cannot tell us where a patch was at each moment."
          }
        ],
        "correct": "ring",
        "sectionId": "eht-shadow-evidence"
      }
    ]
  }
] as const;
