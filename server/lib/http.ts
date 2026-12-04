export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function handle<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        return Response.json({ error: e.message, ...e.extra }, { status: e.status });
      }
      console.error(e);
      return Response.json({ error: 'Sunucu hatası' }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    if (b && typeof b === 'object' && !Array.isArray(b)) return b as Record<string, unknown>;
  } catch {
    /* aşağıda */
  }
  throw new HttpError(400, 'Geçersiz istek gövdesi');
}

// ---- Basit doğrulayıcılar ----

export function optStr(v: unknown, field: string, max = 200): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw new HttpError(400, `${field} metin olmalı`);
  const s = v.trim();
  if (!s) return null;
  if (s.length > max) throw new HttpError(400, `${field} en fazla ${max} karakter olabilir`);
  return s;
}

export function reqStr(v: unknown, field: string, max = 200): string {
  const s = optStr(v, field, max);
  if (!s) throw new HttpError(400, `${field} zorunlu`);
  return s;
}

export function optNum(v: unknown, field: string, min = 0, max = 1e11): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${field} geçersiz sayı`);
  return n;
}

export function optDate(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${field} geçersiz tarih`);
  return new Date(v).toISOString();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}
export function reqUuid(v: unknown, field: string): string {
  if (!isUuid(v)) throw new HttpError(400, `${field} geçersiz`);
  return v.toLowerCase();
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T {
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw new HttpError(400, `${field} geçersiz`);
  return v as T;
}

/** YYYY-MM-DD → Türkiye saatine göre gün başı/sonu (Türkiye kalıcı olarak UTC+3) */
export function dayStart(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(400, 'Tarih YYYY-AA-GG olmalı');
  return `${d}T00:00:00+03:00`;
}
export function dayEnd(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(400, 'Tarih YYYY-AA-GG olmalı');
  return `${d}T23:59:59.999+03:00`;
}
export function todayTR(): string {
  return new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
}
