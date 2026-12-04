import { query } from '@/lib/db';
import { handle } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

/** Süper admin: web sitesinden gelen teklif talepleri */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const rows = await query(
    `select id, full_name, company_name, phone, email, city, station_count, message, status, note, created_at, updated_at
       from leads
      order by (status = 'new') desc, created_at desc
      limit 500`,
  );
  return Response.json({ leads: rows });
});
