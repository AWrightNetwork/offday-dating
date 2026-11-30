'use client';
import Link from 'next/link';
export default function MatchScreen({ name, city, matchId, onClose }: { name: string; city?: string; matchId: string; onClose: () => void }) {
  return (
    <div className="match" role="dialog" aria-modal="true" aria-label="New match">
      <div style={{ fontWeight: 700, letterSpacing: '.08em' }}>It&apos;s a match</div>
      <h2>Crossroads!</h2>
      <p style={{ fontSize: 17, maxWidth: 300, margin: 0 }}>{city ? `You and ${name} are both in ${city}.` : `You and ${name} liked each other.`}</p>
      <Link className="btn" href={`/matches/${matchId}`}>Plan the off day</Link>
      <button className="btn ghost" onClick={onClose}>Keep looking</button>
    </div>
  );
}
