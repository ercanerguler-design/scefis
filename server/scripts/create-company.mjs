// Yeni müşteri şirketi + ilk şirket yöneticisi (+ isteğe bağlı ilk istasyon) oluşturur.
//
// npm run create-company -- --company "Örnek Petrol A.Ş." --name "Ali Yılmaz" \
//   --email ali@ornekpetrol.com --password "GucluSifre123" --station "Ankara Merkez" --code ANK01

import { parseArgs } from 'node:util';
import bcrypt from 'bcryptjs';
import { connect } from './dbconn.mjs';

const { values: a } = parseArgs({
  options: {
    company: { type: 'string' },
    'tax-number': { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    password: { type: 'string' },
    station: { type: 'string' },
    code: { type: 'string' },
    super: { type: 'boolean' }, // SCE süper yöneticisi (tüm şirketleri görür)
  },
});

if (!a.company || !a.name || !a.email || !a.password) {
  console.error(
    'Kullanım: npm run create-company -- --company "Şirket" --name "Ad Soyad" --email e@posta.com --password Sifre [--station "İstasyon" --code KOD]',
  );
  process.exit(1);
}
if (a.password.length < 8) {
  console.error('Yönetici şifresi en az 8 karakter olmalı.');
  process.exit(1);
}

const db = await connect();
try {
  const result = await db.tx(async (q) => {
    const c = (await q.query(`insert into companies (name, tax_number) values ($1, $2) returning id`, [a.company, a['tax-number'] ?? null])).rows[0];
    const u = (
      await q.query(`insert into users (email, password_hash, full_name, is_super_admin) values ($1, $2, $3, $4) returning id`, [
        a.email.toLowerCase(),
        await bcrypt.hash(a.password, 10),
        a.name,
        Boolean(a.super),
      ])
    ).rows[0];
    await q.query(`insert into memberships (company_id, user_id, role) values ($1, $2, 'company_admin')`, [c.id, u.id]);
    let s = null;
    if (a.station) {
      s = (await q.query(`insert into stations (company_id, name, code) values ($1, $2, $3) returning id`, [c.id, a.station, a.code ?? null])).rows[0];
    }
    return { companyId: c.id, userId: u.id, stationId: s?.id ?? null };
  });
  console.log('✓ Şirket oluşturuldu:', result);
  console.log(`  Giriş: ${a.email.toLowerCase()} (rol: şirket yöneticisi)`);
} catch (e) {
  if (e.code === '23505') console.error('✗ Bu e-posta zaten kayıtlı.');
  else console.error('✗', e.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
