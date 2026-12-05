'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { usePanel, isManager } from '@/components/PanelContext';
import { api, dt, money, num } from '@/lib/client';

interface Vehicle {
  plate: string | null;
  count: number;
  liters: number;
  total: number;
  avg_price: number | null;
  fuels: string | null;
  first_at: string;
  last_at: string;
  flagged: number;
  stations: number;
}

const iso = (d: Date) => new Date(d.getTime() + 3 * 3600e3).toISOString().slice(0, 10);

export default function VehiclesPage() {
  const { me, toast } = usePanel();
  const [from, setFrom] = useState(iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(iso(new Date()));
  const [station, setStation] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ vehicles: Vehicle[]; totals: { count: number; liters: number; total: number; vehicles: number } } | null>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams({ from, to });
    if (station) p.set('station_id', station);
    api<typeof data & object>(`/api/reports/vehicles?${p}`).then(setData).catch((e) => toast(e.message, true));
  }, [from, to, station, toast]);
  useEffect(load, [load]);

  if (!isManager(me)) return <div className="empty">Bu sayfa yöneticiler içindir.</div>;
  const list = (data?.vehicles ?? []).filter((v) => !q || (v.plate ?? '').replace(/\s/g, '').includes(q.toUpperCase().replace(/\s/g, '')));
  const max = Math.max(1, ...list.map((v) => v.total));

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Araçlar</h1>
          <p>Plaka bazında yakıt tüketimi: kaç kez, kaç litre, ne kadar.</p>
        </div>
      </div>
      <div className="filters">
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: 10, color: '#8b98ab' }}><Icon name="search" size={17} /></span>
          <input className="input" style={{ width: '100%', paddingLeft: 38 }} placeholder="Plaka ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {me.stations.length > 1 && (
          <select className="select" value={station} onChange={(e) => setStation(e.target.value)}>
            <option value="">Tüm istasyonlar</option>
            {me.stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      <div className="kpis">
        <div className="kpi"><div className="lbl"><Icon name="car" size={16} /> Araç</div><div className="val">{num(data?.totals.vehicles)}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="fuel" size={16} /> Dolum</div><div className="val">{num(data?.totals.count)}</div></div>
        <div className="kpi"><div className="lbl">Toplam litre</div><div className="val">{num(data?.totals.liters, 1)}</div></div>
        <div className="kpi"><div className="lbl">Toplam tutar</div><div className="val">{money(data?.totals.total)}</div></div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Plaka</th><th style={{ textAlign: 'right' }}>Dolum</th><th style={{ textAlign: 'right' }}>Litre</th>
                <th style={{ textAlign: 'right' }}>Ort. ₺/L</th><th>Yakıt</th><th>Son dolum</th><th>Uyarı</th>
                <th style={{ textAlign: 'right', minWidth: 180 }}>Tutar</th>
              </tr>
            </thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.plate ?? '-'}>
                  <td className="strong">
                    {v.plate ? <Link href={`/panel/fisler?plate=${encodeURIComponent(v.plate)}`} style={{ color: '#0b1f3a' }}>{v.plate}</Link> : <span className="muted">Plakasız fişler</span>}
                  </td>
                  <td className="n">{v.count}</td>
                  <td className="n">{num(v.liters, 2)}</td>
                  <td className="n">{v.avg_price ? money(v.avg_price) : '—'}</td>
                  <td>{v.fuels ?? '—'}</td>
                  <td>{dt(v.last_at, false)}</td>
                  <td>{v.flagged ? <span className="flag-mini">⚠ {v.flagged}</span> : <span className="muted">—</span>}</td>
                  <td className="n">
                    <div className="strong">{money(v.total)}</div>
                    <div className="hbar" style={{ margin: '4px 0 0' }}><div className="track"><div className="fill" style={{ width: `${(v.total / max) * 100}%` }} /></div></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && list.length === 0 && <div className="empty">Bu dönemde akaryakıt fişi yok.</div>}
          {!data && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>
    </>
  );
}
