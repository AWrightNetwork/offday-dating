// Native twin of components/Avatar.tsx: a round photo, or the first letter on Off Day blue. A photo that fails to
// load falls back to the letter too, instead of an empty circle (29 Dec finding); a new link tries again.
import { useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import CachedPhoto from './Photo';
import { C } from '../lib/motionTokens';
import { avatarInitial } from '../../../lib/avatar';
export default function Avatar({ name, url, size = 48, style, ink = '#fff' }: { name: string; url?: string; size?: number; style?: StyleProp<ViewStyle>; ink?: string }) {
  const [failed, setFailed] = useState<string | undefined>();
  const show = url && failed !== url;
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {show ? <CachedPhoto uri={url} style={{ width: size, height: size }} onError={() => setFailed(url)} />
        : <Text style={{ color: ink, fontWeight: '800', fontSize: size * 0.42 }}>{avatarInitial(name)}</Text>}
    </View>
  );
}
