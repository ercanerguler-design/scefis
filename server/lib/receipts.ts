import type { Row } from './db';
import { isManager, type Ctx } from './auth';
import { HttpError, dayEnd, dayStart, isUuid } from './http';

export const RECEIPT_TYPES = ['fuel', 'expense', 'other'] as const;
export const RECEIPT_STATUSES = ['draft', 'submitted', 'pending_review', 'approved', 'rejected'] as const;
/** Yöneticinin verebileceği durumlar (taslak yalnızca personelin sepetindedir) */
export const REVIEW_STATUSES = ['submitted', 'pending_review', 'approved', 'rejected'] as const;

export const DOC_KINDS = ['receipt', 'invoice', 'slip'] as const;
export const PAYMENT_METHODS = ['cash', 'card', 'mixed'] as const;
export const DOC_KIND_LABELS: Record<string, string> = { receipt: 'Fiş', invoice: 'Fatura', slip: 'Banka slibi' };
export const PAYMENT_LABELS: Record<string, string> = { cash: 'Nakit', card: 'Kart', mixed: 'Nakit + kart' };

export const TYPE_LABELS: Record<string, string> = { fuel: 'Akaryakıt', expense: 'Gider', other: 'Diğer' };
export const STATUS_LABELS: Record<string, string> = {
  draft: 'Sepette (onaya gönderilmedi)',
  submitted: 'Onay bekliyor',
  pending_review: 'Kontrol bekliyor',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function receiptDto(r: Row) {
  return {
    id: r.id,
    station_id: r.station_id,
    station_name: r.station_name ?? null,
    uploaded_by: r.uploaded_by,
    uploader_name: r.uploader_name ?? null,
    receipt_type: r.receipt_type,
    status: r.status,
    source: r.source,
    receipt_number: r.receipt_number,
    vendor_name: r.vendor_name,
    vendor_tax_number: r.vendor_tax_number,
    vehicle_plate: r.vehicle_plate,
    fuel_type: r.fuel_type,
    fuel_liters: num(r.fuel_liters),
    unit_price: num(r.unit_price),
    receipt_date: r.receipt_date,
    tax_amount: num(r.tax_amount),
    total_amount: num(r.total_amount),
    currency: typeof r.currency === 'string' ? r.currency.trim() : r.currency,
    ocr_confidence: num(r.ocr_confidence),
    possible_duplicate_of: r.possible_duplicate_of,
    rejection_reason: r.rejection_reason,
    approved_at: r.approved_at,
    submitted_at: r.submitted_at ?? null,
    doc_kind: r.doc_kind ?? 'receipt',
    payment_method: r.payment_method ?? null,
    bank_name: r.bank_name ?? null,
    card_last4: r.card_last4 ?? null,
    approval_code: r.approval_code ?? null,
    matched_receipt_id: r.matched_receipt_id ?? null,
    matched_slip_id: r.matched_slip_id ?? null,
    ai_status: r.ai_status ?? null,
    ai_at: r.ai_at ?? null,
    ai_changes: r.ai_changes ?? [],
    ai_confidence: r.ai_data?.confidence ?? null,
    flags: r.flags ?? [],
    created_at: r.created_at,
    updated_at: r.updated_at,
    ...(r.ocr_text !== undefined ? { ocr_text: r.ocr_text, qr_payload: r.qr_payload } : {}),
  };
}

export interface ReceiptFilters {
  station_ids?: string[];
  receipt_type?: string;
  status?: string;
  from?: string;
  to?: string;
  mine?: boolean;
  /** yalnızca uyarılı (şüpheli) fişler */
  flagged?: boolean;
  doc_kind?: string;
  plate?: string;
}

/**
 * Kullanıcının görebileceği fişler için WHERE koşulu üretir.
 * - Şirket yöneticisi: şirketin tüm fişleri
 * - Bölge / istasyon yöneticisi: atandığı istasyonların fişleri
 * - Personel: atandığı istasyonlarda kendi yüklediği fişler
 */
export function receiptScope(ctx: Ctx, f: ReceiptFilters, params: unknown[]): string {
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const where: string[] = [`r.company_id = ${p(ctx.companyId)}`];

  if (ctx.role !== 'company_admin') where.push(`r.station_id = any(${p(ctx.stationIds)}::uuid[])`);
  if (!isManager(ctx.role) || f.mine) where.push(`r.uploaded_by = ${p(ctx.userId)}`);
  // Sepetteki (taslak) fişleri yalnızca yükleyen görür; yöneticiye "Onaya gönder" ile düşer
  else where.push(`(r.status <> 'draft' or r.uploaded_by = ${p(ctx.userId)})`);

  if (f.station_ids?.length) {
    if (!f.station_ids.every(isUuid)) throw new HttpError(400, 'İstasyon filtresi geçersiz');
    where.push(`r.station_id = any(${p(f.station_ids)}::uuid[])`);
  }
  if (f.receipt_type) where.push(`r.receipt_type = ${p(f.receipt_type)}::receipt_type`);
  if (f.status) where.push(`r.status = ${p(f.status)}::receipt_status`);
  if (f.from) where.push(`coalesce(r.receipt_date, r.created_at) >= ${p(dayStart(f.from))}::timestamptz`);
  if (f.to) where.push(`coalesce(r.receipt_date, r.created_at) <= ${p(dayEnd(f.to))}::timestamptz`);
  if (f.flagged) where.push(`exists (select 1 from jsonb_array_elements(r.flags) x where x->>'level' in ('warn','danger'))`);
  if (f.doc_kind) where.push(`r.doc_kind = ${p(f.doc_kind)}`);
  if (f.plate) where.push(`replace(r.vehicle_plate, ' ', '') = ${p(f.plate.toUpperCase().replace(/\s+/g, ''))}`);
  return where.join(' and ');
}

export const RECEIPT_SELECT = `
  select r.id, r.station_id, r.uploaded_by, r.receipt_type, r.status, r.source, r.receipt_number,
         r.vendor_name, r.vendor_tax_number, r.vehicle_plate, r.fuel_type, r.fuel_liters, r.unit_price,
         r.receipt_date, r.tax_amount, r.total_amount, r.currency, r.ocr_confidence,
         r.possible_duplicate_of, r.rejection_reason, r.approved_at, r.submitted_at, r.created_at, r.updated_at,
         r.doc_kind, r.payment_method, r.bank_name, r.card_last4, r.approval_code, r.matched_receipt_id,
         r.ai_status, r.ai_at, r.ai_changes, r.ai_data, r.flags,
         (select sl.id from receipts sl where sl.matched_receipt_id = r.id limit 1) as matched_slip_id,
         s.name as station_name, u.full_name as uploader_name
    from receipts r
    join stations s on s.id = r.station_id
    join users u on u.id = r.uploaded_by`;
