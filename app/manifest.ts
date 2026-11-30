import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Off Day Dating',
    short_name: 'Off Day',
    description: 'Dating and friends for people in entertainment who travel for work. Same city, same off day.',
    start_url: '/crossroads',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#2944E6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
