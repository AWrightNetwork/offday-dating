import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { pauseBanner } from '../../../lib/pause';
import { usePauseState } from '../lib/pauseState';
import { C } from '../lib/motionTokens';

// Emergency pause (29 Dec 2026): a banner on every screen while an admin has paused Off Day. The banner takes the top
// safe area, and the screens below it are told the top inset is already used, so nothing sits twice as low.
export default function PauseFrame({ children }: { children: ReactNode }) {
  const { paused, memberMessage } = usePauseState();
  const insets = useSafeAreaInsets();
  // The same tree whether paused or not, so the screens underneath (and where you are in them) never reload.
  return (
    <View style={s.wrap}>
      {paused && (
        <View style={[s.banner, { paddingTop: insets.top + 8 }]} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="pause-banner">
          <Text style={s.text}>{pauseBanner(memberMessage)}</Text>
        </View>
      )}
      <SafeAreaInsetsContext.Provider value={paused ? { ...insets, top: 0 } : insets}>
        <View style={s.wrap}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1 },
  banner: { backgroundColor: C.navy, paddingHorizontal: 16, paddingBottom: 10 },
  text: { color: '#fff', fontSize: 14, lineHeight: 19, fontWeight: '600', textAlign: 'center' },
});
