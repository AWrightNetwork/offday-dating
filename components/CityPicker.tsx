'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { makeCityLookup, type CityRow } from '@/lib/cityLookup';
import { cityLabel } from './useReference';

type Hit = { id: number; name: string; region: string | null; country: string; metro_name: string | null };

/** Type-ahead city search over the world city list. Calls onChange with the chosen city id. */
// One request for all the city fields on a page, kept for the session (lib/cityLookup).
const cityById = makeCityLookup(async (ids) => ((await createClient().from('cities').select('id, name, region, country').in('id', ids)).data ?? []) as CityRow[]);

export default function CityPicker({ value, onChange, label, placeholder = 'Search any city', required = false, compact = false }: {
  value: number | null; onChange: (id: number | null) => void; label: string; placeholder?: string; required?: boolean; compact?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState(false);   // a search finished for what's typed now
  const typed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const list = useRef<HTMLUListElement>(null);
  const shown = open && hits.length > 0;
  // Keep the suggestions in view when they open (on a phone they could open under the keyboard). Same as the app.
  useEffect(() => {
    if (shown) list.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [shown]);

  // Show the current city's name.
  useEffect(() => {
    if (!value) { if (!typed.current) setText(''); typed.current = false; return; }   // keep what they're typing
    cityById(value).then((c) => { if (c) setText(cityLabel(c)); });
  }, [value]);

  function search(q: string) {
    setText(q); setOpen(true); setActive(0); setSearched(false);
    if (value) { typed.current = true; onChange(null); }   // typed text is not a city until a suggestion is picked (it used to keep the old one)
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setHits([]); return; }
    timer.current = setTimeout(async () => {
      const { data } = await createClient().rpc('search_cities', { q: q.trim(), max_results: 8 });
      setHits((data ?? []) as Hit[]); setSearched(true);
    }, 160);
  }
  function choose(h: Hit) { onChange(h.id); setText(cityLabel(h)); setOpen(false); setHits([]); }

  return (
    <div className={compact ? 'citypick compact' : 'citypick field'}>
      {!compact && <label htmlFor={id}><span>{label}</span></label>}
      <input id={id} type="text" role="combobox" aria-expanded={open && hits.length > 0} aria-controls={`${id}-list`}
        aria-autocomplete="list" aria-label={compact ? label : undefined} autoComplete="off" required={required && !value}
        placeholder={placeholder} value={text}
        onChange={(e) => search(e.target.value)} onFocus={(e) => e.target.select()}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !hits.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); choose(hits[active]); }
          if (e.key === 'Escape') setOpen(false);
        }} />
      {open && hits.length > 0 && (
        <ul ref={list} id={`${id}-list`} role="listbox" className="citylist">
          {hits.map((h, i) => (
            <li key={h.id} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); choose(h); }}>
              <b>{h.name}</b> <span>{cityLabel(h).slice(h.name.length + 2)}</span>
              {h.metro_name && <small>Counts as {h.metro_name}</small>}
            </li>
          ))}
        </ul>
      )}
      {!value && searched && hits.length === 0 && text.trim().length >= 2 && <small className="meta">No match. Try the nearest big city.</small>}
      {!value && text.trim().length >= 2 && hits.length > 0 && !open && <small className="meta">Pick your city from the list.</small>}
    </div>
  );
}
