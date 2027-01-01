import { requireMember } from '@/lib/session';
import MeSubHead from '@/components/MeSubHead';
import RoutingEditor from '@/components/RoutingEditor';

/** Me → My travel schedule (the app's /route). */
export default async function MeTravel() {
  const { user, profile } = await requireMember({ allowPending: true });
  const back = profile.status === 'approved' ? '/me' : '/pending';
  return (<><MeSubHead title="My travel schedule" back={back} backLabel={back === '/me' ? 'Back to Me' : 'Back'} /><RoutingEditor uid={user.id} member={profile.status === 'approved'} /></>);
}
