// Creates the tables in db/schema.sql in the database named by DATABASE_URL.
// Run from the project root after `vercel env pull`:  node db/migrate.mjs
// Safe to run again: the schema only creates what's missing.
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z_][A-Z0-9_]*)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const url = process.env.DATABASE_URL || env.DATABASE_URL;
if (!url) throw new Error('No DATABASE_URL: run `vercel env pull` first.');

const sql = neon(url);
const statements = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  .replace(/--.*$/gm, '')
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);
for (const s of statements) await sql.query(s);
const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
console.log('tables:', tables.map((t) => t.table_name).join(', '));
