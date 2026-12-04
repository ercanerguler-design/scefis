import { query } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optStr, readJson } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

/** Talebi kapat / yok say (şifre, üye ekranından sıfırlanır) */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Talep bulunamadı');
  const b = await readJson(req);
  const status = oneOf(b.status, ['open', 'done', 'dismissed'] as const, 'Durum');
  const rows = await query(
    `update password_reset_requests
        set status = $1, note = coalesce($2, note),
            resolved_at = case when $1 = 'open' then null else now() end,
            resolved_by = case when $1 = 'open' then null else $3::uuid end
      where id = $4 returning id`,
    [status, optStr(b.note, 'Not', 500), ctx.userId, id],
  );
  if (!rows.length) throw new HttpError(404, 'Talep bulunamadı');
  return Response.json({ ok: true });
});
