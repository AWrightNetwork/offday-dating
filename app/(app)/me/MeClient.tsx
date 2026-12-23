'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CONTACT_EMAIL } from '@/lib/legal';
import ProfileForm, { type ProfileValues } from '@/components/ProfileForm';
import PhotoManager from '@/components/PhotoManager';
import RoutingEditor from '@/components/RoutingEditor';
import DiscretionForm, { type Discretion } from '@/components/DiscretionForm';
import AccountActions from '@/components/AccountActions';
import BlockedList from '@/components/BlockedList';
import PushToggle from '@/components/PushToggle';
import MotionToggle from '@/components/MotionToggle';
import FeedbackSettings from '@/components/FeedbackSettings';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { profileEditPatch } from '@/lib/profileEdit';

export default function MeClient({ uid, profile, discretion, verification, founding = false, hero = null }: { uid: string; profile: ProfileValues; discretion: Discretion; verification: string; founding?: boolean; hero?: React.ReactNode }) {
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
      <h1 className="me-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>Me{founding && <span className="pill" style={{ fontSize: 13 }}>Founding member</span>}</h1>
      {hero}
      {verification === 'verified' ? <div className="note good">Work checked by the Off Day team</div>
        : <div className="note">Work not checked yet. The Off Day team checks work by hand; once it&apos;s confirmed, your profile shows &ldquo;Work checked&rdquo;.</div>}
      <h2>Photos</h2>
      <PhotoManager uid={uid} />
      <h2 id="profile">Profile</h2>
      <nav className="ep-switch" aria-label="Edit or preview"><a href="#profile" aria-current="page">Edit</a><a href="/me/preview">Preview</a></nav>
      <ProfileForm isNew={false} saving={saving} onSave={save} initial={profile} />
      {/* Under the Save button, where the eye is when you tap it (same as the app). */}
      {msg && <div className="note good" role="status" style={{ marginTop: 12 }}>{msg}</div>}
      <h2 id="schedule">My travel schedule</h2>
      <RoutingEditor uid={uid} />
      <h2 id="privacy">Privacy</h2>
      <DiscretionForm uid={uid} initial={discretion} />
      <h2>Blocked people</h2>
      <BlockedList />
      <h2>Notifications</h2>
      <PushToggle />
      <FeedbackSettings />
      <MotionToggle />
      <h2>Help and safety</h2>
      <p className="meta"><Link href="/safety">Safety tips and policy</Link> · <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link> · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      <h2>Account</h2>
      <AccountActions />
    </>
  );
}
