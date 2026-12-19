import { requireMember } from '@/lib/session';
import MeClient from './MeClient';
import MeHero from '@/components/MeHero';
import { localToday } from '@/lib/format';
import { OWN_SELECT, toOwnCard, type OwnRow } from '@/lib/ownCard';

export default async function Me() {
  const { supabase, user, profile: me } = await requireMember();
  const { data: p } = await supabase.from('profiles')
    .select('first_name, role_category_id, role_title, home_city_id, bio, mode, tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed, verification')
    .eq('id', user.id).single();
  if (!p) return null;
  const [{ data: own }, { data: ph }, { data: st }] = await Promise.all([
    supabase.from('profiles').select(OWN_SELECT).eq('id', user.id).single(),
    supabase.from('photos').select('storage_path').order('position').limit(1),
    supabase.from('stops').select('stop_date, day_type, city:cities(name)').gte('stop_date', localToday()).order('stop_date').limit(3),
  ]);
  const card = own ? toOwnCard(own as unknown as OwnRow, ((ph ?? []) as { storage_path: string }[]).map((x) => x.storage_path), localToday()) : null;
  const stops = ((st ?? []) as unknown as { stop_date: string; day_type: string; city: { name: string } | null }[]).map((x) => ({ stop_date: x.stop_date, day_type: x.day_type, city: x.city?.name ?? '' }));
  return (
    <MeClient hero={card ? <MeHero card={card} stops={stops} /> : null} uid={user.id} verification={p.verification} founding={me.is_founding_member}
      profile={{ first_name: p.first_name, role_category_id: p.role_category_id, role_title: p.role_title ?? '', home_city_id: p.home_city_id, bio: p.bio ?? '', mode: p.mode }}
      discretion={{ tour_name: p.tour_name ?? '', company: p.company ?? '', hide_from_own_tour: p.hide_from_own_tour, hide_from_company: p.hide_from_company, reveal_city_on_day: p.reveal_city_on_day, snoozed: p.snoozed }} />
  );
}
