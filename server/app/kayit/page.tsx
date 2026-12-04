'use client';

import '../panel.css';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { api, saveSession, type Me } from '@/lib/client';

const SECTORS = ['Akaryakıt istasyonu', 'Market', 'Restoran / kafe', 'Mağaza zinciri', 'Lojistik', 'Fabrika / üretim', 'Muhasebe bürosu', 'Diğer'];

export default function RegisterPage() {
  const [f, setF] = useState({
    company_name: '', full_name: '', email: '', phone: '', password: '', station_name: '', city: '', sector: SECTORS[0], website: '',
  });
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!accept) {
      setError('Devam etmek için kullanım koşullarını onaylayın.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const d = await api<{ token: string; me: Me }>('/api/auth/register', { method: 'POST', body: f });
      saveSession(d.token, d.me, true);
      location.href = '/panel?hosgeldin=1';
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="auth-card" style={{ maxWidth: 520 }} onSubmit={submit}>
        <h1>Ücretsiz hesap oluşturun</h1>
        <p className="sub">Lansman döneminde tüm özellikler ücretsiz. Kredi kartı gerekmez.</p>
        {error && <div className="alert alert-err">{error}</div>}
        <input className="honey" tabIndex={-1} autoComplete="off" value={f.website} onChange={up('website')} aria-hidden="true" />
        <div className="field">
          <label>İşletme / şirket adı</label>
          <input className="input" required value={f.company_name} onChange={up('company_name')} placeholder="Örnek Petrol A.Ş." />
        </div>
        <div className="row2">
          <div className="field">
            <label>Sektör</label>
            <select className="select" value={f.sector} onChange={up('sector')}>
              {SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Şehir</label>
            <input className="input" value={f.city} onChange={up('city')} placeholder="Ankara" />
          </div>
        </div>
        <div className="field">
          <label>İlk istasyon / şube adı</label>
          <input className="input" value={f.station_name} onChange={up('station_name')} placeholder="Merkez" />
        </div>
        <div className="row2">
          <div className="field">
            <label>Ad soyad</label>
            <input className="input" required autoComplete="name" value={f.full_name} onChange={up('full_name')} />
          </div>
          <div className="field">
            <label>Telefon</label>
            <input className="input" type="tel" autoComplete="tel" value={f.phone} onChange={up('phone')} placeholder="05xx xxx xx xx" />
          </div>
        </div>
        <div className="field">
          <label>E-posta</label>
          <input className="input" type="email" required autoComplete="username" value={f.email} onChange={up('email')} />
        </div>
        <div className="field">
          <label>Şifre (en az 8 karakter)</label>
          <input className="input" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={up('password')} />
        </div>
        <label className="check" style={{ margin: '6px 0 20px', alignItems: 'flex-start' }}>
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} style={{ marginTop: 3 }} />
          <span>Kullanım koşullarını ve kişisel verilerin işlenmesine ilişkin aydınlatma metnini okudum, kabul ediyorum.</span>
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Hesap oluşturuluyor…' : 'Hesabı oluştur'}</button>
        <p className="auth-foot">Zaten hesabınız var mı? <a href="/giris">Giriş yapın</a></p>
      </form>
    </AuthShell>
  );
}
