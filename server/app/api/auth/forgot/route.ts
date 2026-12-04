import { createHash, randomBytes } from 'node:crypto';
import { query } from '@/lib/db';
import { handle, readJson, reqStr } from '@/lib/http';
import { layout, notifySce, sendMail, esc } from '@/lib/mail';
import { CONTACT } from '@/lib/site';

export const runtime = 'nodejs';

const MESSAGE =
  'Bu e-posta adresiyle kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderdik. Gelen kutunuzu ve gereksiz (spam) klasörünü kontrol edin. ' +
  `E-posta gelmezse WhatsApp destek hattımıza yazın: ${CONTACT.whatsapp}`;

/** Sitenin dış adresi: APP_URL > Vercel üretim adresi > isteğin geldiği adres */
function origin(req: Request) {
  const env = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  if (env) return env.replace(/\/+$/, '');
  const u = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? u.host;
  const proto = req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '');
  return `${proto}://${host}`;
}

/**
 * "Şifremi unuttum": e-postaya 1 saat geçerli, tek kullanımlık bağlantı gönderilir.
 * E-posta gönderilemezse talep SCE yönetim paneline (Şifre talepleri) düşer.
 * Hesabın var olup olmadığı dışarıya söylenmez (her durumda aynı yanıt).
 */
export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  const [u] = await query(`select id, full_name, is_active from users where email = $1`, [email]);
  if (!u || !u.is_active) return Response.json({ ok: true, message: MESSAGE });

  // Kötüye kullanım sınırı: saatte en fazla 3 bağlantı
  const [{ n }] = await query(
    `select count(*)::int as n from password_reset_tokens where user_id = $1 and created_at > now() - interval '1 hour'`,
    [u.id],
  );
  let sent = false;
  if (n < 3) {
    const token = randomBytes(32).toString('base64url');
    await query(
      `insert into password_reset_tokens (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')`,
      [u.id, createHash('sha256').update(token).digest('hex')],
    );
    const link = `${origin(req)}/sifre-yenile?t=${token}`;
    sent = await sendMail({
      to: email,
      subject: 'SCE FİŞ şifre yenileme',
      html: layout(
        'Şifrenizi yenileyin',
        `<p>Merhaba ${esc(u.full_name)},</p><p>SCE FİŞ hesabınız için şifre yenileme talebi aldık. Yeni şifrenizi belirlemek için aşağıdaki butona dokunun. Bağlantı <b>1 saat</b> geçerlidir ve tek kullanımlıktır.</p><p style="color:#6b7280;font-size:13.5px">Bu talebi siz yapmadıysanız bu e-postayı yok sayabilirsiniz; şifreniz değişmez.</p>`,
        { href: link, label: 'Yeni şifre belirle' },
      ),
      text: `Merhaba ${u.full_name},\n\nSCE FİŞ şifrenizi yenilemek için bu bağlantıyı açın (1 saat geçerli):\n${link}\n\nBu talebi siz yapmadıysanız yok sayın.\n\n${CONTACT.company} · ${CONTACT.phone}`,
    });
  }

  if (!sent) {
    // E-posta gitmediyse (ayar yok / hata / sınır) SCE ekibi panelden yardımcı olsun
    const [open] = await query(
      `select id from password_reset_requests where user_id = $1 and status = 'open' and created_at > now() - interval '1 day'`,
      [u.id],
    );
    if (!open) {
      await query(`insert into password_reset_requests (email, user_id) values ($1, $2)`, [email, u.id]);
      await notifySce(`Şifre talebi: ${email}`, 'Şifre sıfırlama talebi (e-posta gönderilemedi)', [
        ['Kullanıcı', u.full_name], ['E-posta', email],
      ], 'Yeni şifre vermek için: Panel → SCE Yönetim → Şifre talepleri.');
    }
  }
  return Response.json({ ok: true, message: MESSAGE });
});
