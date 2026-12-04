// Uçtan uca API testi. Çalışan bir sunucuya karşı:
//   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:e2e
import { randomBytes, randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };

let passed = 0;
function ok(cond, msg) {
  if (!cond) {
    console.error('✗', msg);
    process.exit(1);
  }
  passed++;
  console.log('✓', msg);
}

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, headers: res.headers };
}

const fakeJpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(4000)]).toString('base64');
const run = Date.now().toString(36);

// --- Sağlık ve giriş ---
ok((await api('/api/health')).data.ok === true, 'health');
ok((await api('/api/auth/login', { method: 'POST', body: { email: ADMIN.email, password: 'yanlis' } })).status === 401, 'yanlış şifre reddedilir');
const login = await api('/api/auth/login', { method: 'POST', body: ADMIN });
ok(login.status === 200 && login.data.token, 'yönetici girişi');
const admin = login.data.token;
ok(login.data.me.role === 'company_admin', 'rol: company_admin');
ok((await api('/api/me')).status === 401, 'tokensız /me 401');

// --- İstasyonlar ---
const s1 = await api('/api/stations', { token: admin, method: 'POST', body: { name: `Ankara ${run}`, code: `A${run}` } });
const s2 = await api('/api/stations', { token: admin, method: 'POST', body: { name: `İstanbul ${run}`, code: `I${run}` } });
ok(s1.status === 201 && s2.status === 201, 'iki istasyon oluşturuldu');
ok((await api('/api/stations', { token: admin, method: 'POST', body: { name: 'x', code: `A${run}` } })).status === 409, 'aynı istasyon kodu 409');
const st1 = s1.data.station.id;
const st2 = s2.data.station.id;

// --- Kullanıcılar ---
const empEmail = `personel.${run}@test.com`;
const emp = await api('/api/users', {
  token: admin, method: 'POST',
  body: { full_name: 'Test Personel', email: empEmail, password: 'sifre123', role: 'employee', station_ids: [st1] },
});
ok(emp.status === 201, 'personel oluşturuldu (yalnızca istasyon 1)');
const mgr = await api('/api/users', {
  token: admin, method: 'POST',
  body: { full_name: 'Test Müdür', email: `mudur.${run}@test.com`, password: 'sifre123', role: 'station_manager', station_ids: [st1] },
});
ok(mgr.status === 201, 'istasyon müdürü oluşturuldu');
ok((await api('/api/users', { token: admin, method: 'POST', body: { full_name: 'x', email: empEmail, password: 'sifre123', role: 'employee', station_ids: [st1] } })).status === 409, 'aynı e-posta 409');

const empTok = (await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'sifre123' } })).data.token;
const mgrTok = (await api('/api/auth/login', { method: 'POST', body: { email: `mudur.${run}@test.com`, password: 'sifre123' } })).data.token;
const empMe = await api('/api/me', { token: empTok });
ok(empMe.data.stations.length === 1 && empMe.data.stations[0].id === st1, 'personel yalnızca kendi istasyonunu görür');
ok((await api('/api/users', { token: empTok })).status === 403, 'personel kullanıcı listesini göremez');

// --- Fiş kaydı ---
const img1 = fakeJpeg();
const key1 = randomUUID();
const fuel = {
  station_id: st1, idempotency_key: key1, receipt_type: 'fuel', source: 'ocr',
  receipt_number: `F${run}`, vendor_name: 'Örnek Petrol', vendor_tax_number: '1234567890',
  vehicle_plate: '06 abc 123', fuel_type: 'Motorin', fuel_liters: 45.2, unit_price: 55,
  receipt_date: '2026-12-04T14:32:00+03:00', tax_amount: 414.33, total_amount: 2486,
  ocr_text: 'ÖRNEK PETROL\nTOPLAM *2.486,00', ocr_confidence: 0.9, image_base64: img1,
};
const r1 = await api('/api/receipts', { token: empTok, method: 'POST', body: fuel });
ok(r1.status === 201 && r1.data.receipt.status === 'submitted', 'akaryakıt fişi kaydedildi');
ok(r1.data.receipt.vehicle_plate === '06 ABC 123' && r1.data.receipt.total_amount === 2486, 'plaka/tutar normalize');

const replay = await api('/api/receipts', { token: empTok, method: 'POST', body: fuel });
ok(replay.status === 200 && replay.data.idempotent_replay && replay.data.receipt.id === r1.data.receipt.id, 'aynı istek tekrar gelince ikinci kayıt oluşmaz (idempotency)');

const sameImg = await api('/api/receipts', { token: empTok, method: 'POST', body: { ...fuel, idempotency_key: randomUUID() } });
ok(sameImg.status === 409 && sameImg.data.code === 'duplicate_image', 'aynı fotoğraf ikinci kez yüklenemez');

const sameFields = await api('/api/receipts', {
  token: empTok, method: 'POST',
  body: { ...fuel, idempotency_key: randomUUID(), image_base64: fakeJpeg(), receipt_date: '2026-12-04T14:35:00+03:00' },
});
ok(sameFields.status === 201 && sameFields.data.possible_duplicate && sameFields.data.receipt.status === 'pending_review', 'aynı fiş farklı fotoğrafla → kontrol bekliyor');

ok((await api('/api/receipts', { token: empTok, method: 'POST', body: { ...fuel, station_id: st2, idempotency_key: randomUUID(), image_base64: fakeJpeg() } })).status === 403, 'personel yetkisiz istasyona fiş ekleyemez');
ok((await api('/api/receipts', { token: empTok, method: 'POST', body: { ...fuel, idempotency_key: randomUUID(), image_base64: fakeJpeg(), total_amount: null } })).status === 400, 'toplam zorunlu');

