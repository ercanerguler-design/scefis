import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { audit, query, tx, type Row } from '@/lib/db';
import { handle, HttpError, oneOf, optDate, optNum, optStr, readJson, reqUuid } from '@/lib/http';
import { requireAuth } from '@/lib/auth';
import {
  DOC_KINDS, PAYMENT_METHODS, receiptDto, receiptScope, RECEIPT_SELECT, RECEIPT_STATUSES, RECEIPT_TYPES,
} from '@/lib/receipts';
import { normalizePlate, processReceipt } from '@/lib/review';
import { aiEnabled } from '@/lib/ai';
import { normalizeBank } from '@/lib/banks';

export const runtime = 'nodejs';
export const maxDuration = 60; // yapay zekâ okuması yanıttan sonra arka planda sürer

const MAX_IMAGE_BYTES = 3_000_000; // Vercel gövde sınırı 4.5 MB; base64 ile ~4 MB

/** Fiş listesi: ?station_id=&type=&status=&from=YYYY-MM-DD&to=&mine=1&limit=&offset= */
export const GET = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const type = sp.get('type');
  const status = sp.get('status');
  const limit = Math.min(Math.max(Number(sp.get('limit') ?? 30) || 30, 1), 100);
  const offset = Math.max(Number(sp.get('offset') ?? 0) || 0, 0);

  const params: unknown[] = [];
  const scope = receiptScope(
    ctx,
    {
      station_ids: sp.get('station_id') ? [sp.get('station_id')!] : undefined,
      receipt_type: type ? oneOf(type, RECEIPT_TYPES, 'Tür') : undefined,
      status: status ? oneOf(status, RECEIPT_STATUSES, 'Durum') : undefined,
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
      mine: sp.get('mine') === '1',
      flagged: sp.get('flagged') === '1',
      doc_kind: sp.get('doc_kind') ? oneOf(sp.get('doc_kind'), DOC_KINDS, 'Belge türü') : undefined,
      plate: sp.get('plate') ?? undefined,
    },
    params,
  );

  const q = sp.get('q')?.trim();
  let search = '';
  if (q) {
    params.push(`%${q}%`);
    search = ` and (r.receipt_number ilike $${params.length} or r.vendor_name ilike $${params.length} or r.vehicle_plate ilike $${params.length})`;
  }

  params.push(limit + 1, offset);
  const rows = await query(
    `${RECEIPT_SELECT} where ${scope}${search}
     order by coalesce(r.receipt_date, r.created_at) desc, r.created_at desc
     limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  return Response.json({ receipts: rows.slice(0, limit).map(receiptDto), has_more: rows.length > limit });
});

/** Yeni fiş kaydı (mobil uygulamadan; çevrimdışı kuyruktan tekrar gönderilebilir) */
export const POST = handle(async (req: Request) => {
  const ctx = await requireAuth(req);
  const b = await readJson(req);

  const stationId = reqUuid(b.station_id, 'İstasyon');
  if (!ctx.stationIds.includes(stationId)) throw new HttpError(403, 'Bu istasyona fiş ekleme yetkiniz yok');
  const idempotencyKey = reqUuid(b.idempotency_key, 'idempotency_key');

  // Bağlantı koptuysa ve aynı istek tekrar geldiyse: ilk kaydı döndür
  const [prev] = await query(`select id from receipts where uploaded_by = $1 and idempotency_key = $2`, [
    ctx.userId,
    idempotencyKey,
  ]);
  if (prev) return Response.json({ receipt: await loadReceipt(prev.id), idempotent_replay: true });

  const f = {
    receipt_type: oneOf(b.receipt_type, RECEIPT_TYPES, 'Fiş türü'),
    source: oneOf(b.source ?? 'ocr', ['ocr', 'qr', 'manual'] as const, 'Kaynak'),
    receipt_number: optStr(b.receipt_number, 'Fiş no', 60),
    vendor_name: optStr(b.vendor_name, 'Firma', 200),
    vendor_tax_number: optStr(b.vendor_tax_number, 'VKN', 20),
    vehicle_plate: plate(optStr(b.vehicle_plate, 'Plaka', 20)),
    fuel_type: optStr(b.fuel_type, 'Yakıt türü', 40),
    fuel_liters: optNum(b.fuel_liters, 'Litre', 0, 1e6),
    unit_price: optNum(b.unit_price, 'Birim fiyat', 0, 1e6),
    receipt_date: optDate(b.receipt_date, 'Fiş tarihi'),
    tax_amount: optNum(b.tax_amount, 'KDV', 0),
    total_amount: optNum(b.total_amount, 'Toplam', 0),
    ocr_text: optStr(b.ocr_text, 'OCR metni', 20000),
    qr_payload: optStr(b.qr_payload, 'QR', 4000),
    ocr_confidence: optNum(b.ocr_confidence, 'Güven', 0, 1),
    doc_kind: oneOf(b.doc_kind ?? 'receipt', DOC_KINDS, 'Belge türü'),
    payment_method: b.payment_method ? oneOf(b.payment_method, PAYMENT_METHODS, 'Ödeme') : null,
    bank_name: normalizeBank(optStr(b.bank_name, 'Banka', 80)),
    card_last4: optStr(b.card_last4, 'Kart son 4 hane', 4),
    approval_code: optStr(b.approval_code, 'Onay kodu', 30),
  };
  if (f.card_last4 && !/^\d{4}$/.test(f.card_last4)) throw new HttpError(400, 'Kart son 4 hane 4 rakam olmalı');
  const ocrFields = ocrFieldsOf(b.ocr_fields);
  // Yeni uygulama fişleri sepete (taslak) koyar; personel "Onaya gönder" deyince yöneticiye düşer
  const draft = b.draft === true;
  if (f.total_amount === null) throw new HttpError(400, 'Genel toplam zorunlu');

  if (typeof b.image_base64 !== 'string') throw new HttpError(400, 'Fiş fotoğrafı zorunlu');
  const image = Buffer.from(b.image_base64, 'base64');
  const isJpeg = image[0] === 0xff && image[1] === 0xd8;
  const isPng = image[0] === 0x89 && image[1] === 0x50;
  if (image.length < 1000 || (!isJpeg && !isPng)) throw new HttpError(400, 'Fotoğraf okunamadı (JPEG/PNG olmalı)');
  if (image.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'Fotoğraf çok büyük');
  const sha = createHash('sha256').update(image).digest('hex');

  const [sameImage] = await query(`select id from receipts where company_id = $1 and image_sha256 = $2`, [
    ctx.companyId,
    sha,
  ]);
  if (sameImage) {
    throw new HttpError(409, 'Bu fotoğraf daha önce yüklenmiş', { code: 'duplicate_image', existing_id: sameImage.id });
  }

  // Aynı fiş farklı fotoğrafla yüklenmiş olabilir → otomatik ret yok, yönetici kontrolüne düşer
  let dupe: Row | undefined;
  if (f.receipt_number) {
    [dupe] = await query(
      `select id from receipts
        where company_id = $1 and receipt_number = $2 and total_amount = $3 and doc_kind <> 'slip' and $6::text <> 'slip'
          and coalesce(vendor_tax_number, '') = coalesce($4, '')
          and ($5::timestamptz is null or receipt_date is null
               or abs(extract(epoch from (receipt_date - $5::timestamptz))) < 86400)
          and status <> 'rejected'
        limit 1`,
      [ctx.companyId, f.receipt_number, f.total_amount, f.vendor_tax_number, f.receipt_date, f.doc_kind],
    );
  }

  try {
    const id = await tx(async (q) => {
      const { rows } = await q.query(
        `insert into receipts (
           company_id, station_id, uploaded_by, receipt_type, status, source, receipt_number, vendor_name,
           vendor_tax_number, vehicle_plate, fuel_type, fuel_liters, unit_price, receipt_date, tax_amount,
           total_amount, ocr_text, qr_payload, ocr_confidence, image_sha256, idempotency_key, possible_duplicate_of, submitted_at,
           doc_kind, payment_method, bank_name, card_last4, approval_code, ocr_fields, ai_status)
         values ($1,$2,$3,$4::receipt_type,$5::receipt_status,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,
                 case when $5::text = 'draft' then null else now() end,
                 $23,$24,$25,$26,$27,$28::jsonb,$29)
         returning id`,
        [
          ctx.companyId, stationId, ctx.userId, f.receipt_type, draft ? 'draft' : dupe ? 'pending_review' : 'submitted', f.source,
          f.receipt_number, f.vendor_name, f.vendor_tax_number, f.vehicle_plate, f.fuel_type, f.fuel_liters,
          f.unit_price, f.receipt_date, f.tax_amount, f.total_amount, f.ocr_text, f.qr_payload, f.ocr_confidence,
          sha, idempotencyKey, dupe?.id ?? null,
          f.doc_kind, f.payment_method, f.bank_name, f.card_last4, f.approval_code,
          ocrFields ? JSON.stringify(ocrFields) : null, aiEnabled() ? 'pending' : 'skipped',
        ],
      );
      const rid = rows[0].id as string;
      await q.query(
        `insert into receipt_images (receipt_id, content_type, size_bytes, data) values ($1, $2, $3, $4)`,
        [rid, isPng ? 'image/png' : 'image/jpeg', image.length, image],
      );
      await audit(q, ctx.companyId, ctx.userId, 'receipt.create', 'receipt', rid, {
        station_id: stationId,
        total: f.total_amount,
        possible_duplicate_of: dupe?.id ?? null,
      });
      return rid;
    });
    // Yanıt hemen döner; yapay zekâ okuması, slip eşleştirme ve uyarılar arka planda
    after(() => processReceipt(id).catch((e) => console.error('Fiş işleme hatası', id, e)));
    return Response.json(
      { receipt: await loadReceipt(id), possible_duplicate: Boolean(dupe) },
      { status: 201 },
    );
  } catch (e) {
    if ((e as { code?: string }).code === '23505') {
      // Eşzamanlı tekrar gönderim
      const [again] = await query(`select id from receipts where uploaded_by = $1 and idempotency_key = $2`, [
        ctx.userId,
        idempotencyKey,
      ]);
      if (again) return Response.json({ receipt: await loadReceipt(again.id), idempotent_replay: true });
      throw new HttpError(409, 'Bu fotoğraf daha önce yüklenmiş', { code: 'duplicate_image' });
    }
    throw e;
  }
});

const plate = (v: string | null) => (v ? normalizePlate(v) ?? v.toUpperCase().replace(/\s+/g, ' ') : null);

/** Telefonun ilk okuduğu değerler: personelin elle düzelttiği alanları ayırt etmek için */
function ocrFieldsOf(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const keys = [
    'receipt_type', 'receipt_number', 'vendor_name', 'vendor_tax_number', 'vehicle_plate', 'fuel_type', 'fuel_liters',
    'unit_price', 'receipt_date', 'tax_amount', 'total_amount', 'doc_kind', 'payment_method', 'bank_name', 'card_last4',
    'approval_code',
  ];
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const x = (v as Record<string, unknown>)[k];
    if (x === null || typeof x === 'string' || typeof x === 'number') out[k] = typeof x === 'string' ? x.slice(0, 200) : x;
  }
  if (typeof out.vehicle_plate === 'string') out.vehicle_plate = plate(out.vehicle_plate);
  return out;
}

async function loadReceipt(id: string) {
  const [r] = await query(`${RECEIPT_SELECT} where r.id = $1`, [id]);
  return receiptDto(r);
}
