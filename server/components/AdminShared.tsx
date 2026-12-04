'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { usePanel } from '@/components/PanelContext';
import { api } from '@/lib/client';

export interface Member {
  id: string; full_name: string; email: string; phone: string | null; is_active: boolean; is_super_admin: boolean;
  last_login_at: string | null; created_at: string; role: string | null; role_label: string; company_id: string | null;
  company_name: string | null; receipt_count: number; reset_requested: boolean;
}

export function genPassword() {
  const a = 'ABCDEFGHJKLMNPRSTUVYZabcdefghjkmnprstuvyz23456789';
  const r = crypto.getRandomValues(new Uint32Array(10));
  return 'Sce-' + Array.from(r, (x) => a[x % a.length]).join('');
}

/** Şifre sıfırlama penceresi (üyeler ve talepler sayfasında ortak) */
export function ResetPasswordModal({ member, onClose, onDone }: { member: { id: string; full_name: string | null; email: string }; onClose: () => void; onDone: () => void }) {
  const { toast } = usePanel();
  const [pw, setPw] = useState(genPassword);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const text = `SCE FİŞ giriş bilgileriniz\nAdres: ${typeof location !== 'undefined' ? location.origin : ''}/giris\nE-posta: ${member.email}\nŞifre: ${pw}\n(Girişten sonra Profil > Şifre değiştir bölümünden değiştirebilirsiniz.)`;

  async function save() {
    setBusy(true);
    try {
      await api(`/api/admin/users/${member.id}`, { method: 'PATCH', body: { password: pw } });
      setDone(true);
      toast('Şifre güncellendi');
      onDone();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Şifre sıfırla"
      onClose={onClose}
      footer={done ? (
        <>
          <button className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(text); toast('Bilgiler kopyalandı'); }}><Icon name="copy" size={16} /> Bilgileri kopyala</button>
          <button className="btn btn-primary" onClick={onClose}>Tamam</button>
        </>
      ) : (
        <>
          <button className="btn btn-ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn btn-primary" disabled={busy || pw.length < 6} onClick={save}>Şifreyi kaydet</button>
        </>
      )}
    >
      <p style={{ marginTop: 0 }}><b>{member.full_name}</b><br /><span className="muted">{member.email}</span></p>
      <div className="field">
        <label>Yeni şifre</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" style={{ flex: 1, fontFamily: 'ui-monospace, monospace' }} value={pw} disabled={done} onChange={(e) => setPw(e.target.value)} />
          {!done && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPw(genPassword())}>Üret</button>}
        </div>
      </div>
      {done ? (
        <div className="alert alert-ok">Şifre değişti. Bilgileri kopyalayıp kullanıcıya WhatsApp / e-posta ile iletin. Açık sıfırlama talepleri otomatik kapatıldı.</div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>Kaydettikten sonra giriş bilgilerini tek tıkla kopyalayabilirsiniz.</p>
      )}
    </Modal>
  );
}
