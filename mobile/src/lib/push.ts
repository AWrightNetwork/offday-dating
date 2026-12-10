// Phone push: asked at a meaningful moment (first match or crossroads), never at launch.
// The token is stored with register_device_push (database update pending approval); until that exists the
// call fails quietly and nothing else is affected.
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

export async function enablePush(): Promise<'on' | 'denied' | 'unavailable'> {
  if (!Device.isDevice) return 'unavailable'; // simulators can't receive push
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Off Day', importance: Notifications.AndroidImportance.HIGH });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!status.granted) return 'denied';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const { error } = await supabase.rpc('register_device_push', { push_token: token, device_platform: Platform.OS });
  return error ? 'unavailable' : 'on';
}
