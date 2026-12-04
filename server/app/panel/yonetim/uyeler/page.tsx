'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { ConfirmDeleteModal, ResetPasswordModal, type Member } from '@/components/AdminShared';
import { usePanel } from '@/components/PanelContext';
import { ago, api, dt, num } from '@/lib/client';

export default function MembersPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<Member[] | null>(null);
  const [q, setQ] = useState('');
  const [reset, setReset] = useState<Member | null>(null);
  const [del, setDel] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((search = '') => {
    api<{ users: Member[] }>(`/api/admin/users${search ? `?q=${encodeURIComponent(search)}` : ''}`)
      .then((d) => setItems(d.users))
      .catch((e) => toast(e.message, true));
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setTimeout(() => load(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q, load]);

  if (!me.is_super_admin) return <div className="empty">Bu sayfa yalnızca SCE yöneticilerine açıktır.</div>;

  async function toggle(m: Member) {
    try {
      await api(`/api/admin/users/${m.id}`, { method: 'PATCH', body: { is_active: !m.is_active } });
      toast(m.is_active ? `${m.full_name} pasifleştirildi` : `${m.full_name} aktifleştirildi`);
      load(q.trim());
    } catch (e) {
      toast((e as Error).message, true);
    }
  }

  async function remove() {
    if (!del) return;
    setBusy(true);
    try {
      const r = await api<{ result: string }>(`/api/admin/users/${del.id}`, { method: 'DELETE' });
      toast(r.result === 'closed' ? `${del.full_name} silindi (fişleri şirkette korunuyor)` : `${del.full_name} silindi`);
      setDel(null);
      load(q.trim());
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  const list = items ?? [];
  const active7 = list.filter((m) => m.last_login_at && Date.now() - Date.parse(m.last_login_at) < 7 * 864e5).length;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Tüm üyeler</h1>
          <p>Platformdaki bütün kullanıcılar. Şifre sıfırlayabilir, hesabı durdurabilir veya silebilirsiniz.</p>
        </div>
        <div className="tools"><button className="btn btn-ghost btn-sm" onClick={() => load(q.trim())}>Yenile</button></div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="lbl"><Icon name="users" size={16} /> Üye</div><div className="val">{num(list.length)}</div><div className="hint">{q ? 'arama sonucu' : 'toplam kayıtlı'}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="clock" size={16} /> Son 7 gün aktif</div><div className="val">{num(active7)}</div><div className="hint">giriş yapan kullanıcı</div></div>
        <div className="kpi"><div className="lbl"><Icon name="lock" size={16} /> Pasif</div><div className="val">{num(list.filter((m) => !m.is_active).length)}</div><div className="hint">giriş yapamaz</div></div>
        <div className="kpi"><div className="lbl"><Icon name="key" size={16} /> Şifre talebi</div><div className="val">{num(list.filter((m) => m.reset_requested).length)}</div><div className="hint">açık talep</div></div>
      </div>

      <div className="filters">
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: 10, color: '#8b98ab' }}><Icon name="search" size={17} /></span>
          <input className="input" style={{ width: '100%', paddingLeft: 38 }} placeholder="Ad, e-posta, telefon veya şirket ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Üye</th><th>Şirket</th><th>Rol</th><th style={{ textAlign: 'right' }}>Fiş</th><th>Son giriş</th><th>Kayıt</th><th /></tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id} style={{ opacity: m.is_active ? 1 : 0.55 }}>
                  <td>
                    <div className="strong">
                      {m.full_name}{' '}
                      {m.is_super_admin && <span className="chip chip-plan">SCE</span>}{' '}
                      {!m.is_active && <span className="chip chip-off">Pasif</span>}{' '}
                      {m.reset_requested && <span className="chip chip-pending_review">Şifre talebi</span>}
                    </div>
                    <div className="muted">{m.email}{m.phone ? ` · ${m.phone}` : ''}</div>
                  </td>
                  <td>{m.company_name ?? '—'}</td>
                  <td className="muted">{m.role_label}</td>
                  <td className="n">{num(m.receipt_count)}</td>
                  <td className="muted">{m.last_login_at ? ago(m.last_login_at) : 'Hiç'}</td>
                  <td className="muted">{dt(m.created_at, false)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setReset(m)}><Icon name="key" size={14} /> Şifre</button>{' '}
                    {m.id !== me.user.id && (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => toggle(m)}>{m.is_active ? 'Durdur' : 'Aktifleştir'}</button>{' '}
                        <button className="btn btn-danger btn-sm" title="Üyeyi sil" onClick={() => setDel(m)}><Icon name="trash" size={14} /></button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items && list.length === 0 && <div className="empty">Üye bulunamadı.</div>}
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {del && (
        <ConfirmDeleteModal title="Üyeyi sil" busy={busy} onCancel={() => setDel(null)} onConfirm={remove}>
          <p style={{ margin: '0 0 8px' }}><b>{del.full_name}</b> · {del.company_name ?? 'şirketsiz'}<br /><span className="muted">{del.email}</span></p>
          <p className="muted" style={{ margin: 0 }}>
            {del.receipt_count > 0
              ? `Hesap kapatılır, e-posta adresi serbest kalır. Eklediği ${del.receipt_count} fiş şirketinin kayıtlarında korunur.`
              : 'Hesap tamamen silinir.'}
          </p>
        </ConfirmDeleteModal>
      )}

      {reset && <ResetPasswordModal member={reset} onClose={() => setReset(null)} onDone={() => load(q.trim())} />}
    </>
  );
}
