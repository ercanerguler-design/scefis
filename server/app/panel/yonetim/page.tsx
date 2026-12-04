'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { usePanel } from '@/components/PanelContext';
import { ago, api, dt, num } from '@/lib/client';
import { ConfirmDeleteModal, genPassword } from '@/components/AdminShared';

interface Company {
  id: string; name: string; phone: string | null; city: string | null; sector: string | null; notes: string | null; is_active: boolean;
  plan: string; plan_expires_at: string | null; created_at: string; admin_name: string | null; admin_email: string | null;
  station_count: number; user_count: number; receipt_count: number; receipts_30d: number; last_receipt_at: string | null; last_login_at: string | null;
  plan_info: { name: string; expired: boolean };
}
interface Overview { totals: { companies: number; companies_30d: number; users: number; stations: number; receipts: number; receipts_24h: number; image_bytes: number } }
interface Plan { id: string; name: string; price: number | null }
interface NewCo { company_name: string; full_name: string; email: string; password: string; phone: string; city: string; sector: string; station_name: string; plan: string; expires: string; notes: string }
const EMPTY_CO = (): NewCo => ({ company_name: '', full_name: '', email: '', password: genPassword(), phone: '', city: '', sector: '', station_name: 'Merkez', plan: 'free', expires: '', notes: '' });

