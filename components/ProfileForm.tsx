'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useReference, cityLabel } from './useReference';
import { NO_BACKGROUND_CHECKS } from '@/lib/legal';

export type ProfileValues = {
  first_name: string; birth_date?: string; role_category_id: number | null; role_title: string;
  home_city_id: number | null; bio: string; mode: 'date' | 'crew' | 'both';
};

export default function ProfileForm({ initial, isNew, onSave, saving }: {
  initial: ProfileValues; isNew: boolean; saving: boolean; onSave: (v: ProfileValues) => void;
}) {
  const { cities, roles } = useReference();
  const [v, setV] = useState<ProfileValues>(initial);
  const [adult, setAdult] = useState(!isNew);
  const [terms, setTerms] = useState(!isNew);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const maxBirth = new Date(Date.now() - 18 * 365.25 * 864e5).toISOString().slice(0, 10);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <label className="field" htmlFor="fname"><span>First name</span>
        <input id="fname" required maxLength={40} value={v.first_name} onChange={(e) => set('first_name', e.target.value)} />
      </label>
      {isNew && (
        <>
          <label className="field" htmlFor="dob"><span>Date of birth</span>
            <input id="dob" type="date" required max={maxBirth} value={v.birth_date ?? ''} onChange={(e) => set('birth_date', e.target.value)} />
            <small>Only your age is shown. You can&apos;t change this later.</small>
          </label>
          <label className="toggle" htmlFor="adult"><div><b>I&apos;m 18 or older</b><small>Off Day is for adults only</small></div>
            <input id="adult" type="checkbox" required checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          </label>
        </>
      )}
      <div className="row">
        <label className="field" htmlFor="rcat"><span>Industry and department</span>
          <select id="rcat" value={v.role_category_id ?? ''} onChange={(e) => set('role_category_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">Choose</option>
            {[...new Set(roles.map((r) => r.industry))].map((ind) => (
              <optgroup key={ind} label={ind}>
                {roles.filter((r) => r.industry === ind).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field" htmlFor="rtitle"><span>Your role</span>
          <input id="rtitle" maxLength={60} placeholder="Monitor engineer, 1st AD, stage manager" value={v.role_title} onChange={(e) => set('role_title', e.target.value)} />
        </label>
      </div>
      <label className="field" htmlFor="home"><span>Home base</span>
        <select id="home" value={v.home_city_id ?? ''} onChange={(e) => set('home_city_id', e.target.value ? Number(e.target.value) : null)}>
          <option value="">Choose a city</option>
          {cities.map((c) => <option key={c.id} value={c.id}>{cityLabel(c)}</option>)}
        </select>
      </label>
      <label className="field" htmlFor="bio"><span>My perfect off day</span>
        <textarea id="bio" maxLength={500} placeholder="Sleep past call time, find the best tacos in town…" value={v.bio} onChange={(e) => set('bio', e.target.value)} />
      </label>
      <span className="field"><span>I&apos;m here for</span></span>
      <div className="seg" role="group" aria-label="I'm here for">
        {([['date', 'Dating'], ['crew', 'Industry friends'], ['both', 'Both']] as const).map(([k, t]) => (
          <button type="button" key={k} aria-pressed={v.mode === k} onClick={() => set('mode', k)}>{t}</button>
        ))}
      </div>
      {isNew && (
        <>
          <p className="disclosure">{NO_BACKGROUND_CHECKS}</p>
          <label className="toggle" htmlFor="terms"><div><b>I agree to the Terms and Privacy Policy</b>
            <small>I&apos;ve read the <Link href="/terms" target="_blank">Terms</Link>, <Link href="/privacy" target="_blank">Privacy Policy</Link> and <Link href="/safety" target="_blank">Safety tips</Link>.</small></div>
            <input id="terms" type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          </label>
        </>
      )}
      <button className="btn" disabled={saving || (isNew && (!adult || !terms))}>{saving ? 'Saving…' : isNew ? 'Create my profile' : 'Save profile'}</button>
    </form>
  );
}
