import { query } from '@/lib/db';
import { handle } from '@/lib/http';
import { configError } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Kurulum kontrolü: veritabanı + gizli anahtar. Değerlerin kendisi asla gösterilmez. */
export const GET = handle(async () => {
  const cfg = configError();
  if (cfg) return Response.json({ ok: false, error: cfg }, { status: 503 });
  await query('select 1');
  return Response.json({ ok: true, service: 'SCE FİŞ API', time: new Date().toISOString() });
});