export default function SuperAdminPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<Company[] | null>(null);
  const [ov, setOv] = useState<Overview | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [q, setQ] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [edit, setEdit] = useState<{ c: Company; plan: string; expires: string; notes: string; is_active: boolean; pay: string } | null>(null);
  const [nc, setNc] = useState<NewCo | null>(null);
  const [del, setDel] = useState<Company | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ companies: Company[] }>('/api/admin/companies').then((d) => setItems(d.companies)).catch((e) => toast(e.message, true));
    api<Overview>('/api/admin/overview').then(setOv).catch(() => {});
  }, [toast]);
  useEffect(() => {
    load();
    api<{ plans: Plan[] }>('/api/plans').then((d) => setPlans(d.plans)).catch(() => {});
  }, [load]);

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return (items ?? []).filter(
      (c) =>
        (!planFilter || c.plan === planFilter) &&
        (!s || [c.name, c.admin_email, c.admin_name, c.city, c.phone].some((x) => x?.toLocaleLowerCase('tr').includes(s))),
    );
  }, [items, q, planFilter]);

  if (!me.is_super_admin) return <div className="empty">Bu sayfa yalnızca SCE yöneticilerine açıktır.</div>;

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      await api(`/api/admin/companies/${edit.c.id}`, {
        method: 'PATCH',
        body: {
          plan: edit.plan,
          plan_expires_at: edit.expires ? `${edit.expires}T23:59:59+03:00` : null,
          notes: edit.notes,
          is_active: edit.is_active,
        },
      });
      const pay = Number(edit.pay.replace(/\./g, '').replace(',', '.'));
      if (pay > 0) {
        await api('/api/admin/finance', {
          method: 'POST',
          body: { kind: 'income', amount: pay, category: 'Paket ödemesi', company_id: edit.c.id, description: `${plans.find((p) => p.id === edit.plan)?.name ?? edit.plan} paketi` },
        });
      }
      toast(`${edit.c.name}: paket güncellendi`);
      setEdit(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function removeCompany() {
    if (!del) return;
    setBusy(true);
    try {
      const r = await api<{ receipts: number; users: number }>(`/api/admin/companies/${del.id}`, { method: 'DELETE', body: { confirm: del.name } });
      toast(`${del.name} silindi · ${r.users} kullanıcı, ${r.receipts} fiş kaldırıldı`);
      setDel(null);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function createCompany() {
    if (!nc) return;
    setBusy(true);
    try {
      await api('/api/admin/companies', {
        method: 'POST',
        body: { ...nc, plan_expires_at: nc.expires ? `${nc.expires}T23:59:59+03:00` : null },
      });
      setCreated(`SCE FİŞ hesabınız hazır\nAdres: ${location.origin}/giris\nE-posta: ${nc.email}\nŞifre: ${nc.password}\nAndroid uygulaması: ${location.origin}/#indir`);
      toast(`${nc.company_name} oluşturuldu`);
      load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  const setN = (k: keyof NewCo) => (e: { target: { value: string } }) => nc && setNc({ ...nc, [k]: e.target.value });

  const t = ov?.totals;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Şirketler ve paketler</h1>
          <p>SCE yönetimi · tüm müşteri hesapları. Paketleri buradan aktif edersiniz.</p>
        </div>
        <div className="tools">
          <button className="btn btn-ghost btn-sm" onClick={load}>Yenile</button>
          <button className="btn btn-primary btn-sm" onClick={() => { setCreated(null); setNc(EMPTY_CO()); }}><Icon name="plus" size={15} /> Yeni şirket</button>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="lbl"><Icon name="building" size={16} /> Şirket</div><div className="val">{num(t?.companies)}</div><div className="hint">Son 30 gün: +{num(t?.companies_30d)}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="users" size={16} /> Kullanıcı</div><div className="val">{num(t?.users)}</div><div className="hint">{num(t?.stations)} aktif istasyon</div></div>
        <div className="kpi"><div className="lbl"><Icon name="receipt" size={16} /> Toplam fiş</div><div className="val">{num(t?.receipts)}</div><div className="hint">Son 24 saat: {num(t?.receipts_24h)}</div></div>
        <div className="kpi"><div className="lbl"><Icon name="sheet" size={16} /> Fotoğraf alanı</div><div className="val">{t ? `${(t.image_bytes / 1048576).toFixed(1)} MB` : '—'}</div><div className="hint">Neon ücretsiz katman ~500 MB</div></div>
      </div>

      <div className="filters">
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: 10, color: '#8b98ab' }}><Icon name="search" size={17} /></span>
          <input className="input" style={{ width: '100%', paddingLeft: 38 }} placeholder="Şirket, yönetici, e-posta, şehir ara" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="select" value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
          <option value="">Tüm paketler</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Şirket</th><th>Yönetici</th><th>Paket</th><th style={{ textAlign: 'right' }}>İstasyon</th><th style={{ textAlign: 'right' }}>Kullanıcı</th><th style={{ textAlign: 'right' }}>Fiş (30g / toplam)</th><th>Son aktivite</th><th>Kayıt</th><th /></tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} style={{ opacity: c.is_active ? 1 : 0.55 }}>
                  <td>
                    <div className="strong">{c.name} {!c.is_active && <span className="chip chip-off">Pasif</span>}</div>
                    <div className="muted">{[c.sector, c.city, c.phone].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td><div>{c.admin_name ?? '—'}</div><div className="muted">{c.admin_email}</div></td>
                  <td>
                    <span className={`chip ${c.plan === 'free' ? 'chip-free' : 'chip-plan'}`}>{c.plan_info.name}</span>
                    {c.plan_expires_at && <div className="muted" style={{ marginTop: 3, color: c.plan_info.expired ? '#b3261e' : undefined }}>{c.plan_info.expired ? 'Süresi doldu' : `→ ${dt(c.plan_expires_at, false)}`}</div>}
                  </td>
                  <td className="n">{num(c.station_count)}</td>
                  <td className="n">{num(c.user_count)}</td>
                  <td className="n"><b>{num(c.receipts_30d)}</b> / {num(c.receipt_count)}</td>
                  <td className="muted">{ago(c.last_receipt_at ?? c.last_login_at)}</td>
                  <td className="muted">{dt(c.created_at, false)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => setEdit({ c, plan: c.plan, expires: c.plan_expires_at ? new Date(c.plan_expires_at).toISOString().slice(0, 10) : '', notes: c.notes ?? '', is_active: c.is_active, pay: '' })}
                    >
                      Paket
                    </button>{' '}
                    {c.id !== me.company.id && (
                      <button className="btn btn-danger btn-sm" title="Şirketi sil" onClick={() => setDel(c)}><Icon name="trash" size={14} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items && list.length === 0 && <div className="empty">Kayıt bulunamadı.</div>}
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {edit && (
        <Modal
          title={edit.c.name}
          onClose={() => setEdit(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setEdit(null)}>Vazgeç</button>
            <button className="btn btn-primary" disabled={busy} onClick={save}>Kaydet</button>
          </>}
        >
          <div className="field">
            <label>Paket</label>
            <select className="select" value={edit.plan} onChange={(e) => setEdit({ ...edit, plan: e.target.value })}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.price ? ` — ${p.price.toLocaleString('tr-TR')} ₺/ay` : p.price === 0 ? ' — ücretsiz' : ' — teklif'}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Paket bitiş tarihi (boş = süresiz)</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" type="date" style={{ flex: 1, minWidth: 160 }} value={edit.expires} onChange={(e) => setEdit({ ...edit, expires: e.target.value })} />
              {[1, 3, 12].map((m) => (
                <button key={m} type="button" className="btn btn-ghost btn-sm" onClick={() => {
                  const d = new Date(); d.setMonth(d.getMonth() + m);
                  setEdit({ ...edit, expires: d.toISOString().slice(0, 10) });
                }}>+{m} ay</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Not (yalnızca SCE yönetimi görür)</label>
            <textarea className="textarea" rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Ödeme, görüşme, özel indirim notları…" />
          </div>
          <div className="field">
            <label>Ödeme alındıysa tutar (₺, isteğe bağlı)</label>
            <input className="input" inputMode="decimal" value={edit.pay} onChange={(e) => setEdit({ ...edit, pay: e.target.value })} placeholder="Girilirse Gelir ve gider defterine işlenir" />
          </div>
          <label className="check">
            <input type="checkbox" checked={edit.is_active} disabled={edit.c.id === me.company.id} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />
            Hesap aktif (pasif şirketin kullanıcıları giriş yapamaz)
          </label>
        </Modal>
      )}

      {del && (
        <ConfirmDeleteModal title="Şirketi sil" busy={busy} confirmText={del.name} onCancel={() => setDel(null)} onConfirm={removeCompany}>
          <p style={{ margin: '0 0 8px' }}><b>{del.name}</b>{del.admin_email ? <><br /><span className="muted">{del.admin_name} · {del.admin_email}</span></> : null}</p>
          <p style={{ margin: 0 }}>Şirketle birlikte şunlar kalıcı olarak silinir:</p>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
            <li>{num(del.receipt_count)} fiş ve fotoğrafları</li>
            <li>{num(del.station_count)} istasyon / şube</li>
            <li>{num(del.user_count)} kullanıcı (başka şirkette üyeliği olmayanlar)</li>
          </ul>
          <p className="muted" style={{ margin: '8px 0 0' }}>Gelir ve gider defterindeki ödeme kayıtları korunur. Geçici olarak durdurmak isterseniz silmek yerine Paket penceresinden pasifleştirin.</p>
        </ConfirmDeleteModal>
      )}

      {nc && (
        <Modal
          title={created ? 'Şirket oluşturuldu' : 'Yeni şirket'}
          onClose={() => setNc(null)}
          footer={created ? (
            <>
              <button className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(created); toast('Giriş bilgileri kopyalandı'); }}><Icon name="copy" size={16} /> Bilgileri kopyala</button>
              <button className="btn btn-primary" onClick={() => setNc(null)}>Tamam</button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={() => setNc(null)}>Vazgeç</button>
              <button className="btn btn-primary" disabled={busy || !nc.company_name || !nc.full_name || !nc.email || nc.password.length < 6} onClick={createCompany}>Oluştur</button>
            </>
          )}
        >
          {created ? (
            <>
              <div className="alert alert-ok">Şirket, yönetici hesabı ve ilk istasyon hazır. Giriş bilgilerini müşteriye iletin.</div>
              <pre style={{ background: '#f6f8fb', border: '1px solid #e3e9f2', borderRadius: 10, padding: 12, whiteSpace: 'pre-wrap', fontSize: 13.5, margin: 0 }}>{created}</pre>
            </>
          ) : (
            <>
              <div className="field"><label>Şirket / işletme adı</label><input className="input" autoFocus value={nc.company_name} onChange={setN('company_name')} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="field"><label>Yönetici ad soyad</label><input className="input" value={nc.full_name} onChange={setN('full_name')} /></div>
                <div className="field"><label>Telefon</label><input className="input" value={nc.phone} onChange={setN('phone')} /></div>
                <div className="field"><label>Yönetici e-posta</label><input className="input" type="email" value={nc.email} onChange={setN('email')} /></div>
                <div className="field">
                  <label>Şifre</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" style={{ flex: 1, minWidth: 0, fontFamily: 'ui-monospace, monospace' }} value={nc.password} onChange={setN('password')} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNc({ ...nc, password: genPassword() })}>Üret</button>
                  </div>
                </div>
                <div className="field"><label>Şehir</label><input className="input" value={nc.city} onChange={setN('city')} /></div>
                <div className="field"><label>Sektör</label><input className="input" value={nc.sector} onChange={setN('sector')} placeholder="Akaryakıt, lojistik…" /></div>
                <div className="field"><label>İlk istasyon / şube</label><input className="input" value={nc.station_name} onChange={setN('station_name')} /></div>
                <div className="field">
                  <label>Paket</label>
                  <select className="select" value={nc.plan} onChange={setN('plan')}>
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </div>
              {nc.plan !== 'free' && (
                <div className="field"><label>Paket bitiş tarihi (boş = süresiz)</label><input className="input" type="date" value={nc.expires} onChange={setN('expires')} /></div>
              )}
              <div className="field"><label>Not</label><textarea className="textarea" rows={2} value={nc.notes} onChange={setN('notes')} /></div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
