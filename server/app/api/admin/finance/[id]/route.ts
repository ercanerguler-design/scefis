import { query } from '@/lib/db';
import { handle, HttpError, isUuid } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Kayıt bulunamadı');
  const rows = await query(`delete from finance_entries where id = $1 returning id`, [id]);
  if (!rows.length) throw new HttpError(404, 'Kayıt bulunamadı');
  return Response.json({ ok: true });
});
