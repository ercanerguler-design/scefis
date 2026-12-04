'use client';

import { useState, type FormEvent } from 'react';
import { CONTACT } from '@/lib/site';

const EMPTY = { full_name: '', company_name: '', phone: '', email: '', city: '', station_count: '', message: '', website: '' };

/** Tanıtım sitesindeki teklif formu */
export function LeadForm() {
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...f, station_count: f.station_count || null }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Gönderilemedi, lütfen tekrar deneyin.');
      setDone(true);
      setF(EMPTY);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="lead-form lead-done">
        <div className="lead-ok">✓</div>
        <h3>Talebiniz alındı</h3>
        <p>En kısa sürede sizi arayacağız. Acil durumlar için WhatsApp destek hattımıza yazabilirsiniz.</p>
        <a className="btn btn-primary" href={CONTACT.whatsappHref} target="_blank" rel="noreferrer">WhatsApp ile yazın</a>
        <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => setDone(false)}>Yeni talep</button>
      </div>
    );
  }

  return (
    <form className="lead-form" onSubmit={submit}>
      <h3>Teklif ve demo talebi</h3>
      <p className="lead-sub">Formu doldurun, en kısa sürede sizi arayalım.</p>
      {err && <div className="lead-err">{err}</div>}
      <div className="lead-grid">
        <label>Ad soyad *<input required maxLength={120} value={f.full_name} onChange={set('full_name')} autoComplete="name" /></label>
        <label>Şirket / işletme<input maxLength={160} value={f.company_name} onChange={set('company_name')} autoComplete="organization" /></label>
        <label>Telefon *<input required type="tel" maxLength={30} value={f.phone} onChange={set('phone')} placeholder="05xx xxx xx xx" autoComplete="tel" /></label>
        <label>E-posta<input type="email" maxLength={200} value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label>Şehir<input maxLength={60} value={f.city} onChange={set('city')} /></label>
        <label>İstasyon / şube sayısı<input type="number" min={0} max={100000} value={f.station_count} onChange={set('station_count')} /></label>
      </div>
      <label className="lead-full">Mesajınız<textarea rows={3} maxLength={2000} value={f.message} onChange={set('message')} placeholder="İhtiyacınızı kısaca yazın (isteğe bağlı)" /></label>
      {/* bot tuzağı: insanlar görmez */}
      <input className="hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} aria-hidden="true" />
      <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
        {busy ? 'Gönderiliyor…' : 'Teklif iste'}
      </button>
      <p className="lead-kvkk">Bilgileriniz yalnızca sizinle iletişim kurmak için kullanılır.</p>
    </form>
  );
}
