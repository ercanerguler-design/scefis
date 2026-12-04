'use client';

import '../panel.css';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { api, rememberedEmail } from '@/lib/client';
import { CONTACT } from '@/lib/site';

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const e = rememberedEmail();
    if (e) setEmail(e);
  }, []);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await api<{ message: string }>('/api/auth/forgot', { method: 'POST', body: { email } });
      setDone(d.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="auth-card" onSubmit={submit}>
        <h1>Şifremi unuttum</h1>
        <p className="sub">Kayıtlı e-posta adresinizi yazın; size şifre yenileme bağlantısı gönderelim.</p>
        {error && <div className="alert alert-err">{error}</div>}
        {done ? (
          <div className="alert alert-ok">{done}</div>
        ) : (
          <>
            <div className="field">
              <label htmlFor="email">E-posta</label>
              <input id="email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Gönderiliyor…' : 'Bağlantı gönder'}</button>
          </>
        )}
        <p className="auth-foot">
          Personel hesabıysa şirket yöneticiniz de panelden <b>Kullanıcılar</b> bölümünden yeni şifre verebilir.
          <br />
          Yardım: <a href={CONTACT.whatsappHref} target="_blank" rel="noreferrer">WhatsApp {CONTACT.whatsapp}</a>
          <br />
          <a href="/giris">← Girişe dön</a>
        </p>
      </form>
    </AuthShell>
  );
}
