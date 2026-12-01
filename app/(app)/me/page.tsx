import { requireMember } from '@/lib/session';
import MeClient from './MeClient';

export default async function Me() {
  const { supabase, user, profile: me } = await requireMember();
  const { data: p } = await supabase.from('profiles')
    .select('first_name, role_category_id, role_title, home_city_id, bio, mode, tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed, verification')
    .eq('id', user.id).single();
  if (!p) return null;
  return (
    <MeClient uid={user.id} verification={p.verification} founding={me.is_founding_member}
      profile={{ first_name: p.first_name, role_category_id: p.role_category_id, role_title: p.role_title ?? '', home_city_id: p.home_city_id, bio: p.bio ?? '', mode: p.mode }}
      discretion={{ tour_name: p.tour_name ?? '', company: p.company ?? '', hide_from_own_tour: p.hide_from_own_tour, hide_from_company: p.hide_from_company, reveal_city_on_day: p.reveal_city_on_day, snoozed: p.snoozed }} />
  );
}
