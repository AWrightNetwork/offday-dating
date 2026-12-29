// Styles, one file per area (order matters: shared building blocks first).
import './styles/base.css';
import './styles/layout.css';
import './styles/splash.css';
import './styles/discover.css';
import './styles/sheet.css';
import './styles/login.css';
import './styles/city-search.css';
import './styles/plans.css';
import './styles/chat.css';
import './styles/matches.css';
import './styles/profile.css';
import './styles/onboarding.css';
import './styles/crossroads.css';
import './styles/schedule.css';
import './styles/admin.css';
import './styles/day.css';
import './styles/motion.css';
import { MOTION_BOOT } from '@/lib/motion';
import type { Metadata, Viewport } from 'next';
import Splash from '@/components/Splash';
import PauseBanner from '@/components/PauseBanner';

const DESC = 'Same city. Same off day. Dating for people who travel for work: touring, film and TV, events, sports, aviation and more.';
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
        {/* Off Day's own reduced-motion switch (Me), applied before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT }} />
      </head>
      <body><Splash /><PauseBanner />{children}</body>
    </html>
  );
}
