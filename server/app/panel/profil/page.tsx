'use client';

import { useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { usePanel } from '@/components/PanelContext';
import { api, dt } from '@/lib/client';

export default function ProfilePage() {
  const { me, toast } = usePanel();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    if (next.length < 8) return setErr('Yeni şifre en az 8 karakter olmalı.');
    if (next !== again) return setErr('Yeni şifreler eşleşmiyor.');
    setBusy(true);
    try {
      await api('/api/me/password', { method: 'POST', body: { current_password: cur, new_password: next } });
      toast('Şifreniz değiştirildi');
      setCur(''); setNext(''); setAgain('');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const plan = me.company.plan;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Profil ve şifre</h1>
          <p>Hesap bilgileriniz ve güvenlik.</p>
        </div>
      </div>

      <div className="grid-2-1" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <div className="panel-card">
          <h3>Hesap</h3>
          <dl className="kv">
            <dt>Ad soyad</dt><dd>{me.user.full_name}</dd>
            <dt>E-posta</dt><dd>{me.user.email}</dd>
            <dt>Şirket</dt><dd>{me.company.name}</dd>
            <dt>Rol</dt><dd>{me.role_label}</dd>
            <dt>Paket</dt><dd>{plan.name}{plan.expires_at ? ` · ${dt(plan.expires_at, false)} tarihine kadar` : ''}</dd>
          </dl>
        </div>

        <form className="panel-card" onSubmit={submit}>
          <h3><span><Icon name="lock" size={17} /> Şifre değiştir</span></h3>
          {err && <div className="alert alert-err">{err}</div>}
          <div className="field">
            <label>Mevcut şifre</label>
            <input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
          </div>
          <div className="field">
            <label>Yeni şifre (en az 8 karakter)</label>
            <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
          </div>
          <div className="field">
            <label>Yeni şifre (tekrar)</label>
            <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
          </div>
          <button className="btn btn-primary" disabled={busy}>Şifreyi güncelle</button>
        </form>
      </div>
    </>
  );
}
