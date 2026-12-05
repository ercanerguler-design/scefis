import { audit, query, tx } from '@/lib/db';
import { handle, HttpError, isUuid, readJson } from '@/lib/http';
import { requireAuth } from '@/lib/auth';
import { receiptDto, RECEIPT_SELECT } from '@/lib/receipts';
import { unlinkDuplicates } from '@/lib/purge';

export const runtime = 'nodejs';

/**
 * Toplama sepeti: personelin taradığı ama henüz "Onaya gönder" demediği fişler.
 * Yönetici bu fişleri görmez; raporlara ve Excel'e girmez.
 */

async function drafts(userId: string, companyId: string) {
  return query(
    `${RECEIPT_SELECT} where r.uploaded_by = $1 and r.company_id = $2 and r.status = 'draft'
     order by r.created_at`,
    [userId, companyId],
  );
}

const summary = (rows: Record<string, unknown>[]) => ({
  count: rows.length,
  total: Math.round(rows.reduce((s, r) => s + Number(r.total_amount ?? 0), 0) * 100) / 100,
  slips: rows.filter((r) => r.doc_kind === 'slip').length,
});

/** Sepetteki fişler ve toplam */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const rows = await drafts(ctx.userId, ctx.companyId);
  return Response.json({ ...summary(rows), receipts: rows.map(receiptDto) });
});

function idsFrom(b: Record<string, unknown>): string[] | null {
  if (b.ids === undefined) return null;
  if (!Array.isArray(b.ids) || !b.ids.every(isUuid)) throw new HttpError(400, 'Fiş listesi geçersiz');
  return b.ids as string[];
}

/**
 * Onaya gönder: sepetteki fişler yöneticiye düşer.
 * Gövde: { ids?: string[] } — verilmezse sepetin tamamı. Olası mükerrer fiş "Kontrol bekliyor" olarak gider.
 */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const b = await readJson(req).catch(() => ({}) as Record<string, unknown>);
  const ids = idsFrom(b);
  const res = await tx(async (q) => {
    const { rows } = await q.query(
      `update receipts
          set status = (case when possible_duplicate_of is not null
                                 or exists (select 1 from jsonb_array_elements(flags) x where x->>'level' = 'danger')
                            then 'pending_review' else 'submitted' end)::receipt_status,
              submitted_at = now(), updated_at = now()
        where uploaded_by = $1 and company_id = $2 and status = 'draft'
          and ($3::uuid[] is null or id = any($3::uuid[]))
        returning id, total_amount, status, doc_kind`,
      [ctx.userId, ctx.companyId, ids],
    );
    if (!rows.length) throw new HttpError(400, 'Sepette onaya gönderilecek fiş yok');
    const s = summary(rows);
    const review = rows.filter((r) => r.status === 'pending_review').length;
    await audit(q, ctx.companyId, ctx.userId, 'batch.submit', 'receipt', null, { ...s, pending_review: review });
    return { ...s, pending_review: review };
  });
  return Response.json({ ok: true, ...res });
});

/**
 * Sepeti sıfırla: personel fişleri karıştırdıysa sepetteki fişleri siler, toplam sıfırlanır.
 * Gövde: { ids?: string[] } — verilmezse sepetin tamamı.
 */
export const DELETE = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  let b: Record<string, unknown> = {};
  if (req.headers.get('content-length') !== '0') b = await readJson(req).catch(() => ({}));
  const ids = idsFrom(b);
  const res = await tx(async (q) => {
    const { rows } = await q.query(
      `select id, total_amount, doc_kind from receipts
        where uploaded_by = $1 and company_id = $2 and status = 'draft'
          and ($3::uuid[] is null or id = any($3::uuid[]))`,
      [ctx.userId, ctx.companyId, ids],
    );
    const s = summary(rows);
    if (rows.length) {
      const list = rows.map((r) => r.id as string);
      await unlinkDuplicates(q, list);
      await q.query(`delete from receipts where id = any($1::uuid[])`, [list]);
      await audit(q, ctx.companyId, ctx.userId, 'batch.reset', 'receipt', null, s);
    }
    return s;
  });
  return Response.json({ ok: true, deleted: res.count, total: res.total });
});
