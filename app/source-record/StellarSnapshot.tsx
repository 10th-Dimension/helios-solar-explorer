import type { StellarObjectRecord } from '../stellar';
import './[id]/source-record.css';

/** Shared by the in-place reference and its standalone, shareable page. */
export function StellarSnapshot({ star }: { star: StellarObjectRecord }) {
  const record = star.astrometry;
  if (!record) return null;
  const field = (value?: number | null, unit = '') =>
    value == null ? 'Not supplied in the snapshot' : `${value}${unit ? ' ' + unit : ''}`;

  return (
    <>
      <p className="helios-source-record-kicker">Helios catalog · source snapshot</p>
      <h1>{star.name}</h1>
      <p>{star.designation} · {star.stellarType}</p>
      <p>These are the historical source values used by Helios, not a live database response.</p>
      <dl>
        <dt>Source</dt><dd>{record.sourceLabel}</dd>
        <dt>Retrieved</dt><dd>{record.queriedOn}</dd>
        <dt>Reference frame and epoch</dt><dd>{record.frame} · {record.coordinateEpoch}</dd>
        <dt>Right ascension</dt><dd>{field(record.rightAscensionDeg, '°')}</dd>
        <dt>Declination</dt><dd>{field(record.declinationDeg, '°')}</dd>
        <dt>Parallax</dt><dd>{field(record.parallaxMas, 'mas')}</dd>
        <dt>Proper motion, RA × cos(Dec)</dt><dd>{field(record.properMotionRaCosDecMasYr, 'mas/year')}</dd>
        <dt>Proper motion, declination</dt><dd>{field(record.properMotionDecMasYr, 'mas/year')}</dd>
        <dt>Radial velocity</dt><dd>{field(record.radialVelocityKmS, 'km/s')}</dd>
      </dl>
    </>
  );
}
