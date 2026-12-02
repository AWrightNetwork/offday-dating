'use client';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion';
import { FLICK_SPEED } from '@/lib/swipe';

/** Bottom sheet: slides up, closes on backdrop tap, Escape, or dragging or flicking the handle down. */
export default function Sheet({ open, onClose, title, children, tall = false }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; tall?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; ly: number; lt: number; v: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    panel.current?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  if (!open) return null;
  // Slide away, then close. Instant under reduced motion.
  const dismiss = () => {
    const n = panel.current;
    if (!n || prefersReducedMotion()) { onClose(); return; }
    n.style.transition = 'transform .2s cubic-bezier(.3,0,.8,.15)';
    n.style.transform = `translateY(${n.offsetHeight + 40}px)`;
    setTimeout(onClose, 190);
  };
  const set = (dy: number, anim: boolean) => {
    if (!panel.current) return;
    panel.current.style.transition = anim ? 'transform .22s ease-out' : 'none';
    panel.current.style.transform = `translateY(${Math.max(0, dy)}px)`;
  };
  return (
    <div className="sheet-root">
      <button className="sheet-backdrop" aria-label="Close" onClick={dismiss} />
      <div ref={panel} className={tall ? 'sheet tall' : 'sheet'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="sheet-handle"
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { y: e.clientY, dy: 0, ly: e.clientY, lt: e.timeStamp, v: 0 }; }}
          onPointerMove={(e) => {
            const d = drag.current; if (!d) return;
            d.dy = e.clientY - d.y;
            const dt = e.timeStamp - d.lt; if (dt > 0) { d.v = 0.7 * ((e.clientY - d.ly) / dt) + 0.3 * d.v; d.ly = e.clientY; d.lt = e.timeStamp; }
            set(d.dy, false);
          }}
          onPointerUp={(e) => {
            const d = drag.current; drag.current = null; if (!d) return;
            const h = panel.current?.offsetHeight ?? 400;
            const flick = d.v > FLICK_SPEED && e.timeStamp - d.lt < 80 && d.dy > 16;
            if (d.dy > h * 0.3 || flick) dismiss(); else set(0, true);
          }}>
          <span />
        </div>
        {children}
      </div>
    </div>
  );
}
