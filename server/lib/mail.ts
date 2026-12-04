// E-posta gönderimi (Resend). Ortam değişkenleri:
//   RESEND_API_KEY  — zorunlu (yoksa e-posta gönderilmez, false döner)
//   RESEND_FROM     — gönderen (varsayılan "SCE FİŞ <noreply@scegrup.com>"; scegrup.com Resend'de doğrulanmış)
//   MAIL_OUTBOX_FILE — yalnızca test: e-postaları göndermek yerine bu dosyaya yazar
import { appendFile } from 'node:fs/promises';
import { CONTACT } from './site';

export interface Mail { to: string; subject: string; html: string; text: string }

export async function sendMail(m: Mail): Promise<boolean> {
  const outbox = process.env.MAIL_OUTBOX_FILE;
  if (outbox) {
    await appendFile(outbox, JSON.stringify(m) + '\n');
    return true;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'SCE FİŞ <noreply@scegrup.com>',
        to: [m.to],
        reply_to: CONTACT.email,
        subject: m.subject,
        html: m.html,
        text: m.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('Resend hatası', res.status, await res.text().catch(() => ''));
      return false;
    }
    return true;
  } catch (e) {
    console.error('Resend bağlantı hatası', e);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Markalı, sade e-posta şablonu */
export function layout(title: string, bodyHtml: string, button?: { href: string; label: string }) {
  return `<!doctype html><html lang="tr"><body style="margin:0;background:#f4f6fa;font-family:Segoe UI,Arial,sans-serif;color:#1f2a3d">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #e3e9f2;border-radius:16px;overflow:hidden">
<tr><td style="background:#0b1f3a;padding:20px 28px;font-size:20px;font-weight:800;color:#fff;letter-spacing:.5px">SCE <span style="color:#14b8c4">FİŞ</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:20px;color:#0b1f3a">${esc(title)}</h1>
<div style="font-size:15px;line-height:1.6">${bodyHtml}</div>
${button ? `<p style="margin:26px 0"><a href="${esc(button.href)}" style="background:#0b1f3a;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:10px;display:inline-block">${esc(button.label)}</a></p>
<p style="font-size:12.5px;color:#6b7280;word-break:break-all">Buton çalışmazsa bu adresi tarayıcınıza yapıştırın:<br>${esc(button.href)}</p>` : ''}
</td></tr>
<tr><td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e3e9f2;font-size:12.5px;color:#6b7280">
${CONTACT.company} · ${CONTACT.phone} · WhatsApp ${CONTACT.whatsapp} · ${CONTACT.email}
</td></tr></table></td></tr></table></body></html>`;
}

export { esc };

/**
 * SCE ekibine bildirim (varsayılan sce@scegrup.com; SCE_NOTIFY_EMAIL ile değiştirilebilir).
 * Yeni teklif, yeni işletme kaydı ve e-postayla çözülemeyen şifre talepleri buraya gelir.
 * Bildirim gönderilemese de asıl işlem etkilenmez.
 */
export async function notifySce(subject: string, title: string, rows: [string, string | null | undefined][], footer?: string) {
  const filled = rows.filter((r): r is [string, string] => Boolean(r[1]));
  return sendMail({
    to: process.env.SCE_NOTIFY_EMAIL || CONTACT.email,
    subject,
    html: layout(
      title,
      `<table cellpadding="6" style="border-collapse:collapse;font-size:14.5px">${filled
        .map(([k, v]) => `<tr><td style="color:#6b7280;vertical-align:top">${esc(k)}</td><td><b style="white-space:pre-wrap">${esc(v)}</b></td></tr>`)
        .join('')}</table>${footer ? `<p>${esc(footer)}</p>` : ''}`,
    ),
    text: filled.map(([k, v]) => `${k}: ${v}`).join('\n') + (footer ? `\n\n${footer}` : ''),
  }).catch(() => false);
}
