import { query } from '@/lib/db';
import { handle, readJson, reqStr } from '@/lib/http';

export const runtime = 'nodejs';

/**
 * "Şifremi unuttum": talep SCE yönetim paneline düşer.
 * Hesabın var olup olmadığı dışarıya söylenmez (her durumda aynı yanıt).
 */
export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  const [u] = await query(`select id from users where email = $1`, [email]);
  if (u) {
    const [open] = await query(
      `select id from password_reset_requests where user_id = $1 and status = 'open' and created_at > now() - interval '1 day'`,
      [u.id],
    );
    if (!open) await query(`insert into password_reset_requests (email, user_id) values ($1, $2)`, [email, u.id]);
  }
  return Response.json({
    ok: true,
    message: 'Talebiniz alındı. Şirket yöneticiniz veya SCE destek ekibi en kısa sürede size yeni şifrenizi iletecek.',
  });
});
