'use client';

import '../panel.css';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { api, getToken, rememberedEmail, saveSession, type Me } from '@/lib/client';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (getToken()) {
      location.replace('/panel');
      return;
    }
    const e = rememberedEmail();
    if (e) setEmail(e);
    if (new URLSearchParams(location.search).get('oturum')) setInfo('Oturum süreniz doldu, lütfen tekrar giriş yapın.');
  }, []);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await api<{ token: string; me: Me }>('/api/auth/login', { method: 'POST', body: { email, password } });
      saveSession(d.token, d.me, remember);
      location.href = '/panel';
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="auth-card" onSubmit={submit}>
        <h1>Panele giriş</h1>
        <p className="sub">Hesabınızla giriş yapın.</p>
        {info && <div className="alert alert-info">{info}</div>}
        {error && <div className="alert alert-err">{error}</div>}
        <div className="field">
          <label htmlFor="email">E-posta</label>
          <input id="email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <div className="pw-row">
            <label htmlFor="pw">Şifre</label>
            <a href="/sifremi-unuttum">Şifremi unuttum</a>
          </div>
          <input id="pw" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <label className="check" style={{ margin: '4px 0 20px' }}>
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Beni hatırla
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</button>
        <p className="auth-foot">
          Hesabınız yok mu? <a href="/kayit">Ücretsiz kayıt olun</a>
          <br />
          <a href="/" style={{ color: '#5b6b82', fontWeight: 500 }}>← Ana sayfa</a>
        </p>
      </form>
    </AuthShell>
  );
}
