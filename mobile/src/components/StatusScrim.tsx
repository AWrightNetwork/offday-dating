// Android draws the app edge to edge, so scrolled content ran straight under the clock and signal icons (audit D3,
// 23 Dec). This strip sits behind the status bar in the page colour, the way iOS softens the same area itself.
// Nothing on iOS; it never takes touches.
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../lib/motionTokens';

export default function StatusScrim({ color = C.page }: { color?: string }) {
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'android' || insets.top === 0) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: color, zIndex: 5 }} />;
}
