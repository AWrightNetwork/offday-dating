import Brand from '@/components/Brand';
import SignOutButton from '@/components/SignOutButton';

// Shown to anyone signed in who is not on the internal access list. The database refuses
// them everything regardless; this page only explains it.
export const metadata = { title: 'You’re on the waitlist · Off Day Dating' };

export default function Waitlist() {
  return (
    <main className="shell">
      <Brand />
      <h1>You&apos;re on the waitlist</h1>
      <p className="sub">Off Day is in private testing right now. We&apos;ll email you when we open the doors. There&apos;s nothing else you need to do.</p>
      <p className="meta">Questions? <a href="mailto:hello@offdaydating.com">hello@offdaydating.com</a></p>
      <div style={{ marginTop: 20 }}><SignOutButton /></div>
    </main>
  );
}
