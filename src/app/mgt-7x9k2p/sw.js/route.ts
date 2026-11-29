import { NextResponse } from 'next/server';

const SERVICE_WORKER_SOURCE = `
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<html lang="ar" dir="rtl"><body style="background:#111;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;"><div><h2 style="color:#f97316;">لا يوجد اتصال بالإنترنت</h2><p>تحقق من الشبكة ثم أعد المحاولة.</p></div></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          )
      )
    );
  }
});
`;

export async function GET() {
  return new NextResponse(SERVICE_WORKER_SOURCE.trim(), {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Service-Worker-Allowed': '/mgt-7x9k2p',
    },
  });
}
