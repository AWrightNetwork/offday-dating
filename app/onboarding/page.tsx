'use client';
// Fewer dates than this at the end of setup: invite the rest (31 Dec). Overlap grows with every date added.
const MORE_DATES_BELOW = 5;
import YesPicker from '@/components/YesPicker';
import ActionButton from '@/components/ActionButton';
import { offDayExamples, offDayHint, offDayOk } from '@/lib/offDay';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Brand from '@/components/Brand';
import CityPicker from '@/components/CityPicker';
import PhotoManager from '@/components/PhotoManager';
import RoutingEditor from '@/components/RoutingEditor';
import { useReference } from '@/components/useReference';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { localToday } from '@/lib/format';
import { TERMS_VERSION, NO_BACKGROUND_CHECKS } from '@/lib/legal';
import { latestAdultBirthDate } from '@/lib/birthDate';

const STEPS = ['You', 'Your work', 'Photos', 'Where you’ll be', 'Your off day'] as const;
const DONE = STEPS.length; // the payoff screen after the last step
import { ONBOARDING_STEP_KEY as KEY, savedStep, stepValue } from '@/lib/onboardingStep';
import { FIRST_NAME_HINT, FIRST_NAME_PROMPT, looksLikeSeveralNames } from '@/lib/firstName';

