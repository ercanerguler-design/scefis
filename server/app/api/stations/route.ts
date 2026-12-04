import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, optStr, readJson, reqStr } from '@/lib/http';
import { requireAuth, requireRole } from '@/lib/auth';

export const runtime = 'nodejs';

/** Kullanıcının erişebildiği istasyonlar */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const admin = ctx.role === 'company_admin';
  const rows = await query(
    `select s.id, s.name, s.code, s.address, s.is_active,
            (select count(*)::int from station_members sm where sm.station_id = s.id) as member_count,
            (select count(*)::int from receipts r where r.station_id = s.id) as receipt_count
       from stations s
      where s.company_id = $1 and ($3 or s.id = any($2::uuid[]))
      order by s.is_active desc, s.name`,
    [ctx.companyId, ctx.stationIds, admin],
  );
  return Response.json({ stations: rows });
});

/** Yeni istasyon / şube (yalnızca şirket yöneticisi) */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, 'company_admin');
  const b = await readJson(req);
  const name = reqStr(b.name, 'İstasyon adı', 120);
  const code = optStr(b.code, 'Kod', 40);
  const address = optStr(b.address, 'Adres', 300);

  try {
    const station = await tx(async (q) => {
      const { rows } = await q.query(
        `insert into stations (company_id, name, code, address) values ($1, $2, $3, $4)
         returning id, name, code, address, is_active`,
        [ctx.companyId, name, code, address],
      );
      await audit(q, ctx.companyId, ctx.userId, 'station.create', 'station', rows[0].id, { name, code });
      return rows[0];
    });
    return Response.json({ station }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'Bu istasyon kodu zaten kullanılıyor');
    throw e;
  }
});
