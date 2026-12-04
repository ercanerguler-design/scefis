import { handle, HttpError, isUuid, oneOf, readJson } from '@/lib/http';
import { requireAuth, signExport } from '@/lib/auth';
import { RECEIPT_STATUSES, RECEIPT_TYPES } from '@/lib/receipts';

export const runtime = 'nodejs';

/**
 * Excel raporu iste. Dönüş: 10 dakika geçerli indirme bağlantısı.
 * Mobil uygulama bu bağlantıyı tarayıcıda açar, dosya doğrudan iner.
 */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const b = await readJson(req);

  const date = (v: unknown, f: string) => {
    if (v === undefined || v === null || v === '') return undefined;
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, `${f} YYYY-AA-GG olmalı`);
    return v;
  };
  const stationIds = Array.isArray(b.station_ids) && b.station_ids.length ? b.station_ids : undefined;
  if (stationIds && !stationIds.every(isUuid)) throw new HttpError(400, 'İstasyon listesi geçersiz');

  const filters = {
    from: date(b.from, 'Başlangıç'),
    to: date(b.to, 'Bitiş'),
    station_ids: stationIds,
    receipt_type: b.receipt_type ? oneOf(b.receipt_type, RECEIPT_TYPES, 'Tür') : undefined,
    status: b.status ? oneOf(b.status, RECEIPT_STATUSES, 'Durum') : undefined,
  };
  const token = await signExport(ctx.userId, filters);
  const origin = new URL(req.url).origin;
  return Response.json({ url: `${origin}/api/exports/download?token=${encodeURIComponent(token)}` });
});
