'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { usePanel, isAdmin } from '@/components/PanelContext';
import { ReceiptDrawer, ReceiptRow, type Receipt } from '@/components/Receipts';
import { api, money, num } from '@/lib/client';

interface Daily {
  series: { day: string; count: number; total: number; fuel: number }[];
  by_station: { name: string; count: number; total: number }[];
  totals: { all_count: number; all_total: number; pending: number; flagged: number; slips: number; approved: number; submitted: number; rejected: number };
}
interface Stats { today: { total_count: number; fuel_count: number; expense_count: number; total_amount: number }; recent: Receipt[] }

export default function Overview() {
  const { me, toast } = usePanel();
  const [daily, setDaily] = useState<Daily | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(false);

  const load = () => {
    api<Daily>('/api/stats/daily?days=14').then(setDaily).catch((e) => toast(e.message, true));
    api<Stats>('/api/stats').then(setStats).catch(() => {});
  };
  useEffect(() => {
    load();
    setWelcome(new URLSearchParams(location.search).has('hosgeldin'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const max = Math.max(1, ...(daily?.series.map((s) => s.total) ?? [1]));
  const stMax = Math.max(1, ...(daily?.by_station.map((s) => s.total) ?? [1]));
  const last14 = daily?.series.reduce((a, s) => a + s.total, 0) ?? 0;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar';

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{greet}, {me.user.full_name.split(' ')[0]}</h1>
          <p>{me.company.name} · {me.stations.length} istasyon</p>
        </div>
        <div className="tools">
          <Link className="btn btn-ghost btn-sm" href="/panel/raporlar"><Icon name="download" size={16} /> Excel raporu</Link>
          <Link className="btn btn-primary btn-sm" href="/panel/fisler"><Icon name="receipt" size={16} /> Tüm fişler</Link>
        </div>
      </div>

      {welcome && isAdmin(me) && (
        <div className="alert alert-ok" style={{ marginBottom: 18 }}>
          <b>Hoş geldiniz!</b> Hesabınız hazır. Şimdi <Link href="/panel/istasyonlar" style={{ textDecoration: 'underline' }}>istasyonlarınızı</Link> ve{' '}
          <Link href="/panel/kullanicilar" style={{ textDecoration: 'underline' }}>personelinizi</Link> ekleyin, ardından personel Android uygulamasıyla giriş yapıp fiş taramaya başlasın.
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <div className="lbl"><Icon name="receipt" size={16} /> Bugün taranan</div>
          <div className="val">{num(stats?.today.total_count)}</div>
          <div className="hint">{num(stats?.today.fuel_count)} akaryakıt · {num(stats?.today.expense_count)} gider</div>
        </div>
        <div className="kpi">
          <div className="lbl"><Icon name="chart" size={16} /> Bugünkü tutar</div>
          <div className="val">{money(stats?.today.total_amount)}</div>
          <div className="hint">Son 14 gün: {money(last14)}</div>
        </div>
        <div className="kpi">
          <div className="lbl"><Icon name="clock" size={16} /> Kontrol bekleyen</div>
          <div className="val" style={{ color: (daily?.totals.pending ?? 0) > 0 ? '#b8650a' : undefined }}>{num(daily?.totals.pending)}</div>
          <div className="hint">
            <Link href="/panel/fisler?status=pending_review" style={{ color: '#0e8f99' }}>İncele →</Link>
            {(daily?.totals.flagged ?? 0) > 0 && (
              <>
                {' · '}
                <Link href="/panel/fisler?flagged=1" style={{ color: '#b3261e', fontWeight: 700 }}>⚠ {daily!.totals.flagged} şüpheli</Link>
              </>
            )}
          </div>
        </div>
        <div className="kpi">
          <div className="lbl"><Icon name="shield" size={16} /> Toplam arşiv</div>
          <div className="val">{num(daily?.totals.all_count)}</div>
          <div className="hint">{num(daily?.totals.approved)} onaylı · {money(daily?.totals.all_total)}</div>
        </div>
      </div>

      <div className="grid-2-1">
        <div className="panel-card">
          <h3>Son 14 gün <span className="muted" style={{ fontWeight: 500, fontSize: 13, color: '#8b98ab' }}>günlük tutar</span></h3>
          <div className="bars">
            {daily?.series.map((s) => (
              <div className="bar" key={s.day}>
                <div
                  className={`b${s.total === 0 ? ' zero' : ''}`}
                  style={{ height: `${Math.max(2, (s.total / max) * 100)}%` }}
                  data-tip={`${s.day.slice(8, 10)}.${s.day.slice(5, 7)} · ${s.count} fiş · ${money(s.total)}`}
                />
                <span>{s.day.slice(8, 10)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel-card">
          <h3>İstasyonlar <span style={{ fontWeight: 500, fontSize: 13, color: '#8b98ab' }}>14 gün</span></h3>
          {daily && daily.by_station.length === 0 && <div className="empty" style={{ padding: 24 }}>Henüz fiş yok</div>}
          {daily?.by_station.map((s) => (
            <div className="hbar" key={s.name}>
              <div className="top"><b>{s.name}</b><span>{money(s.total)}</span></div>
              <div className="track"><div className="fill" style={{ width: `${(s.total / stMax) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <div style={{ padding: '16px 18px 4px', display: 'flex', justifyContent: 'space-between' }}>
          <b style={{ color: '#0b1f3a' }}>Son işlemler</b>
          <Link href="/panel/fisler" style={{ color: '#0e8f99', fontSize: 14, fontWeight: 600 }}>Tümünü gör →</Link>
        </div>
        <div className="table-scroll">
          <table className="tbl">
            <thead><tr><th>Tarih</th><th>Firma</th><th>Tür</th><th>İstasyon</th><th>Personel</th><th>Durum</th><th style={{ textAlign: 'right' }}>Tutar</th></tr></thead>
            <tbody>
              {stats?.recent.map((r) => <ReceiptRow key={r.id} r={r} onOpen={setOpen} />)}
            </tbody>
          </table>
          {stats && stats.recent.length === 0 && (
            <div className="empty">
              Henüz fiş yok. Personeliniz Android uygulamasıyla ilk fişi taradığında burada görünecek.
            </div>
          )}
        </div>
      </div>

      {open && <ReceiptDrawer id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
}
