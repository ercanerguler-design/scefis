import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, readJson, reqStr } from '@/lib/http';
import { requireAuth } from '@/lib/auth';

export const runtime = 'nodejs';

/** Kullanıcı kendi şifresini değiştirir */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const b = await readJson(req);
  const current = reqStr(b.current_password, 'Mevcut şifre', 200);
  const next = reqStr(b.new_password, 'Yeni şifre', 200);
  if (next.length < 8) throw new HttpError(400, 'Yeni şifre en az 8 karakter olmalı');
  const [u] = await query(`select password_hash from users where id = $1`, [ctx.userId]);
  if (!(await bcrypt.compare(current, u.password_hash))) throw new HttpError(400, 'Mevcut şifre hatalı');
  const hash = await bcrypt.hash(next, 10);
  await tx(async (q) => {
    await q.query(`update users set password_hash = $1 where id = $2`, [hash, ctx.userId]);
    await audit(q, ctx.companyId, ctx.userId, 'user.password_change', 'user', ctx.userId);
  });
  return Response.json({ ok: true });
});
