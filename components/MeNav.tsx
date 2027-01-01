import Link from 'next/link';

/** A row on the Me hub that opens a Me screen: title, one line on what's inside, and a chevron (as in the app). */
export function MeNavRow({ href, title, note }: { href: string; title: string; note: string }) {
  return (
    <Link href={href} className="me-nav-row">
      <span><b>{title}</b><small>{note}</small></span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  );
}
export function MeNavGroup({ children }: { children: React.ReactNode }) {
  return <nav className="me-nav">{children}</nav>;
}
