// Scriptler için ortak bağlantı (Neon veya yerel pglite://)
export async function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL tanımlı değil. server/.env.local dosyasına ekleyin (bkz. .env.example).');
    process.exit(1);
  }
  if (url.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite(url.slice('pglite://'.length));
    await db.waitReady;
    return {
      exec: (sql) => db.exec(sql),
      query: (t, p) => db.query(t, p),
      tx: (fn) => db.transaction((t) => fn({ query: (a, b) => t.query(a, b) })),
      close: () => db.close(),
    };
  }
  const pg = (await import('pg')).default;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return {
    exec: (sql) => client.query(sql),
    query: (t, p) => client.query(t, p),
    async tx(fn) {
      await client.query('begin');
      try {
        const r = await fn(client);
        await client.query('commit');
        return r;
      } catch (e) {
        await client.query('rollback');
        throw e;
      }
    },
    close: () => client.end(),
  };
}
