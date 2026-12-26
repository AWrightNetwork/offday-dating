// Phone push: the member turns it on in Settings (never asked at launch). The token is stored with
// register_device_push (database update pending approval, W2); until that exists turning it on fails quietly and
// nothing else is affected. Signing out forgets this phone first, so a shared or handed-on phone stops getting this
// member's notifications, and takes the ones already shown off the phone.
import { clearPhotoCache } from '../../../lib/photoCache';
import { forgetPhotosOnPhone } from './photoDisk';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

const TOKEN_KEY = 'offday.pushToken';
export type PushState = 'on' | 'off' | 'denied' | 'unavailable';

export async function pushState(): Promise<PushState> {
  if (!Device.isDevice) return 'unavailable'; // simulators can't receive push
  const perm = await Notifications.getPermissionsAsync().catch(() => null);
  if (!perm) return 'unavailable';
  if (!perm.granted && !perm.canAskAgain) return 'denied';
  const saved = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  return perm.granted && saved ? 'on' : 'off';
}

export async function enablePush(): Promise<PushState> {
  if (!Device.isDevice) return 'unavailable';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Off Day', importance: Notifications.AndroidImportance.HIGH });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!status.granted) return status.canAskAgain ? 'off' : 'denied';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const { error } = await supabase.rpc('register_device_push', { push_token: token, device_platform: Platform.OS });
  if (error) return 'unavailable';
  await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
  return 'on';
}

/** Stop pushes to this phone for the signed-in member. Best effort; never throws. */
export async function disablePush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (token) await supabase.from('device_push_tokens').delete().eq('token', token);
    await AsyncStorage.removeItem(TOKEN_KEY);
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
