'use client';
// "Say yes to" picker (development, 1 Jan 2027): grouped taps, up to five, no typing. Used in setup and the profile editor.
import { YES_MAX, YES_TO } from '@/lib/yesTo';

const GROUPS = [...new Set(YES_TO.map((x) => x.group))];
export default function YesPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const full = value.length >= YES_MAX;
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : full ? value : [...value, k]);
  return (
    <div className="yes-picker">
      <p className="yes-count" aria-live="polite">{value.length === 0 ? `Pick up to ${YES_MAX}` : `${value.length} of ${YES_MAX} picked`}</p>
      {GROUPS.map((g) => (
        <fieldset key={g}><legend className="pv-k">{g.toUpperCase()}</legend>
          <div className="yes-wrap">
            {YES_TO.filter((x) => x.group === g).map((x) => {
              const on = value.includes(x.key);
              return <button key={x.key} type="button" role="checkbox" aria-checked={on} disabled={!on && full}
                className={on ? 'yes-chip on' : 'yes-chip'} onClick={() => toggle(x.key)}>{x.label}</button>;
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
