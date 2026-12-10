import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/session';
import { startMonitoring, wrap } from '../lib/monitoring';

startMonitoring();

function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Stack screenOptions={{ headerTitleStyle: { fontWeight: '600' },
          // A solid top bar, so every screen starts below it (iOS draws a see-through bar by default, which hid the
          // Crossroads menu and first card until you pulled down).
          headerTransparent: false, headerStyle: { backgroundColor: '#ffffff' }, contentStyle: { backgroundColor: '#f4f5f9' } }}>
          <Stack.Screen name="index" options={{ title: 'Crossroads' }} />
          <Stack.Screen name="discover" options={{ title: 'Discover' }} />
          <Stack.Screen name="matches" options={{ title: 'Matches' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
          <Stack.Screen name="sign-in" options={{ title: 'Off Day', headerBackVisible: false }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

export default wrap(RootLayout);
