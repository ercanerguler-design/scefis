import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optDate, optStr, readJson } from '@/lib/http';
import { requireAuth, requireSuperAdmin } from '@/lib/auth';
import { PLAN_IDS } from '@/lib/plans';

export const runtime = 'nodejs';

/** Süper admin: paket ata, süre ver, şirketi aktif/pasif yap, not ekle */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireSuperAdmin(ctx);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Şirket bulunamadı');
  const [c] = await query(`select id, plan from companies where id = $1`, [id]);
  if (!c) throw new HttpError(404, 'Şirket bulunamadı');

  const b = await readJson(req);
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown, cast = '') => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}${cast}`);
  };
  if (b.plan !== undefined) set('plan', oneOf(b.plan, PLAN_IDS, 'Paket'));
  if (b.plan_expires_at !== undefined) set('plan_expires_at', optDate(b.plan_expires_at, 'Bitiş tarihi'), '::timestamptz');
  if (typeof b.is_active === 'boolean') {
    if (id === ctx.companyId && !b.is_active) throw new HttpError(400, 'Kendi şirketinizi pasifleştiremezsiniz');
    set('is_active', b.is_active);
  }
  if (b.notes !== undefined) set('notes', optStr(b.notes, 'Not', 2000));
  if (!sets.length) throw new HttpError(400, 'Değişiklik yok');
  vals.push(id);

  await tx(async (q) => {
    await q.query(`update companies set ${sets.join(', ')} where id = $${vals.length}`, vals);
    await audit(q, id, ctx.userId, 'company.admin_update', 'company', id, { ...b, previous_plan: c.plan });
  });
  return Response.json({ ok: true });
});
