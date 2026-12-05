import ExcelJS from 'exceljs';
import type { Row } from './db';
import { DOC_KIND_LABELS, PAYMENT_LABELS, STATUS_LABELS, TYPE_LABELS } from './receipts';

const MONEY = '#,##0.00';
const LITER = '#,##0.000';
const NAVY = 'FF0B1F3A';

function trParts(d: Date | string | null) {
  if (!d) return { date: '', time: '', day: '' };
  const x = new Date(new Date(d).getTime() + 3 * 3600_000); // Türkiye saati (UTC+3)
  const iso = x.toISOString();
  return {
    day: iso.slice(0, 10),
    date: `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`,
    time: iso.slice(11, 16),
  };
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function styleHeader(ws: ExcelJS.Worksheet) {
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  h.alignment = { vertical: 'middle' };
  h.height = 22;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
}

function addTotalRow(ws: ExcelJS.Worksheet, label: string, sumKeys: string[]) {
  if (ws.rowCount < 2) return;
  const row: Record<string, unknown> = {};
  const first = ws.columns[0]?.key;
  if (first) row[first] = label;
  for (const k of sumKeys) {
    const col = ws.getColumn(k);
    const letter = col.letter;
    row[k] = { formula: `SUM(${letter}2:${letter}${ws.rowCount})` };
  }
  const r = ws.addRow(row);
  r.font = { bold: true };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F7F8' } };
}

const DETAIL_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: 'Fiş Tarihi', key: 'date', width: 12 },
  { header: 'Saat', key: 'time', width: 7 },
  { header: 'İstasyon / Şube', key: 'station', width: 22 },
  { header: 'Personel', key: 'uploader', width: 20 },
  { header: 'Belge', key: 'doc', width: 9 },
  { header: 'Tür', key: 'type', width: 11 },
  { header: 'Durum', key: 'status', width: 16 },
  { header: 'Fiş No', key: 'number', width: 12 },
  { header: 'Firma', key: 'vendor', width: 26 },
  { header: 'VKN / TCKN', key: 'vkn', width: 13 },
  { header: 'Plaka', key: 'plate', width: 12 },
  { header: 'Yakıt', key: 'fuel', width: 11 },
  { header: 'Litre', key: 'liters', width: 10, style: { numFmt: LITER } },
  { header: 'Birim Fiyat', key: 'unit', width: 11, style: { numFmt: '#,##0.0000' } },
  { header: 'KDV', key: 'tax', width: 12, style: { numFmt: MONEY } },
  { header: 'Genel Toplam', key: 'total', width: 14, style: { numFmt: MONEY } },
  { header: 'Para Birimi', key: 'currency', width: 10 },
  { header: 'Ödeme', key: 'payment', width: 12 },
  { header: 'Banka', key: 'bank', width: 16 },
  { header: 'Kart Son 4', key: 'card', width: 10 },
  { header: 'Yapay Zekâ', key: 'ai', width: 14 },
  { header: 'Uyarılar', key: 'flags', width: 40 },
  { header: 'Kaynak', key: 'source', width: 8 },
  { header: 'Olası Mükerrer', key: 'dupe', width: 13 },
  { header: 'Kayıt Zamanı', key: 'created', width: 17 },
  { header: 'Kayıt No', key: 'id', width: 38 },
];

function detailRow(r: Row) {
  const d = trParts(r.receipt_date ?? r.created_at);
  const c = trParts(r.created_at);
  return {
    date: d.date,
    time: r.receipt_date ? d.time : '',
    station: r.station_name,
    uploader: r.uploader_name,
    doc: DOC_KIND_LABELS[r.doc_kind] ?? 'Fiş',
    type: TYPE_LABELS[r.receipt_type] ?? r.receipt_type,
    status: STATUS_LABELS[r.status] ?? r.status,
    number: r.receipt_number,
    vendor: r.vendor_name,
    vkn: r.vendor_tax_number,
    plate: r.vehicle_plate,
    fuel: r.fuel_type,
    liters: n(r.fuel_liters),
    unit: n(r.unit_price),
    tax: n(r.tax_amount),
    total: n(r.total_amount),
    currency: String(r.currency ?? 'TRY').trim(),
    payment: PAYMENT_LABELS[r.payment_method] ?? '',
    bank: r.bank_name ?? '',
    card: r.card_last4 ?? '',
    ai: aiLabel(r),
    flags: warnFlags(r).map((f) => f.message).join(' · '),
    source: String(r.source ?? '').toUpperCase(),
    dupe: r.possible_duplicate_of ? 'EVET' : '',
    created: `${c.date} ${c.time}`,
    id: r.id,
  };
}

