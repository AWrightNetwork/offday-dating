// One switch style everywhere: blue track, white knob. The web build of the app otherwise draws a teal knob.
import { Platform } from 'react-native';
export const SWITCH_WEB: object = Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {};
