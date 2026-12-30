# Planet appearance polish

## Renderer quality and continuity

The combined renderer retains the credited observation-map files below. Images are downsampled from the original source for the active graphics tier (capped by the source dimensions and GPU limit), not incrementally resized from an already lower-resolution tier. The globe and other samplers use the same texture handle. Procedural surface/cloud refinements, filters and materials remain illustrative; they add no observational resolution or new historic imagery. The source map, acquisition date, credit and reuse terms remain unchanged.

## Observation maps

- `public/planet-maps/mars-viking-jpl.jpg`: original 1440 x 720 NASA/JPL Solar System Simulator map, from Viking images processed by USGS. Credit: Caltech/JPL/USGS. Source and download: https://space.jpl.nasa.gov/tmaps/mars.html and https://space.jpl.nasa.gov/tmaps/pix/mar0kuu2.jpg . Historical colour/albedo mosaic with baked-in relief shading, not current weather or a height field.
- `public/planet-maps/mercury-messenger-2012.jpg`: original 1280 x 640 screen-resolution MESSENGER global monochrome map hosted by ESO Supernova. Credit: NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington. Source: https://supernova.eso.org/exhibition/images/merkury_highres/ ; download: https://supernova.eso.org/static/archives/exhibitionimages/screen/merkury_highres.jpg . Late-2012 spacecraft mosaic, not a true-colour photograph. Slight warm renderer tint is illustrative. ESO image use terms: https://www.eso.org/public/copyright/ . No endorsement implied.

Both source images were visually inspected. Mercury's earlier PIA12397 flyby mosaic was rejected because large coverage holes and exposure boundaries would look artificial on the globe. Neither adopted map is passed off as modern live observations. Pole/longitude orientation remains the atlas's existing illustrative body orientation, not a registered cartographic or ephemeris tool.

## Venus

The opaque, pale cream cloud deck has continuous low-contrast zonal veils and subtle fine filaments, with brighter polar hoods. It does not expose radar terrain or spot the globe with ellipse stamps. Sphere-coordinate noise avoids the equirectangular seam. Differential cloud drift is accelerated and uses the existing shared animation clock, including pause/reduced motion.

Morphology reference: NASA/JPL Galileo PIA00111, https://science.nasa.gov/photojournal/venus-colorized-clouds/ . Its violet-filter image (visually inspected) is false-colour and emphasizes features that are much weaker in visible light. The renderer intentionally does not copy its blue display colour or pretend to be an observed full-globe cloud map. The reference image is not shipped.

## Exoplanets

Low-contrast rocky or gaseous schematic variation improves dimensionality without inventing resolved continents, water, biosignatures or measured weather. Existing host-relative illumination and catalog disclosures remain authoritative. Exoplanet patterns and palette are illustrative, not photographs.

## Jupiter and other giants

Jupiter now has an observed Cassini cloud-top mosaic rather than blurred procedural bands: `public/planet-maps/jupiter-cassini-2000.jpg`, original NASA/JPL/Space Science Institute PIA07782 JPEG, 3601 x 1801. Source: https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/ ; direct asset: https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg . December 2000 flyby observations, not current Jupiter weather. The ungridded cylindrical asset was visually inspected and used unchanged. Polar projection artifacts and tiny uncovered polar strips remain those of the source map.

Saturn, Uranus and Neptune retain restrained procedural atmospheres and ring treatments (with a softened Saturn polar boundary); these are not observational maps. Their existing details were reviewed as generated texture maps, without claiming current weather. Replacing Jupiter also avoids its former roughly 0.5 second CPU texture generation on the test machine; image decoding/upload timings are separate and were not benchmarked here.
