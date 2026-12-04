// Uçtan uca API testi. Çalışan bir sunucuya karşı:
//   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:e2e
import { randomBytes, randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';

// Sunucu MAIL_OUTBOX_FILE ile çalışıyorsa e-postalar bu dosyaya yazılır; test bağlantıları oradan okur
const OUTBOX = process.env.MAIL_OUTBOX_FILE;
async function lastMailTo(to) {
  const lines = (await readFile(OUTBOX, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return lines.reverse().find((m) => m.to === to);
}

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

// --- Toplama sepeti: taslak → onaya gönder / sıfırla ---
const draftBody = (total) => ({
  station_id: st1, idempotency_key: randomUUID(), receipt_type: 'expense', source: 'ocr', draft: true,
  receipt_number: `S${run}${total}`, vendor_name: 'Sepet Market', total_amount: total, tax_amount: 1,
  receipt_date: '2026-12-04T10:00:00+03:00', image_base64: fakeJpeg(),
});
const dImg = fakeJpeg();
const d1 = await api('/api/receipts', { token: empTok, method: 'POST', body: { ...draftBody(100.5), image_base64: dImg } });
const d2 = await api('/api/receipts', { token: empTok, method: 'POST', body: draftBody(200.25) });
ok(d1.status === 201 && d1.data.receipt.status === 'draft' && d2.data.receipt.status === 'draft', 'fişler sepete (taslak) düştü');
let bt = await api('/api/receipts/batch', { token: empTok });
ok(bt.data.count === 2 && bt.data.total === 300.75, `sepet toplamı ${bt.data.total}`);
ok((await api('/api/stats', { token: empTok })).data.batch.count === 2, 'ana ekranda sepet özeti');
ok(!(await api('/api/receipts', { token: mgrTok })).data.receipts.some((r) => r.id === d1.data.receipt.id), 'yönetici sepetteki fişi görmez');
ok((await api(`/api/receipts/${d1.data.receipt.id}`, { token: admin })).status === 404, 'şirket yöneticisi de sepeti göremez');
ok((await api(`/api/receipts/${d1.data.receipt.id}`, { token: empTok, method: 'PATCH', body: { total_amount: 101.5 } })).data.receipt.total_amount === 101.5, 'personel sepetteki fişi düzeltir');
// karıştırdı: sıfırla
const rs = await api('/api/receipts/batch', { token: empTok, method: 'DELETE' });
ok(rs.status === 200 && rs.data.deleted === 2 && rs.data.total === 301.75, 'sepet sıfırlandı (2 fiş silindi)');
ok((await api('/api/receipts/batch', { token: empTok })).data.count === 0, 'sıfırlama sonrası toplam 0');
// aynı fotoğraflar yeniden taranabilir
const d3 = await api('/api/receipts', { token: empTok, method: 'POST', body: { ...draftBody(50), image_base64: dImg } });
const d4 = await api('/api/receipts', { token: empTok, method: 'POST', body: draftBody(75) });
const d5 = await api('/api/receipts', { token: empTok, method: 'POST', body: draftBody(25) });
ok(d3.status === 201 && d4.status === 201 && d5.status === 201, 'sıfırlanan fiş aynı fotoğrafla yeniden taranabilir');
ok((await api(`/api/receipts/${d5.data.receipt.id}`, { token: empTok, method: 'DELETE' })).status === 200, 'sepetten tek fiş çıkarıldı');
ok((await api(`/api/receipts/${d4.data.receipt.id}`, { token: mgrTok, method: 'PATCH', body: { status: 'approved' } })).status === 404, 'yönetici sepetteki fişi onaylayamaz');
ok((await api('/api/receipts/batch', { token: mgrTok, method: 'POST' })).status === 400, 'boş sepet onaya gönderilemez');
const sub = await api('/api/receipts/batch', { token: empTok, method: 'POST' });
ok(sub.status === 200 && sub.data.count === 2 && sub.data.total === 125, `onaya gönderildi: ${sub.data.count} fiş, ${sub.data.total} ₺`);
const afterSub = await api(`/api/receipts/${d4.data.receipt.id}`, { token: mgrTok });
ok(afterSub.status === 200 && afterSub.data.receipt.status === 'submitted' && afterSub.data.receipt.submitted_at, 'yönetici gönderilen fişleri görür');
ok((await api(`/api/receipts/${d4.data.receipt.id}`, { token: empTok, method: 'DELETE' })).status === 403, 'personel gönderilmiş fişi silemez');
ok((await api(`/api/receipts/${d3.data.receipt.id}`, { token: mgrTok, method: 'DELETE' })).status === 200, 'yönetici onaylanmamış fişi siler');
ok((await api(`/api/receipts/${r1.data.receipt.id}`, { token: admin, method: 'DELETE' })).status === 409, 'onaylı fiş silinemez');

// --- Yönetici: personel şifresi ve silme ---
const tmp = await api('/api/users', { token: admin, method: 'POST', body: { full_name: 'Silinecek Personel', email: `sil.${run}@test.com`, password: 'sifre123', role: 'employee', station_ids: [st1] } });
ok((await api(`/api/users/${tmp.data.user.id}`, { token: admin, method: 'PATCH', body: { password: 'yonetici99' } })).status === 200, 'yönetici personelin şifresini değiştirir');
ok((await api('/api/auth/login', { method: 'POST', body: { email: `sil.${run}@test.com`, password: 'yonetici99' } })).status === 200, 'personel yeni şifreyle girer');
ok((await api(`/api/users/${tmp.data.user.id}`, { token: mgrTok, method: 'DELETE' })).status === 403, 'istasyon müdürü kullanıcı silemez');
ok((await api(`/api/users/${login.data.me.user.id}`, { token: admin, method: 'DELETE' })).status === 400, 'yönetici kendini silemez');
const delTmp = await api(`/api/users/${tmp.data.user.id}`, { token: admin, method: 'DELETE' });
ok(delTmp.status === 200 && delTmp.data.result === 'deleted', 'fişi olmayan personel tamamen silindi');
ok((await api('/api/auth/login', { method: 'POST', body: { email: `sil.${run}@test.com`, password: 'yonetici99' } })).status === 401, 'silinen personel giremez');
ok(!(await api('/api/users', { token: admin })).data.users.some((u) => u.id === tmp.data.user.id), 'silinen personel listede yok');

// --- Şifre işlemleri ---
ok((await api('/api/me/password', { token: empTok, method: 'POST', body: { current_password: 'yanlis', new_password: 'yenisifre123' } })).status === 400, 'yanlış mevcut şifre reddedilir');
ok((await api('/api/me/password', { token: empTok, method: 'POST', body: { current_password: 'sifre123', new_password: 'yenisifre123' } })).status === 200, 'personel kendi şifresini değiştirir');
ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'yenisifre123' } })).status === 200, 'yeni şifreyle giriş');
const fg = await api('/api/auth/forgot', { method: 'POST', body: { email: empEmail } });
const fg2 = await api('/api/auth/forgot', { method: 'POST', body: { email: `yok.${run}@test.com` } });
ok(fg.status === 200 && fg2.status === 200 && fg.data.message === fg2.data.message, 'şifremi unuttum: hesap var/yok aynı yanıt');
if (OUTBOX) {
  const mail = await lastMailTo(empEmail);
  const link = mail?.text.match(/https?:\/\/\S+\/sifre-yenile\?t=([\w-]+)/);
  ok(mail && mail.subject.includes('şifre') && link, 'şifre yenileme e-postası bağlantıyla gönderildi');
  ok(!(await lastMailTo(`yok.${run}@test.com`)), 'olmayan hesaba e-posta gitmez');
  const t = link[1];
  ok((await api(`/api/auth/reset?t=${t}`)).data.email === empEmail, 'bağlantı geçerli, e-posta gösterilir');
  ok((await api(`/api/auth/reset?t=bozuk${t}`)).status === 400, 'bozuk bağlantı reddedilir');
  ok((await api('/api/auth/reset', { method: 'POST', body: { token: t, password: 'kisa' } })).status === 400, 'kısa şifre reddedilir');
  ok((await api('/api/auth/reset', { method: 'POST', body: { token: t, password: 'epostadanyeni1' } })).status === 200, 'e-postadaki bağlantıyla şifre yenilendi');
  ok((await api('/api/auth/reset', { method: 'POST', body: { token: t, password: 'tekrardeneme1' } })).status === 400, 'bağlantı ikinci kez kullanılamaz');
  ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'epostadanyeni1' } })).status === 200, 'yenilenen şifreyle giriş');
  ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'yenisifre123' } })).status === 401, 'eski şifre artık geçmez');
  // saatte 3 bağlantı sınırı aşılınca e-posta gitmez, talep SCE paneline düşer
  for (let i = 0; i < 3; i++) await api('/api/auth/forgot', { method: 'POST', body: { email: empEmail } });
  ok((await lastMailTo('sce@scegrup.com'))?.subject === `Şifre talebi: ${empEmail}`, 'e-posta sınırı aşılınca talep SCE e-postasına bildirildi');
} else {
  await api('/api/auth/forgot', { method: 'POST', body: { email: empEmail } });
}

