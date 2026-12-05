'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { usePanel, isManager } from './PanelContext';
import { api, authedImage, DOC_KIND_LABELS, dt, money, num, PAYMENT_LABELS, STATUS_LABELS, TYPE_LABELS } from '@/lib/client';

export interface Flag { code: string; level: 'info' | 'warn' | 'danger'; message: string }
export interface AiChange { field: string; label: string; from: unknown; to: unknown; applied: boolean }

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
  doc_kind: 'receipt' | 'invoice' | 'slip';
  payment_method: string | null;
  bank_name: string | null;
  card_last4: string | null;
  approval_code: string | null;
  matched_receipt_id: string | null;
  matched_slip_id: string | null;
  ai_status: 'pending' | 'done' | 'error' | 'skipped' | null;
  ai_at: string | null;
  ai_changes: AiChange[];
  ai_confidence: string | null;
  flags: Flag[];
}

const warnings = (r: Receipt) => (r.flags ?? []).filter((f) => f.level !== 'info');

/** Yapay zekâ okuma durumu rozeti */
export function AiBadge({ r }: { r: Receipt }) {
  if (r.ai_status === 'pending') return <span className="chip chip-ai">Yapay zekâ okuyor…</span>;
  if (r.ai_status === 'error') return <span className="chip chip-ai-err">Yapay zekâ okuyamadı</span>;
  if (r.ai_status !== 'done') return null;
  const fixed = (r.ai_changes ?? []).filter((c) => c.applied).length;
  return <span className="chip chip-ai-ok">{fixed ? `✓ Yapay zekâ ${fixed} alanı düzeltti` : '✓ Yapay zekâ doğruladı'}</span>;
}

