import type { Queryable } from './db';

/**
 * Kullanıcıyı siler.
 * - Hiç fişi yoksa kayıt tamamen silinir.
 * - Fiş yüklemişse fişler (şirketin muhasebe kaydı) korunur: hesap kapatılır, e-posta serbest bırakılır,
 *   giriş yapılamaz, listelerde görünmez; fişlerde "Ekleyen" adı görünmeye devam eder.
 * Dönüş: 'deleted' | 'closed'
 */
export async function purgeUser(q: Queryable, userId: string): Promise<'deleted' | 'closed'> {
  await q.query(`delete from station_members where user_id = $1`, [userId]);
  await q.query(`delete from memberships where user_id = $1`, [userId]);
  await q.query(`delete from password_reset_tokens where user_id = $1`, [userId]);
  await q.query(`delete from password_reset_requests where user_id = $1`, [userId]);

  const { rows } = await q.query(`select count(*)::int as n from receipts where uploaded_by = $1`, [userId]);
  if (rows[0].n > 0) {
    await q.query(
      `update users
          set is_active = false, is_super_admin = false, deleted_at = now(),
              email = 'silindi+' || id || '@scefis.invalid', password_hash = '!', phone = null
        where id = $1`,
      [userId],
    );
    return 'closed';
  }
  await q.query(`update receipts set approved_by = null where approved_by = $1`, [userId]);
  await q.query(`update audit_logs set user_id = null where user_id = $1`, [userId]);
  await q.query(`update finance_entries set created_by = null where created_by = $1`, [userId]);
  await q.query(`update password_reset_requests set resolved_by = null where resolved_by = $1`, [userId]);
  await q.query(`delete from users where id = $1`, [userId]);
  return 'deleted';
}

/** Fişleri silmeden önce başka fişlerin "olası mükerrer" bağlantısını temizler */
export async function unlinkDuplicates(q: Queryable, receiptIds: string[]) {
  if (!receiptIds.length) return;
  await q.query(`update receipts set possible_duplicate_of = null where possible_duplicate_of = any($1::uuid[])`, [receiptIds]);
}

/**
 * Şirketi tüm verisiyle siler: fişler, fotoğraflar, istasyonlar, üyelikler, işlem kayıtları.
 * Yalnızca bu şirkete üye olan kullanıcılar da silinir. Gelir-gider defterindeki kayıtlar korunur (şirket bağı kaldırılır).
 */
export async function purgeCompany(q: Queryable, companyId: string) {
  const { rows: members } = await q.query(
    `select m.user_id, u.is_super_admin,
            (select count(*)::int from memberships m2 where m2.user_id = m.user_id and m2.company_id <> $1) as other
       from memberships m join users u on u.id = m.user_id
      where m.company_id = $1`,
    [companyId],
  );
  const { rows: rc } = await q.query(`select count(*)::int as n from receipts where company_id = $1`, [companyId]);

  await q.query(
    `update receipts set possible_duplicate_of = null
      where possible_duplicate_of in (select id from receipts where company_id = $1)`,
    [companyId],
  );
  await q.query(`delete from receipts where company_id = $1`, [companyId]); // fotoğraflar cascade
  await q.query(`delete from audit_logs where company_id = $1`, [companyId]);
  await q.query(`delete from station_members where company_id = $1`, [companyId]);
  await q.query(`delete from memberships where company_id = $1`, [companyId]);
  await q.query(`delete from stations where company_id = $1`, [companyId]);
  await q.query(`update finance_entries set company_id = null where company_id = $1`, [companyId]);

  let users = 0;
  for (const m of members) {
    if (m.other > 0 || m.is_super_admin) continue;
    await purgeUser(q, m.user_id);
    users++;
  }
  await q.query(`delete from companies where id = $1`, [companyId]);
  return { receipts: rc[0].n as number, users };
}
