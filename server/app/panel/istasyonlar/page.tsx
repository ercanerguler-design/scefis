'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { usePanel } from '@/components/PanelContext';
import { api, num } from '@/lib/client';

interface Station { id: string; name: string; code: string | null; address: string | null; is_active: boolean; member_count: number; receipt_count: number }

export default function StationsPage() {
  const { toast, refreshMe } = usePanel();
  const [items, setItems] = useState<Station[] | null>(null);
  const [form, setForm] = useState<{ id?: string; name: string; code: string; address: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ stations: Station[] }>('/api/stations').then((d) => setItems(d.stations)).catch((e) => toast(e.message, true));
  }, [toast]);
  useEffect(load, [load]);

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      const body = { name: form.name, code: form.code, address: form.address };
      if (form.id) await api(`/api/stations/${form.id}`, { method: 'PATCH', body });
      else await api('/api/stations', { method: 'POST', body });
      toast(form.id ? 'İstasyon güncellendi' : 'İstasyon eklendi');
      setForm(null);
      load();
      refreshMe();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Station) {
    if (s.is_active && !confirm(`"${s.name}" pasifleştirilsin mi? Personel bu istasyona fiş ekleyemez; eski fişler korunur.`)) return;
    try {
      await api(`/api/stations/${s.id}`, { method: 'PATCH', body: { is_active: !s.is_active } });
      toast(s.is_active ? 'İstasyon pasifleştirildi' : 'İstasyon yeniden aktif');
      load();
      refreshMe();
    } catch (e) {
      toast((e as Error).message, true);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>İstasyonlar / şubeler</h1>
          <p>Fişlerin kaydedileceği istasyon ve şubeler.</p>
        </div>
        <div className="tools">
          <button className="btn btn-primary btn-sm" onClick={() => setForm({ name: '', code: '', address: '' })}><Icon name="plus" size={16} /> Yeni istasyon</button>
        </div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead><tr><th>İstasyon</th><th>Kod</th><th>Adres</th><th style={{ textAlign: 'right' }}>Kullanıcı</th><th style={{ textAlign: 'right' }}>Fiş</th><th>Durum</th><th /></tr></thead>
            <tbody>
              {items?.map((s) => (
                <tr key={s.id} style={{ opacity: s.is_active ? 1 : 0.6 }}>
                  <td className="strong">{s.name}</td>
                  <td>{s.code ?? '—'}</td>
                  <td className="muted">{s.address ?? '—'}</td>
                  <td className="n">{num(s.member_count)}</td>
                  <td className="n">{num(s.receipt_count)}</td>
                  <td>{s.is_active ? <span className="chip chip-approved">Aktif</span> : <span className="chip chip-off">Pasif</span>}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setForm({ id: s.id, name: s.name, code: s.code ?? '', address: s.address ?? '' })}>Düzenle</button>{' '}
                    <button className={`btn btn-sm ${s.is_active ? 'btn-danger' : 'btn-ghost'}`} onClick={() => toggle(s)}>{s.is_active ? 'Pasifleştir' : 'Aktifleştir'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items?.length === 0 && <div className="empty">Henüz istasyon yok.</div>}
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {form && (
        <Modal
          title={form.id ? 'İstasyonu düzenle' : 'Yeni istasyon / şube'}
          onClose={() => setForm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Vazgeç</button>
            <button className="btn btn-primary" disabled={busy || !form.name.trim()} onClick={save}>Kaydet</button>
          </>}
        >
          <div className="field"><label>Ad *</label><input className="input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ankara Merkez" /></div>
          <div className="field"><label>Kod</label><input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="ANK01" /></div>
          <div className="field"><label>Adres</label><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        </Modal>
      )}
    </>
  );
}
