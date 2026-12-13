# Galactic reference frames and modelled lensing

These notes describe the conventions used to construct the atlas. For object-specific evidence see [the catalogue](../app/galaxies.ts) and [the galaxy library](GALAXY_LIBRARY.md).

## Adopted Sun and Galactic convention

- Center distance: **8.275 ± 0.009 statistical ± 0.033 systematic kpc**, GRAVITY Collaboration 2021, *Improved GRAVITY astrometric accuracy from modeling optical aberrations*, A&A 647 A59, [DOI](https://doi.org/10.1051/0004-6361/202040208). This replaces the candidate's GRAVITY 2019 snapshot; it is an adopted fit, not a claim of today's unique best estimate.
- Height above the **local stellar mid-plane**: **20.8 ± 0.3 pc**, Bennett & Bovy 2019, MNRAS 482, 1417, [arXiv v2](https://arxiv.org/abs/1809.03507v2), based on Gaia DR2. The formal uncertainty does not encompass every choice of Galactic plane/tracer.
- Sgr A* direction retains the catalog record and bibliography in `galaxies.ts`. The frame uses its direction and the conventional ICRS Galactic north pole (RA 192.85948°, Dec 27.12825°), orthogonalizes the basis and applies the small tilt required by the adopted Sun height. The Sun-facing radial axis fixes the coordinate convention; it does not measure spiral-arm azimuths.
- [Reid et al. 2019](https://arxiv.org/abs/1910.03357v1) supports a four-arm view from high-mass star-forming regions. That population defines a different mid-plane estimate (5.5 ± 5.8 pc Sun offset). HELIOS's local height choice and schematic arm phases are not a fitted reproduction of Reid's catalog.
- [NASA Oort Cloud facts](https://science.nasa.gov/solar-system/oort-cloud/facts/) supplies the outer Solar System context. There is no observed 3D comet census here.

Research access date: 2026-11-09. Units, versions, formal uncertainties and the limits of combining these conventions are explicit; a small formal error does not make the reconstructed arms precise.

## Black-hole light paths

The original shader in `BlackHoleLens.ts` integrates a non-spinning Schwarzschild spatial null-orbit equation, with `r_s = 1`:

`x'' = −(3/2) |x × v|² x / |x|⁵`.

A leapfrog integrator uses adaptive distance-scaled steps and a finite sample budget. Rays crossing the generated disk contribute emission; captured rays produce a dark shadow; escaping directions sample a procedural sky. Camera position and orientation change the paths and disk intersections, producing upper/lower arcs and different face-on/edge-on views. A straight-light disk mode provides a cheaper comparison/fallback. The lens and host layers overlap on departure rather than switching at a single pixel radius. A disclosed 8:1 camera transform maps the normalized lens domain back to its host view; it is not a physical black-hole/galaxy size ratio. Observers are held outside 14 normalized Schwarzschild radii for navigation.

This is **not** the film's DNGR renderer, Kerr spin fitting, a calibrated EHT image, a plasma calculation or full relativistic radiative transfer. Finite-camera ray initialization is approximate; the CPU reference tests convergence and the near-infinity capture threshold, not all viewing geometries. Disk radii 3–11 `r_s`, brightness asymmetry, colors and accelerated flow are illustrative. In particular, a bright thin disk is **not an inferred structure of Sagittarius A***. Both destinations use the same normalized demonstration; their different masses do not imply comparable physical image sizes. EHT radio observations and sourced identity/mass/distance remain distinct from this visible-light model.

Foreground color/depth is captured separately. Opaque geometry in front of the center is protected from the lens composite. Embedded matter, hidden surfaces and general scene geometry are not traced along curved rays; this conservative foreground mask is not a general relativistic scene renderer. No unrelated foreground models are placed inside this lens domain.

References: [James et al. 2015, CQG 32 065001, arXiv v2](https://arxiv.org/abs/1502.03808v2) for lensing context and film inspiration; [NASA/GSFC, Jeremy Schnittman, 2019](https://svs.gsfc.nasa.gov/13326/) for viewing-angle and disk-appearance reference. No film frames, NASA visualization textures, third-party shaders or simulation code were copied or redistributed. These links support the scientific distinction; they do not certify HELIOS's approximation.
