import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, readJson } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';
import { purgeUser } from '@/lib/purge';

export const runtime = 'nodejs';

/** Süper admin: herhangi bir üyenin şifresini sıfırla / aktif-pasif yap */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Üye bulunamadı');
  const [u] = await query(
    `select u.id, m.company_id from users u left join memberships m on m.user_id = u.id where u.id = $1 limit 1`,
    [id],
  );
  if (!u) throw new HttpError(404, 'Üye bulunamadı');

  const b = await readJson(req);
  let hash: string | undefined;
  if (typeof b.password === 'string' && b.password) {
    if (b.password.length < 6) throw new HttpError(400, 'Şifre en az 6 karakter olmalı');
    hash = await bcrypt.hash(b.password, 10);
  }
  if (typeof b.is_active === 'boolean' && id === ctx.userId && !b.is_active) {
    throw new HttpError(400, 'Kendi hesabınızı pasifleştiremezsiniz');
  }
  if (!hash && typeof b.is_active !== 'boolean') throw new HttpError(400, 'Değişiklik yok');

  await tx(async (q) => {
    if (hash) {
      await q.query(`update users set password_hash = $1 where id = $2`, [hash, id]);
      await q.query(
        `update password_reset_requests set status = 'done', resolved_at = now(), resolved_by = $2 where user_id = $1 and status = 'open'`,
        [id, ctx.userId],
      );
    }
    if (typeof b.is_active === 'boolean') await q.query(`update users set is_active = $1 where id = $2`, [b.is_active, id]);
    await audit(q, u.company_id ?? ctx.companyId, ctx.userId, 'admin.user_update', 'user', id, {
      password_reset: Boolean(hash),
      is_active: b.is_active,
    });
  });
  return Response.json({ ok: true });
});

/** Süper admin: üyeyi sil (fişi varsa hesap kapatılır, fişler şirkette kalır) */
export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Üye bulunamadı');
  if (id === ctx.userId) throw new HttpError(400, 'Kendi hesabınızı silemezsiniz');
  const [u] = await query(
    `select u.id, u.email, u.full_name, m.company_id from users u left join memberships m on m.user_id = u.id
      where u.id = $1 and u.deleted_at is null limit 1`,
    [id],
  );
  if (!u) throw new HttpError(404, 'Üye bulunamadı');
  const result = await tx(async (q) => {
    const r = await purgeUser(q, id);
    await audit(q, ctx.companyId, ctx.userId, 'admin.user_delete', 'user', null, {
      user_id: id, email: u.email, full_name: u.full_name, company_id: u.company_id, result: r,
    });
    return r;
  });
  return Response.json({ ok: true, result });
});
