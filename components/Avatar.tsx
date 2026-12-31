'use client';
// A round photo, or the member's first letter. A photo that fails to load (expired link, removed file, no signal)
// falls back to the letter too, instead of an empty circle (29 Dec finding; native twin: mobile/src/components/Avatar.tsx).
import { useEffect, useRef, useState } from 'react';
import { avatarInitial } from '@/lib/avatar';
export default function Avatar({ name, url, size = 48 }: { name: string; url?: string; size?: number }) {
  const [failed, setFailed] = useState<string | undefined>();   // the link that failed, so a new link tries again
  const img = useRef<HTMLImageElement>(null);
  // A photo that failed before the page became interactive fired its error before onError was attached.
  useEffect(() => { const el = img.current; if (url && el && el.complete && el.naturalWidth === 0) setFailed(url); }, [url]);
  const show = url && failed !== url;
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {show ? <img ref={img} src={url} alt="" onError={() => setFailed(url)} /> : avatarInitial(name)}
    </span>
  );
}
