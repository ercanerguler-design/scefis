import { query } from '@/lib/db';
import { handle, HttpError, todayTR } from '@/lib/http';
import { isManager, requireAuth } from '@/lib/auth';
import { receiptScope } from '@/lib/receipts';

export const runtime = 'nodejs';

/**
 * Araç / plaka bazında yakıt raporu (yöneticiler).
 * ?from=YYYY-MM-DD&to=YYYY-MM-DD&station_id=
 */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  if (!isManager(ctx.role)) throw new HttpError(403, 'Bu rapor yöneticiler içindir');
  const sp = new URL(req.url).searchParams;
  const to = sp.get('to') ?? todayTR();
  const from = sp.get('from') ?? new Date(Date.parse(`${to}T00:00:00Z`) - 29 * 864e5).toISOString().slice(0, 10);
  const params: unknown[] = [];
  const scope = receiptScope(
    ctx,
    { from, to, station_ids: sp.get('station_id') ? [sp.get('station_id')!] : undefined, receipt_type: 'fuel' },
    params,
  );
  const vehicles = await query(
    `select coalesce(r.vehicle_plate, '') as plate,
            count(*)::int as count,
            coalesce(sum(r.fuel_liters), 0)::float8 as liters,
            coalesce(sum(r.total_amount), 0)::float8 as total,
            case when sum(r.fuel_liters) > 0 then (sum(r.total_amount) filter (where r.fuel_liters > 0) / sum(r.fuel_liters))::float8 end as avg_price,
            string_agg(distinct r.fuel_type, ', ') as fuels,
            min(coalesce(r.receipt_date, r.created_at)) as first_at,
            max(coalesce(r.receipt_date, r.created_at)) as last_at,
            count(*) filter (where exists (select 1 from jsonb_array_elements(r.flags) x where x->>'level' in ('warn', 'danger')))::int as flagged,
            count(distinct r.station_id)::int as stations
       from receipts r
      where ${scope} and r.status not in ('rejected', 'draft')
      group by 1
      order by (coalesce(r.vehicle_plate, '') = ''), total desc`,
    params,
  );
  const totals = vehicles.reduce(
    (a, v) => ({ count: a.count + v.count, liters: a.liters + v.liters, total: a.total + v.total }),
    { count: 0, liters: 0, total: 0 },
  );
  return Response.json({
    from,
    to,
    vehicles: vehicles.map((v) => ({ ...v, plate: v.plate || null })),
    totals: { ...totals, vehicles: vehicles.filter((v) => v.plate).length },
  });
});
