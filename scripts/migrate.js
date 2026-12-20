// Creates the Supabase/Postgres table used for per-user state (keyed by the user's given nickname).
// Run: node scripts/migrate.js   (reads POSTGRES_URL from .env / .env.local)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
const { Client } = require('pg');

(async () => {
  const url = process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  if (!url) { console.error('No POSTGRES_URL found'); process.exit(1); }
  // strip sslmode so our explicit ssl option (Supabase pooler uses a cert chain Node does not trust by default) wins
  let cleanUrl = url;
  try { const u = new URL(url); u.searchParams.delete('sslmode'); cleanUrl = u.toString(); } catch { /* keep as is */ }
  const client = new Client({ connectionString: cleanUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  await client.query(`
    create table if not exists discovia_user_state (
      username text primary key,
      state jsonb not null default '{}'::jsonb,
      updated_at timestamptz not null default now()
    );
  `);
  await client.query(`
    create table if not exists discovia_names (
      username text primary key,
      owner_uid text not null,
      created_at timestamptz not null default now()
    );
  `);
  const r = await client.query("select column_name from information_schema.columns where table_name = 'discovia_user_state'");
  console.log('discovia_user_state columns:', r.rows.map(x => x.column_name).join(', '));
  console.log('discovia_names table ready');
  await client.end();
})().catch(e => { console.error('Migration failed:', e.message); process.exit(1); });
