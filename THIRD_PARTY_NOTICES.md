# Third-party notices and scientific credits

The [MIT license](LICENSE) covers original Helios code and original documentation. It does not override third-party rights, data licenses, attribution requirements or trademarks. No NASA, CDS, Caltech or OpenAI endorsement is implied.

## NASA Earth imagery

The three bundled texture JPEGs are unchanged source downloads. See [asset provenance](public/ASSET_PROVENANCE.md) for exact URLs, creators, dates, dimensions and SHA-256 hashes. They are historical composites, not live imagery.

NASA's [media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) generally permit educational/informational use of NASA-produced content, with acknowledgment and no implied endorsement. Third-party content on NASA websites can carry separate rights; protected marks are not granted by this repository. These textures are not offered under a new MIT copyright grant.

The earlier legacy Earth PNG is not redistributed because its precise original download record was not retained; the legacy CSS preview uses the credited July 2004 JPEG instead. The existing Helios share card and favicon are project assets. Application captures depict the original interface and credited imagery; the same third-party caveats apply.

## Historical SDO/AIA visualization images

Four cached false-color AIA 304 Å frames credit **NASA/SDO and the AIA science team**, via Helioviewer. Observation times, image IDs, original render/metadata/header URLs, raw QUALITY fields and SHA-256 hashes are retained in `data/observed-weather.json`; files are under `public/observations/aia-304-20240510/`. These are historical visualization products, not calibrated intensity data or a live feed. Existing credit/watermark is retained. NASA's linked media guidance and any source-specific rights apply; the images are not relicensed as original MIT application code.

## CDS/SIMBAD

This project uses the SIMBAD astronomical database, operated at CDS, Strasbourg, France. Credit **CDS/SIMBAD** when reusing catalog-derived records. Source identifiers, astrometry, bibliography, query metadata and the response snapshot are retained in `app/stellar.ts`, `app/nearbyCatalog.ts` and `data/simbad-snapshot.json`.

