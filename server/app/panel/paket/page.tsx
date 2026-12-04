'use client';

import { useEffect, useState } from 'react';
import { usePanel } from '@/components/PanelContext';
import { api, dt } from '@/lib/client';

interface Plan { id: string; name: string; price: number | null; stations: number | null; description: string; features: string[] }

export default function PlanPage() {
  const { me } = usePanel();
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
          <b>Lansman dönemi:</b> Tüm özellikler şu an ücretsiz. Paket değişikliği için SCE INNOVATION ekibiyle iletişime geçin.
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
    </>
  );
}
