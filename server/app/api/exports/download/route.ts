import { audit, query, tx } from '@/lib/db';
import { handle, HttpError } from '@/lib/http';
import { loadCtx, verifyToken } from '@/lib/auth';
import { receiptScope, RECEIPT_SELECT, type ReceiptFilters } from '@/lib/receipts';
import { buildWorkbook } from '@/lib/excel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_ROWS = 50_000;

export const GET = handle(async (req: Request) => {
  const token = new URL(req.url).searchParams.get('token');
  if (!token) throw new HttpError(401, 'İndirme bağlantısı geçersiz');
  const payload = await verifyToken(token, 'export');
  const ctx = await loadCtx(payload.sub!); // yetki indirme anında tekrar kontrol edilir
  const filters = (payload.filters ?? {}) as ReceiptFilters;

  const params: unknown[] = [];
  const scope = receiptScope(ctx, filters, params);
  const rows = await query(
    `${RECEIPT_SELECT} where ${scope}${filters.status ? '' : ` and r.status <> 'draft'`}
     order by coalesce(r.receipt_date, r.created_at), r.created_at
     limit ${MAX_ROWS + 1}`,
    params,
  );
  if (rows.length > MAX_ROWS) throw new HttpError(413, 'Çok fazla kayıt; tarih aralığını daraltın');

  const xlsx = await buildWorkbook(rows, {
    company: ctx.companyName,
    from: filters.from,
    to: filters.to,
    generatedBy: ctx.fullName,
  });

  await tx((q) => audit(q, ctx.companyId, ctx.userId, 'export.xlsx', 'export', null, { ...filters, rows: rows.length }));

  const name = `SCE-Fis-Rapor_${filters.from ?? 'tum'}_${filters.to ?? 'bugun'}.xlsx`;
  return new Response(new Uint8Array(xlsx), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    },
  });
});
