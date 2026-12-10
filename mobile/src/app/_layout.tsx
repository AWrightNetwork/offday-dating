import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/session';
import { startMonitoring, wrap } from '../lib/monitoring';

startMonitoring();

function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Stack screenOptions={{ headerTitleStyle: { fontWeight: '600' } }}>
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
