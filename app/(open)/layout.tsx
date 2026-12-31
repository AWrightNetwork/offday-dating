import Brand from '@/components/Brand';
import TabBar from '@/components/TabBar';
import PageFade from '@/components/PageFade';
import Link from 'next/link';
import { requireMember } from '@/lib/session';

/** Pages an applicant can use while their profile is being set up or reviewed (Edit profile, My travel schedule),
 *  as well as members. The waiting page links here; under the (app) layout these redirected straight back to it, so
 *  applicants could neither edit their profile nor add dates on the website (31 Dec). Members get the tabs as usual. */
export default async function OpenLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, profile } = await requireMember({ allowPending: true });
  const member = profile.status === 'approved';
  return (
    <div className="app-main">
    <main className="shell">
      <Brand right={isAdmin ? <Link className="pill" href="/admin">Admin</Link> : member ? null : <span className="pill">Founding beta</span>} />
      <PageFade>{children}</PageFade>
      {member && <TabBar userId={user.id} />}
    </main>
    </div>
  );
}
