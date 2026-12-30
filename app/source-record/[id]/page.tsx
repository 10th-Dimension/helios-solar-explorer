import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStellarObject, stellarObjects } from '../../stellar';
import { StellarSnapshot } from '../StellarSnapshot';

export function generateStaticParams() {
  return stellarObjects
    .filter((star) => star.astrometry)
    .map(({ id }) => ({ id }));
}

export default async function SourceRecord({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const star = getStellarObject(id);
  if (!star?.astrometry) notFound();

  return (
    <main className="helios-source-record">
      <Link href="/">Open Helios</Link>
      <StellarSnapshot star={star} />
    </main>
  );
}
