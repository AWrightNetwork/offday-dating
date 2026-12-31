import { requireMember } from '@/lib/session';
import MeSubHead from '@/components/MeSubHead';
import DiscretionForm from '@/components/DiscretionForm';

/** Me → Privacy (the app's /me/privacy). */
export default async function MePrivacy() {
  const { supabase, user } = await requireMember();
  const { data: p } = await supabase.from('profiles')
    .select('tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed').eq('id', user.id).single();
  if (!p) return null;
  return (
    <>
      <MeSubHead title="Privacy" />
      <DiscretionForm uid={user.id} initial={{ tour_name: p.tour_name ?? '', company: p.company ?? '', hide_from_own_tour: p.hide_from_own_tour,
        hide_from_company: p.hide_from_company, reveal_city_on_day: p.reveal_city_on_day, snoozed: p.snoozed }} />
    </>
  );
}
