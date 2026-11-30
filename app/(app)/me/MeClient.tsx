'use client';
import { useState } from 'react';
import ProfileForm, { type ProfileValues } from '@/components/ProfileForm';
import PhotoManager from '@/components/PhotoManager';
import RoutingEditor from '@/components/RoutingEditor';
import DiscretionForm, { type Discretion } from '@/components/DiscretionForm';
import AccountActions from '@/components/AccountActions';
import { createClient } from '@/lib/supabase/client';

export default function MeClient({ uid, profile, discretion, verification }: { uid: string; profile: ProfileValues; discretion: Discretion; verification: string }) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  async function save(v: ProfileValues) {
    setSaving(true);
    const { birth_date: _ignored, ...rest } = v;
    const { error } = await createClient().from('profiles').update({ ...rest, first_name: rest.first_name.trim() }).eq('id', uid);
    setSaving(false); setMsg(error ? 'Could not save.' : 'Profile saved.');
  }
  return (
    <>
      <h1>Me</h1>
      {verification === 'verified' ? <div className="note good">Verified touring crew</div>
        : <div className="note">Not yet verified. The Off Day team verifies crew by hand; you&apos;ll get a badge once confirmed.</div>}
      <h2>Photos</h2>
      <PhotoManager uid={uid} />
      <h2>Profile</h2>
      {msg && <div className="note good" role="status">{msg}</div>}
      <ProfileForm isNew={false} saving={saving} onSave={save} initial={profile} />
      <h2 id="routing">My routing</h2>
      <RoutingEditor uid={uid} />
      <h2>Discretion</h2>
      <DiscretionForm uid={uid} initial={discretion} />
      <h2>Account</h2>
      <AccountActions />
    </>
  );
}
