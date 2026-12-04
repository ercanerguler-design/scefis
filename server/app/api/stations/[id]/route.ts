import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, optStr, readJson } from '@/lib/http';
import { requireAuth, requireRole } from '@/lib/auth';

export const runtime = 'nodejs';

/** İstasyon düzenle / pasifleştir (şirket yöneticisi) */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, 'company_admin');
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'İstasyon bulunamadı');
  const [s] = await query(`select id from stations where company_id = $1 and id = $2`, [ctx.companyId, id]);
  if (!s) throw new HttpError(404, 'İstasyon bulunamadı');

  const b = await readJson(req);
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}`);
  };
  if (b.name !== undefined) {
    const n = optStr(b.name, 'Ad', 120);
    if (!n) throw new HttpError(400, 'İstasyon adı boş olamaz');
    set('name', n);
  }
  if (b.code !== undefined) set('code', optStr(b.code, 'Kod', 40));
  if (b.address !== undefined) set('address', optStr(b.address, 'Adres', 300));
  if (typeof b.is_active === 'boolean') set('is_active', b.is_active);
  if (!sets.length) throw new HttpError(400, 'Değişiklik yok');
  vals.push(id);

  try {
    await tx(async (q) => {
      await q.query(`update stations set ${sets.join(', ')} where id = $${vals.length}`, vals);
      await audit(q, ctx.companyId, ctx.userId, 'station.update', 'station', id, b);
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'Bu istasyon kodu zaten kullanılıyor');
    throw e;
  }
  return Response.json({ ok: true });
});
