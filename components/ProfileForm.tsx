'use client';
import { useState } from 'react';
import { OFF_DAY_MAX, offDayHint, offDayOk, offDaySaveOk } from '@/lib/offDay';
import Link from 'next/link';
import { useReference } from './useReference';
import CityPicker from './CityPicker';
import { NO_BACKGROUND_CHECKS } from '@/lib/legal';
import { latestAdultBirthDate } from '@/lib/birthDate';
import { FIRST_NAME_HINT, FIRST_NAME_PROMPT, looksLikeSeveralNames } from '@/lib/firstName';

export type ProfileValues = {
  first_name: string; birth_date?: string; role_category_id: number | null; role_title: string;
  home_city_id: number | null; bio: string; mode: 'date' | 'crew' | 'both';
};

export default function ProfileForm({ initial, isNew, onSave, saving }: {
  initial: ProfileValues; isNew: boolean; saving: boolean; onSave: (v: ProfileValues) => void;
}) {
  const { roles } = useReference();
  const [v, setV] = useState<ProfileValues>(initial);
  const [adult, setAdult] = useState(!isNew);
  const [terms, setTerms] = useState(!isNew);
  const set = <K extends keyof ProfileValues>(k: K, val: ProfileValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const maxBirth = latestAdultBirthDate();
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <label className="field" htmlFor="fname"><span>First name</span>
        <input id="fname" required maxLength={40} autoComplete="given-name" aria-describedby="fname-hint" value={v.first_name} onChange={(e) => set('first_name', e.target.value)} />
        <small id="fname-hint">{FIRST_NAME_HINT}</small>
        {looksLikeSeveralNames(v.first_name) && <small className="field-nudge" role="status">{FIRST_NAME_PROMPT}</small>}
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
      <CityPicker label="Home base" value={v.home_city_id} onChange={(id) => set('home_city_id', id)} placeholder="Search any city" />
      <label className="field" htmlFor="bio"><span>My perfect off day</span>
        <textarea id="bio" maxLength={OFF_DAY_MAX} placeholder="Sleep past call time, find the best tacos in town…" value={v.bio} onChange={(e) => set('bio', e.target.value)} aria-describedby="bio-hint" />
        <small id="bio-hint" aria-live="polite" className={offDayOk(v.bio) ? 'ok' : undefined}>{offDayHint(v.bio)}</small>
      </label>
      {isNew && (
        <>
          <p className="disclosure">{NO_BACKGROUND_CHECKS}</p>
          <label className="toggle" htmlFor="terms"><div><b>I agree to the Terms and Privacy Policy</b>
            <small>I&apos;ve read the <Link href="/terms" target="_blank">Terms</Link>, <Link href="/privacy" target="_blank">Privacy Policy</Link> and <Link href="/safety" target="_blank">Safety tips</Link>.</small></div>
            <input id="terms" type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          </label>
        </>
      )}
      <button className="btn" disabled={saving || (isNew && (!adult || !terms)) || (!isNew && !offDaySaveOk(initial.bio, v.bio))}>{saving ? 'Saving…' : isNew ? 'Create my profile' : 'Save profile'}</button>
    </form>
  );
}
