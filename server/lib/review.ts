import { query, tx, type Queryable, type Row } from './db';
import { normalizeBank } from './banks';
import { aiEnabled, AI_MODEL, readWithAi, type AiReceipt } from './ai';

/** Şüpheli fiş uyarısı */
export interface Flag {
  code: string;
  level: 'info' | 'warn' | 'danger';
  message: string;
}

export interface AiChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
  applied: boolean;
}

const LABELS: Record<string, string> = {
  doc_kind: 'Belge türü',
  receipt_type: 'Fiş türü',
  vendor_name: 'Firma',
  vendor_tax_number: 'VKN / TCKN',
  receipt_number: 'Fiş no',
  receipt_date: 'Tarih',
  total_amount: 'Genel toplam',
  tax_amount: 'KDV',
  payment_method: 'Ödeme',
  bank_name: 'Banka',
  card_last4: 'Kart son 4 hane',
  approval_code: 'Onay kodu',
  fuel_type: 'Yakıt türü',
  fuel_liters: 'Litre',
  unit_price: 'Birim fiyat',
  vehicle_plate: 'Plaka',
};

const fmtTL = (v: unknown) =>
  v === null || v === undefined ? '—' : `${Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

/** Plakayı "06 ABC 123" biçimine getirir; geçersizse null */
export function normalizePlate(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.toUpperCase().replace(/[^0-9A-ZÇĞİÖŞÜ]/g, '').replace(/İ/g, 'I');
  const m = /^(0[1-9]|[1-7]\d|8[01])([A-Z]{1,3})(\d{2,4})$/.exec(s);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : null;
}

/** Yapay zekâ çıktısını veritabanı sütunlarına çevirir */
export function aiToColumns(a: AiReceipt): Record<string, unknown> {
  let receiptDate: string | null = null;
  if (a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date)) {
    const t = a.time && /^\d{2}:\d{2}$/.test(a.time) ? a.time : '00:00';
    const d = new Date(`${a.date}T${t}:00+03:00`);
    // gelecekteki ya da çok eski tarih büyük olasılıkla yanlış okumadır
    if (!Number.isNaN(d.getTime()) && d.getTime() < Date.now() + 2 * 864e5 && d.getUTCFullYear() >= 2000) {
      receiptDate = d.toISOString();
    }
  }
  const pos = (v: number | null) => (v !== null && Number.isFinite(v) && v > 0 ? Math.round(v * 10000) / 10000 : null);
  const digits = (v: string | null, min: number, max: number) => {
    const d = (v ?? '').replace(/\D/g, '');
    return d.length >= min && d.length <= max ? d : null;
  };
  const docKind = a.doc_kind === 'other' ? null : a.doc_kind;
  return {
    doc_kind: docKind,
    receipt_type: a.is_fuel ? 'fuel' : null,
    vendor_name: a.vendor_name?.trim() || null,
    vendor_tax_number: digits(a.vendor_tax_number, 10, 11),
    receipt_number: a.receipt_number?.trim() || null,
    receipt_date: receiptDate,
    total_amount: pos(a.total) === null ? null : Math.round(a.total! * 100) / 100,
    tax_amount: pos(a.tax_total) === null ? null : Math.round(a.tax_total! * 100) / 100,
    payment_method: a.payment_method === 'unknown' ? null : a.payment_method,
    bank_name: normalizeBank(a.bank_name),
    card_last4: digits(a.card_last4, 4, 4),
    approval_code: a.approval_code?.trim() || null,
    fuel_type: a.is_fuel ? a.fuel_type : null,
    fuel_liters: a.is_fuel ? pos(a.liters) : null,
    unit_price: a.is_fuel ? pos(a.unit_price) : null,
    vehicle_plate: normalizePlate(a.vehicle_plate),
  };
}

const NUMERIC = new Set(['total_amount', 'tax_amount', 'fuel_liters', 'unit_price']);

function same(field: string, a: unknown, b: unknown): boolean {
  if (a === null || a === undefined || a === '') return b === null || b === undefined || b === '';
  if (b === null || b === undefined || b === '') return false;
  if (NUMERIC.has(field)) return Math.abs(Number(a) - Number(b)) < 0.006;
  if (field === 'receipt_date') {
    const x = new Date(String(a)).getTime(), y = new Date(String(b)).getTime();
    // saat okunamadıysa (00:00) aynı gün yeterli
    return Math.abs(x - y) < 60_000 || new Date(x + 3 * 3600e3).toISOString().slice(0, 10) === new Date(y + 3 * 3600e3).toISOString().slice(0, 10);
  }
  const n = (v: unknown) => String(v).toUpperCase().replace(/[^0-9A-ZÇĞİÖŞÜ]/g, '').replace(/^0+(?=\d)/, '');
  return n(a) === n(b);
}

/**
 * Yapay zekâ sonucunu kayda uygular.
 * - Boş alan → doldurulur.
 * - Personel alanı telefonun okuduğu gibi bıraktıysa (elle düzeltmediyse) → yapay zekânın değeri geçer.
 * - Personel elle düzelttiyse → personelin değeri kalır, fark uyarı olarak yöneticiye gösterilir.
 * - Okuma güveni düşükse yalnızca boş alanlar doldurulur.
 */
export function mergeAi(row: Row, ai: AiReceipt): { set: Record<string, unknown>; changes: AiChange[] } {
  const cols = aiToColumns(ai);
  const ocr = (row.ocr_fields ?? null) as Record<string, unknown> | null;
  const set: Record<string, unknown> = {};
  const changes: AiChange[] = [];
  for (const [field, to] of Object.entries(cols)) {
    if (to === null || to === undefined) continue;
    const raw = row[field];
    const cur = NUMERIC.has(field) && raw !== null && raw !== undefined ? Number(raw) : raw instanceof Date ? raw.toISOString() : raw;
    if (field === 'doc_kind' && to === 'receipt') continue; // varsayılan
    if (same(field, cur, to)) continue;
    const empty = cur === null || cur === undefined || cur === '';
    const untouched = ocr !== null && field in ocr && same(field, cur, ocr[field]);
    const auto = field === 'doc_kind' || field === 'receipt_type' || field === 'payment_method' || field === 'bank_name' || field === 'card_last4' || field === 'approval_code';
    const apply = empty || ((untouched || auto) && ai.confidence !== 'low');
    if (apply) set[field] = to;
    if (!empty || field === 'total_amount') {
      changes.push({ field, label: LABELS[field] ?? field, from: cur ?? null, to, applied: apply });
    } else {
      changes.push({ field, label: LABELS[field] ?? field, from: null, to, applied: true });
    }
  }
  // Akaryakıt değilse yakıt alanlarını yapay zekâ adına silme (personelin bilgisi kalır)
  return { set, changes };
}

/** Banka slibini aynı tutardaki fişle eşleştirir; eşleşirse fişe banka bilgisi işlenir */
async function matchSlip(q: Queryable, slip: Row): Promise<string | null> {
  if (slip.doc_kind !== 'slip' || slip.total_amount === null) return null;
  const { rows } = await q.query(
    `select id from receipts
      where company_id = $1 and doc_kind <> 'slip' and id <> $2 and status <> 'rejected'
        and abs(total_amount - $3) < 0.01
        and ($4::timestamptz is null or receipt_date is null or abs(extract(epoch from (receipt_date - $4::timestamptz))) < 2 * 86400)
        and not exists (select 1 from receipts s where s.matched_receipt_id = receipts.id)
      order by (station_id = $5) desc, abs(extract(epoch from (coalesce(receipt_date, created_at) - coalesce($4::timestamptz, $6::timestamptz)))) asc
      limit 1`,
    [slip.company_id, slip.id, slip.total_amount, slip.receipt_date, slip.station_id, slip.created_at],
  );
  const target = rows[0]?.id as string | undefined;
  if (!target) return null;
  await q.query(`update receipts set matched_receipt_id = $1 where id = $2`, [target, slip.id]);
  await q.query(
    `update receipts
        set payment_method = coalesce(payment_method, 'card'),
            bank_name = coalesce(bank_name, $2), card_last4 = coalesce(card_last4, $3), approval_code = coalesce(approval_code, $4),
            updated_at = now()
      where id = $1`,
    [target, slip.bank_name, slip.card_last4, slip.approval_code],
  );
  return target;
}

/** Bekleyen slipler için: yeni gelen fişle eşleşebilecek slip var mı */
async function matchReceiptToSlip(q: Queryable, r: Row) {
  if (r.doc_kind === 'slip' || r.total_amount === null) return;
  const { rows } = await q.query(
    `select * from receipts
      where company_id = $1 and doc_kind = 'slip' and matched_receipt_id is null and status <> 'rejected'
        and abs(total_amount - $2) < 0.01
        and ($3::timestamptz is null or receipt_date is null or abs(extract(epoch from (receipt_date - $3::timestamptz))) < 2 * 86400)
      order by created_at limit 1`,
    [r.company_id, r.total_amount, r.receipt_date],
  );
  if (rows[0]) await matchSlip(q, rows[0]);
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** Şüpheli fiş kuralları */
export async function computeFlags(q: Queryable, r: Row): Promise<Flag[]> {
  const f: Flag[] = [];
  const total = r.total_amount === null ? null : Number(r.total_amount);
  const tax = r.tax_amount === null ? null : Number(r.tax_amount);
  const liters = r.fuel_liters === null ? null : Number(r.fuel_liters);
  const unit = r.unit_price === null ? null : Number(r.unit_price);
  const fuel = r.receipt_type === 'fuel';

  if (r.possible_duplicate_of) f.push({ code: 'duplicate', level: 'danger', message: 'Aynı fiş no ve tutarla başka bir kayıt var (olası mükerrer)' });

  const changes = (r.ai_changes ?? []) as AiChange[];
  // sonradan elle aynı değere çekildiyse uyarı kalkar
  const notApplied = changes.filter((c) => !c.applied && !same(c.field, r[c.field], c.to));
  for (const c of notApplied) {
    const show = (v: unknown) => (NUMERIC.has(c.field) ? fmtTL(v) : c.field === 'receipt_date' ? new Date(String(v)).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : String(v));
    f.push({
      code: `ai_mismatch_${c.field}`,
      level: c.field === 'total_amount' ? 'danger' : 'warn',
      message: `${c.label}: yapay zekâ fişte "${show(c.to)}" okudu, kayıtta "${show(c.from)}" var`,
    });
  }
  const ai = r.ai_data as AiReceipt | null;
  if (ai?.confidence === 'low') f.push({ code: 'ai_low', level: 'warn', message: 'Fotoğraf net değil; yapay zekâ okumadan emin değil, fişi kontrol edin' });
  if (ai?.note) f.push({ code: 'ai_note', level: 'info', message: `Yapay zekâ notu: ${ai.note}` });
  if (r.ai_status === 'error') f.push({ code: 'ai_error', level: 'info', message: 'Yapay zekâ okuması yapılamadı; bilgiler telefon okumasından' });

  if (total !== null && tax !== null && tax > 0) {
    if (tax >= total || tax > total * (20 / 120) + 0.05) {
      f.push({ code: 'tax_ratio', level: 'warn', message: `KDV (${fmtTL(tax)}) toplam tutara göre yüksek; %20'yi aşıyor` });
    }
  }
  if (fuel && liters !== null && unit !== null && total !== null) {
    const calc = liters * unit;
    if (Math.abs(calc - total) > Math.max(1, total * 0.02)) {
      f.push({ code: 'liters_price', level: 'warn', message: `Litre × birim fiyat (${fmtTL(calc)}) toplamı (${fmtTL(total)}) tutmuyor` });
    }
  }
  if (fuel && liters !== null && liters > 150) f.push({ code: 'liters_high', level: 'warn', message: `Tek seferde ${liters.toLocaleString('tr-TR')} litre: olağandışı yüksek dolum` });
  if (fuel && !r.vehicle_plate && r.doc_kind !== 'slip') f.push({ code: 'plate_missing', level: 'info', message: 'Akaryakıt fişinde plaka yok' });
  if (total === null) f.push({ code: 'no_total', level: 'danger', message: 'Genel toplam yok' });

  if (r.receipt_date) {
    const d = new Date(r.receipt_date).getTime();
    if (d > Date.now() + 864e5) f.push({ code: 'future_date', level: 'danger', message: 'Fiş tarihi ileri bir gün' });
    else if (d < Date.now() - 90 * 864e5) f.push({ code: 'old_date', level: 'info', message: 'Fiş 90 günden eski' });
  }

  if (fuel && r.vehicle_plate) {
    const { rows } = await q.query(
      `select count(*)::int as n from receipts
        where company_id = $1 and id <> $2 and vehicle_plate = $3 and receipt_type = 'fuel' and status <> 'rejected'
          and doc_kind <> 'slip'
          and abs(extract(epoch from (coalesce(receipt_date, created_at) - coalesce($4::timestamptz, $5::timestamptz)))) < 6 * 3600`,
      [r.company_id, r.id, r.vehicle_plate, r.receipt_date, r.created_at],
    );
    if (rows[0].n > 0) f.push({ code: 'plate_repeat', level: 'warn', message: `${r.vehicle_plate} plakasına 6 saat içinde ${rows[0].n + 1}. dolum` });
  }
  if (fuel && unit !== null && r.fuel_type) {
    const { rows } = await q.query(
      `select unit_price::float8 as u from receipts
        where company_id = $1 and id <> $2 and fuel_type = $3 and unit_price is not null and status <> 'rejected'
          and created_at > now() - interval '30 days'
        order by created_at desc limit 200`,
      [r.company_id, r.id, r.fuel_type],
    );
    if (rows.length >= 5) {
      const m = median(rows.map((x) => x.u as number));
      if (m > 0 && Math.abs(unit - m) / m > 0.12) {
        f.push({ code: 'price_outlier', level: 'warn', message: `${r.fuel_type} birim fiyatı (${fmtTL(unit)}) son 30 günün ortancasından (${fmtTL(m)}) %${Math.round((Math.abs(unit - m) / m) * 100)} farklı` });
      }
    }
  }
  if (r.doc_kind === 'slip' && !r.matched_receipt_id) f.push({ code: 'slip_unmatched', level: 'info', message: 'Banka slibi henüz bir fişle eşleşmedi' });
  return f;
}