// --- Teklif formu ---
ok((await api('/api/leads', { method: 'POST', body: { full_name: 'X' } })).status === 400, 'teklif: telefon zorunlu');
ok((await api('/api/leads', { method: 'POST', body: { full_name: 'X', phone: '123' } })).status === 400, 'teklif: geçersiz telefon reddedilir');
const leadPhone = `0532${String(Date.now()).slice(-7)}`;
const lead = await api('/api/leads', { method: 'POST', body: { full_name: 'Teklif Kişi', company_name: `Teklif ${run}`, phone: leadPhone, email: `teklif.${run}@test.com`, station_count: 12, message: 'Fiyat almak istiyoruz' } });
ok(lead.status === 201 && lead.data.id, 'teklif talebi kaydedildi');
const leadAgain = await api('/api/leads', { method: 'POST', body: { full_name: 'Teklif Kişi', phone: leadPhone } });
ok(leadAgain.data.id === lead.data.id, 'aynı telefondan art arda talep tekilleştirilir');
ok((await api('/api/leads', { method: 'POST', body: { full_name: 'Bot', phone: '05320000000', website: 'spam' } })).status === 200, 'bot tuzağı sessizce yutar');
if (OUTBOX) ok((await lastMailTo('sce@scegrup.com'))?.subject.includes(`Teklif ${run}`), 'teklif bildirimi SCE e-postasına gitti');

