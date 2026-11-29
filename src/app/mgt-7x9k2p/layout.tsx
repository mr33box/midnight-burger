import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'إدارة برغر منتصف ليل',
  description: 'تطبيق إدارة طلبات وقائمة برغر منتصف ليل',
  manifest: '/mgt-7x9k2p/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'إدارة البرغر',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: '/admin-icon-192.png',
    apple: '/admin-icon-192.png',
  },
};

export default function AdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
