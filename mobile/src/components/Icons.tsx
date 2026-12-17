// The web's icons (components/icons.tsx), drawn with react-native-svg.
import Svg, { Circle, Path, Rect } from 'react-native-svg';
type P = { color?: string; size?: number };
const S = ({ color = 'currentColor', size = 20, w = 2.2, children }: P & { w?: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{children}</Svg>);
export const IconCards = (p: P) => <S {...p}><Rect x={4} y={6} width={12} height={15} rx={2.5} /><Path d="M8.5 3H17a3 3 0 013 3v10" /></S>;
export const IconCross = (p: P) => <S {...p}><Path d="M3 21l6-6M21 21l-6-6" /><Path d="M12 14s-5-4.2-5-8a5 5 0 0110 0c0 3.8-5 8-5 8z" /><Circle cx={12} cy={6} r={1.6} /></S>;
export const IconChat = (p: P) => <S {...p}><Path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" /></S>;
export const IconMe = (p: P) => <S {...p}><Circle cx={12} cy={8} r={4} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></S>;
export const IconHeart = ({ color = '#fff', size = 20 }: P) => <Svg width={size} height={size} viewBox="0 0 24 24"><Path fill={color} d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" /></Svg>;
