import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optStr, readJson } from '@/lib/http';
import { requireAuth, requireRole, ROLES } from '@/lib/auth';

export const runtime = 'nodejs';

/**
 * Kullanıcı düzenle (şirket yöneticisi): ad, rol, istasyonlar, aktif/pasif, yeni şifre.
 */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, 'company_admin');
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Kullanıcı bulunamadı');

  const [m] = await query(`select role from memberships where company_id = $1 and user_id = $2`, [ctx.companyId, id]);
  if (!m) throw new HttpError(404, 'Kullanıcı bulunamadı');

  const b = await readJson(req);
  const self = id === ctx.userId;
  const role = b.role !== undefined ? oneOf(b.role, ROLES, 'Rol') : undefined;
  if (self && role && role !== 'company_admin') throw new HttpError(400, 'Kendi yönetici yetkinizi kaldıramazsınız');
  if (self && b.is_active === false) throw new HttpError(400, 'Kendi hesabınızı pasifleştiremezsiniz');

  let stationIds: string[] | undefined;
  if (b.station_ids !== undefined) {
    if (!Array.isArray(b.station_ids) || !b.station_ids.every(isUuid)) throw new HttpError(400, 'İstasyon listesi geçersiz');
    stationIds = [...new Set(b.station_ids as string[])];
    const ok = await query(`select id from stations where company_id = $1 and id = any($2::uuid[])`, [ctx.companyId, stationIds]);
    if (ok.length !== stationIds.length) throw new HttpError(400, 'İstasyonlardan biri bu şirkete ait değil');
  }
  let hash: string | undefined;
  if (b.password !== undefined && b.password !== '') {
    const pw = String(b.password);
    if (pw.length < 6) throw new HttpError(400, 'Şifre en az 6 karakter olmalı');
    hash = await bcrypt.hash(pw, 10);
  }
  const fullName = b.full_name !== undefined ? optStr(b.full_name, 'Ad soyad', 120) : undefined;
  const phone = b.phone !== undefined ? optStr(b.phone, 'Telefon', 30) : undefined;

  await tx(async (q) => {
    if (fullName) await q.query(`update users set full_name = $1 where id = $2`, [fullName, id]);
    if (phone !== undefined) await q.query(`update users set phone = $1 where id = $2`, [phone, id]);
    if (typeof b.is_active === 'boolean') await q.query(`update users set is_active = $1 where id = $2`, [b.is_active, id]);
    if (hash) await q.query(`update users set password_hash = $1 where id = $2`, [hash, id]);
    if (role) await q.query(`update memberships set role = $1::app_role where company_id = $2 and user_id = $3`, [role, ctx.companyId, id]);
    if (stationIds) {
      await q.query(`delete from station_members where company_id = $1 and user_id = $2`, [ctx.companyId, id]);
      for (const sid of stationIds) {
        await q.query(`insert into station_members (company_id, station_id, user_id) values ($1, $2, $3)`, [ctx.companyId, sid, id]);
      }
    }
    await audit(q, ctx.companyId, ctx.userId, 'user.update', 'user', id, {
      role, stationIds, is_active: b.is_active, password_changed: Boolean(hash), full_name: fullName,
    });
  });
  return Response.json({ ok: true });
});
