'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { usePanel } from '@/components/PanelContext';
import { api } from '@/lib/client';

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function ReportsPage() {
  const { me, toast } = usePanel();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [stations, setStations] = useState<string[]>([]);
  const [type, setType] = useState('');
  const [approvedOnly, setApprovedOnly] = useState(false);
  const [busy, setBusy] = useState(false);

  const quick = (days: number) => {
    setFrom(iso(new Date(Date.now() - (days - 1) * 86400000)));
    setTo(iso(new Date()));
  };
  const lastMonth = () => {
    setFrom(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
    setTo(iso(new Date(now.getFullYear(), now.getMonth(), 0)));
  };

  async function run() {
    setBusy(true);
    try {
      const d = await api<{ url: string }>('/api/exports', {
        method: 'POST',
        body: {
          from, to,
          station_ids: stations.length ? stations : undefined,
          receipt_type: type || undefined,
          status: approvedOnly ? 'approved' : undefined,
        },
      });
      location.href = d.url;
      toast('Excel dosyası indiriliyor…');
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Excel raporları</h1>
          <p>Muhasebeye hazır, özet sayfalarıyla birlikte tek dosya.</p>
        </div>
      </div>

      <div className="grid-2-1">
        <div className="panel-card">
          <h3>Rapor ayarları</h3>
          <div className="row2">
            <div className="field"><label>Başlangıç</label><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="field"><label>Bitiş</label><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </div>
          <div className="actions-row" style={{ marginTop: -4, marginBottom: 16 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => quick(1)}>Bugün</button>
            <button className="btn btn-ghost btn-sm" onClick={() => quick(7)}>Son 7 gün</button>
            <button className="btn btn-ghost btn-sm" onClick={() => quick(30)}>Son 30 gün</button>
            <button className="btn btn-ghost btn-sm" onClick={lastMonth}>Geçen ay</button>
          </div>
          {me.stations.length > 1 && (
            <div className="field">
              <label>İstasyonlar {stations.length === 0 ? '(tümü)' : `(${stations.length} seçili)`}</label>
              <div className="stations-pick">
                {me.stations.map((s) => (
                  <label className="check" key={s.id}>
                    <input
                      type="checkbox"
                      checked={stations.includes(s.id)}
                      onChange={(e) => setStations(e.target.checked ? [...stations, s.id] : stations.filter((x) => x !== s.id))}
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="row2">
            <div className="field">
              <label>Fiş türü</label>
              <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Tümü</option>
                <option value="fuel">Akaryakıt</option>
                <option value="expense">Gider</option>
              </select>
            </div>
            <div className="field" style={{ alignSelf: 'end' }}>
              <label className="check" style={{ padding: '11px 0' }}>
                <input type="checkbox" checked={approvedOnly} onChange={(e) => setApprovedOnly(e.target.checked)} /> Yalnızca onaylı fişler
              </label>
            </div>
          </div>
          <button className="btn btn-primary" onClick={run} disabled={busy} style={{ marginTop: 6 }}>
            <Icon name="download" size={18} /> {busy ? 'Hazırlanıyor…' : 'Excel oluştur ve indir'}
          </button>
        </div>
        <div className="panel-card">
          <h3>Dosyanın içeriği</h3>
          {[
            ['Tüm Fişler', 'Her fiş ayrı satırda, tüm alanlarıyla'],
            ['Akaryakıt', 'Plaka, yakıt türü, litre ve birim fiyat'],
            ['Giderler', 'Alış ve gider fişleri'],
            ['İstasyon Özeti', 'Şube bazında toplamlar ve KDV'],
            ['Personel Özeti', 'Kim kaç fiş ekledi'],
            ['Günlük Özet', 'Gün gün fiş sayısı ve tutar'],
          ].map(([t, d]) => (
            <div key={t} style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
              <span style={{ color: '#1e9e5a', marginTop: 2 }}><Icon name="sheet" size={18} /></span>
              <div><b style={{ color: '#0b1f3a' }}>{t}</b><div style={{ color: '#5b6b82', fontSize: 14 }}>{d}</div></div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
