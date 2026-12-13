import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStellarObject, stellarObjects } from '../../stellar';
import './source-record.css';

export function generateStaticParams() {
  return stellarObjects.filter((star) => star.astrometry).map(({ id }) => ({ id }));
}

export default async function SourceRecord({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const star = getStellarObject(id);
  if (!star?.astrometry) notFound();
  const record = star.astrometry;
  const field = (value?: number | null, unit = '') =>
    value == null ? 'Not supplied in the snapshot' : `${value}${unit ? ' ' + unit : ''}`;

  return (
    <main className="helios-source-record">
      <Link href="/">Back to Helios</Link>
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
    </main>
  );
}
