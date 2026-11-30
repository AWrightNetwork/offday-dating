import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Off Day Dating',
  description: 'Dating for people who live on the road. Same city, same off day.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#2944E6' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
