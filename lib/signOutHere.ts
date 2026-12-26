'use client';
import { createClient } from '@/lib/supabase/client';
import { clearPhotoCache } from '@/lib/photoCache';

// Sign out on this browser and forget it for push first, so a shared or handed-on device stops getting this
// member's notifications (they name matches), and takes the ones already shown off the device. Best effort: signing
// out never waits on, or fails because of, push.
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
  await clearShownNotifications();
  clearPhotoCache();   // signed photo links belong to this member
  await supabase.auth.signOut();
}

// This member's notifications still on screen (they name matches) and the number on the installed app's icon.
async function clearShownNotifications(): Promise<void> {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/sw.js') : undefined;
    for (const n of (await reg?.getNotifications()) ?? []) n.close();
  } catch { /* best effort */ }
  try { await navigator.clearAppBadge?.(); } catch { /* best effort */ }
}
