'use client';
import { useEffect, useRef } from 'react';

/** Bottom sheet: slides up, closes on backdrop tap, Escape, or dragging the handle down. */
export default function Sheet({ open, onClose, title, children, tall = false }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; tall?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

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
  const set = (dy: number, anim: boolean) => {
    if (!panel.current) return;
    panel.current.style.transition = anim ? 'transform .22s ease-out' : 'none';
    panel.current.style.transform = `translateY(${Math.max(0, dy)}px)`;
  };
  return (
    <div className="sheet-root">
      <button className="sheet-backdrop" aria-label="Close" onClick={onClose} />
      <div ref={panel} className={tall ? 'sheet tall' : 'sheet'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="sheet-handle"
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { y: e.clientY, dy: 0 }; }}
          onPointerMove={(e) => { if (drag.current) { drag.current.dy = e.clientY - drag.current.y; set(drag.current.dy, false); } }}
          onPointerUp={() => { const d = drag.current; drag.current = null; if (d && d.dy > 90) onClose(); else set(0, true); }}>
          <span />
        </div>
        {children}
      </div>
    </div>
  );
}
