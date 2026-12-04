'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { usePanel, isManager } from './PanelContext';
import { api, authedImage, dt, money, num, STATUS_LABELS, TYPE_LABELS } from '@/lib/client';

export interface Receipt {
  id: string;
  station_id: string;
  station_name: string | null;
  uploaded_by: string;
  uploader_name: string | null;
  receipt_type: string;
  status: string;
  source: string;
  receipt_number: string | null;
  vendor_name: string | null;
  vendor_tax_number: string | null;
  vehicle_plate: string | null;
  fuel_type: string | null;
  fuel_liters: number | null;
  unit_price: number | null;
  receipt_date: string | null;
  tax_amount: number | null;
  total_amount: number | null;
  possible_duplicate_of: string | null;
  rejection_reason: string | null;
  approved_at: string | null;
  created_at: string;
  ocr_text?: string | null;
}

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip chip-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function ReceiptRow({ r, onOpen }: { r: Receipt; onOpen: (id: string) => void }) {
  return (
    <tr className="click" onClick={() => onOpen(r.id)}>
      <td style={{ whiteSpace: 'nowrap' }}>{dt(r.receipt_date ?? r.created_at)}</td>
      <td>
        <div className="strong">{r.vendor_name ?? `${TYPE_LABELS[r.receipt_type]} fişi`}</div>
        <div className="muted">{[r.receipt_number && `No ${r.receipt_number}`, r.vehicle_plate].filter(Boolean).join(' · ') || '—'}</div>
      </td>
      <td><span className={`type-dot ${r.receipt_type}`}>{TYPE_LABELS[r.receipt_type]}</span></td>
      <td>{r.station_name}</td>
      <td>{r.uploader_name}</td>
      <td>
        <StatusChip status={r.status} />
        {r.possible_duplicate_of && r.status === 'pending_review' && <div className="muted" style={{ marginTop: 3 }}>Olası mükerrer</div>}
      </td>
      <td className="n strong">{money(r.total_amount)}</td>
    </tr>
  );
}

const toInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString();
  return d.slice(0, 16);
};

