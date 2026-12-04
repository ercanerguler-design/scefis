import { query } from '@/lib/db';
import { handle, HttpError, optNum, optStr, readJson, reqStr } from '@/lib/http';
import { notifySce } from '@/lib/mail';

export const runtime = 'nodejs';

/** Web sitesi teklif formu (herkese açık). Kayıt panele düşer, SCE'ye e-posta bildirimi gider. */
export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  if (optStr(b.website, 'website', 200)) return Response.json({ ok: true }); // bot tuzağı: sessizce yut

  const fullName = reqStr(b.full_name, 'Ad soyad', 120);
  const phone = reqStr(b.phone, 'Telefon', 30);
  if (phone.replace(/\D/g, '').length < 10) throw new HttpError(400, 'Telefon numarası geçersiz');
  const email = optStr(b.email, 'E-posta', 200)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-posta geçersiz');
  const company = optStr(b.company_name, 'Şirket', 160);
  const city = optStr(b.city, 'Şehir', 60);
  const stations = optNum(b.station_count, 'İstasyon sayısı', 0, 100000);
  const message = optStr(b.message, 'Mesaj', 2000);

  // Basit kötüye kullanım sınırı: aynı telefondan 10 dk içinde tek kayıt
  const [dup] = await query(`select id from leads where phone = $1 and created_at > now() - interval '10 minutes'`, [phone]);
  if (dup) return Response.json({ ok: true, id: dup.id });

  const [row] = await query(
    `insert into leads (full_name, company_name, phone, email, city, station_count, message)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [fullName, company, phone, email, city, stations === null ? null : Math.round(stations), message],
  );

  await notifySce(
    `Yeni SCE FİŞ teklif talebi: ${company ?? fullName}`,
    'Yeni teklif talebi',
    [
      ['Ad soyad', fullName], ['Şirket', company], ['Telefon', phone], ['E-posta', email],
      ['Şehir', city], ['İstasyon sayısı', stations === null ? null : String(stations)], ['Mesaj', message],
    ],
    'Panel → SCE Yönetim → Teklif talepleri bölümünden takip edebilirsiniz.',
  );

  return Response.json({ ok: true, id: row.id }, { status: 201 });
});
