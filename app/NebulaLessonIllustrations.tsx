'use client';

import { useState } from 'react';
import './nebulaLessonIllustrations.css';

const illustrations = [
  {
    sectionId: 'nebulae-pillars',
    title: 'Pillars of Creation',
    path: '/nebula-references/pillars-of-creation.jpg',
    width: 1600,
    height: 1498,
    alt: 'Three dark dust columns rise diagonally through a field of stars. A thin ribbon runs along the tip of the second column.',
    caption:
      'Webb combined near- and mid-infrared observations of the Eagle Nebula. The ribbon at the second pillar’s tip marks where gas from young stars interacts with the cloud.',
    credit:
      'NASA, ESA, CSA, STScI, J. DePasquale (STScI), A. Pagan (STScI), A. M. Koekemoer (STScI)',
    source: 'https://esawebb.org/images/pillarsofcreation_composite/',
    reuse: 'https://creativecommons.org/licenses/by/4.0/',
    reuseLabel: 'CC BY 4.0',
  },
  {
    sectionId: 'nebulae-color-key',
    title: 'Cosmic Cliffs',
    path: '/nebula-references/cosmic-cliffs.jpg',
    width: 1600,
    height: 927,
    alt: 'A jagged ridge of dust spans the image with sharp peaks and gaps; a broad, star-filled cavity stretches above it.',
    caption:
      'Webb’s Near-Infrared Camera captured this edge of a cavity in Carina. This is the original portrait, where F470N is mapped to yellow, not the version that maps F470N to red to show jets.',
    credit: 'NASA, ESA, CSA, STScI, Webb ERO Production Team',
    source: 'https://www.astropix.org/image/stsci/2022-031a',
    reuse: 'https://www.stsci.edu/copyright',
    reuseLabel: 'STScI reuse terms',
  },
] as const;

function WebbIllustration({
  image,
}: {
  image: (typeof illustrations)[number];
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <details
      className="education-webb-illustration"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        setFailed(false);
      }}
    >
      <summary>Webb image: {image.title} (optional)</summary>
      {open && (
        <figure>
          {failed ? (
            <p role="status">
              Image unavailable. The lesson text has the full description.
            </p>
          ) : (
            // Use the exact local, credited preview rather than an image proxy.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.path}
              width={image.width}
              height={image.height}
              alt={image.alt}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
            />
          )}
          <figcaption>
            <p>{image.caption}</p>
            <details className="reading-photo-credits">
              <summary>Photo credits</summary>
              <p>Credit: {image.credit}.</p>
              <p>
                <a
                  href={image.source}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Original photo (new tab)
                </a>
                {' · '}
                <a href={image.reuse} target="_blank" rel="noopener noreferrer">
                  Photo license: {image.reuseLabel} (new tab)
                </a>
              </p>
            </details>
          </figcaption>
        </figure>
      )}
    </details>
  );
}

export function NebulaLessonIllustrations({
  lessonId,
  sectionId,
}: {
  lessonId: string;
  sectionId?: string;
}) {
  if (lessonId !== 'nebulae-hidden-stars') return null;
  return illustrations
    .filter((image) => !sectionId || image.sectionId === sectionId)
    .map((image) => <WebbIllustration key={image.sectionId} image={image} />);
}