// --- Kayıt (self-signup) ---
const regEmail = `kayit.${run}@test.com`;
const reg = await api('/api/auth/register', { method: 'POST', body: { company_name: `Kayıt ${run}`, full_name: 'Kayıt Sahibi', email: regEmail, password: 'kayit1234', sector: 'Lojistik' } });
ok(reg.status === 201 && reg.data.me.role === 'company_admin' && reg.data.me.company.plan.id === 'free', 'işletme kendi kaydolur (ücretsiz paket)');
if (OUTBOX) ok((await lastMailTo('sce@scegrup.com'))?.subject === `Yeni SCE FİŞ kaydı: Kayıt ${run}`, 'yeni kayıt SCE e-postasına bildirildi');
ok((await api('/api/auth/register', { method: 'POST', body: { company_name: 'x', full_name: 'x', email: regEmail, password: 'kayit1234' } })).status === 409, 'aynı e-postayla ikinci kayıt 409');
const regTok = reg.data.token;
ok((await api('/api/admin/companies', { token: regTok })).status === 403, 'normal şirket yöneticisi SCE yönetimine giremez');
ok((await api('/api/admin/finance', { token: regTok })).status === 403, 'normal yönetici gelir-gidere giremez');
ok((await api('/api/stations', { token: regTok })).data.stations.length === 1, 'kayıtla ilk istasyon açıldı, başka şirketin istasyonu görünmez');