type FlagRow = { code: string; level: string; message: string };
const warnFlags = (r: Row): FlagRow[] => ((r.flags ?? []) as FlagRow[]).filter((f) => f.level !== 'info');

function aiLabel(r: Row) {
  if (r.ai_status === 'done') {
    const fixed = ((r.ai_changes ?? []) as { applied: boolean }[]).filter((c) => c.applied).length;
    return fixed ? `${fixed} alan düzeltildi` : 'Doğrulandı';
  }
  if (r.ai_status === 'error') return 'Okunamadı';
  if (r.ai_status === 'pending') return 'Bekliyor';
  return '';
}

function detailSheet(wb: ExcelJS.Workbook, name: string, rows: Row[]) {
  const ws = wb.addWorksheet(name);
  ws.columns = DETAIL_COLUMNS;
  rows.forEach((r) => ws.addRow(detailRow(r)));
  styleHeader(ws);
  addTotalRow(ws, 'TOPLAM', ['liters', 'tax', 'total']);
}

type Agg = { count: number; fuel: number; expense: number; other: number; tax: number; total: number; liters: number };
const emptyAgg = (): Agg => ({ count: 0, fuel: 0, expense: 0, other: 0, tax: 0, total: 0, liters: 0 });
function addAgg(a: Agg, r: Row) {
  const t = n(r.total_amount) ?? 0;
  a.count++;
  a.total += t;
  a.tax += n(r.tax_amount) ?? 0;
  a.liters += n(r.fuel_liters) ?? 0;
  if (r.receipt_type === 'fuel') a.fuel += t;
  else if (r.receipt_type === 'expense') a.expense += t;
  else a.other += t;
}

const SUMMARY_COLUMNS = (first: string, firstKey: string): Partial<ExcelJS.Column>[] => [
  { header: first, key: firstKey, width: 24 },
  { header: 'Fiş Sayısı', key: 'count', width: 10 },
  { header: 'Akaryakıt Toplamı', key: 'fuel', width: 17, style: { numFmt: MONEY } },
  { header: 'Gider Toplamı', key: 'expense', width: 15, style: { numFmt: MONEY } },
  { header: 'Diğer', key: 'other', width: 12, style: { numFmt: MONEY } },
  { header: 'KDV Toplamı', key: 'tax', width: 14, style: { numFmt: MONEY } },
  { header: 'Genel Toplam', key: 'total', width: 15, style: { numFmt: MONEY } },
  { header: 'Litre', key: 'liters', width: 12, style: { numFmt: LITER } },
];

function summarySheet(wb: ExcelJS.Workbook, name: string, first: string, groups: Map<string, Agg>) {
  const ws = wb.addWorksheet(name);
  ws.columns = SUMMARY_COLUMNS(first, 'key');
  for (const [key, a] of groups) ws.addRow({ key, ...a });
  styleHeader(ws);
  addTotalRow(ws, 'TOPLAM', ['count', 'fuel', 'expense', 'other', 'tax', 'total', 'liters']);
}

