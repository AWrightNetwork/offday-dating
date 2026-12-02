'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { takeOrigin, markOrigin, prefersReducedMotion } from '@/lib/motion';

// Detail pages grow out of the row or card you tapped; everything else cross-fades (160 ms).
const GROWS = /^\/(people|matches)\/[^/]+$/;

export default function PageFade({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  // Remember where a person or chat link was tapped, so its page can grow from there.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest('a[href]');
      if (a && GROWS.test(a.getAttribute('href') ?? '')) markOrigin(a);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    if (first.current) { first.current = false; return; }   // no animation on first load (the splash covers it)
    const calm = prefersReducedMotion();
    const from = GROWS.test(path) ? takeOrigin() : null;
    if (from && !calm) {
      el.style.transformOrigin = `50% ${from.y - el.getBoundingClientRect().top}px`;
      el.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.05,.7,.1,1)' });
    } else {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 120 : 160, easing: 'ease-out' });
    }
  }, [path]);

  return <div ref={box} className="page">{children}</div>;
}
