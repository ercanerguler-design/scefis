'use client';

// Tarayıcı tarafı API yardımcısı (web paneli).
// "Beni hatırla": oturum localStorage'da (30 gün), değilse sessionStorage'da (sekme kapanınca biter).

export interface Station { id: string; name: string; code: string | null }
export interface Me {
  user: { id: string; full_name: string; email: string };
  company: { id: string; name: string; plan: { id: string; name: string; price: number | null; expires_at: string | null; expired: boolean } };
  is_super_admin: boolean;
  role: 'company_admin' | 'regional_manager' | 'station_manager' | 'employee';
  role_label: string;
  stations: Station[];
}

const TOKEN = 'sce_token';
const ME = 'sce_me';
const EMAIL = 'sce_email';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN) ?? sessionStorage.getItem(TOKEN);
}

export function getCachedMe(): Me | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(ME) ?? sessionStorage.getItem(ME);
  try {
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

export function saveSession(token: string, me: Me, remember: boolean) {
  const store = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  other.removeItem(TOKEN);
  other.removeItem(ME);
  store.setItem(TOKEN, token);
  store.setItem(ME, JSON.stringify(me));
  if (remember) localStorage.setItem(EMAIL, me.user.email);
  else localStorage.removeItem(EMAIL);
}

export function updateCachedMe(me: Me) {
  const store = localStorage.getItem(TOKEN) ? localStorage : sessionStorage;
  store.setItem(ME, JSON.stringify(me));
}

export function rememberedEmail(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(EMAIL) ?? '';
}

export function clearSession() {
  for (const s of [localStorage, sessionStorage]) {
    s.removeItem(TOKEN);
    s.removeItem(ME);
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public body: Record<string, unknown> = {}) {
    super(message);
  }
}

export async function api<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  }
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* boş gövde */
  }
  if (res.status === 401 && token) {
    clearSession();
    if (typeof window !== 'undefined' && !location.pathname.startsWith('/giris')) location.href = '/giris?oturum=1';
  }
  if (!res.ok) throw new ApiError(res.status, (data.error as string) ?? `İşlem başarısız (${res.status})`, data);
  return data as T;
}

/** Yetki gerektiren görseli (fiş fotoğrafı) blob URL olarak getirir */
export async function authedImage(path: string): Promise<string> {
  const res = await fetch(path, { headers: { authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('Fotoğraf yüklenemedi');
  return URL.createObjectURL(await res.blob());
}

// ---- Biçimlendirme ----
const nf2 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${nf2.format(v)} ₺`);
export const num = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined ? '—' : new Intl.NumberFormat('tr-TR', { maximumFractionDigits: d }).format(v);
export function dt(iso: string | null | undefined, withTime = true) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit', month: '2-digit', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(iso));
}
export function ago(iso: string | null | undefined) {
  if (!iso) return 'hiç';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'az önce';
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} saat önce`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} gün önce`;
  return dt(iso, false);
}

export const TYPE_LABELS: Record<string, string> = { fuel: 'Akaryakıt', expense: 'Gider', other: 'Diğer' };
export const STATUS_LABELS: Record<string, string> = {
  draft: 'Sepette',
  submitted: 'Onay bekliyor',
  pending_review: 'Kontrol bekliyor',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};
export const DOC_KIND_LABELS: Record<string, string> = { receipt: 'Fiş', invoice: 'Fatura', slip: 'Banka slibi' };
export const PAYMENT_LABELS: Record<string, string> = { cash: 'Nakit', card: 'Kart', mixed: 'Nakit + kart' };
export const ROLE_LABELS: Record<string, string> = {
  company_admin: 'Şirket yöneticisi',
  regional_manager: 'Bölge yöneticisi',
  station_manager: 'İstasyon müdürü',
  employee: 'Personel',
};