export async function buildWorkbook(
  rows: Row[],
  meta: { company: string; from?: string; to?: string; generatedBy: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SCE FİŞ · SCE INNOVATION';
  wb.created = new Date();
  wb.title = `${meta.company} fiş raporu`;

  // Okutulan her belge (fiş, fatura, banka slibi) toplamlara girer; slipler ayrıca kendi sayfasında listelenir
  const slips = rows.filter((r) => r.doc_kind === 'slip');
  const all = rows;

  detailSheet(wb, 'Tüm Fişler', rows);
  detailSheet(wb, 'Akaryakıt', rows.filter((r) => r.receipt_type === 'fuel'));
  detailSheet(wb, 'Giderler', rows.filter((r) => r.receipt_type !== 'fuel'));
  accountingSheet(wb, rows);

  const byStation = new Map<string, Agg>();
  const byUser = new Map<string, Agg>();
  const byDay = new Map<string, Agg>();
  for (const r of rows) {
    const s = r.station_name as string;
    const u = r.uploader_name as string;
    const d = trParts(r.receipt_date ?? r.created_at).date;
    for (const [m, k] of [[byStation, s], [byUser, u], [byDay, d]] as const) {
      if (!m.has(k)) m.set(k, emptyAgg());
      addAgg(m.get(k)!, r);
    }
  }
  const sortedDays = new Map(
    [...byDay.entries()].sort(([a], [b]) => a.split('.').reverse().join('').localeCompare(b.split('.').reverse().join(''))),
  );
  summarySheet(wb, 'İstasyon Özeti', 'İstasyon / Şube', byStation);
  summarySheet(wb, 'Personel Özeti', 'Personel', byUser);
  summarySheet(wb, 'Günlük Özet', 'Tarih', sortedDays);
  vehicleSheet(wb, rows);
  slipSheet(wb, slips, all);
  flagSheet(wb, all);

  const info = wb.addWorksheet('Rapor Bilgisi');
  info.columns = [
    { header: 'Alan', key: 'k', width: 22 },
    { header: 'Değer', key: 'v', width: 40 },
  ];
  const now = trParts(new Date());
  info.addRows([
    { k: 'Şirket', v: meta.company },
    { k: 'Dönem', v: `${meta.from ?? 'başlangıç'} — ${meta.to ?? 'bugün'}` },
    { k: 'Belge sayısı (fiş + fatura + slip)', v: rows.length },
    { k: 'Banka slibi sayısı', v: slips.length },
    { k: 'Oluşturan', v: meta.generatedBy },
    { k: 'Oluşturulma', v: `${now.date} ${now.time}` },
    { k: 'Not', v: 'Bu rapor fişlerin dijital arşividir; resmi e-belge yerine geçmez.' },
    { k: 'Muhasebe sayfası', v: 'Genel biçimdedir; muhasebe programınıza aktarmadan önce sütunları eşleyin.' },
  ]);
  styleHeader(info);
  info.autoFilter = undefined as unknown as string;

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Muhasebeciye: belge başına matrah / KDV / toplam (genel biçim) */
function accountingSheet(wb: ExcelJS.Workbook, rows: Row[]) {
  const ws = wb.addWorksheet('Muhasebe');
  ws.columns = [
    { header: 'Tarih', key: 'date', width: 12 },
    { header: 'Belge Türü', key: 'doc', width: 10 },
    { header: 'Belge No', key: 'number', width: 18 },
    { header: 'VKN / TCKN', key: 'vkn', width: 13 },
    { header: 'Firma Unvanı', key: 'vendor', width: 30 },
    { header: 'Açıklama', key: 'desc', width: 34 },
    { header: 'Masraf Yeri', key: 'station', width: 20 },
    { header: 'Matrah', key: 'base', width: 13, style: { numFmt: MONEY } },
    { header: 'KDV Oranı %', key: 'rate', width: 11 },
    { header: 'KDV', key: 'tax', width: 12, style: { numFmt: MONEY } },
    { header: 'Toplam', key: 'total', width: 13, style: { numFmt: MONEY } },
    { header: 'Ödeme', key: 'payment', width: 12 },
    { header: 'Banka', key: 'bank', width: 16 },
    { header: 'Durum', key: 'status', width: 14 },
  ];
  for (const r of rows) {
    const total = n(r.total_amount);
    const tax = n(r.tax_amount);
    const base = total !== null && tax !== null ? Math.round((total - tax) * 100) / 100 : null;
    const rate = base && tax ? Math.round((tax / base) * 100) : null;
    const desc =
      r.receipt_type === 'fuel'
        ? [r.fuel_type ?? 'Akaryakıt', n(r.fuel_liters) ? `${n(r.fuel_liters)!.toLocaleString('tr-TR')} L` : '', r.vehicle_plate ?? '']
            .filter(Boolean)
            .join(' · ')
        : (TYPE_LABELS[r.receipt_type] ?? '');
    ws.addRow({
      date: trParts(r.receipt_date ?? r.created_at).date,
      doc: DOC_KIND_LABELS[r.doc_kind] ?? 'Fiş',
      number: r.receipt_number,
      vkn: r.vendor_tax_number,
      vendor: r.vendor_name,
      desc,
      station: r.station_name,
      base,
      rate: rate && [1, 8, 10, 18, 20].includes(rate) ? rate : rate ? `~${rate}` : '',
      tax,
      total,
      payment: PAYMENT_LABELS[r.payment_method] ?? '',
      bank: r.bank_name ?? '',
      status: STATUS_LABELS[r.status] ?? r.status,
    });
  }
  styleHeader(ws);
  addTotalRow(ws, 'TOPLAM', ['base', 'tax', 'total']);
}

/** Araç / plaka bazında yakıt özeti */
function vehicleSheet(wb: ExcelJS.Workbook, rows: Row[]) {
  const ws = wb.addWorksheet('Araç Özeti');
  ws.columns = [
    { header: 'Plaka', key: 'plate', width: 13 },
    { header: 'Dolum Sayısı', key: 'count', width: 12 },
    { header: 'Toplam Litre', key: 'liters', width: 13, style: { numFmt: LITER } },
    { header: 'Toplam Tutar', key: 'total', width: 14, style: { numFmt: MONEY } },
    { header: 'Ort. Birim Fiyat', key: 'avg', width: 14, style: { numFmt: '#,##0.0000' } },
    { header: 'Yakıt', key: 'fuel', width: 14 },
    { header: 'İlk Dolum', key: 'first', width: 12 },
    { header: 'Son Dolum', key: 'last', width: 12 },
  ];
  const m = new Map<string, { count: number; liters: number; total: number; fuels: Set<string>; first: number; last: number }>();
  for (const r of rows) {
    if (r.receipt_type !== 'fuel') continue;
    const k = (r.vehicle_plate as string) || 'Plakasız';
    const t = new Date(r.receipt_date ?? r.created_at).getTime();
    const a = m.get(k) ?? { count: 0, liters: 0, total: 0, fuels: new Set<string>(), first: t, last: t };
    a.count++;
    a.liters += n(r.fuel_liters) ?? 0;
    a.total += n(r.total_amount) ?? 0;
    if (r.fuel_type) a.fuels.add(r.fuel_type);
    a.first = Math.min(a.first, t);
    a.last = Math.max(a.last, t);
    m.set(k, a);
  }
  const sorted = [...m.entries()].sort((a, b) => b[1].total - a[1].total);
  for (const [plate, a] of sorted) {
    ws.addRow({
      plate,
      count: a.count,
      liters: Math.round(a.liters * 1000) / 1000,
      total: Math.round(a.total * 100) / 100,
      avg: a.liters > 0 ? Math.round((a.total / a.liters) * 10000) / 10000 : null,
      fuel: [...a.fuels].join(', '),
      first: trParts(new Date(a.first)).date,
      last: trParts(new Date(a.last)).date,
    });
  }
  styleHeader(ws);
  addTotalRow(ws, 'TOPLAM', ['count', 'liters', 'total']);
}

function slipSheet(wb: ExcelJS.Workbook, slips: Row[], all: Row[]) {
  const ws = wb.addWorksheet('Banka Slipleri');
  ws.columns = [
    { header: 'Tarih', key: 'date', width: 12 },
    { header: 'Saat', key: 'time', width: 7 },
    { header: 'Banka', key: 'bank', width: 18 },
    { header: 'Kart Son 4', key: 'card', width: 10 },
    { header: 'Onay Kodu', key: 'approval', width: 12 },
    { header: 'Tutar', key: 'total', width: 13, style: { numFmt: MONEY } },
    { header: 'İstasyon / Şube', key: 'station', width: 20 },
    { header: 'Personel', key: 'uploader', width: 18 },
    { header: 'Eşleşen Fiş', key: 'match', width: 34 },
  ];
  const byId = new Map(all.map((r) => [r.id as string, r]));
  for (const r of slips) {
    const d = trParts(r.receipt_date ?? r.created_at);
    const m = r.matched_receipt_id ? byId.get(r.matched_receipt_id) : null;
    ws.addRow({
      date: d.date,
      time: r.receipt_date ? d.time : '',
      bank: r.bank_name ?? '',
      card: r.card_last4 ?? '',
      approval: r.approval_code ?? '',
      total: n(r.total_amount),
      station: r.station_name,
      uploader: r.uploader_name,
      match: m
        ? `${m.vendor_name ?? 'Fiş'} · No ${m.receipt_number ?? '—'}`
        : r.matched_receipt_id
          ? 'Eşleşti (rapor dönemi dışında)'
          : 'EŞLEŞMEDİ',
    });
  }
  styleHeader(ws);
  addTotalRow(ws, 'TOPLAM', ['total']);
}

function flagSheet(wb: ExcelJS.Workbook, rows: Row[]) {
  const ws = wb.addWorksheet('Şüpheli Fişler');
  ws.columns = [
    { header: 'Tarih', key: 'date', width: 12 },
    { header: 'İstasyon / Şube', key: 'station', width: 20 },
    { header: 'Personel', key: 'uploader', width: 18 },
    { header: 'Fiş No', key: 'number', width: 14 },
    { header: 'Firma', key: 'vendor', width: 24 },
    { header: 'Tutar', key: 'total', width: 13, style: { numFmt: MONEY } },
    { header: 'Durum', key: 'status', width: 14 },
    { header: 'Önem', key: 'level', width: 9 },
    { header: 'Uyarı', key: 'message', width: 70 },
  ];
  for (const r of rows) {
    for (const f of warnFlags(r)) {
      ws.addRow({
        date: trParts(r.receipt_date ?? r.created_at).date,
        station: r.station_name,
        uploader: r.uploader_name,
        number: r.receipt_number,
        vendor: r.vendor_name,
        total: n(r.total_amount),
        status: STATUS_LABELS[r.status] ?? r.status,
        level: f.level === 'danger' ? 'YÜKSEK' : 'Orta',
        message: f.message,
      });
    }
  }
  styleHeader(ws);
}
