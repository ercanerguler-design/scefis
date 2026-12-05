import { query } from '@/lib/db';
import { dayStart, handle, todayTR } from '@/lib/http';
import { requireAuth } from '@/lib/auth';
import { receiptDto, receiptScope, RECEIPT_SELECT } from '@/lib/receipts';

export const runtime = 'nodejs';

/** Ana ekran: bugün taranan fişler + son işlemler */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const url = new URL(req.url);
  const stationId = url.searchParams.get('station_id');
  const filters = stationId ? { station_ids: [stationId] } : {};

  const params: unknown[] = [];
  const scope = receiptScope(ctx, filters, params);
  params.push(dayStart(todayTR()));
  const since = `$${params.length}`;

  const [t] = await query(
    `select count(*)::int as total_count,
            count(*) filter (where r.receipt_type = 'fuel')::int as fuel_count,
            count(*) filter (where r.receipt_type <> 'fuel')::int as expense_count,
            coalesce(sum(r.total_amount), 0)::float8 as total_amount
       from receipts r
      where ${scope} and r.created_at >= ${since}::timestamptz and r.status not in ('rejected', 'draft')`,
    params,
  );

  const p2: unknown[] = [];
  const scope2 = receiptScope(ctx, { ...filters, status: 'pending_review' }, p2);
  const [pending] = await query(`select count(*)::int as c from receipts r where ${scope2}`, p2);

  const p4: unknown[] = [];
  const scope4 = receiptScope(ctx, { ...filters, flagged: true }, p4);
  const [flagged] = await query(
    `select count(*)::int as c from receipts r where ${scope4} and r.status in ('submitted', 'pending_review')`,
    p4,
  );

  const p3: unknown[] = [];
  const scope3 = receiptScope(ctx, filters, p3);
  const recent = await query(`${RECEIPT_SELECT} where ${scope3} order by r.created_at desc limit 5`, p3);

  // Personelin sepeti: taranmış ama henüz onaya gönderilmemiş fişler
  const [batch] = await query(
    `select count(*)::int as count, coalesce(sum(total_amount), 0)::float8 as total
       from receipts where uploaded_by = $1 and company_id = $2 and status = 'draft'`,
    [ctx.userId, ctx.companyId],
  );

  return Response.json({
    batch,
    today: t,
    pending_review: pending.c,
    flagged: flagged.c,
    recent: recent.map(receiptDto),
  });
});
