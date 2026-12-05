import { handle, HttpError, todayTR } from '@/lib/http';
import { sendDailyDigests } from '@/lib/digest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Vercel Cron: her akşam şirket yöneticilerine günlük özet. Authorization: Bearer CRON_SECRET */
export const GET = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) throw new HttpError(401, 'Yetkisiz');
  const day = new URL(req.url).searchParams.get('day') ?? todayTR();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, 'Gün geçersiz');
  return Response.json({ ok: true, day, ...(await sendDailyDigests(day)) });
});