function fmtVal(field: string, v: unknown) {
  if (v === null || v === undefined || v === '') return '—';
  if (['total_amount', 'tax_amount', 'unit_price'].includes(field)) return money(Number(v));
  if (field === 'fuel_liters') return `${num(Number(v), 3)} L`;
  if (field === 'receipt_date') return dt(String(v));
  if (field === 'doc_kind') return DOC_KIND_LABELS[String(v)] ?? String(v);
  if (field === 'payment_method') return PAYMENT_LABELS[String(v)] ?? String(v);
  if (field === 'receipt_type') return TYPE_LABELS[String(v)] ?? String(v);
  return String(v);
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
        <div className="muted">
          {[r.receipt_number && `No ${r.receipt_number}`, r.vehicle_plate, r.bank_name].filter(Boolean).join(' · ') || '—'}
        </div>
      </td>
      <td>
        <span className={`type-dot ${r.receipt_type}`}>{TYPE_LABELS[r.receipt_type]}</span>
        {r.doc_kind && r.doc_kind !== 'receipt' && <div className="muted" style={{ marginTop: 3 }}>{DOC_KIND_LABELS[r.doc_kind]}</div>}
      </td>
      <td>{r.station_name}</td>
      <td>{r.uploader_name}</td>
      <td>
        <StatusChip status={r.status} />
        {warnings(r).length > 0 && (
          <div className={`flag-mini ${warnings(r).some((f) => f.level === 'danger') ? 'danger' : ''}`} title={warnings(r).map((f) => f.message).join('\n')}>
            ⚠ {warnings(r).length} uyarı
          </div>
        )}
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
      doc_kind: r.doc_kind ?? 'receipt',
      payment_method: r.payment_method ?? '',
      bank_name: r.bank_name ?? '',
      card_last4: r.card_last4 ?? '',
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
        doc_kind: edit.doc_kind,
        payment_method: edit.payment_method || null,
        bank_name: edit.bank_name,
        card_last4: edit.card_last4,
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

  async function reread() {
    setBusy(true);
    try {
      const d = await api<{ receipt: Receipt }>(`/api/receipts/${id}/ai`, { method: 'POST' });
      setR(d.receipt);
      toast('Yapay zekâ fişi yeniden okudu');
      onChanged();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  // Yapay zekâ okuması sürüyorsa birkaç saniyede bir yenile
  useEffect(() => {
    if (r?.ai_status !== 'pending') return;
    const t = setTimeout(() => {
      api<{ receipt: Receipt }>(`/api/receipts/${id}`).then((d) => setR(d.receipt)).catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [r, id]);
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
              <div className="row2">
                <div className="field">
                  <label>Belge</label>
                  <select className="select" value={edit.doc_kind} onChange={(e) => setEdit({ ...edit, doc_kind: e.target.value })}>
                    <option value="receipt">Fiş</option>
                    <option value="invoice">Fatura</option>
                    <option value="slip">Banka slibi</option>
                  </select>
                </div>
                <div className="field">
                  <label>Tür</label>
                  <select className="select" value={edit.receipt_type} onChange={(e) => setEdit({ ...edit, receipt_type: e.target.value })}>
                    <option value="fuel">Akaryakıt</option>
                    <option value="expense">Gider</option>
                    <option value="other">Diğer</option>
                  </select>
                </div>
              </div>
              <div className="row2">{F('Fiş tarihi', 'receipt_date', 'datetime-local')}{F('Fiş no', 'receipt_number')}</div>
              {F('Firma', 'vendor_name')}
              <div className="row2">{F('VKN / TCKN', 'vendor_tax_number')}{F('Plaka', 'vehicle_plate')}</div>
              {edit.receipt_type === 'fuel' && (
                <div className="row2">{F('Yakıt türü', 'fuel_type')}{F('Litre', 'fuel_liters')}</div>
              )}
              <div className="row2">{F('KDV (₺)', 'tax_amount')}{F('Genel toplam (₺)', 'total_amount')}</div>
              {edit.receipt_type === 'fuel' && F('Birim fiyat (₺)', 'unit_price')}
              <div className="row2">
                <div className="field">
                  <label>Ödeme</label>
                  <select className="select" value={edit.payment_method} onChange={(e) => setEdit({ ...edit, payment_method: e.target.value })}>
                    <option value="">Belirtilmedi</option>
                    <option value="cash">Nakit</option>
                    <option value="card">Kart</option>
                    <option value="mixed">Nakit + kart</option>
                  </select>
                </div>
                {F('Banka', 'bank_name')}
              </div>
              {F('Kart son 4 hane', 'card_last4')}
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
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                {r.doc_kind !== 'receipt' && <span className="chip chip-doc">{DOC_KIND_LABELS[r.doc_kind]}</span>}
                <AiBadge r={r} />
              </div>
              {(r.flags ?? []).length > 0 && (
                <ul className="flag-list">
                  {r.flags.map((f) => (
                    <li key={f.code} className={`flag flag-${f.level}`}>{f.message}</li>
                  ))}
                </ul>
              )}
              {(r.ai_changes ?? []).some((c) => c.applied) && (
                <details className="ai-changes" open>
                  <summary>Yapay zekânın düzelttiği alanlar</summary>
                  <table>
                    <tbody>
                      {r.ai_changes.filter((c) => c.applied).map((c) => (
                        <tr key={c.field}>
                          <td>{c.label}</td>
                          <td className="muted"><s>{fmtVal(c.field, c.from)}</s></td>
                          <td className="strong">{fmtVal(c.field, c.to)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
              {r.rejection_reason && <div className="alert alert-err" style={{ marginTop: 12 }}>Ret nedeni: {r.rejection_reason}</div>}
              <dl className="dl">
                <dt>Belge</dt><dd>{DOC_KIND_LABELS[r.doc_kind] ?? 'Fiş'}</dd>
                <dt>Tür</dt><dd>{TYPE_LABELS[r.receipt_type]}</dd>
                <dt>Fiş tarihi</dt><dd>{dt(r.receipt_date)}</dd>
                <dt>Fiş no</dt><dd>{r.receipt_number ?? '—'}</dd>
                <dt>Firma</dt><dd>{r.vendor_name ?? '—'}</dd>
                <dt>VKN / TCKN</dt><dd>{r.vendor_tax_number ?? '—'}</dd>
                {(r.receipt_type === 'fuel' || r.vehicle_plate) && (<><dt>Plaka</dt><dd>{r.vehicle_plate ?? '—'}</dd></>)}
                {r.receipt_type === 'fuel' && (
                  <>
                    <dt>Yakıt</dt><dd>{r.fuel_type ?? '—'}</dd>
                    <dt>Litre</dt><dd>{r.fuel_liters !== null ? `${num(r.fuel_liters, 3)} L` : '—'}</dd>
                    <dt>Birim fiyat</dt><dd>{r.unit_price !== null ? money(r.unit_price) : '—'}</dd>
                  </>
                )}
                <dt>KDV</dt><dd>{money(r.tax_amount)}</dd>
                <dt>Ödeme</dt><dd>{r.payment_method ? PAYMENT_LABELS[r.payment_method] : '—'}</dd>
                {(r.bank_name || r.card_last4) && (
                  <>
                    <dt>Banka</dt>
                    <dd>{[r.bank_name, r.card_last4 && `**** ${r.card_last4}`, r.approval_code && `Onay ${r.approval_code}`].filter(Boolean).join(' · ')}</dd>
                  </>
                )}
                {r.matched_receipt_id && (<><dt>Eşleşen fiş</dt><dd>Bu slip bir fişle eşleşti</dd></>)}
                {r.matched_slip_id && (<><dt>Banka slibi</dt><dd>Eşleşen slip var ✓</dd></>)}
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
                {canEdit && r.ai_status !== 'skipped' && (
                  <button className="btn btn-ghost" disabled={busy || r.ai_status === 'pending'} onClick={reread}>
                    <Icon name="refresh" size={16} /> Yeniden oku
                  </button>
                )}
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
