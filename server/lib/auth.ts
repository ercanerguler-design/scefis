import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { query } from './db';
import { HttpError } from './http';
import { planInfo } from './plans';

export const ROLES = ['company_admin', 'regional_manager', 'station_manager', 'employee'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  company_admin: 'Şirket yöneticisi',
  regional_manager: 'Bölge yöneticisi',
  station_manager: 'İstasyon müdürü',
  employee: 'Personel',
};

export interface Ctx {
  userId: string;
  fullName: string;
  email: string;
  companyId: string;
  companyName: string;
  role: Role;
  /** Kullanıcının erişebildiği aktif istasyonlar (şirket yöneticisi için hepsi) */
  stations: { id: string; name: string; code: string | null }[];
  stationIds: string[];
  isSuperAdmin: boolean;
  plan: ReturnType<typeof planInfo>;
}

export const isManager = (r: Role) => r !== 'employee';

/** Sunucu ayarı eksikse anlaşılır hata (Vercel → Settings → Environment Variables) */
export function configError(): string | null {
  if (!process.env.DATABASE_URL) return 'DATABASE_URL tanımlı değil';
  const s = process.env.JWT_SECRET;
  if (!s) return 'JWT_SECRET tanımlı değil';
  if (s.length < 32) return 'JWT_SECRET en az 32 karakter olmalı';
  return null;
}

export function assertConfig() {
  const e = configError();
  if (e) {
    console.error('Sunucu yapılandırma hatası:', e);
    throw new HttpError(503, `Sunucu yapılandırması eksik (${e}). Lütfen SCE destek ile iletişime geçin.`);
  }
}

function secret() {
  assertConfig();
  return new TextEncoder().encode(process.env.JWT_SECRET!);
}

export async function signSession(userId: string) {
  return new SignJWT({ typ: 'session' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret());
}

export async function signExport(userId: string, filters: Record<string, unknown>) {
  return new SignJWT({ typ: 'export', filters })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret());
}

export async function verifyToken(token: string, typ: 'session' | 'export'): Promise<JWTPayload> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    if (payload.typ !== typ || !payload.sub) throw new Error('typ');
    return payload;
  } catch {
    throw new HttpError(401, 'Oturum süresi dolmuş, tekrar giriş yapın');
  }
}

export async function loadCtx(userId: string): Promise<Ctx> {
  const [u] = await query(
    `select u.id, u.full_name, u.email, u.is_super_admin, m.company_id, m.role, c.name as company_name,
            c.plan, c.plan_expires_at
       from users u
       join memberships m on m.user_id = u.id
       join companies c on c.id = m.company_id
      where u.id = $1 and u.is_active and c.is_active
      order by m.created_at
      limit 1`,
    [userId],
  );
  if (!u) throw new HttpError(401, 'Hesap bulunamadı veya pasif');

  const role = u.role as Role;
  const stations =
    role === 'company_admin'
      ? await query(
          `select id, name, code from stations where company_id = $1 and is_active order by name`,
          [u.company_id],
        )
      : await query(
          `select s.id, s.name, s.code
             from station_members sm join stations s on s.id = sm.station_id
            where sm.user_id = $1 and sm.company_id = $2 and s.is_active
            order by s.name`,
          [userId, u.company_id],
        );

  return {
    userId: u.id,
    fullName: u.full_name,
    email: u.email,
    companyId: u.company_id,
    companyName: u.company_name,
    role,
    stations: stations.map((s) => ({ id: s.id, name: s.name, code: s.code })),
    stationIds: stations.map((s) => s.id as string),
    isSuperAdmin: Boolean(u.is_super_admin),
    plan: planInfo(u.plan, u.plan_expires_at),
  };
}

export function requireSuperAdmin(ctx: Ctx) {
  if (!ctx.isSuperAdmin) throw new HttpError(403, 'Bu işlem yalnızca SCE yöneticilerine açıktır');
}

export async function requireAuth(req: Request): Promise<Ctx> {
  const h = req.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) throw new HttpError(401, 'Giriş yapmanız gerekiyor');
  const payload = await verifyToken(m[1], 'session');
  return loadCtx(payload.sub!);
}

export function requireRole(ctx: Ctx, ...roles: Role[]) {
  if (!roles.includes(ctx.role)) throw new HttpError(403, 'Bu işlem için yetkiniz yok');
}

export function meDto(ctx: Ctx) {
  return {
    user: { id: ctx.userId, full_name: ctx.fullName, email: ctx.email },
    company: { id: ctx.companyId, name: ctx.companyName, plan: ctx.plan },
    is_super_admin: ctx.isSuperAdmin,
    role: ctx.role,
    role_label: ROLE_LABELS[ctx.role],
    stations: ctx.stations,
  };
}
