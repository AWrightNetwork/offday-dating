// Me → Edit profile: photos and the profile form, as on the web's Me page. Birth date can't change after sign-up.
import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import SubScreen, { sub } from '../../components/SubScreen';
import PhotoManager from '../../components/PhotoManager';
import YesEditor from '../../components/YesEditor';
import ProfileForm, { type ProfileValues } from '../../components/ProfileForm';
import Skeleton from '../../components/Skeleton';
import EditPreviewSwitch from '../../components/EditPreviewSwitch';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { limitMessage } from '../../../../lib/errors';
import { profileEditPatch } from '../../../../lib/profileEdit';

export default function EditProfile() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [p, setP] = useState<(ProfileValues & { verification: string }) | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = useCallback(() => {
    if (!uid) return;
    supabase.from('profiles').select('first_name, role_category_id, role_title, home_city_id, bio, mode, verification').eq('id', uid).single()
      .then(({ data }) => data && setP({ ...(data as ProfileValues & { verification: string }), role_title: data.role_title ?? '', bio: data.bio ?? '' }));
  }, [uid]);
  useEffect(() => { load(); }, [load]);
  async function save(v: ProfileValues) {
    // Only the fields a member may change. Sending the loaded `verification` back made every save fail.
    const { error } = await supabase.from('profiles').update(profileEditPatch(v)).eq('id', uid!);
    setMsg(error ? { ok: false, t: limitMessage(error) ?? 'Could not save.' } : { ok: true, t: 'Profile saved.' });
    return !error;
  }
  return (
    <SubScreen title="Edit profile">
      <EditPreviewSwitch on="edit" />
      {!p || !uid ? <Skeleton kind="rows" /> : <>
        <Text style={p.verification === 'verified' ? sub.good : sub.note}>{p.verification === 'verified' ? 'Work checked by the Off Day team' : 'Work not checked yet. The Off Day team checks work by hand; once it’s confirmed, your profile shows “Work checked”.'}</Text>
        <Text style={sub.h2}>Photos</Text>
        <PhotoManager uid={uid} />
        <Text style={sub.h2}>Profile</Text>
        <ProfileForm isNew={false} initial={p} onSave={save} />
        {/* Under the Save button, where the eye is when you tap it (it used to sit above the form, off-screen). */}
        {msg && <Text style={[msg.ok ? sub.good : sub.warn, { marginTop: 12 }]} accessibilityLiveRegion="polite">{msg.t}</Text>}
        <YesEditor uid={uid} />
      </>}
    </SubScreen>);
}
