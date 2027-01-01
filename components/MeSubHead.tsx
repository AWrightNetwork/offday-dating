import Link from 'next/link';

/** The header on every Me screen below the hub: back to Me, and the screen's name (same as the app's SubScreen). */
export default function MeSubHead({ title, back = '/me', backLabel = 'Back to Me' }: { title: string; back?: string; backLabel?: string }) {
  return (
    <div className="me-preview-head">
      <Link href={back} className="back" aria-label={backLabel}>←</Link>
      <h1>{title}</h1>
      <span style={{ width: 44 }} aria-hidden />
    </div>
  );
}
