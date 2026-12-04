import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optStr, readJson, reqStr } from '@/lib/http';
import { requireAuth, requireRole, ROLE_LABELS, ROLES } from '@/lib/auth';

export const runtime = 'nodejs';

/** Şirketteki kullanıcılar (yalnızca şirket yöneticisi) */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, 'company_admin');
  const rows = await query(
    `select u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, m.role,
            (select count(*)::int from receipts r where r.uploaded_by = u.id and r.company_id = m.company_id) as receipt_count,
            coalesce(
              (select json_agg(json_build_object('id', s.id, 'name', s.name) order by s.name)
                 from station_members sm join stations s on s.id = sm.station_id
                where sm.user_id = u.id and sm.company_id = m.company_id),
              '[]'::json) as stations
       from memberships m join users u on u.id = m.user_id
      where m.company_id = $1
      order by u.full_name`,
    [ctx.companyId],
  );
  return Response.json({
    users: rows.map((r) => ({ ...r, role_label: ROLE_LABELS[r.role as keyof typeof ROLE_LABELS] })),
  });
});

/** Yeni kullanıcı oluştur ve istasyonlara ata */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, 'company_admin');
  const b = await readJson(req);

  const fullName = reqStr(b.full_name, 'Ad soyad', 120);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-posta geçersiz');
  const password = reqStr(b.password, 'Şifre', 200);
  if (password.length < 6) throw new HttpError(400, 'Şifre en az 6 karakter olmalı');
  const phone = optStr(b.phone, 'Telefon', 30);
  const role = oneOf(b.role, ROLES, 'Rol');

  const stationIds = Array.isArray(b.station_ids) ? b.station_ids : [];
  if (!stationIds.every(isUuid)) throw new HttpError(400, 'İstasyon listesi geçersiz');
  const valid = await query(`select id from stations where company_id = $1 and id = any($2::uuid[])`, [
    ctx.companyId,
    stationIds,
  ]);
  if (valid.length !== new Set(stationIds).size) throw new HttpError(400, 'İstasyonlardan biri bu şirkete ait değil');
  if (role !== 'company_admin' && stationIds.length === 0) {
    throw new HttpError(400, 'Kullanıcıya en az bir istasyon atayın');
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const user = await tx(async (q) => {
      const { rows } = await q.query(
        `insert into users (email, password_hash, full_name, phone) values ($1, $2, $3, $4)
         returning id, email, full_name`,
        [email, hash, fullName, phone],
      );
      const u = rows[0];
      await q.query(`insert into memberships (company_id, user_id, role) values ($1, $2, $3::app_role)`, [
        ctx.companyId,
        u.id,
        role,
      ]);
      for (const sid of new Set(stationIds as string[])) {
        await q.query(`insert into station_members (company_id, station_id, user_id) values ($1, $2, $3)`, [
          ctx.companyId,
          sid,
          u.id,
        ]);
      }
      await audit(q, ctx.companyId, ctx.userId, 'user.create', 'user', u.id, { email, role, stationIds });
      return u;
    });
    return Response.json({ user: { ...user, role, role_label: ROLE_LABELS[role] } }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'Bu e-posta ile kayıtlı kullanıcı var');
    throw e;
  }
});
