'use client';

import '../panel.css';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Icon, Logo, type IconName } from '@/components/Icon';
import { PanelContext } from '@/components/PanelContext';
import { api, clearSession, getCachedMe, getToken, updateCachedMe, type Me } from '@/lib/client';

interface Item { href: string; label: string; icon: IconName; show: (me: Me) => boolean; badge?: boolean }

const ITEMS: Item[] = [
  { href: '/panel', label: 'Genel bakış', icon: 'home', show: () => true },
  { href: '/panel/fisler', label: 'Fişler', icon: 'receipt', show: () => true, badge: true },
  { href: '/panel/araclar', label: 'Araçlar', icon: 'car', show: (m) => m.role !== 'employee' },
  { href: '/panel/raporlar', label: 'Excel raporları', icon: 'sheet', show: () => true },
  { href: '/panel/istasyonlar', label: 'İstasyonlar', icon: 'store', show: (m) => m.role === 'company_admin' },
  { href: '/panel/kullanicilar', label: 'Kullanıcılar', icon: 'users', show: (m) => m.role === 'company_admin' },
  { href: '/panel/paket', label: 'Üyelik paketi', icon: 'card', show: (m) => m.role === 'company_admin' },
];

export default function PanelLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, setPending] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const refreshMe = useCallback(async () => {
    const m = await api<Me>('/api/me');
    setMe(m);
    updateCachedMe(m);
  }, []);

  const refreshPending = useCallback(() => {
    api<{ receipts: unknown[]; has_more: boolean }>('/api/receipts?status=pending_review&limit=100')
      .then((d) => setPending(d.receipts.length))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!getToken()) {
      location.replace('/giris');
      return;
    }
    const cached = getCachedMe();
    if (cached) setMe(cached);
    refreshMe().catch(() => {});
    refreshPending();
  }, [refreshMe, refreshPending]);

  useEffect(() => setMenuOpen(false), [path]);

  const toast = useCallback((text: string, error = false) => {
    setToastMsg({ text, error });
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  if (!me) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#5b6b82' }}>Yükleniyor…</div>;
  }

  const logout = () => {
    clearSession();
    location.href = '/giris';
  };

  const nav = (it: Item) => {
    const on = it.href === '/panel' ? path === '/panel' : path.startsWith(it.href);
    return (
      <Link key={it.href} href={it.href} className={on ? 'on' : ''}>
        <Icon name={it.icon} size={18} /> {it.label}
        {it.badge && pending > 0 && <span className="count">{pending}</span>}
      </Link>
    );
  };

  const navExact = (it: Item) => (
    <Link key={it.href} href={it.href} className={path === it.href ? 'on' : ''}>
      <Icon name={it.icon} size={18} /> {it.label}
    </Link>
  );

  return (
    <PanelContext.Provider value={{ me, refreshMe, toast, pending, refreshPending }}>
      <div className="mobile-bar">
        <button className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="Menü"><Icon name="menu" size={18} /></button>
        <Logo size={18} />
        <span style={{ width: 34 }} />
      </div>
      <div className="app">
        <aside className={`side${menuOpen ? ' open' : ''}`}>
          <Link href="/panel"><Logo size={20} /></Link>
          <div className="side-co">
            <b>{me.company.name}</b>
            <span>{me.role_label} · {me.company.plan.name} paket</span>
          </div>
          <nav className="menu">
            {ITEMS.filter((i) => i.show(me)).map(nav)}
            {me.is_super_admin && (
              <>
                <div className="menu-title">SCE Yönetim</div>
                {navExact({ href: '/panel/yonetim', label: 'Şirketler ve paketler', icon: 'crown', show: () => true })}
                {nav({ href: '/panel/yonetim/teklifler', label: 'Teklif talepleri', icon: 'phone', show: () => true })}
                {nav({ href: '/panel/yonetim/uyeler', label: 'Tüm üyeler', icon: 'users', show: () => true })}
                {nav({ href: '/panel/yonetim/finans', label: 'Gelir ve gider', icon: 'wallet', show: () => true })}
                {nav({ href: '/panel/yonetim/talepler', label: 'Şifre talepleri', icon: 'key', show: () => true })}
              </>
            )}
            <div className="menu-title">Hesabım</div>
            {nav({ href: '/panel/profil', label: 'Profil ve şifre', icon: 'user', show: () => true })}
            <div className="menu-title">Uygulama</div>
            <a href="/#indir" target="_blank" rel="noreferrer"><Icon name="android" size={18} /> Android uygulaması</a>
          </nav>
          <div className="side-foot">
            <div className="avatar">{me.user.full_name.slice(0, 1).toUpperCase()}</div>
            <div className="who">
              <b>{me.user.full_name}</b>
              <span>{me.user.email}</span>
            </div>
            <button className="icon-btn" onClick={logout} title="Çıkış yap" aria-label="Çıkış yap"><Icon name="logout" size={16} /></button>
          </div>
        </aside>
        {menuOpen && <div className="overlay" style={{ zIndex: 85 }} onClick={() => setMenuOpen(false)} />}
        <main className="main">{children}</main>
      </div>
      {toastMsg && <div className={`toast${toastMsg.error ? ' err' : ''}`}>{toastMsg.text}</div>}
    </PanelContext.Provider>
  );
}
