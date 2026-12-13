import portraitSources from '../data/galaxy-portrait-references.json';
import type { GalaxyRecord } from './galaxies';
import { libraryEvidence, libraryNedAcknowledgement } from './galaxyLibrary';
function quantity(v: {
  value: number | null;
  range: { lower: number; upper: number } | null;
}) {
  return v.value !== null
    ? String(v.value)
    : v.range
      ? `${v.range.lower}–${v.range.upper}`
      : 'Not specified';
}
export function GalaxyLibraryEvidence({ record }: { record: GalaxyRecord }) {
  const { target, pair } = libraryEvidence(record.id);
  if (!target && !pair) return null;
  const portrait =
    record.kind === 'galaxy'
      ? portraitSources.rows.find((r) => r.id === record.id)
      : undefined;
  const references = target?.references ?? pair?.references ?? [];
  return (
    <section aria-label="Destination evidence library">
      {pair && (
        <>
          <h3>Physical reference and artistic presentation</h3>
          <p>
            Calculated non-rotating horizon diameter:{' '}
            {quantity(pair.physicalReference.diameter)} AU. This is a reference
            calculated from the cited mass, not a measured shadow or
            accretion-disk diameter.
          </p>
          <p>
            Relative physical reference diameter:{' '}
            {quantity(pair.physicalReference.relative_to_sgr_a_star)} times a
            4-million-solar-mass Sagittarius A*. Actual shadow appearance also
            depends on viewing conditions and emitting material.
          </p>
          {record.presentationScale !== undefined && (
            <p>
              Mass-guided illustrative presentation:{' '}
              {record.presentationScale.toFixed(3)}× the common reference
              framing. The dark region and modeled disk vary together through a
              deliberately compressed display factor. This is not their actual
              physical size ratio, a measured disk size, spin, activity or
              inclination. Where only a mass range is available, its geometric
              mean selects this artistic factor, not a new scientific estimate.
            </p>
          )}
          <p>
            The two existing reference close-ups retain their original framing.
            Free camera movement changes apparent size. A host galaxy’s
            inclination is not the inclination of its black-hole accretion disk.
          </p>
          {pair.alternativeMasses
            .filter((a) => a.source_urls?.length)
            .map((a, i) => (
              <p key={i}>
                Separate source estimate: {a.value.toLocaleString('en-US')}{' '}
                solar masses
                {a.publication_year?.value
                  ? ' (' + a.publication_year.value + ')'
                  : ''}
                , {a.method?.value ?? 'source-specific method'}.{' '}
                <a href={a.source_urls![0]} target="_blank" rel="noreferrer">
                  Read this alternative
                </a>
                . It is not silently averaged with the adopted estimate.
              </p>
            ))}
        </>
      )}
      {portrait && (
        <>
          <h3>What this galaxy looks like in observations</h3>
          <p>{portrait.shape}</p>
          <p>
            <a href={portrait.url} target="_blank" rel="noreferrer">
              View the source image or study for {target?.name ?? record.name}
            </a>
          </p>
          <p>
            The explorable galaxy is a procedural illustration, not this
            photograph. Its exact star positions, depth, colors, and the sizes
            and spacing of modeled features are illustrative. The cited view can
            cover just part of the galaxy or combine several wavelengths.
          </p>
        </>
      )}
      <h3>Observation references and coverage</h3>
      <p>
        These are links to source observations, not an embedded whole-galaxy
        image or a recovered three-dimensional scan. Product footprints,
        wavelength and reuse conditions vary. Unverified display assets are not
        copied into this scene.
      </p>
      <ul>
        {references.map((r, i) => (
          <li key={r.url}>
            <a href={r.url} target="_blank" rel="noreferrer">
              Observation or archive reference {i + 1}
            </a>
            {r.footprint && <p>{r.footprint}</p>}
          </li>
        ))}
      </ul>
      {target?.catalogMorphology && (
        <p>
          Additional catalog morphology: {target.catalogMorphology.value},
          reference {target.catalogMorphology.reference}.{' '}
          <a
            href={target.catalogMorphology.source}
            target="_blank"
            rel="noreferrer"
          >
            NED catalog record
          </a>
          .
        </p>
      )}
      {target?.caveats?.map((c, i) => (
        <p key={i}>{c}</p>
      ))}
      <p>{libraryNedAcknowledgement}</p>
    </section>
  );
}
