import { query } from '@/lib/db';
import { dayStart, handle, todayTR } from '@/lib/http';
import { requireAuth } from '@/lib/auth';
import { receiptScope } from '@/lib/receipts';

export const runtime = 'nodejs';

/** Panel grafikleri: son N günün günlük fiş sayısı/tutarı + istasyon ve tür dağılımı */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const days = Math.min(Math.max(Number(new URL(req.url).searchParams.get('days') ?? 14) || 14, 1), 90);
  const start = new Date(Date.parse(dayStart(todayTR())) - (days - 1) * 86400_000).toISOString();

  const p1: unknown[] = [];
  const s1 = receiptScope(ctx, {}, p1);
  p1.push(start);
  const daily = await query(
    `select to_char((r.created_at at time zone 'UTC') + interval '3 hours', 'YYYY-MM-DD') as day,
            count(*)::int as count,
            coalesce(sum(r.total_amount), 0)::float8 as total,
            count(*) filter (where r.receipt_type = 'fuel')::int as fuel
       from receipts r
      where ${s1} and r.created_at >= $${p1.length}::timestamptz and r.status not in ('rejected', 'draft')
      group by 1 order by 1`,
    p1,
  );
  const map = new Map(daily.map((d) => [d.day as string, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.parse(start) + 3 * 3600_000 + i * 86400_000).toISOString().slice(0, 10);
    const row = map.get(d);
    return { day: d, count: row?.count ?? 0, total: row?.total ?? 0, fuel: row?.fuel ?? 0 };
  });

  const p2: unknown[] = [];
  const s2 = receiptScope(ctx, {}, p2);
  p2.push(start);
  const byStation = await query(
    `select s.name, count(*)::int as count, coalesce(sum(r.total_amount), 0)::float8 as total
       from receipts r join stations s on s.id = r.station_id
      where ${s2} and r.created_at >= $${p2.length}::timestamptz and r.status not in ('rejected', 'draft')
      group by s.name order by total desc limit 8`,
    p2,
  );

  const p3: unknown[] = [];
  const s3 = receiptScope(ctx, {}, p3);
  const [totals] = await query(
    `select count(*)::int as all_count,
            coalesce(sum(r.total_amount) filter (where r.status <> 'rejected'), 0)::float8 as all_total,
            count(*) filter (where r.doc_kind = 'slip')::int as slips,
            count(*) filter (where r.status in ('submitted', 'pending_review') and exists (
              select 1 from jsonb_array_elements(r.flags) x where x->>'level' in ('warn', 'danger')))::int as flagged,
            count(*) filter (where r.status = 'pending_review')::int as pending,
            count(*) filter (where r.status = 'approved')::int as approved,
            count(*) filter (where r.status = 'submitted')::int as submitted,
            count(*) filter (where r.status = 'rejected')::int as rejected
       from receipts r where ${s3} and r.status <> 'draft'`,
    p3,
  );

  return Response.json({ series, by_station: byStation, totals });
});
