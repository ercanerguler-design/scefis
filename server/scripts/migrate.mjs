import { readFile } from 'node:fs/promises';
import { connect } from './dbconn.mjs';

const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const db = await connect();
try {
  await db.exec(sql);
  console.log('✓ Veritabanı şeması güncel.');
} finally {
  await db.close();
}
