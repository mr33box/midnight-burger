import type { Metadata, Viewport } from 'next';
import { Cairo } from 'next/font/google';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'برغر منتصف ليل | اطلب للغرفة',
  description:
    'برغر منتصف ليل — متخليش الحجز ياكلك بالشر. اطلب أشهى برغر داخل الإقامة الجامعية مباشرة لغرفتك من 19:00 إلى 00:00.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#111111',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${cairo.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#111111] text-[#f5f5f5] font-sans selection:bg-orange-500/30 selection:text-orange-200">
        {children}
      </body>
    </html>
  );
}
