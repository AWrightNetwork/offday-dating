// Phone push: the member turns it on in Settings (never asked at launch). The token is stored with
// register_device_push (database update pending approval, W2); until that exists turning it on fails quietly and
// nothing else is affected. Signing out forgets this phone first, so a shared or handed-on phone stops getting this
// member's notifications, and takes the ones already shown off the phone.
import * as Crypto from 'expo-crypto';
import { clearPhotoCache } from '../../../lib/photoCache';
import { forgetPhotosOnPhone } from './photoDisk';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { pushWaiting, shouldFinishPush, shouldReleasePhone } from './pushDecision';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

const TOKEN_KEY = 'offday.pushToken';
// "<user id>": this member asked for notifications on this phone (Turn on, or the switch in Me). Lets the app finish
// turning them on when the member allows them later in the phone's settings (31 Dec). Removed when they turn
// notifications off or sign out, so the next person on a shared phone is never signed up for notifications.
// This phone's registration and its device code, kept until the registration is confirmed gone (1 Jan 2027, W2 part 4).
// A phone setting, not personal data: a token and a random code, no account.
export const FORGET_KEY = 'offday.pushForget';
export const RELEASE_KEY = 'offday.pushReleasePending';   // the member whose sign-in release hasn't gone through yet
const WANTED_KEY = 'offday.pushWanted';
// 'waiting' (1 Jan 2027, found on build 19): the phone allows notifications and the member said yes, but Off Day
// couldn't register this phone yet (the server side isn't live, or the network failed). The member has done their part:
// launch and return-to-app retries (finishPushIfAllowed) finish it quietly, so screens stop asking them again.
export type PushState = 'on' | 'off' | 'denied' | 'unavailable' | 'waiting';

export async function pushState(): Promise<PushState> {
  if (!Device.isDevice) return 'unavailable'; // simulators can't receive push
  const perm = await Notifications.getPermissionsAsync().catch(() => null);
  if (!perm) return 'unavailable';
  if (!perm.granted && !perm.canAskAgain) return 'denied';
  const [saved, wanted, who] = await Promise.all([
    AsyncStorage.getItem(TOKEN_KEY).catch(() => null), AsyncStorage.getItem(WANTED_KEY).catch(() => null), supabase.auth.getUser().catch(() => null),
  ]);
  if (perm.granted && saved) return 'on';
  return pushWaiting({ granted: perm.granted, token: saved, wanted, uid: who?.data.user?.id ?? null }) ? 'waiting' : 'off';
}

