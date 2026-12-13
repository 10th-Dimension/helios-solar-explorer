import Image from 'next/image';
import { galaxyById, type GalaxyRecord } from './galaxies';
import { nebulaEvidence } from './nebulae';
import {
  nebulaReferenceImage,
  nebulaReferenceAlt,
} from './nebulaReferenceImages';
import { hostDiameterLy, hostScaleEvidence } from './nebulaHostScale';
import './nebulae.css';

/** Available even when WebGL is unavailable, including credited local reference previews. */
export function NebulaInformation({ record }: { record: GalaxyRecord }) {
  const evidence = nebulaEvidence(record.id);
  const host = record.parent ? galaxyById(record.parent) : undefined;
  if (!evidence || !record.nebula || !host) return null;
  const diameterLy = hostDiameterLy(host);
  const hostScale = hostScaleEvidence(host);
  const referenceImage = nebulaReferenceImage(record.id);
  return (
    <section
      className="nebula-evidence"
      aria-label="Nebula observations and reconstruction"
    >
      <p className="nebula-intro">{evidence.summary}</p>
      <dl className="nebula-facts">
        <div>
          <dt>Host galaxy</dt>
          <dd>{host.name}</dd>
        </div>
        <div>
          <dt>Source-reported distance</dt>
          <dd>
            About {evidence.reportedDistanceLy.toLocaleString('en-US')}{' '}
            light-years
          </dd>
        </div>
        <div>
          <dt>Modeled major-axis span</dt>
          <dd>{record.nebula.extentLy.toLocaleString('en-US')} light-years</dd>
        </div>
        <div>
          <dt>Snapshot</dt>
          <dd>11 November 2026</dd>
        </div>
      </dl>
      <h3>What you are exploring</h3>
      <p>{evidence.footprint}</p>
      <p>{record.nebula.scaleNote}</p>
      <p>{evidence.referenceFootprint}</p>
      <h3>Observations</h3>
      <ul>
        {evidence.facts.map((fact) => (
          <li key={fact.text}>
            {fact.text}{' '}
            <a href={fact.source} target="_blank" rel="noreferrer">
              Source
            </a>
          </li>
        ))}
      </ul>
      <h3>Size within {host.name}</h3>
      <p>
        The modeled span is about{' '}
        {((100 * record.nebula.extentLy) / diameterLy).toLocaleString('en-US', {
          maximumSignificantDigits: 3,
        })}
        % of the adopted host reference span (
        {Math.round(diameterLy).toLocaleString('en-US')} light-years). The same
        physical conversion governs the cloud size, its host-relative position
        and camera distance. The luminous galaxy remains a schematic
        reconstruction, not an image with a measured sharp edge.
      </p>
      {hostScale && (
        <>
          <p>{hostScale.definition}</p>
          <p>
            {hostScale.adoptionNote}{' '}
            <a href={hostScale.source} target="_blank" rel="noreferrer">
              {hostScale.sourceTitle}
            </a>
            .
          </p>
          <p>
            Host reference sizes are rounded, source-dependent descriptions, not
            a homogeneous precision catalog. The comparison is approximate; it
            does not establish a halo size or an exact galaxy boundary.
          </p>
        </>
      )}
      <p>
        The cloud remains at that scale as the camera approaches. Picker markers
        and text labels are enlarged so these small destinations can be found;
        their screen size does not measure the cloud.
      </p>
      <h3>Evidence and inferred depth</h3>
      <p>{evidence.observedStructure}</p>
      <p>
        The retained telescope image guides projected color and filament detail
        inside a continuous absorbing volume. Depth-dependent erosion and
        non-planar density create parallax, not a stack of photographic cards.
        Hidden sides, density, opacity and tracer-star depths are artistic
        interpretations. The assumed depth is{' '}
        {record.nebula.depthLy.toLocaleString('en-US')} light-years, an artistic
        parameter, not an observed line-of-sight thickness. Colors follow
        processed telescope imagery; they are not a claim about naked-eye
        appearance. No resolved three-dimensional scan, exact far side or
        physical gas simulation is claimed.
      </p>
      <h3>Direction and placement</h3>
      <p>{record.distanceNote}</p>
      <p>
        Reference-image center: RA {record.raDeg.toFixed(6)}°, Dec{' '}
        {record.decDeg.toFixed(6)}°. {record.coordinateFrame} This anchors the
        selected field, not necessarily the center of the whole nebula.{' '}
        <a href={record.coordinateSource} target="_blank" rel="noreferrer">
          Coordinate source
        </a>
        .
      </p>
      <p>{evidence.placement}</p>
      <h3>Reference image, credit and reuse</h3>
      {referenceImage && (
        <figure className="nebula-reference-figure">
          <a
            href={referenceImage.highResolution.path}
            target="_blank"
            rel="noreferrer"
            aria-label={`View larger reference photograph of ${record.name} (opens a new tab)`}
          >
            <Image
              src={referenceImage.path}
              alt={nebulaReferenceAlt[record.id] ?? evidence.image.title}
              width={referenceImage.width}
              height={referenceImage.height}
              unoptimized
              loading="lazy"
            />
            <span>View larger reference photograph ↗</span>
          </a>
          <figcaption>
            Image credit: {referenceImage.credit}
            <br />
            Larger image credit: {referenceImage.highResolution.credit}.{' '}
            <a
              href={referenceImage.highResolution.sourcePage}
              target="_blank"
              rel="noreferrer"
            >
              Higher-resolution source
            </a>{' '}
            ·{' '}
            <a
              href={referenceImage.highResolution.licenseUrl}
              target="_blank"
              rel="noreferrer"
            >
              {referenceImage.highResolution.license}
            </a>{' '}
            · {referenceImage.highResolution.width} ×{' '}
            {referenceImage.highResolution.height} pixels (
            {(referenceImage.highResolution.bytes / 1_000_000).toFixed(1)} MB).
          </figcaption>
        </figure>
      )}
      <a
        className="nebula-reference"
        href={evidence.image.url}
        target="_blank"
        rel="noreferrer"
      >
        <strong>{evidence.image.title}</strong>
        <span>Open the primary observation ↗</span>
      </a>
      {referenceImage ? (
        <>
          <p>
            {referenceImage.license}{' '}
            <a
              href={referenceImage.licenseUrl}
              target="_blank"
              rel="noreferrer"
            >
              Image-use policy
            </a>
            .{' '}
            <a
              href={referenceImage.sourcePage}
              target="_blank"
              rel="noreferrer"
            >
              Preview source and attribution
            </a>
            .
          </p>
          <p>
            The preview is the publisher-provided size variant, displayed
            smaller without cropping or recoloring. It is a reference
            photograph, not a texture projected onto the procedural model. The
            larger photograph is the unchanged publisher image and loads only
            when opened. Graphics quality does not change this image selection.
            The modeled footprint can extend beyond the image field described
            above. No institutional endorsement is implied.
          </p>
        </>
      ) : (
        <>
          <p>Image credit: {evidence.image.credit}</p>
          <p>
            {evidence.image.reuse}{' '}
            <a href={evidence.image.policy} target="_blank" rel="noreferrer">
              Image-use policy
            </a>
            . The photograph is linked, not embedded. The procedural
            reconstruction is original.
          </p>
        </>
      )}
      <p>
        <a href={record.distanceSource} target="_blank" rel="noreferrer">
          Distance / research source
        </a>
      </p>
    </section>
  );
}
