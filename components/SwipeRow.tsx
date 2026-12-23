'use client';
import { useRef } from 'react';
import { useRouter } from 'next/navigation';

const OPEN = -192;   // three 64px actions (narrower since 23 Dec so the photo and name stay readable on a 375-point iPhone)
const READ = 96;

/** Swiping left slides the actions in over the row, so the photo and name stay visible (iPhone QA, 23 Dec);
 *  swiping right moves the row to show Mark read. Same as the app. */
function paint(item: HTMLElement | null, x: number, anim: boolean) {
  if (!item) return;
  const acts = item.parentElement?.querySelector<HTMLElement>('.srow-actions');
  const t = anim ? 'transform .22s ease-out' : 'none';
  item.style.transition = t; item.style.transform = `translateX(${Math.max(0, x)}px)`;
  if (acts) { acts.style.transition = t; acts.style.transform = `translateX(${Math.max(-30, -OPEN + Math.min(0, x))}px)`; }
}

/** A conversation row: swipe left for actions, swipe right to mark read, tap to open, long-press for the menu. */
export default function SwipeRow({ href, children, onMute, onUnmatch, onReport, onRead, onMenu, muted }: {
  href: string; children: React.ReactNode; muted: boolean;
  onMute: () => void; onUnmatch: () => void; onReport: () => void; onRead: () => void; onMenu: () => void;
}) {
  const router = useRouter();
  const el = useRef<HTMLDivElement>(null);
  const st = useRef({ x: 0, y: 0, base: 0, dx: 0, moved: false, id: -1, timer: 0 as unknown as ReturnType<typeof setTimeout>, long: false });

  const set = (x: number, anim: boolean) => {
    const n = el.current; if (!n) return;
    paint(n, x, anim);
    st.current.base = x;
    // The actions stay visible until they have slid away (the row itself doesn't move when they close, so no transitionend).
    if (x !== 0) n.parentElement?.classList.add('moving');
    else setTimeout(() => { if (st.current.base === 0) n.parentElement?.classList.remove('moving'); }, anim ? 240 : 0);
  };
  return (
    <div className="srow">
      <div className="srow-read" aria-hidden="true">Mark read</div>
      <div className="srow-actions">
        <button className="a-mute" onClick={() => { set(0, true); onMute(); }}>{muted ? 'Unmute' : 'Mute'}</button>
        <button className="a-unmatch" onClick={() => { set(0, true); onUnmatch(); }}>Unmatch</button>
        <button className="a-report" onClick={() => { set(0, true); onReport(); }}>Report</button>
      </div>
      <div ref={el} className="item" role="link" tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') router.push(href); if (e.key === 'ContextMenu') onMenu(); }}
        onContextMenu={(e) => { e.preventDefault(); onMenu(); }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          const s = st.current; s.x = e.clientX; s.y = e.clientY; s.dx = 0; s.moved = false; s.id = e.pointerId; s.long = false;
          s.timer = setTimeout(() => { if (!s.moved) { s.long = true; onMenu(); } }, 550);
        }}
        onPointerMove={(e) => {
          const s = st.current; if (s.id !== e.pointerId) return;
          const dx = e.clientX - s.x;
          if (!s.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - s.y)) { s.moved = true; clearTimeout(s.timer); }
          if (!s.moved) { if (Math.abs(e.clientY - s.y) > 8) clearTimeout(s.timer); return; }
          s.dx = dx;
          const x = Math.max(OPEN - 30, Math.min(READ + 20, s.base + dx));
          if (el.current) { paint(el.current, x, false); el.current.parentElement?.classList.add('moving'); }
        }}
        onPointerUp={(e) => {
          const s = st.current; if (s.id !== e.pointerId) return; s.id = -1; clearTimeout(s.timer);
          if (s.long) return;
          if (!s.moved) { if (s.base !== 0) set(0, true); else router.push(href); return; }
          const x = s.base + s.dx;
          if (x > READ * 0.8) { set(0, true); onRead(); }
          else if (x < OPEN / 2) set(OPEN, true);
          else set(0, true);
        }}
        onPointerCancel={() => { clearTimeout(st.current.timer); st.current.id = -1; set(0, true); }}>
        {children}
      </div>
    </div>
  );
}
