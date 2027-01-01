'use client';
import { useState } from 'react';
import Link from 'next/link';
import MeSubHead from '@/components/MeSubHead';
import ProfileForm, { type ProfileValues } from '@/components/ProfileForm';
import PhotoManager from '@/components/PhotoManager';
import YesEditor from '@/components/YesEditor';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { profileEditPatch } from '@/lib/profileEdit';

export default function MeProfileClient({ uid, profile, verification, back = '/me' }: { uid: string; profile: ProfileValues; verification: string; back?: string }) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  async function save(v: ProfileValues) {
    setSaving(true);
    // Only the fields a member may change (birth date, status and verification never go out).
    const { error } = await createClient().from('profiles').update(profileEditPatch(v)).eq('id', uid);
    setSaving(false); setMsg(error ? (limitMessage(error) ?? 'Could not save.') : 'Profile saved.');
  }
  return (
    <>
      <MeSubHead title="Edit profile" back={back} backLabel={back === '/me' ? 'Back to Me' : 'Back'} />
      <nav className="ep-switch" aria-label="Edit or preview"><Link href="/me/profile" aria-current="page">Edit</Link><Link href="/me/preview">Preview</Link></nav>
      {verification === 'verified' ? <div className="note good">Work checked by the Off Day team</div>
        : <div className="note">Work not checked yet. The Off Day team checks work by hand; once it&apos;s confirmed, your profile shows &ldquo;Work checked&rdquo;.</div>}
      <h2>Photos</h2>
      <PhotoManager uid={uid} />
      <h2>Profile</h2>
      <ProfileForm isNew={false} saving={saving} onSave={save} initial={profile} />
      {/* Under the Save button, where the eye is when you tap it (same as the app). */}
      {msg && <div className="note good" role="status" style={{ marginTop: 12 }}>{msg}</div>}
      <YesEditor uid={uid} />
    </>
  );
}
