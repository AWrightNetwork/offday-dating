// Short-lived signed links for member photos, only where the database allows (same as the web's usePhotoUrls).
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const want = [...new Set(paths.filter((p): p is string => !!p))].filter((p) => !urls[p]);
  useEffect(() => {
    if (!want.length) return;
    supabase.storage.from('photos').createSignedUrls(want, 3600).then(({ data }) => {
      const add: Record<string, string> = {};
      for (const r of data ?? []) if (r.signedUrl && r.path) add[r.path] = r.signedUrl;
      if (Object.keys(add).length) setUrls((u) => ({ ...u, ...add }));
    });
  }, [want.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}
