'use client';
import { useId } from 'react';

const PIN = 'M50 4C26.8 4 8 22.4 8 45.2c0 9.6 3.4 18 9.4 25.2L50 108l32.6-37.6C88.6 63.2 92 54.8 92 45.2 92 22.4 73.2 4 50 4z';
const HEART = 'M50 64.5 35.6 50.4c-3.4-3.4-4.2-8.6-1.6-12.6 3.6-5.6 11.6-6 15.8-.8l.2.2.2-.2c4.2-5.2 12.2-4.8 15.8.8 2.6 4 1.8 9.2-1.6 12.6z';

/** The Off Day pin-and-heart. `animated` = fills from the bottom up (used by the splash and loaders). */
export default function PinMark({ animated = false, loop = false, size }: { animated?: boolean; loop?: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 120" width={size} height={size ? size * 1.2 : undefined} aria-hidden="true"
      className={animated ? (loop ? 'pinmark fill loop' : 'pinmark fill') : 'pinmark'}>
      <defs>
        <clipPath id={`c${id}`}><path d={PIN} /></clipPath>
      </defs>
      <path d={PIN} fill="#eef1fd" stroke="#2944E6" strokeWidth="5" />
      <g clipPath={`url(#c${id})`}>
        <rect className="pin-level" x="0" y="0" width="100" height="120" fill="#2944E6" />
      </g>
      <path className="pin-heart" d={HEART} fill="#FFFFFF" />
    </svg>
  );
}
