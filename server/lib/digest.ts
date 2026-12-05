import { query } from './db';
import { esc, layout, sendMail } from './mail';

const tl = (v: number) => `${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

export function appUrl() {
  return (
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://scefis.vercel.app')
  );
}

/**
 * Şirket yöneticilerine günlük özet: o gün onaya gönderilen belgeler, toplam, bekleyenler ve şüpheli fişler.
 * Aynı gün iki kez gönderilmez (daily_digests). Gün içinde hiç belge yoksa e-posta atılmaz.
 */
export async function sendDailyDigests(day: string): Promise<{ companies: number; mails: number }> {
  const start = new Date(`${day}T00:00:00+03:00`).toISOString();
  const end = new Date(Date.parse(start) + 864e5).toISOString();
  const companies = await query(
    `select c.id, c.name,
            count(r.*)::int as count,
            coalesce(sum(r.total_amount), 0)::float8 as total,
            count(r.*) filter (where r.receipt_type = 'fuel')::int as fuel,
            coalesce(sum(r.fuel_liters), 0)::float8 as liters,
            count(r.*) filter (where r.doc_kind = 'slip')::int as slips,
            count(r.*) filter (where r.doc_kind = 'invoice')::int as invoices
       from companies c
       join receipts r on r.company_id = c.id and r.status not in ('draft', 'rejected')
                      and r.submitted_at >= $1 and r.submitted_at < $2
      where c.is_active
        and not exists (select 1 from daily_digests d where d.company_id = c.id and d.day = $3::date)
      group by c.id, c.name`,
    [start, end, day],
  );
  let mails = 0;
  for (const c of companies) {
    const [pending] = await query(
      `select count(*)::int as n from receipts where company_id = $1 and status in ('submitted', 'pending_review')`,
      [c.id],
    );
    const flagged = await query(
      `select r.receipt_number, r.vendor_name, r.total_amount::float8 as total, s.name as station,
              (select string_agg(x->>'message', ' · ') from jsonb_array_elements(r.flags) x where x->>'level' in ('warn', 'danger')) as msg
         from receipts r join stations s on s.id = r.station_id
        where r.company_id = $1 and r.status in ('submitted', 'pending_review')
          and exists (select 1 from jsonb_array_elements(r.flags) x where x->>'level' in ('warn', 'danger'))
        order by r.created_at desc limit 10`,
      [c.id],
    );
    const admins = await query(
      `select u.email, u.full_name from memberships m join users u on u.id = m.user_id
        where m.company_id = $1 and m.role = 'company_admin' and u.is_active and u.deleted_at is null`,
      [c.id],
    );
    // Önce kaydet: cron iki kez tetiklenirse ikinci kez gönderilmesin
    const ins = await query(
      `insert into daily_digests (company_id, day) values ($1, $2::date) on conflict do nothing returning company_id`,
      [c.id, day],
    );
    if (!ins.length) continue;
    const [y, m, d] = day.split('-');
    const dayTr = `${d}.${m}.${y}`;
    const rows: [string, string][] = [
      ['Onaya gelen belge', String(c.count)],
      ['Genel toplam', tl(c.total)],
      ['Akaryakıt fişi', `${c.fuel} (${c.liters.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} L)`],
      ['Fatura / banka slibi', `${c.invoices} / ${c.slips}`],
      ['Onay bekleyen (toplam)', String(pending.n)],
      ['Şüpheli fiş', String(flagged.length)],
    ];
    const table = `<table cellpadding="6" style="border-collapse:collapse;width:100%">${rows
      .map(([k, v]) => `<tr><td style="color:#6b7280;border-bottom:1px solid #eef2f7">${esc(k)}</td><td style="text-align:right;font-weight:700;border-bottom:1px solid #eef2f7">${esc(v)}</td></tr>`)
      .join('')}</table>`;
    const flagHtml = flagged.length
      ? `<h3 style="margin:22px 0 8px;font-size:16px;color:#b45309">Kontrol edilmesi gereken fişler</h3><ul style="padding-left:18px;margin:0">${flagged
          .map((f) => `<li style="margin-bottom:8px"><b>${esc(f.station)}</b> · ${esc(f.vendor_name ?? 'Firma yok')} · ${esc(tl(f.total ?? 0))}<br><span style="color:#6b7280;font-size:13px">${esc(f.msg ?? '')}</span></li>`)
          .join('')}</ul>`
      : '';
    const text = `${c.name} · ${dayTr} günlük özet\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n${flagged
      .map((f) => `- ${f.station} · ${f.vendor_name ?? ''} · ${tl(f.total ?? 0)}: ${f.msg}`)
      .join('\n')}\n\nPanel: ${appUrl()}/panel/fisler`;
    for (const a of admins) {
      const ok = await sendMail({
        to: a.email,
        subject: `SCE FİŞ · ${dayTr} günlük özet: ${c.count} belge, ${tl(c.total)}`,
        html: layout(`${c.name} · ${dayTr}`, `<p>Merhaba ${esc(a.full_name)}, bugünün fiş özeti:</p>${table}${flagHtml}`, {
          href: `${appUrl()}/panel/fisler`,
          label: 'Fişleri incele',
        }),
        text,
      });
      if (ok) mails++;
    }
  }
  return { companies: companies.length, mails };
}
