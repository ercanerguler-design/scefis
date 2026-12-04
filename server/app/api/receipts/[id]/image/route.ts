import { query } from '@/lib/db';
import { handle, HttpError, isUuid } from '@/lib/http';
import { requireAuth } from '@/lib/auth';
import { receiptScope } from '@/lib/receipts';

export const runtime = 'nodejs';

/** Fiş fotoğrafı — yalnızca fişi görme yetkisi olan kullanıcıya */
export const GET = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, 'Fotoğraf bulunamadı');

  const p: unknown[] = [];
  const scope = receiptScope(ctx, {}, p);
  p.push(id);
  const [img] = await query(
    `select i.content_type, i.data
       from receipt_images i join receipts r on r.id = i.receipt_id
      where ${scope} and r.id = $${p.length}
      order by i.created_at limit 1`,
    p,
  );
  if (!img) throw new HttpError(404, 'Fotoğraf bulunamadı');

  return new Response(new Uint8Array(img.data as Uint8Array), {
    headers: {
      'content-type': img.content_type,
      'cache-control': 'private, max-age=86400',
    },
  });
});
