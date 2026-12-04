'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { usePanel } from '@/components/PanelContext';
import { api, dt, money } from '@/lib/client';

interface Entry {
  id: string; kind: 'income' | 'expense'; amount: number; entry_date: string; category: string | null; description: string | null;
  company_id: string | null; company_name: string | null; created_by_name: string | null;
}
interface Data {
  year: number; entries: Entry[]; monthly: { month: number; income: number; expense: number }[];
  totals: { income: number; expense: number }; mrr: number; paid_companies: number;
}
interface Co { id: string; name: string }

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const CATS = {
  income: ['Paket ödemesi', 'Kurulum / eğitim', 'Özel geliştirme', 'Diğer gelir'],
  expense: ['Sunucu / Vercel', 'Veritabanı / Neon', 'Alan adı', 'Reklam / pazarlama', 'Personel', 'Muhasebe / vergi', 'Yazılım / lisans', 'Diğer gider'],
};
/** "1.990,50" ve "1990.50" ikisini de kabul eder */
const parseAmount = (s: string) => Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s.trim());
const today = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

export default function FinancePage() {
  const { me, toast } = usePanel();
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<Data | null>(null);
  const [companies, setCompanies] = useState<Co[]>([]);
  const [kindFilter, setKindFilter] = useState<'' | 'income' | 'expense'>('');
  const [form, setForm] = useState<{ kind: 'income' | 'expense'; amount: string; entry_date: string; category: string; description: string; company_id: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Data>(`/api/admin/finance?year=${year}`).then(setData).catch((e) => toast(e.message, true));
  }, [year, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api<{ companies: Co[] }>('/api/admin/companies').then((d) => setCompanies(d.companies)).catch(() => {});
  }, []);

  const list = useMemo(() => (data?.entries ?? []).filter((e) => !kindFilter || e.kind === kindFilter), [data, kindFilter]);

  if (!me.is_super_admin) return <div className="empty">Bu sayfa yalnızca SCE yöneticilerine açıktır.</div>;

  const open = (kind: 'income' | 'expense') =>
    setForm({ kind, amount: '', entry_date: today(), category: CATS[kind][0], description: '', company_id: '' });

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      await api('/api/admin/finance', {
        method: 'POST',
        body: { ...form, amount: parseAmount(form.amount), company_id: form.company_id || null },
      });
      toast(form.kind === 'income' ? 'Gelir kaydedildi' : 'Gider kaydedildi');
      setForm(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(e: Entry) {
    if (!confirm(`${money(e.amount)} tutarındaki kayıt silinsin mi?`)) return;
    try {
      await api(`/api/admin/finance/${e.id}`, { method: 'DELETE' });
      toast('Kayıt silindi');
      load();
    } catch (err) {
      toast((err as Error).message, true);
    }
  }

  const t = data?.totals;
  const net = t ? t.income - t.expense : 0;
  const max = Math.max(1, ...(data?.monthly ?? []).flatMap((m) => [m.income, m.expense]));
  const thisMonth = data?.monthly[new Date().getMonth()];

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Gelir ve gider</h1>
          <p>SCE FİŞ işletme defteri · paket ödemeleri ve masraflar.</p>
        </div>
        <div className="tools">
          <select className="select" style={{ width: 'auto' }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y}>{y}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={() => open('expense')}><Icon name="plus" size={15} /> Gider</button>
          <button className="btn btn-primary btn-sm" onClick={() => open('income')}><Icon name="plus" size={15} /> Gelir</button>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="lbl"><Icon name="trend" size={16} /> Gelir ({year})</div><div className="val amount-inc">{money(t?.income)}</div><div className="hint">Bu ay: {money(thisMonth?.income ?? 0)}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="wallet" size={16} /> Gider ({year})</div><div className="val amount-exp">{money(t?.expense)}</div><div className="hint">Bu ay: {money(thisMonth?.expense ?? 0)}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="chart" size={16} /> Net</div><div className={`val ${net >= 0 ? 'amount-inc' : 'amount-exp'}`}>{money(net)}</div><div className="hint">gelir − gider</div></div>
        <div className="kpi"><div className="lbl"><Icon name="crown" size={16} /> Aylık tekrarlayan (MRR)</div><div className="val">{money(data?.mrr)}</div><div className="hint">{data?.paid_companies ?? 0} ücretli şirket · KDV hariç</div></div>
      </div>

      <div className="panel-card" style={{ marginBottom: 16 }}>
        <h3>
          Aylık gelir / gider
          <span className="legend"><span><i style={{ background: '#17733f' }} />Gelir</span><span><i style={{ background: '#c0392b' }} />Gider</span></span>
        </h3>
        <div className="bars">
          {data?.monthly.map((m) => (
            <div className="bar" key={m.month}>
              <div className="pair">
                <div className={`b inc${m.income === 0 ? ' zero' : ''}`} style={{ height: `${Math.max(1.5, (m.income / max) * 100)}%` }} data-tip={`${MONTHS[m.month - 1]} gelir · ${money(m.income)}`} />
                <div className={`b exp${m.expense === 0 ? ' zero' : ''}`} style={{ height: `${Math.max(1.5, (m.expense / max) * 100)}%` }} data-tip={`${MONTHS[m.month - 1]} gider · ${money(m.expense)}`} />
              </div>
              <span>{MONTHS[m.month - 1]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="filters">
        <div className="seg">
          {([['', 'Tümü'], ['income', 'Gelirler'], ['expense', 'Giderler']] as const).map(([k, l]) => (
            <button key={k} className={kindFilter === k ? 'on' : ''} onClick={() => setKindFilter(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Tarih</th><th>Tür</th><th>Kategori</th><th>Açıklama</th><th>Şirket</th><th style={{ textAlign: 'right' }}>Tutar</th><th /></tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td>{dt(e.entry_date, false)}</td>
                  <td><span className={`chip ${e.kind === 'income' ? 'chip-approved' : 'chip-rejected'}`}>{e.kind === 'income' ? 'Gelir' : 'Gider'}</span></td>
                  <td>{e.category ?? '—'}</td>
                  <td className="muted">{e.description ?? '—'}</td>
                  <td>{e.company_name ?? '—'}</td>
                  <td className={`n ${e.kind === 'income' ? 'amount-inc' : 'amount-exp'}`}>{e.kind === 'income' ? '+' : '−'}{money(e.amount)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="icon-btn" title="Sil" aria-label="Sil" onClick={() => remove(e)}><Icon name="trash" size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && list.length === 0 && <div className="empty">{year} yılında kayıt yok. Sağ üstten gelir veya gider ekleyin.</div>}
          {!data && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {form && (
        <Modal
          title={form.kind === 'income' ? 'Gelir ekle' : 'Gider ekle'}
          onClose={() => setForm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Vazgeç</button>
            <button className="btn btn-primary" disabled={busy || !form.amount} onClick={save}>Kaydet</button>
          </>}
        >
          <div className="seg" style={{ marginBottom: 14 }}>
            <button className={form.kind === 'income' ? 'on' : ''} onClick={() => setForm({ ...form, kind: 'income', category: CATS.income[0] })}>Gelir</button>
            <button className={form.kind === 'expense' ? 'on' : ''} onClick={() => setForm({ ...form, kind: 'expense', category: CATS.expense[0] })}>Gider</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label>Tutar (₺)</label>
              <input className="input" inputMode="decimal" autoFocus value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0,00" />
            </div>
            <div className="field">
              <label>Tarih</label>
              <input className="input" type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>Kategori</label>
            <select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATS[form.kind].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>İlgili şirket (isteğe bağlı)</label>
            <select className="select" value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })}>
              <option value="">—</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Açıklama</label>
            <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="ör. Zincir paketi · Aralık ödemesi" />
          </div>
        </Modal>
      )}
    </>
  );
}
