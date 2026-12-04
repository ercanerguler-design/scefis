import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { handle, HttpError, readJson, reqStr } from '@/lib/http';
import { loadCtx, meDto, signSession } from '@/lib/auth';

export const runtime = 'nodejs';

// Kullanıcı yokken de bcrypt çalışsın diye (zamanlama farkı olmasın)
const DUMMY_HASH = bcrypt.hashSync('sce-fis-dummy', 10);

export const POST = handle(async (req: Request) => {
  const b = await readJson(req);
  const email = reqStr(b.email, 'E-posta', 200).toLowerCase();
  const password = reqStr(b.password, 'Şifre', 200);

  const [u] = await query(`select id, password_hash, is_active from users where email = $1`, [email]);
  const ok = await bcrypt.compare(password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok || !u.is_active) throw new HttpError(401, 'E-posta veya şifre hatalı');

  const ctx = await loadCtx(u.id);
  await query(`update users set last_login_at = now() where id = $1`, [u.id]);
  return Response.json({ token: await signSession(u.id), me: meDto(ctx) });
});
