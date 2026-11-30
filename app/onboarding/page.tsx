'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Brand from '@/components/Brand';
import ProfileForm, { type ProfileValues } from '@/components/ProfileForm';
import { createClient } from '@/lib/supabase/client';
import { TERMS_VERSION } from '@/lib/legal';

export default function Onboarding() {
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.replace('/login');
      // Never show the new-profile form to someone who already has a profile (audit D1).
      const { data: existing, error: e } = await sb.from('profiles').select('id').eq('id', data.user.id).maybeSingle();
      if (e) return setError('Could not check your account. Reload to try again.');
      if (existing) return router.replace('/discover');
      setUid(data.user.id);
    });
  }, [router]);
  async function save(v: ProfileValues) {
    if (!uid) return;
    setSaving(true); setError('');
    // insert, never upsert: an existing profile can't be overwritten from here
    const { error: e } = await createClient().from('profiles').insert({ id: uid, ...v, first_name: v.first_name.trim(), terms_version: TERMS_VERSION });
    setSaving(false);
    if (e) return setError(e.message.includes('adults_only') ? 'Off Day is for adults 18 and over.' : 'Could not save your profile. Try again.');
    router.replace('/pending');
  }
  return (
    <main className="shell">
      <Brand />
      <h1>Welcome to Off Day</h1>
      <p className="sub">Set up your profile. You&apos;ll add your travel dates and photos next.</p>
      {error && <div className="note warn" role="alert">{error}</div>}
      {uid ? <ProfileForm isNew saving={saving} onSave={save}
        initial={{ first_name: '', birth_date: '', role_category_id: null, role_title: '', home_city_id: null, bio: '', mode: 'both' }} />
        : !error && <p className="meta">Loading…</p>}
    </main>
  );
}
