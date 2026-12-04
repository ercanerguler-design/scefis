import bcrypt from 'bcryptjs';
import { audit, tx } from '@/lib/db';
import { handle, HttpError, optStr, readJson, reqStr } from '@/lib/http';
import { assertConfig, loadCtx, meDto, signSession } from '@/lib/auth';
import { notifySce } from '@/lib/mail';

export const runtime = 'nodejs';

/**
 * İşletme kaydı: yeni şirket + şirket yöneticisi + ilk istasyon/şube.
 * Paket: "free" (lansman dönemi). Paketleri süper admin değiştirir.
 */
export const POST = handle(async (req: Request) => {
  assertConfig(); // ayar eksikse hiçbir kayıt oluşturmadan dur
  const b = await readJson(req);
  if (optStr(b.website, 'website', 200)) throw new HttpError(400, 'Geçersiz istek'); // bot tuzağı

  const company = reqStr(b.company_name, 'İşletme adı', 160);
  const fullName = reqStr(b.full_name, 'Ad soyad', 120);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-posta geçersiz');
  const password = reqStr(b.password, 'Şifre', 200);
  if (password.length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalı');
  const station = optStr(b.station_name, 'İstasyon / şube adı', 120) ?? 'Merkez';
  const phone = optStr(b.phone, 'Telefon', 30);
  const city = optStr(b.city, 'Şehir', 60);
  const sector = optStr(b.sector, 'Sektör', 60);

  const hash = await bcrypt.hash(password, 10);
  let userId: string;
  try {
    userId = await tx(async (q) => {
      const c = (
        await q.query(`insert into companies (name, phone, city, sector) values ($1, $2, $3, $4) returning id`, [
          company,
          phone,
          city,
          sector,
        ])
      ).rows[0];
      const u = (
        await q.query(
          `insert into users (email, password_hash, full_name, phone, last_login_at) values ($1, $2, $3, $4, now()) returning id`,
          [email, hash, fullName, phone],
        )
      ).rows[0];
      await q.query(`insert into memberships (company_id, user_id, role) values ($1, $2, 'company_admin')`, [c.id, u.id]);
      await q.query(`insert into stations (company_id, name, code) values ($1, $2, $3)`, [c.id, station, 'MRK01']);
      await audit(q, c.id, u.id, 'company.register', 'company', c.id, { company, email, sector, city });
      return u.id as string;
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'Bu e-posta ile kayıtlı bir hesap var. Giriş yapın.');
    throw e;
  }

  await notifySce(`Yeni SCE FİŞ kaydı: ${company}`, 'Yeni işletme kaydoldu', [
    ['İşletme', company], ['Yetkili', fullName], ['E-posta', email], ['Telefon', phone],
    ['Şehir', city], ['Sektör', sector], ['İlk istasyon', station], ['Paket', 'Ücretsiz'],
  ], 'Paket atamak için: Panel → SCE Yönetim → Şirketler ve paketler.');

  const ctx = await loadCtx(userId);
  return Response.json({ token: await signSession(userId), me: meDto(ctx) }, { status: 201 });
});
