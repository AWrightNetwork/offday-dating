import Brand from '@/components/Brand';
import TabBar from '@/components/TabBar';
import PageFade from '@/components/PageFade';
import Link from 'next/link';
import { requireMember } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = await requireMember();
  return (
    <div className="app-main">
    <main className="shell">
      <Brand right={isAdmin ? <Link className="pill" href="/admin">Admin</Link> : null} />
      <PageFade>{children}</PageFade>
      <TabBar userId={user.id} />
    </main>
    </div>
  );
}
