// Push local data/*.json + data/package-cache.json into Upstash Redis (KV) so production starts warm.
// Uses KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_*) from .env / .env.local.
// Usage: node scripts/seed-kv.js
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
const fs = require('fs');

const KV_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
const KV_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '');
if (!KV_URL || !KV_TOKEN) { console.error('No KV env vars found'); process.exit(1); }

async function kvSet(key, value) {
  const res = await fetch(KV_URL + '/set/' + encodeURIComponent(key), {
    method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}` }, body: String(value),
  });
  if (!res.ok) throw new Error('KV HTTP ' + res.status);
  return res.json();
}

(async () => {
  const dataDir = path.join(__dirname, '..', 'data');
  const blobs = ['cache', 'share-cards', 'feedback', 'knowledge-graph', 'daily-pick'];
  for (const name of blobs) {
    const file = path.join(dataDir, name + '.json');
    if (!fs.existsSync(file)) { console.log('skip (missing)', name); continue; }
    const raw = fs.readFileSync(file, 'utf8');
    JSON.parse(raw); // validate
    await kvSet('discovia:' + name, raw);
    console.log('pushed', name, raw.length, 'bytes');
  }
  // daily picks are stored per date in KV (discovia:daily:<date>) so instances never overwrite each other
  const dailyFile = path.join(dataDir, 'daily-pick.json');
  if (fs.existsSync(dailyFile)) {
    const daily = JSON.parse(fs.readFileSync(dailyFile, 'utf8'));
    let n = 0;
    for (const [date, entry] of Object.entries(daily.picks || {})) {
      await kvSet('discovia:daily:' + date, JSON.stringify(entry));
      n++;
    }
    if (Array.isArray(daily.recent)) await kvSet('discovia:daily-recent', JSON.stringify(daily.recent));
    console.log('pushed daily pick entries:', n);
  }
  const pkgFile = path.join(dataDir, 'package-cache.json');
  if (fs.existsSync(pkgFile)) {
    const all = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    let n = 0;
    for (const [key, entry] of Object.entries(all)) {
      await kvSet('discovia:' + key, JSON.stringify(entry));
      n++;
    }
    console.log('pushed package cache entries:', n);
  }
})().catch(e => { console.error('seed-kv failed:', e.message); process.exit(1); });
