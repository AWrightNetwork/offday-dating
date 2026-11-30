import './globals.css';
import type { Metadata, Viewport } from 'next';
import Splash from '@/components/Splash';

const DESC = 'Same city. Same off day. Dating and friends for people in entertainment who travel for work: touring, film and TV, events and sports.';
export const metadata: Metadata = {
  metadataBase: new URL('https://app.offdaydating.com'),
  title: 'Off Day Dating — Your next city could change everything',
  description: DESC,
  openGraph: { type: 'website', siteName: 'Off Day Dating', title: 'Your next city could change everything.', description: DESC,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Off Day Dating: Your next city could change everything.' }] },
  twitter: { card: 'summary_large_image', title: 'Your next city could change everything.', description: DESC, images: ['/og.png'] },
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
