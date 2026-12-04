'use client';

import { useEffect, useState } from 'react';
import { usePanel } from '@/components/PanelContext';
import { api, dt } from '@/lib/client';
import { BANK, CONTACT } from '@/lib/site';

interface Plan { id: string; name: string; price: number | null; stations: number | null; description: string; features: string[] }

export default function PlanPage() {
  const { me, toast } = usePanel();
  const [plans, setPlans] = useState<Plan[]>([]);
  useEffect(() => {
    api<{ plans: Plan[] }>('/api/plans').then((d) => setPlans(d.plans)).catch(() => {});
  }, []);
  const cur = me.company.plan;

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Üyelik paketi</h1>
          <p>{me.company.name} için aktif paket ve seçenekler.</p>
        </div>
      </div>

      <div className="panel-card" style={{ marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ color: '#5b6b82', fontSize: 13, fontWeight: 600 }}>AKTİF PAKET</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#0b1f3a' }}>{cur.name}</div>
          <div style={{ color: '#5b6b82' }}>
            {cur.expires_at ? `Bitiş: ${dt(cur.expires_at, false)}${cur.expired ? ' (süresi doldu)' : ''}` : 'Süresiz'}
          </div>
        </div>
        <div className="alert alert-ok" style={{ margin: 0, maxWidth: 520 }}>
          <b>Lansman dönemi:</b> Tüm özellikler şu an ücretsiz. Paket değişikliği için SCE INNOVATION ekibiyle iletişime geçin; ödemeniz onaylandıktan sonra paketiniz aktif edilir.
        </div>
      </div>

      <div className="plan-grid">
        {plans.map((p) => (
          <div className={`plan-card${p.id === cur.id ? ' current' : ''}`} key={p.id}>
            <h4>{p.name} {p.id === cur.id && <span className="chip chip-approved" style={{ marginLeft: 6 }}>Aktif</span>}</h4>
            <div className="p">{p.price === null ? 'Teklif' : p.price === 0 ? 'Ücretsiz' : `${p.price.toLocaleString('tr-TR')} ₺`}{p.price ? <small style={{ fontSize: 13, color: '#5b6b82', fontWeight: 500 }}> /ay</small> : null}</div>
            <div style={{ color: '#5b6b82', fontSize: 13.5 }}>{p.description}</div>
            <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
        ))}
      </div>

      <div className="grid-2-1" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', marginTop: 18 }}>
        <div className="panel-card">
          <h3>Banka / havale bilgileri</h3>
          <dl className="kv">
            <dt>Hesap sahibi</dt><dd>{BANK.holder}</dd>
            <dt>Banka</dt><dd>{BANK.bank}</dd>
            <dt>Şube</dt><dd>{BANK.branch}</dd>
            <dt>IBAN</dt>
            <dd style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'ui-monospace, Consolas, monospace' }}>{BANK.iban}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard.writeText(BANK.iban.replace(/\s/g, '')); toast('IBAN kopyalandı'); }}>Kopyala</button>
            </dd>
            <dt>Hesap no</dt><dd>{BANK.account}</dd>
          </dl>
          <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>Açıklama kısmına <b>{me.company.name}</b> ve paket adını yazın. Dekontu WhatsApp destek hattına iletebilirsiniz.</p>
        </div>
        <div className="panel-card">
          <h3>İletişim</h3>
          <dl className="kv">
            <dt>Telefon</dt><dd><a href={CONTACT.phoneHref}>{CONTACT.phone}</a></dd>
            <dt>WhatsApp</dt><dd><a href={CONTACT.whatsappHref} target="_blank" rel="noreferrer">{CONTACT.whatsapp}</a></dd>
            <dt>E-posta</dt><dd><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></dd>
            <dt>Adres</dt><dd>{CONTACT.address}</dd>
          </dl>
        </div>
      </div>
    </>
  );
}
