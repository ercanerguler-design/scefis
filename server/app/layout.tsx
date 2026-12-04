import type { ReactNode } from 'react';
import './globals.css';

export const metadata = {
  title: 'SCE FİŞ — Fişleri tara, topla, raporla',
  description:
    'Tüm şubelerinizin fişlerini telefonla tarayın, tek merkezde toplayın, muhasebeye hazır Excel raporu alın. Akaryakıt istasyonları, marketler, restoranlar ve zincir işletmeler için.',
  openGraph: {
    title: 'SCE FİŞ — Tara. Topla. Raporla.',
    description: 'Çok şubeli işletmeler için dijital fiş toplama platformu. SCE INNOVATION.',
    locale: 'tr_TR',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
