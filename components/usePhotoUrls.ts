'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cachedPhotoUrls, photosToSign, rememberPhotoUrls } from '@/lib/photoCache';

// Photos live in a private bucket. Signed URLs are issued only for photos the database
// policy lets this member see; anything else comes back without a URL. Links are kept for the session
// (lib/photoCache), so a photo already seen shows at once on the next screen.
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|');
  const [urls, setUrls] = useState<Record<string, string>>(() => cachedPhotoUrls(paths));
  useEffect(() => {
    const list = key ? key.split('|') : [];
    if (!list.length) return;
    setUrls((u) => ({ ...u, ...cachedPhotoUrls(list) }));
    const need = photosToSign(list);
    if (!need.length) return;
    let live = true;
    createClient().storage.from('photos').createSignedUrls(need, 3600).then(({ data }) => {
      if (!live || !data) return;
      rememberPhotoUrls(data);
      setUrls((u) => ({ ...u, ...cachedPhotoUrls(list) }));
    });
    return () => { live = false; };
  }, [key]);
  return urls;
}
