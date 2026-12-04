import { query } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optNum, optStr, readJson } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';
import { PLANS } from '@/lib/plans';

export const runtime = 'nodejs';

/** Süper admin: gelir-gider kayıtları + aylık özet + MRR */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const year = Number(new URL(req.url).searchParams.get('year')) || new Date().getFullYear();

  const entries = await query(
    `select f.id, f.kind, f.amount::float8 as amount, to_char(f.entry_date, 'YYYY-MM-DD') as entry_date, f.category, f.description,
            f.company_id, c.name as company_name, u.full_name as created_by_name, f.created_at
       from finance_entries f
       left join companies c on c.id = f.company_id
       left join users u on u.id = f.created_by
      where extract(year from f.entry_date) = $1
      order by f.entry_date desc, f.created_at desc`,
    [year],
  );
  const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expense: 0 }));
  for (const e of entries) {
    const m = Number(String(e.entry_date).slice(5, 7)) - 1;
    monthly[m][e.kind as 'income' | 'expense'] += Number(e.amount);
  }

  // Aktif ücretli paketlerden aylık tekrarlayan gelir (MRR)
  const paid = await query(
    `select plan, count(*)::int as count from companies
      where is_active and plan <> 'free' and (plan_expires_at is null or plan_expires_at > now())
      group by plan`,
  );
  const mrr = paid.reduce((a, p) => a + (PLANS.find((x) => x.id === p.plan)?.price ?? 0) * p.count, 0);

  return Response.json({
    year,
    entries,
    monthly,
    totals: {
      income: monthly.reduce((a, m) => a + m.income, 0),
      expense: monthly.reduce((a, m) => a + m.expense, 0),
    },
    mrr,
    paid_companies: paid.reduce((a, p) => a + p.count, 0),
  });
});

export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const b = await readJson(req);
  const kind = oneOf(b.kind, ['income', 'expense'] as const, 'Tür');
  const amount = optNum(b.amount, 'Tutar', 0.01, 1e10);
  if (amount === null) throw new HttpError(400, 'Tutar zorunlu');
  const date = typeof b.entry_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.entry_date) ? b.entry_date : null;
  const companyId = b.company_id ? (isUuid(b.company_id) ? b.company_id : null) : null;
  if (b.company_id && !companyId) throw new HttpError(400, 'Şirket geçersiz');

  const [row] = await query(
    `insert into finance_entries (kind, amount, entry_date, category, description, company_id, created_by)
     values ($1, $2, coalesce($3::date, current_date), $4, $5, $6, $7) returning id`,
    [kind, amount, date, optStr(b.category, 'Kategori', 80), optStr(b.description, 'Açıklama', 500), companyId, ctx.userId],
  );
  return Response.json({ id: row.id }, { status: 201 });
});
