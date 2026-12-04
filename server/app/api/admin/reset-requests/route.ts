import { query } from '@/lib/db';
import { handle } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

/** Süper admin: şifre sıfırlama talepleri */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const rows = await query(
    `select p.id, p.email, p.status, p.note, p.created_at, p.resolved_at, p.user_id,
            u.full_name, u.phone, c.name as company_name, m.role
       from password_reset_requests p
       left join users u on u.id = p.user_id
       left join memberships m on m.user_id = p.user_id
       left join companies c on c.id = m.company_id
      order by (p.status = 'open') desc, p.created_at desc
      limit 200`,
  );
  return Response.json({ requests: rows });
});
