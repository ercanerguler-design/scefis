import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, readJson, reqStr } from '@/lib/http';

export const runtime = 'nodejs';

const hashOf = (t: string) => createHash('sha256').update(t).digest('hex');

async function findToken(token: string) {
  const [row] = await query(
    `select t.id, t.user_id, u.email, u.full_name, m.company_id
       from password_reset_tokens t
       join users u on u.id = t.user_id
       left join memberships m on m.user_id = u.id
      where t.token_hash = $1 and t.used_at is null and t.expires_at > now() and u.is_active
      limit 1`,
    [hashOf(token)],
  );
  if (!row) throw new HttpError(400, 'Bağlantı geçersiz ya da süresi dolmuş. Lütfen yeniden "Şifremi unuttum" talebi gönderin.');
  return row;
}

/** Bağlantı kontrolü (sayfa açılınca): geçerliyse e-postayı gösterir */
export const GET = handle(async (req: Request) => {
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!t) throw new HttpError(400, 'Bağlantı eksik');
  const row = await findToken(t);
  return Response.json({ ok: true, email: row.email });
});

/** Yeni şifreyi kaydeder; bağlantı tek kullanımlıktır */
export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const token = reqStr(b.token, 'Bağlantı', 200);
  const password = reqStr(b.password, 'Şifre', 200);
  if (password.length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalı');
  const row = await findToken(token);
  const hash = await bcrypt.hash(password, 10);
  await tx(async (q) => {
    const used = await q.query(`update password_reset_tokens set used_at = now() where id = $1 and used_at is null returning id`, [row.id]);
    if (!used.rows.length) throw new HttpError(400, 'Bu bağlantı zaten kullanılmış');
    await q.query(`update users set password_hash = $1 where id = $2`, [hash, row.user_id]);
    // Diğer açık bağlantıları ve panel taleplerini kapat
    await q.query(`update password_reset_tokens set used_at = now() where user_id = $1 and used_at is null`, [row.user_id]);
    await q.query(
      `update password_reset_requests set status = 'done', resolved_at = now(), note = coalesce(note, 'Kullanıcı e-postadaki bağlantıyla yeniledi') where user_id = $1 and status = 'open'`,
      [row.user_id],
    );
    if (row.company_id) await audit(q, row.company_id, row.user_id, 'user.password_reset_email', 'user', row.user_id);
  });
  return Response.json({ ok: true, email: row.email });
});
