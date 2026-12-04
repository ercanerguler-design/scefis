import { query } from '@/lib/db';
import { handle } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  await query('select 1');
  return Response.json({ ok: true, service: 'SCE FİŞ API', time: new Date().toISOString() });
});
