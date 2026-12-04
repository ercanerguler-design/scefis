import { query } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optStr, readJson } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

const STATUSES = ['new', 'contacted', 'won', 'lost'] as const;

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Talep bulunamadı');
  const b = await readJson(req);
  const status = b.status === undefined ? null : oneOf(b.status, STATUSES, 'Durum');
  const note = b.note === undefined ? undefined : optStr(b.note, 'Not', 2000);
  const rows = await query(
    `update leads set status = coalesce($1, status), note = case when $2::boolean then $3 else note end, updated_at = now()
      where id = $4 returning id`,
    [status, note !== undefined, note ?? null, id],
  );
  if (!rows.length) throw new HttpError(404, 'Talep bulunamadı');
  return Response.json({ ok: true });
});

export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Talep bulunamadı');
  const rows = await query(`delete from leads where id = $1 returning id`, [id]);
  if (!rows.length) throw new HttpError(404, 'Talep bulunamadı');
  return Response.json({ ok: true });
});