// --- SCE süper yönetici ---
if (login.data.me.is_super_admin) {
  const cos = await api('/api/admin/companies', { token: admin });
  const regCo = cos.data.companies.find((c) => c.admin_email === regEmail);
  ok(cos.status === 200 && regCo, 'süper admin tüm şirketleri görür');
  const pl = await api(`/api/admin/companies/${regCo.id}`, { token: admin, method: 'PATCH', body: { plan: 'chain', plan_expires_at: '2027-12-31T23:59:59+03:00' } });
  ok(pl.status === 200, 'paket atandı');
  ok((await api('/api/me', { token: regTok })).data.company.plan.id === 'chain', 'müşteri yeni paketini görür');

  const nc = await api('/api/admin/companies', { token: admin, method: 'POST', body: { company_name: `Elle ${run}`, full_name: 'Elle Yönetici', email: `elle.${run}@test.com`, password: 'elle1234', plan: 'starter' } });
  ok(nc.status === 201, 'süper admin elle şirket oluşturur');
  const ncLogin = await api('/api/auth/login', { method: 'POST', body: { email: `elle.${run}@test.com`, password: 'elle1234' } });
  ok(ncLogin.status === 200 && ncLogin.data.me.company.plan.id === 'starter', 'elle oluşturulan yönetici girer, paketi doğru');

  const users = await api(`/api/admin/users?q=${encodeURIComponent(empEmail)}`, { token: admin });
  const u = users.data.users[0];
  ok(users.status === 200 && u?.email === empEmail && u.reset_requested === true, 'üye listesi + açık şifre talebi');
  const reqs = await api('/api/admin/reset-requests', { token: admin });
  ok(reqs.data.requests.filter((r) => r.email === empEmail && r.status === 'open').length === 1, 'şifre talebi tekilleştirildi');

  const leads = await api('/api/admin/leads', { token: admin });
  const myLead = leads.data.leads.find((l) => l.id === lead.data.id);
  ok(myLead && myLead.status === 'new' && myLead.station_count === 12, 'teklif SCE panelinde görünür');
  ok(!leads.data.leads.some((l) => l.full_name === 'Bot'), 'bot talebi kaydedilmedi');
  ok((await api(`/api/admin/leads/${lead.data.id}`, { token: admin, method: 'PATCH', body: { status: 'won', note: 'Zincir paketi' } })).status === 200, 'teklif durumu güncellendi');
  ok((await api('/api/admin/leads', { token: admin })).data.leads.find((l) => l.id === lead.data.id).status === 'won', 'durum kaydedildi');
  ok((await api('/api/admin/leads', { token: regTok })).status === 403, 'müşteri teklifleri göremez');
  ok((await api(`/api/admin/users/${u.id}`, { token: admin, method: 'PATCH', body: { password: 'admindenyeni1' } })).status === 200, 'süper admin şifre sıfırlar');
  ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'admindenyeni1' } })).status === 200, 'sıfırlanan şifreyle giriş');
  const reqs2 = await api('/api/admin/reset-requests', { token: admin });
  ok(reqs2.data.requests.filter((r) => r.email === empEmail && r.status === 'open').length === 0, 'sıfırlama talebi otomatik kapandı');
  ok((await api(`/api/admin/users/${login.data.me.user.id}`, { token: admin, method: 'PATCH', body: { is_active: false } })).status === 400, 'süper admin kendini durduramaz');
  await api(`/api/admin/users/${u.id}`, { token: admin, method: 'PATCH', body: { is_active: false } });
  ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'admindenyeni1' } })).status !== 200, 'durdurulan üye giremez');
  await api(`/api/admin/users/${u.id}`, { token: admin, method: 'PATCH', body: { is_active: true } });

  const inc = await api('/api/admin/finance', { token: admin, method: 'POST', body: { kind: 'income', amount: 1990, entry_date: '2026-12-02', category: 'Paket ödemesi', company_id: regCo.id } });
  const exp = await api('/api/admin/finance', { token: admin, method: 'POST', body: { kind: 'expense', amount: 250.5, entry_date: '2026-12-03', category: 'Alan adı' } });
  ok(inc.status === 201 && exp.status === 201, 'gelir ve gider kaydedildi');
  ok((await api('/api/admin/finance', { token: admin, method: 'POST', body: { kind: 'income', amount: -5 } })).status === 400, 'negatif tutar reddedilir');
  const fin = await api('/api/admin/finance?year=2026', { token: admin });
  ok(fin.data.monthly[11].income >= 1990 && fin.data.monthly[11].expense >= 250.5, 'aylık özet doğru');
  ok(fin.data.mrr >= 1990 + 499, `MRR: ${fin.data.mrr}`);
  ok((await api(`/api/admin/finance/${exp.data.id}`, { token: admin, method: 'DELETE' })).status === 200, 'gider silindi');

  // --- Silme ---
  const delEmp = await api(`/api/admin/users/${u.id}`, { token: admin, method: 'DELETE' });
  ok(delEmp.status === 200 && delEmp.data.result === 'closed', 'fişi olan üye silindi (hesap kapatıldı)');
  ok((await api('/api/auth/login', { method: 'POST', body: { email: empEmail, password: 'admindenyeni1' } })).status === 401, 'silinen üye giremez');
  ok(!(await api(`/api/admin/users?q=${encodeURIComponent(empEmail)}`, { token: admin })).data.users.length, 'silinen üye listede yok');
  const kept = await api(`/api/receipts/${r1.data.receipt.id}`, { token: admin });
  ok(kept.status === 200 && kept.data.receipt.uploader_name === 'Test Personel', 'silinen üyenin fişleri adıyla korunur');
  const reuse = await api('/api/users', { token: admin, method: 'POST', body: { full_name: 'Yeni Personel', email: empEmail, password: 'sifre123', role: 'employee', station_ids: [st1] } });
  ok(reuse.status === 201, 'silinen üyenin e-postası yeniden kullanılabilir');
  ok((await api(`/api/admin/users/${login.data.me.user.id}`, { token: admin, method: 'DELETE' })).status === 400, 'süper admin kendini silemez');
  ok((await api(`/api/admin/companies/${login.data.me.company.id}`, { token: admin, method: 'DELETE', body: { confirm: login.data.me.company.name } })).status === 400, 'kendi şirketi silinemez');
  ok((await api(`/api/admin/companies/${regCo.id}`, { token: admin, method: 'DELETE', body: { confirm: 'yanlış ad' } })).status === 400, 'şirket adı yazılmadan silinmez');
  ok((await api(`/api/admin/companies/${regCo.id}`, { token: regTok, method: 'DELETE', body: { confirm: `Kayıt ${run}` } })).status === 403, 'müşteri şirket silemez');
  const regSt = (await api('/api/stations', { token: regTok })).data.stations[0].id;
  await api('/api/receipts', { token: regTok, method: 'POST', body: { station_id: regSt, idempotency_key: randomUUID(), receipt_type: 'expense', total_amount: 10, image_base64: fakeJpeg() } });
  const delCo = await api(`/api/admin/companies/${regCo.id}`, { token: admin, method: 'DELETE', body: { confirm: `kayıt ${run}` } });
  ok(delCo.status === 200 && delCo.data.receipts === 1 && delCo.data.users === 1, `şirket tüm verisiyle silindi (${delCo.data.users} kullanıcı, ${delCo.data.receipts} fiş)`);
  ok((await api('/api/auth/login', { method: 'POST', body: { email: regEmail, password: 'kayit1234' } })).status === 401, 'silinen şirketin yöneticisi giremez');
  ok(!(await api('/api/admin/companies', { token: admin })).data.companies.some((c) => c.id === regCo.id), 'şirket listeden kalktı');
  const fin2 = await api('/api/admin/finance?year=2026', { token: admin });
  ok(fin2.data.monthly[11].income >= 1990, 'silinen şirketin ödemesi gelir defterinde korunur');
} else {
  console.log('(süper admin testleri atlandı: ADMIN süper yönetici değil)');
}

console.log(`\nTüm testler geçti (${passed}).`);
