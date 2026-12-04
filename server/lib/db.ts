// Veritabanı bağlantısı.
// Üretim: Neon (DATABASE_URL = postgresql://...-pooler.../neondb?sslmode=require)
// Yerel test: DATABASE_URL = pglite://./.pglite  (gömülü Postgres, kurulum gerektirmez)

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

export interface Queryable {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

interface Backend {
  q: Queryable;
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

const g = globalThis as unknown as { __sceDb?: Promise<Backend> };

async function init(): Promise<Backend> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL tanımlı değil');

  if (url.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite(url.slice('pglite://'.length));
    await db.waitReady;
    const wrap = (x: { query: (t: string, p?: any[]) => Promise<any> }): Queryable => ({
      query: (t, p) => x.query(t, p as any[]),
    });
    return {
      q: wrap(db),
      tx: (fn) => db.transaction((t) => fn(wrap(t))),
    };
  }

  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  const q: Queryable = { query: (t, p) => pool.query(t, p as any[]) as any };
  return {
    q,
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const res = await fn({ query: (t, p) => client.query(t, p as any[]) as any });
        await client.query('commit');
        return res;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

function backend(): Promise<Backend> {
  if (!g.__sceDb) g.__sceDb = init().catch((e) => { g.__sceDb = undefined; throw e; });
  return g.__sceDb;
}

export async function query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> {
  const b = await backend();
  return (await b.q.query<T>(text, params)).rows;
}

export async function tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
  const b = await backend();
  return b.tx(fn);
}

export async function audit(
  q: Queryable,
  companyId: string,
  userId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
) {
  await q.query(
    `insert into audit_logs (company_id, user_id, action, entity_type, entity_id, details)
     values ($1, $2, $3, $4, $5, $6::jsonb)`,
    [companyId, userId, action, entityType, entityId, JSON.stringify(details)],
  );
}