const exp = await api('/api/receipts', {
  token: admin, method: 'POST',
  body: { station_id: st2, idempotency_key: randomUUID(), receipt_type: 'expense', receipt_number: `G${run}`, vendor_name: 'Kırtasiye Ltd', total_amount: 850, tax_amount: 141.67, receipt_date: '2026-12-04T13:18:00+03:00', image_base64: fakeJpeg(), source: 'manual' },
});
ok(exp.status === 201, 'gider fişi (istasyon 2)');

// --- Görünürlük ---
const empList = await api('/api/receipts', { token: empTok });
ok(empList.data.receipts.length === 2 && empList.data.receipts.every((r) => r.station_id === st1), 'personel yalnızca kendi fişlerini görür');
const mgrList = await api('/api/receipts', { token: mgrTok });
ok(mgrList.data.receipts.every((r) => r.station_id === st1) && mgrList.data.receipts.length === 2, 'müdür yalnızca kendi istasyonunu görür');
ok((await api(`/api/receipts/${exp.data.receipt.id}`, { token: mgrTok })).status === 404, 'müdür başka istasyonun fişini açamaz');
ok((await api(`/api/receipts/${exp.data.receipt.id}/image`, { token: empTok })).status === 404, 'personel başka fişin fotoğrafını açamaz');
const imgRes = await api(`/api/receipts/${r1.data.receipt.id}/image`, { token: empTok });
ok(imgRes.status === 200 && imgRes.headers.get('content-type') === 'image/jpeg' && imgRes.data.length > 1000, 'fotoğraf indirilebilir');
const pend = await api('/api/receipts?status=pending_review', { token: admin });
ok(pend.data.receipts.some((r) => r.id === sameFields.data.receipt.id), 'durum filtresi');
const search = await api(`/api/receipts?q=${encodeURIComponent('kırtasiye')}`, { token: admin });
ok(search.data.receipts.length >= 1, 'arama');

// --- Düzeltme / onay ---
ok((await api(`/api/receipts/${r1.data.receipt.id}`, { token: empTok, method: 'PATCH', body: { status: 'approved' } })).status === 403, 'personel onaylayamaz');
const fix = await api(`/api/receipts/${r1.data.receipt.id}`, { token: empTok, method: 'PATCH', body: { fuel_liters: 45.25 } });
ok(fix.status === 200 && fix.data.receipt.fuel_liters === 45.25, 'personel kendi fişini düzeltir');
const appr = await api(`/api/receipts/${r1.data.receipt.id}`, { token: mgrTok, method: 'PATCH', body: { status: 'approved' } });
ok(appr.status === 200 && appr.data.receipt.status === 'approved', 'müdür onaylar');
ok((await api(`/api/receipts/${r1.data.receipt.id}`, { token: mgrTok, method: 'PATCH', body: { total_amount: 1 } })).status === 409, 'onaylı fiş doğrudan değiştirilemez');
ok((await api(`/api/receipts/${r1.data.receipt.id}`, { token: empTok, method: 'PATCH', body: { total_amount: 1 } })).status === 409, 'personel onaylı fişi değiştiremez');
const rej = await api(`/api/receipts/${sameFields.data.receipt.id}`, { token: mgrTok, method: 'PATCH', body: { status: 'rejected', rejection_reason: 'Mükerrer' } });
ok(rej.data.receipt.status === 'rejected' && rej.data.receipt.rejection_reason === 'Mükerrer', 'müdür reddeder');

// --- İstatistik ---
const stats = await api('/api/stats', { token: admin });
ok(stats.data.today.total_count >= 2 && stats.data.recent.length >= 2, 'ana ekran istatistikleri');

// --- Excel ---
const ex = await api('/api/exports', { token: admin, method: 'POST', body: { from: '2026-12-01', to: '2026-12-31' } });
ok(ex.status === 200 && ex.data.url.includes('/api/exports/download?token='), 'rapor bağlantısı');
const dl = await api(new URL(ex.data.url).pathname + new URL(ex.data.url).search);
ok(dl.status === 200 && dl.headers.get('content-type').includes('spreadsheetml'), 'xlsx indirildi');
const wb = new ExcelJS.Workbook();
await wb.xlsx.load(dl.data);
const names = wb.worksheets.map((w) => w.name);
ok(['Tüm Fişler', 'Akaryakıt', 'Giderler', 'İstasyon Özeti', 'Personel Özeti', 'Günlük Özet'].every((n) => names.includes(n)), `sayfalar: ${names.join(', ')}`);
const all = wb.getWorksheet('Tüm Fişler');
ok(all.rowCount >= 4, `Tüm Fişler satır sayısı ${all.rowCount}`);
ok((await api('/api/exports/download?token=bozuk')).status === 401, 'bozuk indirme bağlantısı reddedilir');

const empEx = await api('/api/exports', { token: empTok, method: 'POST', body: {} });
const empDl = await api(new URL(empEx.data.url).pathname + new URL(empEx.data.url).search);
const wb2 = new ExcelJS.Workbook();
await wb2.xlsx.load(empDl.data);
ok(wb2.getWorksheet('Tüm Fişler').rowCount === 1 + 2 + 1, 'personelin raporunda yalnızca kendi fişleri var');

console.log(`\nTüm testler geçti (${passed}).`);