/** Fiş detay çekmecesi: fotoğraf, bilgiler, onay/ret, düzeltme */
export function ReceiptDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { me, toast, refreshPending } = usePanel();
  const [r, setR] = useState<Receipt | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    api<{ receipt: Receipt }>(`/api/receipts/${id}`).then((d) => setR(d.receipt)).catch((e) => toast(e.message, true));
    authedImage(`/api/receipts/${id}/image`)
      .then((u) => {
        url = u;
        setImg(u);
      })
      .catch(() => setImgErr(true));
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, onClose, toast]);

  async function remove() {
    if (!r || !confirm(`${money(r.total_amount)} tutarındaki fiş kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) return;
    setBusy(true);
    try {
      await api(`/api/receipts/${id}`, { method: 'DELETE' });
      toast('Fiş silindi');
      onChanged();
      refreshPending();
      onClose();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function patch(body: Record<string, unknown>, msg: string) {
    setBusy(true);
    try {
      const d = await api<{ receipt: Receipt }>(`/api/receipts/${id}`, { method: 'PATCH', body });
      setR(d.receipt);
      setEdit(null);
      toast(msg);
      onChanged();
      refreshPending();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  const reject = () => {
    const reason = prompt('Ret nedeni (ör. mükerrer, okunaksız):', r?.possible_duplicate_of ? 'Mükerrer' : '');
    if (reason === null) return;
    patch({ status: 'rejected', rejection_reason: reason }, 'Fiş reddedildi');
  };

  const startEdit = () => {
    if (!r) return;
    setEdit({
      receipt_type: r.receipt_type,
      receipt_date: toInput(r.receipt_date),
      receipt_number: r.receipt_number ?? '',
      vendor_name: r.vendor_name ?? '',
      vendor_tax_number: r.vendor_tax_number ?? '',
      vehicle_plate: r.vehicle_plate ?? '',
      fuel_type: r.fuel_type ?? '',
      fuel_liters: r.fuel_liters?.toString() ?? '',
      unit_price: r.unit_price?.toString() ?? '',
      tax_amount: r.tax_amount?.toString() ?? '',
      total_amount: r.total_amount?.toString() ?? '',
    });
  };

  const saveEdit = () => {
    if (!edit) return;
    const n = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
    patch(
      {
        receipt_type: edit.receipt_type,
        receipt_date: edit.receipt_date ? `${edit.receipt_date}:00+03:00` : null,
        receipt_number: edit.receipt_number,
        vendor_name: edit.vendor_name,
        vendor_tax_number: edit.vendor_tax_number,
        vehicle_plate: edit.vehicle_plate,
        fuel_type: edit.fuel_type,
        fuel_liters: n(edit.fuel_liters),
        unit_price: n(edit.unit_price),
        tax_amount: n(edit.tax_amount),
        total_amount: n(edit.total_amount),
      },
      'Fiş güncellendi',
    );
  };

  const manager = isManager(me);
  const draft = r?.status === 'draft';
  const canEdit = r && (manager ? r.status !== 'approved' : r.uploaded_by === me.user.id && ['draft', 'submitted', 'pending_review'].includes(r.status));
  const canDelete = r && (draft ? r.uploaded_by === me.user.id : manager && r.status !== 'approved');
  const review = manager && !draft;
  const F = (label: string, k: string, type = 'text') => (
    <div className="field">
      <label>{label}</label>
      <input className="input" type={type} value={edit?.[k] ?? ''} onChange={(e) => setEdit({ ...edit!, [k]: e.target.value })} />
    </div>
  );

  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>{edit ? 'Fişi düzelt' : 'Fiş detayı'}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat"><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer-body">
          {!r ? (
            <div className="empty">Yükleniyor…</div>
          ) : edit ? (
            <>
              <div className="field">
                <label>Tür</label>
                <select className="select" value={edit.receipt_type} onChange={(e) => setEdit({ ...edit, receipt_type: e.target.value })}>
                  <option value="fuel">Akaryakıt</option>
                  <option value="expense">Gider</option>
                  <option value="other">Diğer</option>
                </select>
              </div>
              <div className="row2">{F('Fiş tarihi', 'receipt_date', 'datetime-local')}{F('Fiş no', 'receipt_number')}</div>
              {F('Firma', 'vendor_name')}
              <div className="row2">{F('VKN / TCKN', 'vendor_tax_number')}{F('Plaka', 'vehicle_plate')}</div>
              {edit.receipt_type === 'fuel' && (
                <div className="row2">{F('Yakıt türü', 'fuel_type')}{F('Litre', 'fuel_liters')}</div>
              )}
              <div className="row2">{F('KDV (₺)', 'tax_amount')}{F('Genel toplam (₺)', 'total_amount')}</div>
              {edit.receipt_type === 'fuel' && F('Birim fiyat (₺)', 'unit_price')}
              <div className="actions-row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost" onClick={() => setEdit(null)} disabled={busy}>Vazgeç</button>
                <button className="btn btn-primary" onClick={saveEdit} disabled={busy}>Kaydet</button>
              </div>
            </>
          ) : (
            <>
              <div className="receipt-img" onClick={() => img && setZoom(true)}>
                {img ? <img src={img} alt="Fiş fotoğrafı" /> : <span style={{ color: '#8b98ab' }}>{imgErr ? 'Fotoğraf yüklenemedi' : 'Fotoğraf yükleniyor…'}</span>}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }}>
                <div className="big-amount">{money(r.total_amount)}</div>
                <StatusChip status={r.status} />
              </div>
              {r.possible_duplicate_of && (
                <div className="alert alert-err" style={{ marginTop: 12, background: '#fff4e5', color: '#8a4a07', borderColor: '#f6dcb5' }}>
                  Aynı fiş numarası ve tutarla başka bir kayıt var (olası mükerrer).
                </div>
              )}
              {r.rejection_reason && <div className="alert alert-err" style={{ marginTop: 12 }}>Ret nedeni: {r.rejection_reason}</div>}
              <dl className="dl">
                <dt>Tür</dt><dd>{TYPE_LABELS[r.receipt_type]}</dd>
                <dt>Fiş tarihi</dt><dd>{dt(r.receipt_date)}</dd>
                <dt>Fiş no</dt><dd>{r.receipt_number ?? '—'}</dd>
                <dt>Firma</dt><dd>{r.vendor_name ?? '—'}</dd>
                <dt>VKN / TCKN</dt><dd>{r.vendor_tax_number ?? '—'}</dd>
                {r.receipt_type === 'fuel' && (
                  <>
                    <dt>Plaka</dt><dd>{r.vehicle_plate ?? '—'}</dd>
                    <dt>Yakıt</dt><dd>{r.fuel_type ?? '—'}</dd>
                    <dt>Litre</dt><dd>{r.fuel_liters !== null ? `${num(r.fuel_liters, 3)} L` : '—'}</dd>
                    <dt>Birim fiyat</dt><dd>{r.unit_price !== null ? money(r.unit_price) : '—'}</dd>
                  </>
                )}
                <dt>KDV</dt><dd>{money(r.tax_amount)}</dd>
                <dt>İstasyon</dt><dd>{r.station_name}</dd>
                <dt>Ekleyen</dt><dd>{r.uploader_name}</dd>
                <dt>Kayıt zamanı</dt><dd>{dt(r.created_at)}</dd>
                <dt>Kaynak</dt><dd>{r.source.toUpperCase()}</dd>
              </dl>
              <div className="actions-row">
                {review && r.status !== 'approved' && (
                  <button className="btn btn-success" disabled={busy} onClick={() => patch({ status: 'approved' }, 'Fiş onaylandı')}>
                    <Icon name="check" size={16} /> Onayla
                  </button>
                )}
                {review && r.status !== 'approved' && r.status !== 'rejected' && (
                  <button className="btn btn-danger" disabled={busy} onClick={reject}><Icon name="x" size={16} /> Reddet</button>
                )}
                {review && (r.status === 'approved' || r.status === 'rejected') && (
                  <button className="btn btn-ghost" disabled={busy} onClick={() => patch({ status: 'submitted' }, 'Durum geri alındı')}>
                    {r.status === 'approved' ? 'Onayı geri al' : 'Reddi geri al'}
                  </button>
                )}
                {canEdit && <button className="btn btn-ghost" disabled={busy} onClick={startEdit}><Icon name="edit" size={16} /> Düzelt</button>}
                {canDelete && <button className="btn btn-ghost" style={{ color: '#b3261e' }} disabled={busy} onClick={remove}><Icon name="trash" size={16} /> Sil</button>}
              </div>
              {draft && <div className="alert alert-info" style={{ marginTop: 12 }}>Bu fiş sepette; mobil uygulamadan “Onaya gönder” denince yöneticiye düşer.</div>}
              {r.ocr_text && (
                <details style={{ marginTop: 20 }}>
                  <summary style={{ cursor: 'pointer', color: '#5b6b82', fontSize: 14 }}>Okunan ham metin</summary>
                  <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#f5f8fc', padding: 12, borderRadius: 10, marginTop: 8 }}>{r.ocr_text}</pre>
                </details>
              )}
            </>
          )}
        </div>
      </div>
      {zoom && img && (
        <div className="overlay center" style={{ background: 'rgba(0,0,0,.85)', zIndex: 95 }} onClick={(e) => { e.stopPropagation(); setZoom(false); }}>
          <img src={img} alt="Fiş" style={{ maxWidth: '95vw', maxHeight: '95vh', borderRadius: 8 }} />
        </div>
      )}
    </div>
  );
}