export async function enablePush(): Promise<PushState> {
  if (!Device.isDevice) return 'unavailable';
  const { data: who } = await supabase.auth.getUser();
  if (who.user) await AsyncStorage.setItem(WANTED_KEY, who.user.id).catch(() => {});
  if (Platform.OS === 'android') {
    // PRIVATE: on a locked Android phone, the member's own "hide sensitive content" setting decides what shows, as
    // iPhone's Show Previews does. The text itself never names anyone or anywhere (1 Jan 2027).
    await Notifications.setNotificationChannelAsync('default', { name: 'Off Day', importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!status.granted) return status.canAskAgain ? 'off' : 'denied';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const { error } = await supabase.rpc('register_device_push', { push_token: token, device_platform: Platform.OS });
  if (error) return 'waiting';   // they said yes and the phone allows it; retried on launch and return (finishPushIfAllowed)
  await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
  // The device code lets this phone remove its own registration later, even signed out and after an offline sign-out.
  const code = [...Crypto.getRandomBytes(32)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const { error: fe } = await supabase.rpc('set_device_push_forget', { push_token: token, code });
  if (!fe) await AsyncStorage.setItem(FORGET_KEY, JSON.stringify({ token, code })).catch(() => {});
  return 'on';
}

/** Stop pushes to this phone for the signed-in member. Best effort; never throws. */
export async function disablePush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (token) {
      const { error } = await supabase.from('device_push_tokens').delete().eq('token', token);
      // Removed: nothing left to forget. Not removed (offline): FORGET_KEY stays, and forgetPhoneIfPending() finishes it
      // the next time the phone is online, signed in or not.
      if (!error) await AsyncStorage.removeItem(FORGET_KEY);
    }
    await AsyncStorage.removeItem(TOKEN_KEY);
    await AsyncStorage.removeItem(WANTED_KEY);
    await AsyncStorage.removeItem(RELEASE_KEY);
  } catch { /* best effort */ }
}

/** On launch and each return to the app: a member who asked for notifications on this phone but declined the
 *  phone's prompt, then allowed them in the phone's settings, gets them without a second trip to Me (31 Dec). Never
 *  prompts (permission is already granted) and never acts for anyone else signed in on the phone. */
export async function finishPushIfAllowed(): Promise<void> {
  try {
    if (!Device.isDevice) return;
    const [wanted, token] = await Promise.all([AsyncStorage.getItem(WANTED_KEY), AsyncStorage.getItem(TOKEN_KEY)]);
    if (!wanted || token) return;
    const { data: who } = await supabase.auth.getUser();
    const perm = await Notifications.getPermissionsAsync();
    if (shouldFinishPush({ wanted, token, uid: who.user?.id ?? null, granted: perm.granted })) await enablePush();
  } catch { /* best effort */ }
}

/** Take this member's notifications off the phone: the notification list, the lock screen, the number on the app
 * icon, and the last tap (so it can't reopen their chat for the next person). Best effort; never throws. */
export async function clearShownNotifications(): Promise<void> {
  try { await Notifications.dismissAllNotificationsAsync(); } catch { /* best effort */ }
  try { await Notifications.setBadgeCountAsync(0); } catch { /* best effort */ }
  try { Notifications.clearLastNotificationResponse(); } catch { /* best effort */ }
}

/** Sign out on this phone, forgetting it for push first. */
export async function signOutHere(): Promise<void> {
  await disablePush();
  await clearShownNotifications();   // "Jordan sent you a message" stays on a shared phone otherwise
  clearPhotoCache();   // signed photo links belong to this member
  await forgetPhotosOnPhone();   // and so do the photos kept on the phone (memory and disk)
  await supabase.auth.signOut();
}

/** On every sign-in: if this phone could show notifications, make sure no other member's notifications still point
 *  at it (a sign-out made offline can fail to remove them). Adds nothing for the member signing in; that stays their
 *  choice. Needs release_device_push (part of the W2 window, for approval); until then it does nothing. */
export async function releasePhoneFromOthers(uid: string | null): Promise<void> {
  try {
    if (!Device.isDevice) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!shouldReleasePhone({ uid, granted: perm.granted })) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const { error } = await supabase.rpc('release_device_push', { push_token: token });
    // Not done (offline, or not live yet): remember it for this member and try again on launch and return, so another
    // member's notifications never keep arriving on this phone just because one call failed (1 Jan privacy review).
    if (error) await AsyncStorage.setItem(RELEASE_KEY, uid!).catch(() => {});
    else await AsyncStorage.removeItem(RELEASE_KEY).catch(() => {});
  } catch { if (uid) await AsyncStorage.setItem(RELEASE_KEY, uid).catch(() => {}); }
}

/** Retries an unfinished release for the member signed in now (launch and return to the app). */
export async function retryPhoneRelease(): Promise<void> {
  try {
    const pending = await AsyncStorage.getItem(RELEASE_KEY);
    if (!pending) return;
    const { data: who } = await supabase.auth.getUser();
    if (who.user?.id !== pending) { await AsyncStorage.removeItem(RELEASE_KEY); return; }   // someone else now: their own sign-in releases
    await releasePhoneFromOthers(pending);
  } catch { /* best effort */ }
}

/** After an offline sign-out: remove this phone's old registration as soon as it's online (launch, return, and a timer
 *  while the app is open). Works signed out; only the phone's own code can unlock it. */
export async function forgetPhoneIfPending(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(FORGET_KEY);
    if (!raw) return;
    const saved = await AsyncStorage.getItem(TOKEN_KEY);
    const { token, code } = JSON.parse(raw) as { token: string; code: string };
    if (saved === token) return;   // still registered for whoever is signed in: nothing to forget
    const { error } = await supabase.rpc('forget_device_push', { push_token: token, code });
    if (!error) await AsyncStorage.removeItem(FORGET_KEY);
  } catch { /* best effort; tried again later */ }
}
