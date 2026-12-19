'use client';
import { createClient } from '@/lib/supabase/client';
import { clearPhotoCache } from '@/lib/photoCache';

// Sign out on this browser and forget it for push first, so a shared or handed-on device stops getting this
// member's notifications (they name matches). Best effort: signing out never waits on, or fails because of, push.
export async function signOutHere(): Promise<void> {
  const supabase = createClient();
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/sw.js') : undefined;
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } catch { /* push is best effort */ }
  clearPhotoCache();   // signed photo links belong to this member
  await supabase.auth.signOut();
}
