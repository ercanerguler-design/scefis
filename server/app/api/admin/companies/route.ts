import bcrypt from 'bcryptjs';
import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, oneOf, optDate, optStr, readJson, reqStr } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';
import { PLAN_IDS, planInfo } from '@/lib/plans';

export const runtime = 'nodejs';

/** Süper admin: tüm müşteri şirketleri */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const rows = await query(
    `select c.id, c.name, c.tax_number, c.phone, c.city, c.sector, c.notes, c.is_active, c.plan, c.plan_expires_at, c.created_at,
            (select u.full_name from memberships m join users u on u.id = m.user_id
              where m.company_id = c.id and m.role = 'company_admin' order by m.created_at limit 1) as admin_name,
            (select u.email from memberships m join users u on u.id = m.user_id
              where m.company_id = c.id and m.role = 'company_admin' order by m.created_at limit 1) as admin_email,
            (select count(*)::int from stations s where s.company_id = c.id and s.is_active) as station_count,
            (select count(*)::int from memberships m where m.company_id = c.id) as user_count,
            (select count(*)::int from receipts r where r.company_id = c.id) as receipt_count,
            (select count(*)::int from receipts r where r.company_id = c.id and r.created_at > now() - interval '30 days') as receipts_30d,
            (select max(r.created_at) from receipts r where r.company_id = c.id) as last_receipt_at,
            (select max(u.last_login_at) from memberships m join users u on u.id = m.user_id where m.company_id = c.id) as last_login_at
       from companies c
      order by c.created_at desc`,
  );
  return Response.json({ companies: rows.map((r) => ({ ...r, plan_info: planInfo(r.plan, r.plan_expires_at) })) });
});

/** Süper admin: şirketi elle oluştur (şirket + yönetici + ilk istasyon + paket) */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const b = await readJson(req);
  const company = reqStr(b.company_name, 'Şirket adı', 160);
  const fullName = reqStr(b.full_name, 'Yönetici adı', 120);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-posta geçersiz');
  const password = reqStr(b.password, 'Şifre', 200);
  if (password.length < 6) throw new HttpError(400, 'Şifre en az 6 karakter olmalı');
  const plan = b.plan ? oneOf(b.plan, PLAN_IDS, 'Paket') : 'free';
  const expires = optDate(b.plan_expires_at, 'Bitiş tarihi');
  const station = optStr(b.station_name, 'İstasyon', 120) ?? 'Merkez';
  const phone = optStr(b.phone, 'Telefon', 30);
  const hash = await bcrypt.hash(password, 10);
  try {
    const id = await tx(async (q) => {
      const c = (
        await q.query(
          `insert into companies (name, phone, city, sector, notes, tax_number, plan, plan_expires_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
          [company, phone, optStr(b.city, 'Şehir', 60), optStr(b.sector, 'Sektör', 60), optStr(b.notes, 'Not', 1000),
            optStr(b.tax_number, 'Vergi no', 20), plan, expires],
        )
      ).rows[0];
      const u = (
        await q.query(`insert into users (email, password_hash, full_name, phone) values ($1, $2, $3, $4) returning id`, [
          email, hash, fullName, phone,
        ])
      ).rows[0];
      await q.query(`insert into memberships (company_id, user_id, role) values ($1, $2, 'company_admin')`, [c.id, u.id]);
      await q.query(`insert into stations (company_id, name, code) values ($1, $2, 'MRK01')`, [c.id, station]);
      await audit(q, c.id, ctx.userId, 'admin.company_create', 'company', c.id, { company, email, plan });
      return c.id as string;
    });
    return Response.json({ id }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'Bu e-posta ile kayıtlı bir kullanıcı var');
    throw e;
  }
});