export default function Onboarding() {
  const router = useRouter();
  const { roles } = useReference();
  const [uid, setUid] = useState<string | null>(null);
  const uidRef = useRef<string | null>(null);   // the saved step names its member (shared browsers)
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
  const [industry, setIndustry] = useState('');
  const [tour, setTour] = useState(''); const [company, setCompany] = useState('');
  const [hideTour, setHideTour] = useState(true); const [hideCompany, setHideCompany] = useState(false);
  // step 1 (home base) and step 5
  const [home, setHome] = useState<number | null>(null); const [mode, setMode] = useState<'date' | 'crew' | 'both'>('date'); const [bio, setBio] = useState(''); const [askYes, setAskYes] = useState(false); const [yes, setYes] = useState<string[]>([]); const [ideas, setIdeas] = useState(0);
  // payoff
  const [payoff, setPayoff] = useState<{ dates: number; cities: number; people: number | null; approved: boolean } | null>(null);

  // Resuming: open the industry that holds the saved department
  useEffect(() => { if (roleCat && !industry) { const r = roles.find((x) => x.id === roleCat); if (r) setIndustry(r.industry); } }, [roles, roleCat, industry]);
  const setStep = useCallback((n: number) => { setStepState(n); setErr(''); try { if (n === DONE) localStorage.removeItem(KEY); else if (uidRef.current) localStorage.setItem(KEY, stepValue(uidRef.current, n)); } catch {} /* done at the summary: leaving from there never resumes setup */ window.scrollTo(0, 0); }, []);

  // Resume where the member left off.
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.replace('/login');
      uidRef.current = data.user.id; setUid(data.user.id);
      const { data: p, error } = await sb.from('profiles')
        .select('first_name, role_category_id, role_title, home_city_id, bio, mode, tour_name, company, hide_from_own_tour, hide_from_company')
        .eq('id', data.user.id).maybeSingle();
      if (error) return setErr('Could not load your account. Reload to try again.');
      if (!p) return setStep(0);
      let saved = NaN; try { saved = savedStep(localStorage.getItem(KEY), data.user.id); } catch {}
      if (!Number.isFinite(saved) || saved < 1) return router.replace('/crossroads'); // an existing member, not mid-setup
      setFirst(p.first_name); setRoleCat(p.role_category_id); setRoleTitle(p.role_title ?? ''); setHome(p.home_city_id);
      setBio(p.bio ?? ''); setMode(p.mode);
      setTour(p.tour_name ?? ''); setCompany(p.company ?? ''); setHideTour(p.hide_from_own_tour); setHideCompany(p.hide_from_company);
      setStep(Math.min(saved, STEPS.length - 1));
    });
  }, [router, setStep]);

  async function createProfile(e: React.FormEvent) {
    e.preventDefault(); if (!uid) return;
    setBusy(true); setErr('');
    const { error } = await createClient().from('profiles').insert({ id: uid, first_name: first.trim(), birth_date: dob, home_city_id: home, mode: 'date', terms_version: TERMS_VERSION });
    setBusy(false);
    if (error) return setErr(error.message.includes('adults_only') ? 'Off Day is for adults 18 and over.' : (limitMessage(error) ?? 'Could not save. Try again.'));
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
  // After the last step: show what their route already gives them, then send them on.
  async function toPayoff(e: React.FormEvent) {
    e.preventDefault(); if (!uid || !offDayOk(bio)) return;   // required (31 Dec)
    setBusy(true); setErr('');
    const sb = createClient();
    const { error } = await sb.from('profiles').update({ mode, bio: bio.trim() || null }).eq('id', uid);
    if (error) { setBusy(false); return setErr(limitMessage(error) ?? 'Could not save. Try again.'); }
    const today = localToday();
    const [{ data: stops }, { data: prof }] = await Promise.all([
      sb.from('stops').select('stop_date, city_id').gte('stop_date', today),
      sb.from('profiles').select('status').eq('id', uid).maybeSingle(),
    ]);
    // A number only, and null below 3 so it can't reveal one person's whereabouts.
    const { data: n } = await sb.rpc('my_route_count');
    const people = typeof n === 'number' ? n : null;
    const approved = prof?.status === 'approved';
    setPayoff({ dates: stops?.length ?? 0, cities: new Set((stops ?? []).map((s) => s.city_id)).size, people, approved });
    setBusy(false); setAskYes(true); setStep(DONE);
  }
  async function saveYes() {
    if (yes.length && uid) {
      const { error } = await createClient().from('profiles').update({ yes_to: yes }).eq('id', uid);
      if (error) { setErr(limitMessage(error) ?? 'Could not save. Try again.'); return; }
    }
    setErr(''); setAskYes(false);
  }
  async function finish() {
    try { localStorage.removeItem(KEY); } catch {}
    const sb = createClient();
    // Send the finished profile to the team. If something is missing, the waiting screen says what.
    await sb.rpc('submit_for_review');
    const { data } = await sb.from('profiles').select('status').eq('id', uid!).maybeSingle();
    router.replace(data?.status === 'approved' ? '/crossroads' : '/pending'); router.refresh();
  }

  const industries = [...new Set(roles.map((r) => r.industry))];
  const maxBirth = latestAdultBirthDate();
  if (step === null) return <main className="shell"><Brand /><p className="meta">{err || 'Loading…'}</p></main>;
  return (
    <main className="shell onb">
      <Brand />
      {step < DONE && <>
        <div className="steps" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((s, i) => <span key={s} className={i < step ? 'done' : i === step ? 'on' : ''} />)}
        </div>
        <div className="meta" style={{ fontWeight: 700 }}>Step {step + 1} of {STEPS.length}</div>
      </>}
      {err && <div className="note warn" role="alert">{err}</div>}

      {step === 0 && (
        <form onSubmit={createProfile}>
          <h1>Welcome to Off Day</h1>
          <p className="sub">Dating for people who travel for work. Setup takes about 3 minutes.</p>
          <label className="field" htmlFor="fname"><span>First name</span>
            <input id="fname" required maxLength={40} autoComplete="given-name" aria-describedby="fname-hint" value={first} onChange={(e) => setFirst(e.target.value)} />
            <small id="fname-hint">{FIRST_NAME_HINT}</small>
            {looksLikeSeveralNames(first) && <small className="field-nudge" role="status">{FIRST_NAME_PROMPT}</small>}</label>
          <label className="field" htmlFor="dob"><span>Date of birth</span>
            <input id="dob" type="date" required max={maxBirth} value={dob} onChange={(e) => setDob(e.target.value)} />
            <small>Only your age is shown. You can&apos;t change this later.</small></label>
          <CityPicker label="Home base" value={home} onChange={setHome} placeholder="Search any city" />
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
        <form onSubmit={(e) => { e.preventDefault(); update({
          role_category_id: roleCat, role_title: roleTitle.trim() || null,
          tour_name: tour.trim() || null, company: company.trim() || null,
          hide_from_own_tour: hideTour, hide_from_company: hideCompany,
        }, 2); }}>
          <h1>Your work</h1>
          <p className="sub">Helps people know who they&apos;re meeting.</p>
          <span className="field"><span>Industry</span></span>
          <div className="chips" role="group" aria-label="Industry">
            {industries.map((ind) => (
              <button type="button" key={ind} aria-pressed={industry === ind} onClick={() => { setIndustry(ind); if (roles.find((r) => r.id === roleCat)?.industry !== ind) setRoleCat(null); }}>{ind}</button>
            ))}
          </div>
          {industry && (
            <label className="field" htmlFor="rcat"><span>Department</span>
              <select id="rcat" required value={roleCat ?? ''} onChange={(e) => setRoleCat(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Choose</option>
                {roles.filter((r) => r.industry === industry).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select></label>
          )}
          <label className="field" htmlFor="rtitle"><span>Your role</span>
            <input id="rtitle" maxLength={60} placeholder="Monitor engineer, 1st AD, flight attendant" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} /></label>

          <div className="onb-private">
            <b>Who shouldn&apos;t see you?</b>
            <small>Never shown on your profile. We only use these to hide you from people you work with.</small>
            <label className="field" htmlFor="tour"><span>Tour, production or team</span>
              <input id="tour" maxLength={80} placeholder="Optional" value={tour} onChange={(e) => setTour(e.target.value)} /></label>
            <label className="toggle" htmlFor="hidetour"><div><b>Hide me from my own tour, production or team</b><small>On by default</small></div>
              <input id="hidetour" type="checkbox" checked={hideTour} onChange={(e) => setHideTour(e.target.checked)} /></label>
            <label className="field" htmlFor="company"><span>Company</span>
              <input id="company" maxLength={80} placeholder="Optional" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
            <label className="toggle" htmlFor="hidecompany"><div><b>Hide me from people at my company</b></div>
              <input id="hidecompany" type="checkbox" checked={hideCompany} onChange={(e) => setHideCompany(e.target.checked)} /></label>
            {((hideTour && !tour.trim()) || (hideCompany && !company.trim())) && (
              <small className="meta">Add the name above for this to work.</small>
            )}
          </div>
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
          <p className="meta" style={{ textAlign: 'center' }}>No dates yet? Skip this and add them later from Crossroads.</p>
        </>
      )}

      {step === 4 && (
        <form onSubmit={toPayoff}>
          <h1>Your perfect off day</h1>
          <p className="sub">Beyond your photos and your route: how you like to spend a free day. It’s what people read first, and the easiest thing to message you about.</p>
          <label className="field" htmlFor="bio"><span className="sr-only">My perfect off day</span>
            <textarea id="bio" maxLength={300} placeholder="Sleep in, find the best tacos in town, catch someone else's show…" value={bio} onChange={(e) => setBio(e.target.value)} aria-describedby="bio-hint" />
            <small id="bio-hint" aria-live="polite" className={offDayOk(bio) ? 'ok' : undefined}>{offDayHint(bio)}</small></label>
          <div className="offday-examples" aria-label="Examples"><span className="pv-k">FOR EXAMPLE</span>
            {offDayExamples(ideas).map((x) => <p key={x}>“{x}”</p>)}
            <button type="button" className="linkbtn" onClick={() => setIdeas((n) => n + 1)}>More ideas</button></div>
          <Nav back={() => setStep(3)} busy={busy} disabled={!offDayOk(bio)} nextLabel="Finish" />
        </form>
      )}

      {step === DONE && askYes && (
        <section className="onb-yes">
          <div className="meta" style={{ fontWeight: 700 }}>OPTIONAL</div>
          <h1>What would you say yes to on an off day?</h1>
          <p className="sub">Pick up to five. When someone you cross paths with picks the same, we’ll show you both. You can change these any time.</p>
          <button type="button" className="linkbtn" onClick={() => { setErr(''); setAskYes(false); }}>Skip for now</button>
          <YesPicker value={yes} onChange={setYes} />
          <ActionButton onAction={saveYes}>{yes.length ? 'Continue' : 'Skip for now'}</ActionButton>
        </section>
      )}
      {step === DONE && !askYes && payoff && (
        <section className="onb-payoff">
          <h1>You&apos;re all set, {first}</h1>
          {payoff.dates === 0 ? (
            <p className="sub">Add your upcoming dates and Off Day will show you who&apos;s in the same city on the same day.</p>
          ) : (
            <div className="payoff-card">
              <div className="payoff-n">{payoff.dates}</div>
              <div><b>{payoff.dates === 1 ? 'date' : 'dates'} in {payoff.cities} {payoff.cities === 1 ? 'city' : 'cities'}</b>
                <small>{payoff.people !== null
                  ? `${payoff.people} people cross your route already.${payoff.approved ? '' : ' You’ll see who once your profile is approved.'}`
                  : payoff.approved ? 'Crossroads fills in as more people add their schedules. We’ll tell you when someone lands on your route.'
                  : 'Once your profile is approved, Crossroads shows who’s there on the same days.'}</small></div>
            </div>
          )}
          {MORE_DATES_BELOW > payoff.dates && (
            <div className="note more-dates">
              <b>{payoff.dates === 0 ? 'Add your next few months' : 'Add the rest of your next few months'}</b>
              <span>Every date is another chance to cross paths. Paste a whole tour schedule or add them one by one.</span>
              <a className="btn ghost small" href="/me/travel">Add more dates</a>
            </div>
          )}
          <p className="meta">You can change who sees you, reveal your city only on the day, or take a break any time in Me → Privacy.</p>
          <button className="btn" onClick={finish}>{payoff.approved ? 'See your Crossroads' : 'Continue'}</button>
        </section>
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
