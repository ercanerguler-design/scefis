'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { ConfirmDeleteModal, ResetPasswordModal } from '@/components/AdminShared';
import { usePanel } from '@/components/PanelContext';
import { ago, api, num, ROLE_LABELS } from '@/lib/client';

interface User {
  id: string; full_name: string; email: string; phone: string | null; is_active: boolean; role: string; role_label: string;
  last_login_at: string | null; receipt_count: number; stations: { id: string; name: string }[];
}
interface Form { id?: string; full_name: string; email: string; phone: string; password: string; role: string; station_ids: string[] }

export default function UsersPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<User[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [pwUser, setPwUser] = useState<User | null>(null);
  const [delUser, setDelUser] = useState<User | null>(null);

  const load = useCallback(() => {
    api<{ users: User[] }>('/api/users').then((d) => setItems(d.users)).catch((e) => toast(e.message, true));
  }, [toast]);
  useEffect(load, [load]);

  const genPw = () => {
    const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const a = new Uint32Array(10);
    crypto.getRandomValues(a);
    return Array.from(a, (x) => c[x % c.length]).join('');
  };

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      if (form.id) {
        await api(`/api/users/${form.id}`, {
          method: 'PATCH',
          body: { full_name: form.full_name, phone: form.phone, role: form.role, station_ids: form.station_ids, ...(form.password ? { password: form.password } : {}) },
        });
        toast(form.password ? 'Kullanıcı güncellendi, yeni şifre kaydedildi' : 'Kullanıcı güncellendi');
      } else {
        await api('/api/users', { method: 'POST', body: form });
        toast('Kullanıcı oluşturuldu. Giriş bilgilerini kendisine iletin.');
      }
      setForm(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(u: User) {
    if (u.is_active && !confirm(`${u.full_name} pasifleştirilsin mi? Uygulamaya giriş yapamaz; eklediği fişler korunur.`)) return;
    try {
      await api(`/api/users/${u.id}`, { method: 'PATCH', body: { is_active: !u.is_active } });
      toast(u.is_active ? 'Kullanıcı pasifleştirildi' : 'Kullanıcı yeniden aktif');
      load();
    } catch (e) {
      toast((e as Error).message, true);
    }
  }

  async function remove() {
    if (!delUser) return;
    setBusy(true);
    try {
      const r = await api<{ result: string }>(`/api/users/${delUser.id}`, { method: 'DELETE' });
      toast(r.result === 'closed'
        ? `${delUser.full_name} silindi. Eklediği fişler şirket kayıtlarında korunuyor.`
        : `${delUser.full_name} silindi`);
      setDelUser(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  const copyInfo = () => {
    if (!form) return;
    const text = `SCE FİŞ giriş bilgileriniz\nUygulama: ${location.origin}/#indir\nE-posta: ${form.email}\nŞifre: ${form.password}`;
    navigator.clipboard.writeText(text).then(() => toast('Giriş bilgileri kopyalandı'));
  };

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Kullanıcılar</h1>
          <p>Personel, istasyon müdürleri ve yöneticiler.</p>
        </div>
        <div className="tools">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setForm({ full_name: '', email: '', phone: '', password: genPw(), role: 'employee', station_ids: me.stations.slice(0, 1).map((s) => s.id) })}
          >
            <Icon name="plus" size={16} /> Yeni kullanıcı
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead><tr><th>Ad soyad</th><th>Rol</th><th>İstasyonlar</th><th style={{ textAlign: 'right' }}>Fiş</th><th>Son giriş</th><th>Durum</th><th /></tr></thead>
            <tbody>
              {items?.map((u) => (
                <tr key={u.id} style={{ opacity: u.is_active ? 1 : 0.6 }}>
                  <td><div className="strong">{u.full_name}</div><div className="muted">{u.email}</div></td>
                  <td>{u.role_label}</td>
                  <td className="muted" style={{ maxWidth: 240 }}>{u.role === 'company_admin' ? 'Tümü' : u.stations.map((s) => s.name).join(', ') || '—'}</td>
                  <td className="n">{num(u.receipt_count)}</td>
                  <td className="muted">{ago(u.last_login_at)}</td>
                  <td>{u.is_active ? <span className="chip chip-approved">Aktif</span> : <span className="chip chip-off">Pasif</span>}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setForm({ id: u.id, full_name: u.full_name, email: u.email, phone: u.phone ?? '', password: '', role: u.role, station_ids: u.stations.map((s) => s.id) })}
                    >
                      Düzenle
                    </button>{' '}
                    <button className="btn btn-ghost btn-sm" title="Şifresini değiştir" onClick={() => setPwUser(u)}><Icon name="key" size={14} /> Şifre</button>{' '}
                    {u.id !== me.user.id && (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => toggle(u)}>{u.is_active ? 'Pasifleştir' : 'Aktifleştir'}</button>{' '}
                        <button className="btn btn-danger btn-sm" title="Kullanıcıyı sil" onClick={() => setDelUser(u)}><Icon name="trash" size={14} /></button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {pwUser && (
        <ResetPasswordModal member={pwUser} endpoint={`/api/users/${pwUser.id}`} onClose={() => setPwUser(null)} onDone={load} />
      )}

      {delUser && (
        <ConfirmDeleteModal title="Kullanıcıyı sil" busy={busy} onCancel={() => setDelUser(null)} onConfirm={remove}>
          <p style={{ margin: '0 0 8px' }}><b>{delUser.full_name}</b><br /><span className="muted">{delUser.email}</span></p>
          <p className="muted" style={{ margin: 0 }}>
            {delUser.receipt_count > 0
              ? `Hesap kapatılır ve giriş yapamaz. Eklediği ${delUser.receipt_count} fiş şirket kayıtlarında kalır (muhasebe için silinmez). Sepetinde onaya gönderilmemiş fiş varsa onlar da korunur.`
              : 'Hesap tamamen silinir.'}
          </p>
        </ConfirmDeleteModal>
      )}

      {form && (
        <Modal
          title={form.id ? 'Kullanıcıyı düzenle' : 'Yeni kullanıcı'}
          onClose={() => setForm(null)}
          footer={<>
            {!form.id && <button className="btn btn-ghost" onClick={copyInfo} style={{ marginRight: 'auto' }}>Bilgileri kopyala</button>}
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Vazgeç</button>
            <button className="btn btn-primary" disabled={busy} onClick={save}>Kaydet</button>
          </>}
        >
          <div className="row2">
            <div className="field"><label>Ad soyad *</label><input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
            <div className="field"><label>Telefon</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div className="field">
            <label>E-posta *</label>
            <input className="input" type="email" disabled={Boolean(form.id)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="field">
            <label>{form.id ? 'Yeni şifre (boş bırakırsanız değişmez)' : 'Geçici şifre *'}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setForm({ ...form, password: genPw() })}>Üret</button>
            </div>
          </div>
          <div className="field">
            <label>Rol</label>
            <select className="select" value={form.role} disabled={form.id === me.user.id} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {form.role !== 'company_admin' && (
            <div className="field">
              <label>Yetkili olduğu istasyonlar</label>
              <div className="stations-pick">
                {me.stations.map((s) => (
                  <label className="check" key={s.id}>
                    <input
                      type="checkbox"
                      checked={form.station_ids.includes(s.id)}
                      onChange={(e) => setForm({ ...form, station_ids: e.target.checked ? [...form.station_ids, s.id] : form.station_ids.filter((x) => x !== s.id) })}
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
