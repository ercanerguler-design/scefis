import { audit, query, tx, type Row } from '@/lib/db';
import { handle, HttpError, isUuid, oneOf, optDate, optNum, optStr, readJson } from '@/lib/http';
import { isManager, requireAuth, type Ctx } from '@/lib/auth';
import {
  DOC_KINDS, PAYMENT_METHODS, receiptDto, receiptScope, RECEIPT_SELECT, REVIEW_STATUSES, RECEIPT_TYPES,
} from '@/lib/receipts';
import { normalizePlate, refreshFlags } from '@/lib/review';
import { normalizeBank } from '@/lib/banks';
import { unlinkDuplicates } from '@/lib/purge';

export const runtime = 'nodejs';

type P = { params: Promise<{ id: string }> };

async function findVisible(ctx: Ctx, id: string): Promise<Row> {
  if (!isUuid(id)) throw new HttpError(404, 'Fiş bulunamadı');
  const params: unknown[] = [];
  const scope = receiptScope(ctx, {}, params);
  params.push(id);
  const [r] = await query(
    RECEIPT_SELECT.replace('select r.id,', 'select r.ocr_text, r.qr_payload, r.id,') +
      ` where ${scope} and r.id = $${params.length}`,
    params,
  );
  if (!r) throw new HttpError(404, 'Fiş bulunamadı');
  return r;
}

export const GET = handle(async (req: Request, { params }: P) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json({ receipt: receiptDto(await findVisible(ctx, id)) });
});

const EDITABLE = [
  'receipt_type', 'receipt_number', 'vendor_name', 'vendor_tax_number', 'vehicle_plate', 'fuel_type',
  'fuel_liters', 'unit_price', 'receipt_date', 'tax_amount', 'total_amount', 'station_id',
  'doc_kind', 'payment_method', 'bank_name', 'card_last4', 'approval_code',
] as const;

/**
 * Düzeltme ve onay.
 * - Personel: kendi fişini, onaylanmadan önce düzeltebilir; durum değiştiremez.
 * - Yönetici: düzeltir, onaylar / reddeder. Onaylı fiş değiştirilmeden önce onayı geri alınmalı (status: submitted).
 */
