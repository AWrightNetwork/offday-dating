// Native twin of components/Avatar.tsx: a round photo, or the first letter on Off Day blue.
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import CachedPhoto from './Photo';
import { C } from '../lib/motionTokens';
export default function Avatar({ name, url, size = 48, style, ink = '#fff' }: { name: string; url?: string; size?: number; style?: StyleProp<ViewStyle>; ink?: string }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {url ? <CachedPhoto uri={url} style={{ width: size, height: size }} />
        : <Text style={{ color: ink, fontWeight: '800', fontSize: size * 0.42 }}>{(name || '?').charAt(0).toUpperCase()}</Text>}
    </View>
  );
}
