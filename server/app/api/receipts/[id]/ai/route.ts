import { query } from '@/lib/db';
import { handle, HttpError, isUuid } from '@/lib/http';
import { isManager, requireAuth } from '@/lib/auth';
import { receiptDto, receiptScope, RECEIPT_SELECT } from '@/lib/receipts';
import { aiEnabled } from '@/lib/ai';
import { processReceipt } from '@/lib/review';

export const runtime = 'nodejs';
export const maxDuration = 60;

type P = { params: Promise<{ id: string }> };

/** Fişi yapay zekâ ile yeniden okur (fişin sahibi veya yönetici). Sonuç beklenir. */
export const POST = handle(async (req: Request, { params }: P) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Fiş bulunamadı');
  const sp: unknown[] = [];
  const scope = receiptScope(ctx, {}, sp);
  sp.push(id);
  const [r] = await query(`select r.uploaded_by from receipts r where ${scope} and r.id = $${sp.length}`, sp);
  if (!r) throw new HttpError(404, 'Fiş bulunamadı');
  if (!isManager(ctx.role) && r.uploaded_by !== ctx.userId) throw new HttpError(403, 'Bu fişi okutma yetkiniz yok');
  if (!aiEnabled()) throw new HttpError(503, 'Yapay zekâ okuması bu sunucuda açık değil');

  await query(`update receipts set ai_status = 'pending' where id = $1`, [id]);
  await processReceipt(id, { force: true });
  const [row] = await query(`${RECEIPT_SELECT} where r.id = $1`, [id]);
  return Response.json({ receipt: receiptDto(row) });
});
