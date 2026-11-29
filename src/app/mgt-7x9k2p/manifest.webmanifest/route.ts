import { NextResponse } from 'next/server';

export async function GET() {
  const manifest = {
    id: '/mgt-7x9k2p',
    name: 'إدارة برغر منتصف ليل',
    short_name: 'إدارة البرغر',
    description: 'تطبيق إدارة طلبات وقائمة برغر منتصف ليل',
    start_url: '/mgt-7x9k2p',
    scope: '/mgt-7x9k2p',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'ar',
    background_color: '#111111',
    theme_color: '#111111',
    icons: [
      {
        src: '/admin-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/admin-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
