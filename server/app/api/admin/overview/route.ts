import { query } from '@/lib/db';
import { handle } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

/** Süper admin: platform geneli özet */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const [t] = await query(`
    select (select count(*)::int from companies) as companies,
           (select count(*)::int from companies where created_at > now() - interval '30 days') as companies_30d,
           (select count(*)::int from users) as users,
           (select count(*)::int from stations where is_active) as stations,
           (select count(*)::int from receipts) as receipts,
           (select count(*)::int from receipts where created_at > now() - interval '1 day') as receipts_24h,
           (select coalesce(sum(size_bytes), 0)::float8 from receipt_images) as image_bytes`);
  const plans = await query(`select plan, count(*)::int as count from companies group by plan order by count desc`);
  return Response.json({ totals: t, plans });
});
