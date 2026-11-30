import './globals.css';
import type { Metadata, Viewport } from 'next';
import Splash from '@/components/Splash';

export const metadata: Metadata = {
  title: 'Off Day Dating',
  description: 'Dating and friends for people in entertainment who travel for work. Same city, same off day.',
  appleWebApp: { capable: true, title: 'Off Day', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#2944E6' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Skip the splash on reloads within the same session, before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('od-splash'))document.documentElement.classList.add('ns')}catch(e){}" }} />
      </head>
      <body><Splash />{children}</body>
    </html>
  );
}
