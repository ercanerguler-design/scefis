import { query } from '@/lib/db';
import { handle } from '@/lib/http';
import { requireAuth, requireSuperAdmin, ROLE_LABELS, type Role } from '@/lib/auth';

export const runtime = 'nodejs';

/** Süper admin: platformdaki tüm üyeler */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const q = new URL(req.url).searchParams.get('q')?.trim();
  const params: unknown[] = [];
  let where = 'where u.deleted_at is null';
  if (q) {
    params.push(`%${q}%`);
    where += ` and (u.full_name ilike $1 or u.email ilike $1 or c.name ilike $1 or u.phone ilike $1)`;
  }
  const rows = await query(
    `select u.id, u.full_name, u.email, u.phone, u.is_active, u.is_super_admin, u.last_login_at, u.created_at,
            m.role, c.id as company_id, c.name as company_name,
            (select count(*)::int from receipts r where r.uploaded_by = u.id) as receipt_count,
            exists(select 1 from password_reset_requests p where p.user_id = u.id and p.status = 'open') as reset_requested
       from users u
       left join memberships m on m.user_id = u.id
       left join companies c on c.id = m.company_id
       ${where}
      order by u.created_at desc
      limit 500`,
    params,
  );
  return Response.json({ users: rows.map((r) => ({ ...r, role_label: ROLE_LABELS[r.role as Role] ?? '—' })) });
});
