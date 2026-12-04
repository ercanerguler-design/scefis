'use client';

import '../panel.css';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { api } from '@/lib/client';

export default function ResetPage() {
  const [token, setToken] = useState('');
  const [email, setEmail] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const t = new URLSearchParams(location.search).get('t') ?? '';
    setToken(t);
    if (!t) {
      setError('Bağlantı eksik. E-postadaki butonu kullanın.');
      setChecking(false);
      return;
    }
    api<{ email: string }>(`/api/auth/reset?t=${encodeURIComponent(t)}`)
      .then((d) => setEmail(d.email))
      .catch((e) => setError((e as Error).message))
      .finally(() => setChecking(false));
  }, []);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (pw.length < 8) return setError('Şifre en az 8 karakter olmalı.');
    if (pw !== pw2) return setError('Şifreler eşleşmiyor.');
    setBusy(true);
    try {
      await api('/api/auth/reset', { method: 'POST', body: { token, password: pw } });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="auth-card" onSubmit={submit}>
        <h1>Yeni şifre belirle</h1>
        {email && !done && <p className="sub">{email} hesabı için yeni şifrenizi yazın.</p>}
        {checking && <p className="sub">Bağlantı kontrol ediliyor…</p>}
        {error && <div className="alert alert-err">{error}</div>}
        {done ? (
          <>
            <div className="alert alert-ok">Şifreniz değiştirildi. Artık yeni şifrenizle web panelinden ve mobil uygulamadan giriş yapabilirsiniz.</div>
            <a className="btn btn-primary btn-block" href="/giris">Giriş yap</a>
          </>
        ) : email ? (
          <>
            <div className="field">
              <label htmlFor="pw">Yeni şifre (en az 8 karakter)</label>
              <input id="pw" className="input" type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pw2">Yeni şifre (tekrar)</label>
              <input id="pw2" className="input" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Şifreyi kaydet'}</button>
          </>
        ) : null}
        <p className="auth-foot">
          {!done && !checking && !email && <><a href="/sifremi-unuttum">Yeni bağlantı iste</a><br /></>}
          <a href="/giris">← Girişe dön</a>
        </p>
      </form>
    </AuthShell>
  );
}
