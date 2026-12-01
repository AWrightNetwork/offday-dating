'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Brand from '@/components/Brand';
import CityPicker from '@/components/CityPicker';
import PhotoManager from '@/components/PhotoManager';
import RoutingEditor from '@/components/RoutingEditor';
import DiscretionForm, { type Discretion } from '@/components/DiscretionForm';
import { useReference } from '@/components/useReference';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { TERMS_VERSION, NO_BACKGROUND_CHECKS } from '@/lib/legal';

const STEPS = ['About you', 'Your work', 'Photos', 'Where you’ll be', 'Your off day', 'Privacy'] as const;
const KEY = 'od-onboarding-step';

export default function Onboarding() {
  const router = useRouter();
  const { roles } = useReference();
  const [uid, setUid] = useState<string | null>(null);
  const [step, setStepState] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // step 1
  const [first, setFirst] = useState(''); const [dob, setDob] = useState('');
  const [adult, setAdult] = useState(false); const [terms, setTerms] = useState(false);
  // step 2
  const [roleCat, setRoleCat] = useState<number | null>(null); const [roleTitle, setRoleTitle] = useState('');
  // step 3
  const [photoCount, setPhotoCount] = useState(0);
  // step 5
  const [home, setHome] = useState<number | null>(null); const [mode, setMode] = useState<'date' | 'crew' | 'both'>('both'); const [bio, setBio] = useState('');
  // step 6
  const [disc, setDisc] = useState<Discretion | null>(null);

  const setStep = useCallback((n: number) => { setStepState(n); setErr(''); try { localStorage.setItem(KEY, String(n)); } catch {} window.scrollTo(0, 0); }, []);

  // Resume where the member left off.
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.replace('/login');
      setUid(data.user.id);
      const { data: p, error } = await sb.from('profiles')
        .select('first_name, role_category_id, role_title, home_city_id, bio, mode, tour_name, company, hide_from_own_tour, hide_from_company, reveal_city_on_day, snoozed')
        .eq('id', data.user.id).maybeSingle();
      if (error) return setErr('Could not load your account. Reload to try again.');
      if (!p) return setStep(0);
      let saved = NaN; try { saved = Number(localStorage.getItem(KEY)); } catch {}
      if (!Number.isFinite(saved) || saved < 1) return router.replace('/crossroads'); // an existing member, not mid-setup
      setFirst(p.first_name); setRoleCat(p.role_category_id); setRoleTitle(p.role_title ?? ''); setHome(p.home_city_id);
      setBio(p.bio ?? ''); setMode(p.mode);
      setDisc({ tour_name: p.tour_name ?? '', company: p.company ?? '', hide_from_own_tour: p.hide_from_own_tour, hide_from_company: p.hide_from_company, reveal_city_on_day: p.reveal_city_on_day, snoozed: p.snoozed });
      setStep(Math.min(saved, STEPS.length - 1));
    });
  }, [router, setStep]);

  async function createProfile(e: React.FormEvent) {
    e.preventDefault(); if (!uid) return;
    setBusy(true); setErr('');
    const { error } = await createClient().from('profiles').insert({ id: uid, first_name: first.trim(), birth_date: dob, mode: 'both', terms_version: TERMS_VERSION });
    setBusy(false);
    if (error) return setErr(error.message.includes('adults_only') ? 'Off Day is for adults 18 and over.' : (limitMessage(error) ?? 'Could not save. Try again.'));
    setDisc({ tour_name: '', company: '', hide_from_own_tour: true, hide_from_company: false, reveal_city_on_day: false, snoozed: false });
    setStep(1);
  }
  async function update(patch: Record<string, unknown>, next: number) {
    if (!uid) return;
    setBusy(true); setErr('');
    const { error } = await createClient().from('profiles').update(patch).eq('id', uid);
    setBusy(false);
    if (error) return setErr(limitMessage(error) ?? 'Could not save. Try again.');
    setStep(next);
  }
  async function finish() {
    try { localStorage.removeItem(KEY); } catch {}
    const { data } = await createClient().from('profiles').select('status').eq('id', uid!).maybeSingle();
    router.replace(data?.status === 'approved' ? '/crossroads' : '/pending'); router.refresh();
  }

  const maxBirth = new Date(Date.now() - 18 * 365.25 * 864e5).toISOString().slice(0, 10);
  if (step === null) return <main className="shell"><Brand /><p className="meta">{err || 'Loading…'}</p></main>;
  return (
    <main className="shell onb">
      <Brand />
      <div className="steps" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'done' : i === step ? 'on' : ''} />)}
      </div>
      <div className="meta" style={{ fontWeight: 700 }}>Step {step + 1} of {STEPS.length}</div>
      {err && <div className="note warn" role="alert">{err}</div>}

      {step === 0 && (
        <form onSubmit={createProfile}>
          <h1>Welcome to Off Day</h1>
          <p className="sub">Dating and friends for people in entertainment who travel for work. Setup takes about 3 minutes.</p>
          <label className="field" htmlFor="fname"><span>First name</span>
            <input id="fname" required maxLength={40} autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
          <label className="field" htmlFor="dob"><span>Date of birth</span>
            <input id="dob" type="date" required max={maxBirth} value={dob} onChange={(e) => setDob(e.target.value)} />
            <small>Only your age is shown. You can&apos;t change this later.</small></label>
          <label className="toggle" htmlFor="adult"><div><b>I&apos;m 18 or older</b><small>Off Day is for adults only</small></div>
            <input id="adult" type="checkbox" required checked={adult} onChange={(e) => setAdult(e.target.checked)} /></label>
          <p className="disclosure">{NO_BACKGROUND_CHECKS}</p>
          <label className="toggle" htmlFor="terms"><div><b>I agree to the Terms and Privacy Policy</b>
            <small>I&apos;ve read the <Link href="/terms" target="_blank">Terms</Link>, <Link href="/privacy" target="_blank">Privacy Policy</Link> and <Link href="/safety" target="_blank">Safety tips</Link>.</small></div>
            <input id="terms" type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} /></label>
          <button className="btn" disabled={busy || !adult || !terms}>{busy ? 'Saving…' : 'Continue'}</button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={(e) => { e.preventDefault(); update({ role_category_id: roleCat, role_title: roleTitle.trim() || null }, 2); }}>
          <h1>Your work</h1>
          <p className="sub">Helps people know who they&apos;re meeting. Your company and tour stay private.</p>
          <label className="field" htmlFor="rcat"><span>Industry and department</span>
            <select id="rcat" required value={roleCat ?? ''} onChange={(e) => setRoleCat(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Choose</option>
              {[...new Set(roles.map((r) => r.industry))].map((ind) => (
                <optgroup key={ind} label={ind}>{roles.filter((r) => r.industry === ind).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
              ))}
            </select></label>
          <label className="field" htmlFor="rtitle"><span>Your role</span>
            <input id="rtitle" maxLength={60} placeholder="Monitor engineer, 1st AD, stage manager" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} /></label>
          <Nav back={() => setStep(0)} busy={busy} disabled={!roleCat} />
        </form>
      )}

      {step === 2 && uid && (
        <>
          <h1>Add your photos</h1>
          <p className="sub">Real, recent photos of you. Location data is removed before upload. Add at least one; three or more works best.</p>
          <PhotoManager uid={uid} onCount={setPhotoCount} />
          <Nav back={() => setStep(1)} next={() => setStep(3)} disabled={photoCount < 1} nextLabel={photoCount < 1 ? 'Add a photo to continue' : 'Continue'} />
        </>
      )}

      {step === 3 && uid && (
        <>
          <h1>Where you&apos;ll be</h1>
          <p className="sub">Off Day matches you with people in the same city on the same day, so it needs your upcoming dates. <b>Your schedule is never shown to anyone.</b> Others only see the days you share a city with them.</p>
          <RoutingEditor uid={uid} />
          <Nav back={() => setStep(2)} next={() => setStep(4)} nextLabel="Continue" />
          <p className="meta" style={{ textAlign: 'center' }}>No dates yet? You can add them later in My Off Day.</p>
        </>
      )}

      {step === 4 && (
        <form onSubmit={(e) => { e.preventDefault(); update({ home_city_id: home, mode, bio: bio.trim() || null }, 5); }}>
          <h1>Your off day</h1>
          <p className="sub">The part people read first.</p>
          <span className="field"><span>I&apos;m here for</span></span>
          <div className="seg" role="group" aria-label="I'm here for">
            {([['date', 'Dating'], ['crew', 'Industry friends'], ['both', 'Both']] as const).map(([k, t]) => (
              <button type="button" key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>
            ))}
          </div>
          <label className="field" htmlFor="bio"><span>My perfect off day</span>
            <textarea id="bio" maxLength={500} placeholder="Sleep in, find the best tacos in town, catch someone else's show…" value={bio} onChange={(e) => setBio(e.target.value)} /></label>
          <CityPicker label="Home base" value={home} onChange={setHome} placeholder="Search any city" />
          <Nav back={() => setStep(3)} busy={busy} />
        </form>
      )}

      {step === 5 && uid && disc && (
        <>
          <h1>Privacy and discretion</h1>
          <p className="sub">These change who can see you, not just how your profile looks. Your tour, production and company are never shown to anyone.</p>
          <DiscretionForm uid={uid} initial={disc} onSaved={finish} submitLabel="Finish setup" />
          <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => setStep(4)}>Back</button>
        </>
      )}
    </main>
  );
}

function Nav({ back, next, busy, disabled, nextLabel = 'Continue' }: { back: () => void; next?: () => void; busy?: boolean; disabled?: boolean; nextLabel?: string }) {
  return (
    <div className="onb-nav">
      <button type="button" className="btn ghost" onClick={back}>Back</button>
      {next ? <button type="button" className="btn" disabled={disabled} onClick={next}>{nextLabel}</button>
        : <button className="btn" disabled={busy || disabled}>{busy ? 'Saving…' : nextLabel}</button>}
    </div>
  );
}
