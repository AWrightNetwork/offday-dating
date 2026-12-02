'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { play, buzz } from '@/lib/feedback';
import { next, isBusy, SLOW_AFTER_MS, DONE_FOR_MS, FAILED_FOR_MS, type Phase, type ActionEvent } from '@/lib/actionState';

/**
 * A button that runs a save. Answers the press instantly (the shared press style), shows a spinner inside
 * itself only if the save takes longer than 300 ms, shows a check when `done` is given, shakes on failure,
 * and ignores extra taps while saving so nothing is sent twice. `onAction` returns false (or throws) on failure.
 */
export default function ActionButton({ onAction, children, done, className = 'btn', disabled, label, type = 'button' }: {
  onAction: () => Promise<boolean | void>; children: ReactNode; done?: ReactNode; className?: string;
  disabled?: boolean; label?: string; type?: 'button' | 'submit';
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const ph = useRef<Phase>('idle');
  const btn = useRef<HTMLButtonElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []); // set on every mount: React may mount twice
  const go = (ev: ActionEvent) => { ph.current = next(ph.current, ev, done !== undefined); if (live.current) setPhase(ph.current); };

  async function press(e: React.MouseEvent) {
    if (isBusy(ph.current)) { e.preventDefault(); return; }        // double-tap guard
    if (btn.current) btn.current.style.minWidth = `${btn.current.offsetWidth}px`; // no jump when the spinner shows
    go('press');
    const slow = setTimeout(() => go('slow'), SLOW_AFTER_MS);
    let ok = true;
    try { ok = (await onAction()) !== false; } catch { ok = false; }
    clearTimeout(slow);
    go(ok ? 'ok' : 'fail');
    if (ok) play('ok'); else { play('err'); buzz('err'); }
    setTimeout(() => { go('reset'); if (btn.current) btn.current.style.minWidth = ''; }, ok ? DONE_FOR_MS : FAILED_FOR_MS);
  }

  const busy = isBusy(phase);
  return (
    <button ref={btn} type={type} className={`${className}${phase === 'failed' ? ' shake' : ''}`} disabled={disabled}
      aria-busy={busy} aria-disabled={busy || undefined} aria-label={label} onClick={press}>
      {phase === 'slow' ? <span className="btn-spin" role="status" aria-label="Saving" />
        : phase === 'done' && done !== undefined ? <span className="btn-done"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{done}</span>
        : children}
    </button>
  );
}