/** Olası mükerrer kontrolü (yapay zekâ fiş no / tutarı düzelttiyse yeniden bakılır) */
async function recheckDuplicate(q: Queryable, r: Row) {
  if (!r.receipt_number || r.total_amount === null || r.doc_kind === 'slip') return;
  const { rows } = await q.query(
    `select id from receipts
      where company_id = $1 and id <> $2 and receipt_number = $3 and total_amount = $4 and doc_kind <> 'slip'
        and coalesce(vendor_tax_number, '') = coalesce($5, '') and status <> 'rejected'
        and ($6::timestamptz is null or receipt_date is null or abs(extract(epoch from (receipt_date - $6::timestamptz))) < 86400)
        and created_at < $7
      order by created_at limit 1`,
    [r.company_id, r.id, r.receipt_number, r.total_amount, r.vendor_tax_number, r.receipt_date, r.created_at],
  );
  const dupe = rows[0]?.id ?? null;
  if (dupe && !r.possible_duplicate_of) {
    await q.query(
      `update receipts set possible_duplicate_of = $2,
              status = (case when status = 'submitted' then 'pending_review' else status end)::receipt_status
        where id = $1`,
      [r.id, dupe],
    );
  }
}

/** Kaydı yeniden oku, uyarıları güncelle */
export async function refreshFlags(q: Queryable, id: string) {
  const { rows } = await q.query(`select * from receipts where id = $1`, [id]);
  if (!rows[0]) return;
  await recheckDuplicate(q, rows[0]);
  if (rows[0].doc_kind === 'slip') await matchSlip(q, rows[0]);
  else await matchReceiptToSlip(q, rows[0]);
  const { rows: again } = await q.query(`select * from receipts where id = $1`, [id]);
  const flags = await computeFlags(q, again[0]);
  await q.query(`update receipts set flags = $2::jsonb where id = $1`, [id, JSON.stringify(flags)]);
}