export const PATCH = handle(async (req: Request, { params }: P) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const current = await findVisible(ctx, id);
  const b = await readJson(req);
  const manager = isManager(ctx.role);

  const changes: Record<string, unknown> = {};
  for (const k of EDITABLE) {
    if (!(k in b)) continue;
    const v = b[k];
    switch (k) {
      case 'receipt_type': changes[k] = oneOf(v, RECEIPT_TYPES, 'Fiş türü'); break;
      case 'station_id':
        if (!isUuid(v) || !ctx.stationIds.includes(v)) throw new HttpError(403, 'Bu istasyona yetkiniz yok');
        changes[k] = v; break;
      case 'fuel_liters': case 'unit_price': case 'tax_amount': case 'total_amount':
        changes[k] = optNum(v, k); break;
      case 'receipt_date': changes[k] = optDate(v, 'Fiş tarihi'); break;
      case 'vehicle_plate': {
        const p = optStr(v, 'Plaka', 20);
        changes[k] = p ? normalizePlate(p) ?? p.toUpperCase().replace(/\s+/g, ' ') : null;
        break;
      }
      case 'bank_name': changes[k] = normalizeBank(optStr(v, 'Banka', 80)); break;
      case 'doc_kind': changes[k] = oneOf(v, DOC_KINDS, 'Belge türü'); break;
      case 'payment_method': changes[k] = v === null || v === '' ? null : oneOf(v, PAYMENT_METHODS, 'Ödeme'); break;
      case 'card_last4': {
        const c = optStr(v, 'Kart son 4 hane', 4);
        if (c && !/^\d{4}$/.test(c)) throw new HttpError(400, 'Kart son 4 hane 4 rakam olmalı');
        changes[k] = c;
        break;
      }
      default: changes[k] = optStr(v, k, 200);
    }
  }
  if ('total_amount' in changes && changes.total_amount === null) throw new HttpError(400, 'Genel toplam zorunlu');

  let newStatus: string | undefined;
  if (b.status !== undefined) {
    if (!manager) throw new HttpError(403, 'Fiş durumunu yalnızca yöneticiler değiştirebilir');
    newStatus = oneOf(b.status, REVIEW_STATUSES, 'Durum');
    if (current.status === 'draft') throw new HttpError(409, 'Bu fiş henüz onaya gönderilmedi (personelin sepetinde)');
  }

  const hasFieldChanges = Object.keys(changes).length > 0;
  if (hasFieldChanges) {
    if (!manager && current.uploaded_by !== ctx.userId) throw new HttpError(403, 'Yalnızca kendi fişinizi düzeltebilirsiniz');
    if (!manager && !['draft', 'submitted', 'pending_review'].includes(current.status)) {
      throw new HttpError(409, 'Onaylanmış veya reddedilmiş fiş düzeltilemez');
    }
    if (current.status === 'approved' && (newStatus ?? 'approved') === 'approved') {
      throw new HttpError(409, 'Onaylı fiş doğrudan değiştirilemez; önce onayı geri alın');
    }
  }
  if (!hasFieldChanges && newStatus === undefined) throw new HttpError(400, 'Değişiklik yok');

  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown, cast = '') => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}${cast}`);
  };
  for (const [k, v] of Object.entries(changes)) {
    set(k, v, k === 'receipt_type' ? '::receipt_type' : k === 'receipt_date' ? '::timestamptz' : '');
  }
  if (newStatus) {
    set('status', newStatus, '::receipt_status');
    if (newStatus === 'approved') {
      set('approved_by', ctx.userId);
      sets.push('approved_at = now()');
    } else {
      sets.push('approved_by = null', 'approved_at = null');
    }
    set('rejection_reason', newStatus === 'rejected' ? optStr(b.rejection_reason, 'Ret nedeni', 300) : null);
  }
  sets.push('updated_at = now()');
  vals.push(id);

  await tx(async (q) => {
    await q.query(`update receipts set ${sets.join(', ')} where id = $${vals.length}`, vals);
    const before: Record<string, unknown> = {};
    for (const k of Object.keys(changes)) before[k] = current[k];
    await audit(q, ctx.companyId, ctx.userId, newStatus ? `receipt.${newStatus}` : 'receipt.update', 'receipt', id, {
      before,
      after: changes,
      status_from: current.status,
      status_to: newStatus ?? current.status,
    });
    if (hasFieldChanges) await refreshFlags(q, id);
  });

  return Response.json({ receipt: receiptDto(await findVisible(ctx, id)) });
});

/**
 * Fiş silme.
 * - Personel: yalnızca kendi sepetindeki (onaya gönderilmemiş) fişi silebilir.
 * - Yönetici: görebildiği, onaylanmamış fişleri silebilir (onaylı fiş önce geri alınmalı).
 */
export const DELETE = handle(async (req: Request, { params }: P) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const current = await findVisible(ctx, id);
  const own = current.uploaded_by === ctx.userId;
  if (current.status === 'draft') {
    if (!own) throw new HttpError(403, 'Bu fiş başka bir personelin sepetinde');
  } else {
    if (!isManager(ctx.role)) throw new HttpError(403, 'Onaya gönderilmiş fişi yalnızca yönetici silebilir');
    if (current.status === 'approved') throw new HttpError(409, 'Onaylı fiş silinemez; önce onayı geri alın');
  }
  await tx(async (q) => {
    await unlinkDuplicates(q, [id]);
    await q.query(`delete from receipts where id = $1`, [id]);
    await audit(q, ctx.companyId, ctx.userId, 'receipt.delete', 'receipt', null, {
      receipt_id: id, status: current.status, total: current.total_amount, receipt_number: current.receipt_number,
      uploaded_by: current.uploaded_by,
    });
  });
  return Response.json({ ok: true });
});
