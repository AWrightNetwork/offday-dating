import { requireMember } from '@/lib/session';
import MeSubHead from '@/components/MeSubHead';
import AccountActions from '@/components/AccountActions';

/** Me → Account: sign out, or delete the account (the app's /me/account). */
export default async function MeAccount() {
  await requireMember();
  return (<><MeSubHead title="Account" /><AccountActions /></>);
}
