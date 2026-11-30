import Brand from '@/components/Brand';
import TabBar from '@/components/TabBar';
import Link from 'next/link';
import { requireMember } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, isAdmin } = await requireMember();
  return (
    <div className="app-main">
    <main className="shell">
      <Brand right={isAdmin ? <Link className="pill" href="/admin">Admin</Link> : profile.is_founding_member ? <span className="pill">Founding member</span> : null} />
      {children}
      <TabBar userId={user.id} />
    </main>
    </div>
  );
}
