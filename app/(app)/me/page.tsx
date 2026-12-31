import Link from 'next/link';
import { requireMember } from '@/lib/session';
import MeHero from '@/components/MeHero';
import { MeNavGroup, MeNavRow } from '@/components/MeNav';
import PushToggle from '@/components/PushToggle';
import MotionToggle from '@/components/MotionToggle';
import FeedbackSettings from '@/components/FeedbackSettings';
import { CONTACT_EMAIL } from '@/lib/legal';
import { localToday } from '@/lib/format';
import { OWN_SELECT, toOwnCard, type OwnRow } from '@/lib/ownCard';

/** Me (31 Dec): the same hub as the app's Me tab. You at the top, then one row per screen, notifications and feel in
 *  place, help, and Account last. Each screen has its own page, so the hub stays one phone screen long instead of
 *  ~4,900px holding every form. */
export default async function Me() {
  const { supabase, user, profile: me } = await requireMember();
  const [{ data: own }, { data: ph }, { data: st }] = await Promise.all([
    supabase.from('profiles').select(OWN_SELECT).eq('id', user.id).single(),
    supabase.from('photos').select('storage_path').order('position').limit(1),
    supabase.from('stops').select('stop_date, day_type, city:cities(name)').gte('stop_date', localToday()).order('stop_date').limit(3),
  ]);
  const card = own ? toOwnCard(own as unknown as OwnRow, ((ph ?? []) as { storage_path: string }[]).map((x) => x.storage_path), localToday()) : null;
  const stops = ((st ?? []) as unknown as { stop_date: string; day_type: string; city: { name: string } | null }[]).map((x) => ({ stop_date: x.stop_date, day_type: x.day_type, city: x.city?.name ?? '' }));
  return (
    <>
      <h1 className="me-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>Me{me.is_founding_member && <span className="pill" style={{ fontSize: 13 }}>Founding member</span>}</h1>
      {card ? <MeHero card={card} stops={stops} /> : null}
      <MeNavGroup>
        <MeNavRow href="/me/privacy" title="Privacy" note="Hide from your tour or company, reveal your city on the day, snooze." />
        <MeNavRow href="/me/blocked" title="Blocked people" note="See who you blocked and unblock them." />
      </MeNavGroup>
      <h2 className="me-h">Notifications and feel</h2>
      <div className="me-group">
        <PushToggle />
        <FeedbackSettings />
        <MotionToggle />
      </div>
      <h2 className="me-h">Help and safety</h2>
      <p className="meta"><Link href="/safety">Safety tips and policy</Link> · <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link> · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      <h2 className="me-h">Account</h2>
      <MeNavGroup>
        <MeNavRow href="/me/account" title="Account" note="Sign out, or delete your account." />
      </MeNavGroup>
    </>
  );
}
