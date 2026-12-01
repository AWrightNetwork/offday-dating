'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Reassurance on Crossroads and Discover. Never names the tour or company: just says the settings are on. */
export default function PrivacyLine() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      sb.from('profiles').select('hide_from_own_tour, hide_from_company, reveal_city_on_day').eq('id', data.user.id).maybeSingle()
        .then(({ data: p }) => setOn(!!p && (p.hide_from_own_tour || p.hide_from_company || p.reveal_city_on_day)));
    });
  }, []);
  if (!on) return null;
  return (
    <Link href="/me#privacy" className="privacy-line">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /></svg>
      Your privacy settings are active
    </Link>
  );
}
