'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

// Photos live in a private bucket. Signed URLs are issued only for photos the database
// policy lets this member see; anything else comes back without a URL.
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|');
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const list = key ? key.split('|') : [];
    if (!list.length) return;
    let live = true;
    createClient().storage.from('photos').createSignedUrls(list, 3600).then(({ data }) => {
      if (!live || !data) return;
      const next: Record<string, string> = {};
      for (const d of data) if (d.signedUrl && d.path) next[d.path] = d.signedUrl;
      setUrls(next);
    });
    return () => { live = false; };
  }, [key]);
  return urls;
}
