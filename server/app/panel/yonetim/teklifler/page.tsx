'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { usePanel } from '@/components/PanelContext';
import { ago, api, dt, num } from '@/lib/client';

type Status = 'new' | 'contacted' | 'won' | 'lost';
interface Lead {
  id: string; full_name: string; company_name: string | null; phone: string; email: string | null; city: string | null;
  station_count: number | null; message: string | null; status: Status; note: string | null; created_at: string;
}
const ST: Record<Status, [string, string]> = {
  new: ['Yeni', 'chip-pending_review'],
  contacted: ['Görüşüldü', 'chip-submitted'],
  won: ['Müşteri oldu', 'chip-approved'],
  lost: ['Olumsuz', 'chip-off'],
};
const waLink = (phone: string) => {
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('0')) d = '9' + d;
  else if (d.length === 10) d = '90' + d;
  return `https://wa.me/${d}`;
};

export default function LeadsPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<Lead[] | null>(null);
  const [filter, setFilter] = useState<'' | Status>('');
  const [edit, setEdit] = useState<{ l: Lead; status: Status; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ leads: Lead[] }>('/api/admin/leads').then((d) => setItems(d.leads)).catch((e) => toast(e.message, true));
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  const list = useMemo(() => (items ?? []).filter((l) => !filter || l.status === filter), [items, filter]);

  if (!me.is_super_admin) return <div className="empty">Bu sayfa yalnızca SCE yöneticilerine açıktır.</div>;

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      await api(`/api/admin/leads/${edit.l.id}`, { method: 'PATCH', body: { status: edit.status, note: edit.note } });
      toast('Talep güncellendi');
      setEdit(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  async function remove(l: Lead) {
    if (!confirm(`${l.full_name} talebi silinsin mi?`)) return;
    try {
      await api(`/api/admin/leads/${l.id}`, { method: 'DELETE' });
      toast('Talep silindi');
      setEdit(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    }
  }

  const count = (s: Status) => (items ?? []).filter((l) => l.status === s).length;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Teklif talepleri</h1>
          <p>Web sitesindeki teklif formundan gelen talepler. Arayın, durumu işaretleyin.</p>
        </div>
        <div className="tools"><button className="btn btn-ghost btn-sm" onClick={load}>Yenile</button></div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="lbl"><Icon name="bolt" size={16} /> Yeni</div><div className="val">{num(count('new'))}</div><div className="hint">aranmayı bekliyor</div></div>
        <div className="kpi"><div className="lbl"><Icon name="phone" size={16} /> Görüşüldü</div><div className="val">{num(count('contacted'))}</div><div className="hint">süreçte</div></div>
        <div className="kpi"><div className="lbl"><Icon name="check" size={16} /> Müşteri oldu</div><div className="val">{num(count('won'))}</div><div className="hint">kazanılan</div></div>
        <div className="kpi"><div className="lbl"><Icon name="chart" size={16} /> Dönüşüm</div><div className="val">{items?.length ? `%${Math.round((count('won') / items.length) * 100)}` : '—'}</div><div className="hint">{num(items?.length ?? 0)} talep</div></div>
      </div>

      <div className="filters">
        <div className="seg">
          {([['', 'Tümü'], ['new', 'Yeni'], ['contacted', 'Görüşüldü'], ['won', 'Müşteri'], ['lost', 'Olumsuz']] as const).map(([k, l]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Kişi</th><th>Şirket</th><th>İletişim</th><th style={{ textAlign: 'right' }}>İstasyon</th><th>Geliş</th><th>Durum</th><th /></tr>
            </thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id}>
                  <td>
                    <div className="strong">{l.full_name}</div>
                    {l.message && <div className="muted" style={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={l.message}>{l.message}</div>}
                  </td>
                  <td>{l.company_name ?? '—'}<div className="muted">{l.city ?? ''}</div></td>
                  <td>
                    <a href={`tel:${l.phone}`}>{l.phone}</a>
                    {l.email && <div className="muted"><a href={`mailto:${l.email}`}>{l.email}</a></div>}
                  </td>
                  <td className="n">{l.station_count ?? '—'}</td>
                  <td className="muted" title={dt(l.created_at)}>{ago(l.created_at)}</td>
                  <td><span className={`chip ${ST[l.status][1]}`}>{ST[l.status][0]}</span></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <a className="btn btn-ghost btn-sm" href={waLink(l.phone)} target="_blank" rel="noreferrer">WhatsApp</a>{' '}
                    <button className="btn btn-primary btn-sm" onClick={() => setEdit({ l, status: l.status, note: l.note ?? '' })}>Durum</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items && list.length === 0 && <div className="empty">Talep yok.</div>}
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {edit && (
        <Modal
          title={edit.l.full_name}
          onClose={() => setEdit(null)}
          footer={<>
            <button className="btn btn-danger" style={{ marginRight: 'auto' }} onClick={() => remove(edit.l)}>Sil</button>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Vazgeç</button>
            <button className="btn btn-primary" disabled={busy} onClick={save}>Kaydet</button>
          </>}
        >
          <dl className="kv" style={{ marginBottom: 16 }}>
            <dt>Şirket</dt><dd>{edit.l.company_name ?? '—'}</dd>
            <dt>Telefon</dt><dd><a href={`tel:${edit.l.phone}`}>{edit.l.phone}</a></dd>
            <dt>E-posta</dt><dd>{edit.l.email ?? '—'}</dd>
            <dt>Şehir</dt><dd>{edit.l.city ?? '—'}</dd>
            <dt>İstasyon</dt><dd>{edit.l.station_count ?? '—'}</dd>
            <dt>Mesaj</dt><dd style={{ fontWeight: 500, whiteSpace: 'pre-wrap' }}>{edit.l.message ?? '—'}</dd>
          </dl>
          <div className="field">
            <label>Durum</label>
            <div className="seg">
              {(Object.keys(ST) as Status[]).map((s) => (
                <button key={s} className={edit.status === s ? 'on' : ''} onClick={() => setEdit({ ...edit, status: s })}>{ST[s][0]}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Görüşme notu</label>
            <textarea className="textarea" rows={3} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="Ne konuşuldu, ne zaman tekrar aranacak…" />
          </div>
        </Modal>
      )}
    </>
  );
}
