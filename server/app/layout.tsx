import type { ReactNode } from 'react';

export const metadata = {
  title: 'SCE FİŞ — Tara. Topla. Raporla.',
  description: 'SCE INNOVATION dijital fiş toplama platformu',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
