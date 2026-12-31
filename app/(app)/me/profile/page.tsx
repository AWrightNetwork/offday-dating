import { requireMember } from '@/lib/session';
import MeProfileClient from './MeProfileClient';

/** Me → Edit profile: photos and profile, with Preview beside it (the app's /me/profile). */
export default async function MeProfile() {
  const { supabase, user } = await requireMember();
  const { data: p } = await supabase.from('profiles')
    .select('first_name, role_category_id, role_title, home_city_id, bio, mode, verification').eq('id', user.id).single();
  if (!p) return null;
  return <MeProfileClient uid={user.id} verification={p.verification}
    profile={{ first_name: p.first_name, role_category_id: p.role_category_id, role_title: p.role_title ?? '', home_city_id: p.home_city_id, bio: p.bio ?? '', mode: p.mode }} />;
}