/**
 * Fişi yapay zekâ ile okur, sonucu uygular, eşleştirir ve uyarıları hesaplar.
 * Yükleme isteğinin yanıtından sonra arka planda çalışır; hata fişi bozmaz.
 */
export async function processReceipt(id: string, { force = false } = {}): Promise<void> {
  if (!aiEnabled()) {
    await tx((q) => refreshFlags(q, id));
    return;
  }
  const [row] = await query(
    `select r.*, i.data as image_data, i.content_type from receipts r
       left join lateral (select data, content_type from receipt_images where receipt_id = r.id order by created_at limit 1) i on true
      where r.id = $1`,
    [id],
  );
  if (!row || !row.image_data) return;
  if (!force && row.ai_status === 'done') return;
  let ai: AiReceipt;
  try {
    const img = Buffer.isBuffer(row.image_data) ? row.image_data : Buffer.from(row.image_data as Uint8Array);
    ai = await readWithAi(img, row.content_type === 'image/png' ? 'image/png' : 'image/jpeg');
  } catch (e) {
    console.error('Yapay zekâ okuma hatası', id, e);
    await tx(async (q) => {
      await q.query(`update receipts set ai_status = 'error', ai_error = $2, ai_at = now() where id = $1`, [id, String((e as Error).message).slice(0, 300)]);
      await refreshFlags(q, id);
    });
    return;
  }
  await tx(async (q) => {
    const { rows } = await q.query(`select * from receipts where id = $1 for update`, [id]);
    const cur = rows[0];
    if (!cur) return;
    // Onaylı / reddedilmiş fişe dokunulmaz; yalnızca okuma sonucu saklanır
    const editable = ['draft', 'submitted', 'pending_review'].includes(cur.status);
    const { set, changes } = mergeAi(cur, ai);
    const finalChanges = editable ? changes : changes.map((c) => ({ ...c, applied: false }));
    const sets: string[] = [];
    const vals: unknown[] = [id];
    if (editable) {
      for (const [k, v] of Object.entries(set)) {
        vals.push(v);
        sets.push(`${k} = $${vals.length}${k === 'receipt_type' ? '::receipt_type' : k === 'receipt_date' ? '::timestamptz' : ''}`);
      }
    }
    vals.push(JSON.stringify(ai), JSON.stringify(finalChanges));
    sets.push(`ai_status = 'done'`, `ai_error = null`, `ai_at = now()`, `ai_data = $${vals.length - 1}::jsonb`, `ai_changes = $${vals.length}::jsonb`);
    if (Object.keys(set).length && editable) sets.push('updated_at = now()');
    await q.query(`update receipts set ${sets.join(', ')} where id = $1`, vals);
    await q.query(
      `insert into audit_logs (company_id, user_id, action, entity_type, entity_id, details) values ($1, null, 'receipt.ai_read', 'receipt', $2, $3::jsonb)`,
      [cur.company_id, id, JSON.stringify({ model: AI_MODEL, confidence: ai.confidence, changes: finalChanges })],
    );
    await refreshFlags(q, id);
  });
}
