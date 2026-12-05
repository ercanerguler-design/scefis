'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { usePanel } from '@/components/PanelContext';
import { ReceiptDrawer, ReceiptRow, type Receipt } from '@/components/Receipts';
import { api, money } from '@/lib/client';

const PAGE = 25;

export default function ReceiptsPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<Receipt[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ q: '', type: '', doc_kind: '', status: '', flagged: '', station_id: '', from: '', to: '', plate: '' });
  const [q, setQ] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const s = sp.get('status');
    if (s) setF((x) => ({ ...x, status: s }));
    if (sp.get('flagged') === '1') setF((x) => ({ ...x, flagged: '1' }));
    const pl = sp.get('plate');
    if (pl) setF((x) => ({ ...x, plate: pl }));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q })), 400);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    setLoading(true);
    const p = new URLSearchParams({ limit: String(PAGE), offset: String(page * PAGE) });
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    api<{ receipts: Receipt[]; has_more: boolean }>(`/api/receipts?${p}`)
      .then((d) => {
        setItems(d.receipts);
        setHasMore(d.has_more);
      })
      .catch((e) => toast(e.message, true))
      .finally(() => setLoading(false));
  }, [f, page, toast]);

  useEffect(load, [load]);
  useEffect(() => setPage(0), [f]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const pageTotal = items.reduce((a, r) => a + (r.total_amount ?? 0), 0);

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Fişler</h1>
          <p>Tüm taranan fişler, fotoğrafları ve onay durumları.</p>
        </div>
        <div className="tools">
          <button className="btn btn-ghost btn-sm" onClick={load}>Yenile</button>
        </div>
      </div>

      <div className="filters">
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: 10, color: '#8b98ab' }}><Icon name="search" size={17} /></span>
          <input className="input" style={{ width: '100%', paddingLeft: 38 }} placeholder="Fiş no, firma veya plaka ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="select" value={f.type} onChange={set('type')}>
          <option value="">Tüm türler</option>
          <option value="fuel">Akaryakıt</option>
          <option value="expense">Gider</option>
          <option value="other">Diğer</option>
        </select>
        <select className="select" value={f.doc_kind} onChange={set('doc_kind')}>
          <option value="">Tüm belgeler</option>
          <option value="receipt">Fiş</option>
          <option value="invoice">Fatura</option>
          <option value="slip">Banka slibi</option>
        </select>
        <select className="select" value={f.status} onChange={set('status')}>
          <option value="">Tüm durumlar</option>
          <option value="pending_review">Kontrol bekleyen</option>
          <option value="submitted">Onay bekliyor</option>
          <option value="approved">Onaylı</option>
          <option value="rejected">Reddedilen</option>
        </select>
        {me.stations.length > 1 && (
          <select className="select" value={f.station_id} onChange={set('station_id')}>
            <option value="">Tüm istasyonlar</option>
            {me.stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button
          className={`btn btn-sm ${f.flagged ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setF({ ...f, flagged: f.flagged ? '' : '1' })}
          title="Uyarı verilen (şüpheli) fişler"
        >
          <Icon name="alert" size={15} /> Şüpheli
        </button>
        {f.plate && (
          <button className="btn btn-ghost btn-sm" onClick={() => setF({ ...f, plate: '' })} title="Plaka filtresini kaldır">
            Plaka: {f.plate} ✕
          </button>
        )}
        <input className="input" type="date" value={f.from} onChange={set('from')} title="Başlangıç" />
        <input className="input" type="date" value={f.to} onChange={set('to')} title="Bitiş" />
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead><tr><th>Tarih</th><th>Firma</th><th>Tür</th><th>İstasyon</th><th>Personel</th><th>Durum</th><th style={{ textAlign: 'right' }}>Tutar</th></tr></thead>
            <tbody>{items.map((r) => <ReceiptRow key={r.id} r={r} onOpen={setOpen} />)}</tbody>
          </table>
          {!loading && items.length === 0 && <div className="empty">Bu filtreye uygun fiş bulunamadı.</div>}
          {loading && items.length === 0 && <div className="empty">Yükleniyor…</div>}
        </div>
        <div className="pager">
          <span>Sayfa {page + 1} · bu sayfada {items.length} fiş · {money(pageTotal)}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>← Önceki</button>
            <button className="btn btn-ghost btn-sm" disabled={!hasMore} onClick={() => setPage(page + 1)}>Sonraki →</button>
          </span>
        </div>
      </div>

      {open && <ReceiptDrawer id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
}
