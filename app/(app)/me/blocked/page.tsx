import { requireMember } from '@/lib/session';
import MeSubHead from '@/components/MeSubHead';
import BlockedList from '@/components/BlockedList';

/** Me → Blocked people (the app's /me/blocked). */
export default async function MeBlocked() {
  await requireMember();
  return (<><MeSubHead title="Blocked people" /><BlockedList /></>);
}