SIMBAD is described by Wenger et al. (2000), [The SIMBAD astronomical database](https://doi.org/10.1051/aas:2000332). See [CDS terms](https://cds.unistra.fr/legals/) and [SIMBAD database and documentation index (Harvard mirror)](https://simbad.cfa.harvard.edu/simbad/). CDS requires citation and compliance with applicable dataset licenses; its general terms list open licenses including Open Licence, ODbL and CC-BY, rather than one universal MIT grant. This repository does not assert a more specific license than the source establishes or relicense CDS database rights. Preserve these credits and the linked underlying literature when redistributing or refreshing data.

## NASA Exoplanet Archive

Planetary records and parameter references come from the NASA Exoplanet Archive Planetary Systems Composite Parameters table. The archive is operated by the California Institute of Technology under contract with NASA through the Exoplanet Exploration Program. See the archive's [acknowledgment guidance](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html), [PSCompPars documentation](https://exoplanetarchive.ipac.caltech.edu/docs/pscp_calc.html) and [column meanings](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html).

Credit the archive and the individual literature sources retained in `app/exoplanetExpansion.ts` and `data/archive-snapshot.json`. The archive currently recommends Christiansen et al. (2025) as its overview reference. Source data are not newly licensed as original Helios MIT code. Third-party papers linked for reference are not bundled.

## Other scientific references

- NASA/JPL NAIF [`pck00011.tpc`](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc): source for derived J2000 body-pole and signed spin constants; full kernel is not bundled.
- [NASA Solar System Exploration](https://science.nasa.gov/solar-system/), [Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) and [Sun Science](https://science.nasa.gov/sun/): Solar System reference material.
- [NASA Hubble Sirius A/B](https://science.nasa.gov/asset/hubble/the-dog-star-sirius-and-its-tiny-companion/) and [USNO visual-binary orbit catalog](https://www.astro.gsu.edu/wds/orb6.html): Sirius architecture references.

## Software and fonts

React, Three.js, Next.js compatibility packages, Vinext, Vite, Tailwind, TypeScript, ESLint and transitive dependencies retain their respective upstream licenses. Their exact versions/integrities are recorded in `package-lock.json`; installed packages carry their own notices. They are not vendored into this source repository.

Geist/Geist Mono are requested through the existing font pipeline and are provided under the [SIL Open Font License in the upstream Geist project](https://github.com/vercel/geist-font). Do not treat font files as Helios MIT code. Font binaries are not included in this source release.

## Universe observation previews

Two unchanged screensize JPEGs are redistributed under [ESA/Hubble's CC BY 4.0 policy](https://esahubble.org/copyright/). They retain visible full credits in the journey:

- [Andromeda, heic2501a](https://esahubble.org/images/heic2501a/): NASA, ESA, B. Williams (University of Washington).
- [Triangulum, heic1901a](https://esahubble.org/images/heic1901a/): NASA, ESA, and M. Durbin, J. Dalcanton, and B. F. Williams (University of Washington).

Release/access dates, source file URLs, dimensions, byte sizes and hashes are in `data/universe-observations.json`. Display resizing/zoom does not create new observed detail. These images are not relicensed as MIT. NASA distance references are linked per record in `app/universe.ts`; only factual distance values and original summaries are included, not copied articles. No endorsement is implied.

## 3D Universe facts and original reconstructions

Individual RA/Dec center facts were transcribed from **SIMBAD, operated at CDS, Strasbourg, France**, using its Harvard TAP mirror on 2026-11-09. The exact query, original coordinate bibliography codes and frame are in `app/galaxies.ts`. The dataset is not copied wholesale; no catalog thumbnails or articles are bundled. CDS [reuse guidance](https://cds.unistra.fr/legals/) and source attribution are retained rather than asserting that all CDS content is MIT-licensed. The primary site was intermittently unavailable during retrieval; the mirror supplied the numeric records.

Distance and morphology references are NASA Hubble/Spitzer, ESO/EHT, GRAVITY Collaboration (2019), Pietrzyński et al. (2019), Corbelli et al. (2010) and Tabatabaei et al. (2014). [The source record](docs/UNIVERSE_3D.md) links the primary publications. Only factual values and original summaries are included; papers and new imagery are not redistributed. Procedural particle geometry, shaders and original explanatory text are project MIT code/content, with no external asset library. The existing CC BY 4.0 Hubble mosaics remain separate attributed references. No provider affiliation or endorsement is implied.

## Continuity and lensing research (2026-11-09)

The Sun anchor uses GRAVITY Collaboration (2021), A&A 647 A59, DOI [10.1051/0004-6361/202040208](https://doi.org/10.1051/0004-6361/202040208), and Bennett & Bovy (2019), MNRAS 482 1417, [arXiv:1809.03507v2](https://arxiv.org/abs/1809.03507v2). Reid et al. (2019), [arXiv:1910.03357v1](https://arxiv.org/abs/1910.03357v1), supplies spiral-structure context, not an imported fitted arm catalog. NASA's [Oort Cloud facts](https://science.nasa.gov/solar-system/oort-cloud/facts/) supplies the uncertain extent context. Individual factual values and attribution are transcribed; these publications and their figures are not redistributed.

[James, von Tunzelmann, Franklin & Thorne (2015), arXiv:1502.03808v2](https://arxiv.org/abs/1502.03808v2), and [NASA/GSFC / Jeremy Schnittman (2019), SVS 13326](https://svs.gsfc.nasa.gov/13326/), are linked scientific/visual references. HELIOS's code, procedural noise, density fields and lens implementation are original MIT-licensed work. No film asset, DNGR code, NASA simulation asset, image, texture or third-party shader is included from these references. Existing NASA/ESA imagery, SIMBAD data and earlier notices retain their terms.

## Expanded galaxy and black-hole fact library (2026-11-11)

`data/galaxy-library.json` is a curated application fact registry, not a licensed image collection or a recovered 3D survey. It retains 34 researched galaxy/system records, seven additional black-hole hosts, per-field citations and uncertainties. The runtime also keeps the existing Milky Way and Sagittarius A*, yielding 42 galaxy/system destinations and 13 black holes. Antennae is one destination for a two-galaxy system.

- **PHANGS:** Lee et al., *The PHANGS-JWST Treasury Survey: Star Formation, Feedback, and Dust Physics at High Angular resolution in Nearby GalaxieS*, [arXiv:2212.02667v1](https://arxiv.org/html/2212.02667v1), Table 1, supplies 19 adopted center directions, distances/quoted errors, distance-method labels, inclinations and position angles. The source identifies its [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). Preserve attribution to the authors and their underlying measurement references. Only factual values and original project summaries are incorporated; figures and paper text are not bundled.
- **NASA/IPAC NED:** New non-PHANGS host positions and morphological facts were verified through the [current NED API](https://ned.ipac.caltech.edu/Docs::API/) on 2026-11-11, not the deprecated legacy API. Per-object API URLs, original coordinate/morphology reference codes, FK5 J2000 frame and access timestamps are retained. Acknowledgment: This research has made use of the NASA/IPAC Extragalactic Database (NED), which is funded by the National Aeronautics and Space Administration and operated by the California Institute of Technology. See [NED acknowledgment guidance](https://ned.ipac.caltech.edu/Documents/Overview/Acknowledgments).
- **Other literature:** Black-hole estimates retain their source-specific methods, alternatives/ranges and reference links. A range is not silently replaced by a newly claimed measured midpoint. Calculated non-rotating reference horizon diameters are distinct from shadows and unknown accretion-disk dimensions.
- **Images:** No new PHANGS, ESO, NASA, Chandra, Euclid or other third-party image has been copied for this expansion. Reference URLs and coverage notes do not grant blanket reuse rights. Any later selected display asset must have its own verified credit, license, footprint and modification record. The two existing ESA/Hubble observation previews retain the separate credits and CC BY 4.0 terms above.

The procedural geometries, dust/noise profiles, chosen arm phases, display extents, ring widths and artistic presentation parameters are original project work. They are not measurements of individual stars, hidden-side depth, unique merger histories or black-hole disk dimensions. Scientific coordinate frames are declared per record; the compressed atlas is not a precision astrometry or physical-flight tool. Existing approved Sagittarius A* and M87* presentations are unchanged; new-hole presentation differences are deliberately subtle and mass-informed, not physical scale ratios.

## Nebula observation references (2026-11-11)

Six reference photographs under public/nebula-references both accompany and condition the appearance of illustrative 3D volumes. Their individual creators, credit lines, original download URLs, dimensions, SHA-256 hashes and reuse terms are retained in [the asset manifest](docs/NEBULA_REFERENCE_ASSETS.json) and displayed beside each photograph. Image display resizing does not recover new detail.

The standalone newborn-star Education story reuses the original, unchanged Pillars of Creation and Cosmic Cliffs preview photographs; its inline Photo credits link separately to the exact source image and original reuse terms. Orion, the Pillars of Creation and Horsehead references carry their individually verified CC BY 4.0 terms. Cosmic Cliffs and Tarantula retain the linked STScI content-use policy; NGC 604 retains the linked JPL image-use policy for this educational preview. These assets are not covered by the application's MIT license or a blanket NASA/ESA license. Preserve each full credit and policy when redistributing; no endorsement is implied.

Scientific sources, image-field versus object-size distinctions, adopted distances and physical host-galaxy calibration are documented in [nebula research](docs/NEBULA_RESEARCH.md) and [host-scale notes](docs/NEBULA_HOST_SCALE.md). Rendering modifications sample the credited images for projected colors and filament brightness; source bytes remain unchanged. Depth-dependent warping, erosion and scattering synthesize continuous volumes. The model geometry, unseen surfaces and line-of-sight depths are original inferred reconstructions, not measured 3D scans. No third-party 3D model or shader has been imported.

## Mercury, Mars and Jupiter observation maps

Three unchanged historic planetary JPEGs are bundled under `public/planet-maps/`. Their exact source URLs, dimensions, acquisition context and interpretation limits are recorded in [planet appearance provenance](docs/PLANET_APPEARANCE.md) and [asset provenance](public/ASSET_PROVENANCE.md).

- Mercury: **NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington**, late-2012 MESSENGER monochrome global map, hosted by [ESO Supernova](https://supernova.eso.org/exhibition/images/merkury_highres/). Preserve the original credit and applicable [ESO image-use terms](https://www.eso.org/public/copyright/). The renderer's slight warm tint is not measured colour.
- Mars: **Caltech/JPL/USGS**, historic Viking imagery processed by USGS, from the [NASA/JPL Solar System Simulator texture collection](https://space.jpl.nasa.gov/tmaps/mars.html).
- Jupiter: **NASA/JPL/Space Science Institute**, Cassini's 11-12 December 2000 flyby mosaic [PIA07782](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/). Near-natural colours derived from blue and near-infrared observations, not live weather.

The [JPL image-use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/) and NASA media guidance linked above apply to the relevant NASA/JPL assets; these images are not relicensed as new MIT application art. No institutional endorsement is implied. Venus's cloud shader is original procedural work informed by the morphology of [Galileo PIA00111](https://science.nasa.gov/photojournal/venus-colorized-clouds/); that reference photograph is not redistributed.

## Higher-resolution observation display variants (2026-11-13)

Eight additional unchanged publisher JPEGs under `public/observations/high-resolution/` show the same observed fields as the retained previews. These are not generated enhancements or replacements with unrelated targets. Exact URLs, dimensions, byte counts, SHA-256 hashes, credits, and source-specific policy links are recorded in each original manifest record's `highResolution` object. Original preview bytes and their original attribution records remain preserved.

- Andromeda, Triangulum, Orion and Horsehead use their existing ESA/Hubble image IDs, with the full credit lines retained per asset.
- Pillars of Creation (NIRCam + MIRI), Cosmic Cliffs (NIRCam), Tarantula (NIRCam) and NGC 604 (NIRCam) use the matching ESA/Webb release frames. Their selected ESA/Webb variants use that source's CC BY 4.0 policy and exact credit lines. The older Astropix/STScI/JPL preview provenance is not retroactively changed.

See [ESA/Hubble terms](https://esahubble.org/copyright/) and [ESA/Webb terms](https://esawebb.org/copyright/). Preserve each full, visible credit; no institutional endorsement or MIT relicensing is implied. The galaxy viewer selects 1280- or 4000-pixel source variants according to actual display size and zoom. The six existing nebula preview/3D-render inputs remain unchanged; only the larger-photo link uses the new high-resolution file. Image resolution is independent of AUTO/ULTRA graphics quality. Enlargement beyond a source's pixels adds no observed detail.
