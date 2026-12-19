// Short-lived signed links for member photos, only where the database allows (same as the web's usePhotoUrls).
// Links are kept for the session (../../../lib/photoCache), so a photo already seen shows at once on the next screen
// and isn't downloaded again (the same address hits the phone's image cache). Cleared on sign-out.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { cachedPhotoUrls, photosToSign, rememberPhotoUrls } from '../../../lib/photoCache';
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const [urls, setUrls] = useState<Record<string, string>>(() => cachedPhotoUrls(paths));
  const key = [...new Set(paths.filter((p): p is string => !!p))].join('|');
  useEffect(() => {
    const list = key ? key.split('|') : [];
    if (!list.length) return;
    setUrls((u) => ({ ...u, ...cachedPhotoUrls(list) }));
    const need = photosToSign(list);
    if (!need.length) return;
    let live = true;
    supabase.storage.from('photos').createSignedUrls(need, 3600).then(({ data }) => {
      if (!live || !data) return;
      rememberPhotoUrls(data);
      setUrls((u) => ({ ...u, ...cachedPhotoUrls(list) }));
    });
    return () => { live = false; };
  }, [key]);
  return urls;
}
