# Coordinates and sources for the first eight destinations

The first atlas release modelled six galaxies and two black holes. This source record covers those eight objects. For the expanded catalogue see [galaxy library](GALAXY_LIBRARY.md), [nebulae](NEBULA_RESEARCH.md) and [the implementation](../app/galaxies.ts).

## Delivered objects and evidence

The source of truth is `app/galaxies.ts`, including source URLs, coordinates, frame, dates, model parameters and uncertainty statements. Snapshot: **2026-11-09**. These are deliberately heterogeneous, curated estimates, not a new precision research catalog.

| Destination | Adopted distance | Model / evidence boundary |
| --- | --- | --- |
| Milky Way | Sun to center: 8.275 ± 0.009 statistical ± 0.033 systematic kpc | Schematic barred spiral; GRAVITY 2021 center distance; local Sun height 20.8 ± 0.3 pc (Bennett & Bovy 2019). Arm phases remain schematic. |
| Andromeda / M31 | Approximately 2.5 million ly | NASA outreach distance with no quoted numerical error; prominent bulge and procedural disk/dust informed by the retained Hubble mosaic. |
| Triangulum / M33 | Approximately 3 million ly | NASA outreach distance with no quoted numerical error; small bulge and patchier arms informed by the retained Hubble mosaic. |
| Large Magellanic Cloud | 49.59 ± 0.09 statistical ± 0.54 systematic kpc | Pietrzyński et al. 2019 eclipsing-binary distance; irregular volume and asymmetric bar are illustrative. |
| Messier 87 | 16.8 (+0.8 / −0.7) Mpc | EHT 2019 Paper VI distance; smooth elliptical stellar envelope. No spiral disk, jet reconstruction or identified globular-cluster population. |
| Sombrero / M104 | Approximately 28 million ly | NASA outreach distance with no quoted numerical error; bright spheroid, disk and dust belt. Display tilt is artistic, not a fitted orientation. |
| Sagittarius A* | At the adopted Milky Way center | About 4 million solar masses, rounded ESO/EHT 2022 summary; no numerical mass error in that summary. |
| M87* | At the adopted M87 nucleus | 6.5 ± 0.2 statistical ± 0.7 systematic billion solar masses, EHT 2019 Paper VI. |

1 kpc = 3,261.563777 light-years; 1 Mpc = 1,000 kpc. The MW and Sgr A* values intentionally retain the GRAVITY 2019 snapshot rather than claiming the latest determination. The M31/M33 distances intentionally match the earlier observation journey.

### Astrometry and orientation

Six center records were queried from the SIMBAD Harvard TAP mirror on the snapshot date. `galaxyProvenance.coordinateQuery` preserves the exact ADQL query. RA/Dec are ICRS degrees at reference epoch J2000, with each original coordinate bibliography code retained. MW uses the Sgr A* anchor; M87* uses the M87 nucleus anchor. No unresolved center offset is invented. Coordinate error ellipses are not imported; extra decimal digits do not establish accuracy. No proper motion or cosmological/redshift-derived distance is applied to these records.

M31’s flat reference disk uses inclination 77.7° and position angle 38° from [Corbelli et al. 2010](https://doi.org/10.1051/0004-6361/200913297). M33 uses inclination 56° and position angle 23° adopted in [Tabatabaei et al. 2014, Table 1](https://www.aanda.org/articles/aa/pdf/2014/01/aa21441-13.pdf). Position angles are east of celestial north. The model builds a tangent basis from RA/Dec and tilts the minor axis about the major axis. **Earth direction** sets the camera along the adopted line of sight. It does not restore observed spiral-arm phases: all tracers rotate illustratively. Warps, near-side ambiguity, tracer dependence and orientation uncertainties are not solved. Other orientations are expressly artistic.

### Visual truth and rights

These are volumetric procedural reconstructions, not observations of backs or interiors. Every point, color, dust patch, thickness, glow, arm phase and rotation rate is generated. Point count represents a rendering budget, not stellar population. Display radii (MW 16, M31 30, M33 9, LMC 5, M87 45, M104 15 model kpc) are artistic extent parameters, not measured boundaries. Changing them must not silently change a published scientific value.

Dust now absorbs light within a generated 3D emission field. Black holes use approximately integrated non-spinning light paths and disk intersections; their arcs vary with the camera. The disk, sky, color and flow are illustrative. This is not Kerr spin fitting, calibrated radiative transfer, a measured accretion state or a physically scaled comparison of the two holes. EHT radio images remain linked research references. See the current specification for integrator, camera-initialization, depth-mask and finite-resolution limits.
