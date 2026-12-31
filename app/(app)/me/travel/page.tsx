import { requireMember } from '@/lib/session';
import MeSubHead from '@/components/MeSubHead';
import RoutingEditor from '@/components/RoutingEditor';

/** Me → My travel schedule (the app's /route). */
export default async function MeTravel() {
  const { user } = await requireMember();
  return (<><MeSubHead title="My travel schedule" /><RoutingEditor uid={user.id} /></>);
}
