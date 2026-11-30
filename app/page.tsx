import Link from 'next/link';
import Brand from '@/components/Brand';

export default function Home() {
  return (
    <main className="shell" style={{ paddingBottom: 40 }}>
      <Brand right={<span className="pill">Founding beta</span>} />
      <h1 style={{ fontSize: 40, marginTop: 40 }}>Off days are better together.</h1>
      <p className="sub" style={{ fontSize: 18 }}>The dating app for people who live on the road. Match by routing, not location: see who will be in the same city on the same day.</p>
      <div className="stack" style={{ margin: '28px 0' }}>
        <Link className="btn" href="/login">Join with your invite</Link>
        <Link className="btn ghost" href="/login">Sign in</Link>
      </div>
      <ol className="list" style={{ paddingLeft: 18 }}>
        <li><b>Add your routing.</b> Your tour dates and cities, kept private.</li>
        <li><b>See who&apos;s in your city.</b> Only people who share a date and city with you.</li>
        <li><b>Make the most of your off day.</b> Match, chat and plan.</li>
      </ol>
      <p className="meta" style={{ marginTop: 32 }}>Founding members join by invitation. <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></p>
    </main>
  );
}
