import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { pushTapHandler } from '../lib/pushRoute';
import { finishPushIfAllowed, forgetPhoneIfPending, retryPhoneRelease } from '../lib/push';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/session';
import { startMonitoring, wrap } from '../lib/monitoring';
import { useReducedMotion } from '../lib/motion';
import { C, T_QUICK, T_REDUCED_FADE } from '../lib/motionTokens';
import { useFonts } from 'expo-font';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_500Medium_Italic } from '@expo-google-fonts/fraunces/500Medium_Italic';

startMonitoring();

// Tapping a push opens the screen it is about (also when the tap started the app), once per tap.
function usePushTaps() {
  // Notifications allowed in the phone's settings after being declined in the app start working on return (31 Dec).
  useEffect(() => {
    finishPushIfAllowed(); retryPhoneRelease(); forgetPhoneIfPending();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { finishPushIfAllowed(); retryPhoneRelease(); forgetPhoneIfPending(); } });
    const forgetTimer = setInterval(forgetPhoneIfPending, 60_000);   // reconnecting while the app stays open
    return () => { sub.remove(); clearInterval(forgetTimer); };
  }, []);
  useEffect(() => {
    const handle = pushTapHandler((to) => router.push(to as never));
    const open = (r: Notifications.NotificationResponse | null) => {
      handle(r);
      try { Notifications.clearLastNotificationResponse(); } catch { /* not on this platform */ }
    };
    try { open(Notifications.getLastNotificationResponse()); } catch { /* not on this platform */ }
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}

function RootLayout() {
  const reduced = useReducedMotion();
  usePushTaps();
  useFonts({ Fraunces_600SemiBold, Fraunces_500Medium_Italic });   // bundled with the app; no network
  // Soft transitions (approved 1 Dec 2026): screens cross-fade in 160 ms; 120 ms under reduced motion.
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Stack screenOptions={{ headerTitleStyle: { fontWeight: '600' },
          // A solid top bar, so every screen starts below it (iOS draws a see-through bar by default, which hid the
          // Crossroads menu and first card until you pulled down).
          headerTransparent: false, headerStyle: { backgroundColor: '#ffffff' }, contentStyle: { backgroundColor: C.page },
          animation: 'fade', animationDuration: reduced ? T_REDUCED_FADE : T_QUICK }}>
          <Stack.Screen name="index" options={{ title: 'Crossroads', headerShown: false }} />
          <Stack.Screen name="discover" options={{ title: 'Discover', headerShown: false }} />
          <Stack.Screen name="matches" options={{ title: 'Matches', headerShown: false }} />
          <Stack.Screen name="people/[id]" options={{ title: 'Profile', headerShown: false }} />
          <Stack.Screen name="route" options={{ title: 'My travel schedule', headerShown: false }} />
          <Stack.Screen name="day/[date]" options={{ title: 'My Off Day', headerShown: false }} />
          <Stack.Screen name="me/profile" options={{ title: 'Edit profile', headerShown: false }} />
          <Stack.Screen name="me/preview" options={{ title: 'Preview', headerShown: false }} />
          <Stack.Screen name="me/privacy" options={{ title: 'Privacy', headerShown: false }} />
          <Stack.Screen name="me/blocked" options={{ title: 'Blocked people', headerShown: false }} />
          <Stack.Screen name="me/account" options={{ title: 'Account', headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ title: 'Welcome', headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="pending" options={{ title: 'Off Day', headerShown: false }} />
          <Stack.Screen name="account-review" options={{ title: 'Off Day', headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings', headerShown: false }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Chat', headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ title: 'Off Day', headerShown: false }} />
          <Stack.Screen name="e2e-preview" options={{ title: 'Preview', headerShown: false }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

export default wrap(RootLayout);
