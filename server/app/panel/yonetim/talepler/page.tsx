'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { ResetPasswordModal } from '@/components/AdminShared';
import { usePanel } from '@/components/PanelContext';
import { ago, api, dt, ROLE_LABELS } from '@/lib/client';

interface Req {
  id: string; email: string; status: 'open' | 'done' | 'dismissed'; note: string | null; created_at: string; resolved_at: string | null;
  user_id: string | null; full_name: string | null; phone: string | null; company_name: string | null; role: string | null;
}
const ST: Record<Req['status'], [string, string]> = {
  open: ['Bekliyor', 'chip-pending_review'],
  done: ['Şifre verildi', 'chip-approved'],
  dismissed: ['Kapatıldı', 'chip-off'],
};

export default function ResetRequestsPage() {
  const { me, toast } = usePanel();
  const [items, setItems] = useState<Req[] | null>(null);
  const [reset, setReset] = useState<Req | null>(null);

  const load = useCallback(() => {
    api<{ requests: Req[] }>('/api/admin/reset-requests').then((d) => setItems(d.requests)).catch((e) => toast(e.message, true));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  if (!me.is_super_admin) return <div className="empty">Bu sayfa yalnızca SCE yöneticilerine açıktır.</div>;

  async function setStatus(r: Req, status: Req['status']) {
    try {
      await api(`/api/admin/reset-requests/${r.id}`, { method: 'PATCH', body: { status } });
      load();
    } catch (e) {
      toast((e as Error).message, true);
    }
  }

  const open = (items ?? []).filter((r) => r.status === 'open').length;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Şifre sıfırlama talepleri</h1>
          <p>Giriş ekranındaki “Şifremi unuttum” talepleri buraya düşer. Yeni şifre verin, bilgileri kopyalayıp kullanıcıya iletin.</p>
        </div>
        <div className="tools"><button className="btn btn-ghost btn-sm" onClick={load}>Yenile</button></div>
      </div>

      {open > 0 && <div className="alert alert-info"><b>{open}</b> açık talep var.</div>}

      <div className="table-wrap">
        <div className="table-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Kullanıcı</th><th>Şirket</th><th>Telefon</th><th>Talep</th><th>Durum</th><th /></tr>
            </thead>
            <tbody>
              {(items ?? []).map((r) => (
                <tr key={r.id} style={{ opacity: r.status === 'open' ? 1 : 0.6 }}>
                  <td><div className="strong">{r.full_name ?? '—'}</div><div className="muted">{r.email}</div></td>
                  <td>{r.company_name ?? '—'}<div className="muted">{r.role ? ROLE_LABELS[r.role] : ''}</div></td>
                  <td>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : '—'}</td>
                  <td className="muted" title={dt(r.created_at)}>{ago(r.created_at)}</td>
                  <td><span className={`chip ${ST[r.status][1]}`}>{ST[r.status][0]}</span></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {r.status === 'open' ? (
                      <>
                        {r.user_id && <button className="btn btn-primary btn-sm" onClick={() => setReset(r)}><Icon name="key" size={14} /> Yeni şifre ver</button>}{' '}
                        <button className="btn btn-ghost btn-sm" onClick={() => setStatus(r, 'dismissed')}>Kapat</button>
                      </>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => setStatus(r, 'open')}>Yeniden aç</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items && items.length === 0 && <div className="empty">Henüz talep yok.</div>}
          {!items && <div className="empty">Yükleniyor…</div>}
        </div>
      </div>

      {reset && reset.user_id && (
        <ResetPasswordModal
          member={{ id: reset.user_id, full_name: reset.full_name, email: reset.email }}
          onClose={() => setReset(null)}
          onDone={load}
        />
      )}
    </>
  );
}
