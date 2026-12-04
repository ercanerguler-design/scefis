import type { ReactNode } from 'react';
import { Logo } from './Icon';
import { CONTACT } from '@/lib/site';
import { WhatsAppBubble } from './WhatsAppBubble';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-side">
        <a href="/"><Logo light /></a>
        <div>
          <h2>Tüm şubelerinizin fişleri tek merkezde.</h2>
          <p>Personel tarar, sistem okur, siz yönetirsiniz. Onaylar, raporlar ve tüm istasyonlar tek panelde.</p>
          <ul>
            <li><i>✓</i> Fişler anlık olarak panele düşer</li>
            <li><i>✓</i> Mükerrer fişler otomatik yakalanır</li>
            <li><i>✓</i> Muhasebeye hazır Excel tek tıkla</li>
          </ul>
        </div>
        <p style={{ fontSize: 13, lineHeight: 1.7 }}>
          © SCE INNOVATION<br />
          Destek: <a href={CONTACT.phoneHref} style={{ color: 'inherit' }}>{CONTACT.phone}</a> · WhatsApp{' '}
          <a href={CONTACT.whatsappHref} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{CONTACT.whatsapp}</a>
        </p>
      </aside>
      <main className="auth-main">{children}</main>
      <WhatsAppBubble />
    </div>
  );
}
