// Pre-generate lesson packages into the cache so quick picks and category topics open instantly.
// Usage:
//   node scripts/pregenerate.js            (quick picks only, 15m)
//   node scripts/pregenerate.js --categories   (category topics too, 30m)
//   node scripts/pregenerate.js --all
//   node scripts/pregenerate.js --all --time 15m --limit 10
// With Upstash/KV env vars set (locally in .env / .env.local, or in Vercel), packages are written to KV.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
const fs = require('fs');
const { buildPackage, getCachedPackage, setCachedPackage, packageCacheKey, KV_ENABLED } = require('../server.js');

const QUICK_PICKS = [
  { topic: 'Card tricks', mode: 'skill' },
  { topic: 'Origami', mode: 'skill' },
  { topic: 'Morse code', mode: 'skill' },
  { topic: 'Signing', mode: 'skill' },
  { topic: 'Chess openings', mode: 'theory' },
  { topic: 'Astronomy', mode: 'theory' },
  { topic: 'Maps', mode: 'theory' },
  { topic: 'Placebo', mode: 'theory' },
];

function categoryTopics() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const out = [];
  const re = /\{ name: '((?:[^'\\]|\\.)+)', desc: '[^']*', mode: '(skill|theory)', difficulty: '[^']*' \}/g;
  let m;
  while ((m = re.exec(src))) {
    const topic = m[1].replace(/\\'/g, "'");
    if (!out.some(x => x.topic === topic)) out.push({ topic, mode: m[2] });
  }
  return out;
}

// Warm the 9-idea suggestion pools for every category topic (AI text only — no YouTube calls).
async function pregenerateSuggestions(time, limit) {
  const base = process.env.PREGEN_BASE_URL || 'http://localhost:3000';
  let topics = categoryTopics();
  if (limit > 0) topics = topics.slice(0, limit);
  console.log(`Pre-generating suggestion pools for ${topics.length} category topics at ${time} via ${base}`);
  let built = 0, cached = 0, failed = 0;
  let idx = 0;
  const worker = async () => {
    while (idx < topics.length) {
      const t = topics[idx++];
      const body = JSON.stringify({ mode: t.mode, time, interests: t.topic, pool: true });
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const t0 = Date.now();
          const res = await fetch(base + '/api/suggestions', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
          if (res.status === 429) { await new Promise(r => setTimeout(r, 4000)); continue; }
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const data = await res.json();
          const ms = Date.now() - t0;
          if (data.meta && data.meta.cached) { cached++; console.log(`  cached   ${t.mode}/${time} ${t.topic}`); }
          else if (Array.isArray(data.suggestions) && data.suggestions.length) { built++; console.log(`  built    ${t.mode}/${time} ${t.topic} (${Math.round(ms / 100) / 10}s)`); }
          else { failed++; console.log(`  FAILED   ${t.mode}/${time} ${t.topic}: empty`); }
          break;
        } catch (e) {
          if (attempt === 3) { failed++; console.log(`  FAILED   ${t.mode}/${time} ${t.topic}: ${e && e.message}`); }
          else await new Promise(r => setTimeout(r, 1500));
        }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`Done. built=${built} cached=${cached} failed=${failed}`);
}

// Warm the shared 20-idea Surprise Me queues for every time budget and mode variant
// (plain, hands-free, easy, hard). Each visitor takes the next idea from the queue.
async function pregenerateSurprise(times) {
  const base = process.env.PREGEN_BASE_URL || 'http://localhost:3000';
  const variants = [
    { label: 'normal', body: {} },
    { label: 'hands-free', body: { handsFree: true } },
    { label: 'easy', body: { difficulty: 'easy' } },
    { label: 'hard', body: { difficulty: 'challenge' } },
  ];
  const jobs = [];
  times.forEach(time => variants.forEach(v => jobs.push({ time, ...v })));
  console.log(`Pre-generating ${jobs.length} Surprise Me queues (20 ideas each) via ${base}`);
  let built = 0, cached = 0, failed = 0;
  let idx = 0;
  const worker = async () => {
    while (idx < jobs.length) {
      const job = jobs[idx++];
      const body = JSON.stringify({ mode: 'surprise', time: job.time, pool: true, ...job.body });
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const t0 = Date.now();
          const res = await fetch(base + '/api/suggestions', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
          if (res.status === 429) { await new Promise(r => setTimeout(r, 5000)); continue; }
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const data = await res.json();
          const ms = Date.now() - t0;
          const n = Array.isArray(data.suggestions) ? data.suggestions.length : 0;
          if (data.meta && data.meta.cached && n) { cached++; console.log(`  cached   surprise/${job.time}/${job.label} (${n})`); }
          else if (n) { built++; console.log(`  built    surprise/${job.time}/${job.label} (${n}) ${Math.round(ms / 100) / 10}s`); }
          else { failed++; console.log(`  FAILED   surprise/${job.time}/${job.label}: empty`); }
          break;
        } catch (e) {
          if (attempt === 2) { failed++; console.log(`  FAILED   surprise/${job.time}/${job.label}: ${e && e.message}`); }
          else await new Promise(r => setTimeout(r, 2000));
        }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`Done. built=${built} cached=${cached} failed=${failed}`);
}

(async () => {
  const args = process.argv.slice(2);
  const wantSuggestions = args.includes('--suggestions') || args.includes('--category-suggestions');
  const wantSurprise = args.includes('--surprise') || args.includes('--all-suggestions');
  const wantCats = args.includes('--categories') || args.includes('--all');
  const wantQuick = args.includes('--quick') || args.includes('--all') || !wantCats;
  const timeArg = args.indexOf('--time');
  const customTime = timeArg >= 0 ? args[timeArg + 1] : null;
  const limitArg = args.indexOf('--limit');
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) || 0 : 0;

  if (wantSuggestions) {
    const timeArgS = args.indexOf('--time');
    const sugTime = timeArgS >= 0 ? args[timeArgS + 1] : '30m';
    await pregenerateSuggestions(sugTime, limit);
    process.exit(0);
  }
  if (wantSurprise) {
    const timeArgS = args.indexOf('--time');
    const times = timeArgS >= 0 ? [args[timeArgS + 1]] : ['15m', '30m', '1h', 'weekend', 'ongoing'];
    await pregenerateSurprise(times);
    process.exit(0);
  }

  let jobs = [];
  if (wantQuick) QUICK_PICKS.forEach(q => jobs.push({ ...q, time: customTime || '15m' }));
  if (wantCats) categoryTopics().forEach(t => jobs.push({ ...t, time: customTime || '30m' }));
  if (limit > 0) jobs = jobs.slice(0, limit);

  console.log(`Pre-generating ${jobs.length} packages (store: ${KV_ENABLED ? 'Upstash Redis (KV)' : 'local data/package-cache.json'})`);
  let built = 0, skipped = 0, failed = 0;
  for (const job of jobs) {
    const key = packageCacheKey(job.topic, job.mode, job.time, '');
    try {
      const existing = await getCachedPackage(key);
      const stale = existing && Array.isArray(existing.meta) && existing.meta.some(m => m && m.fallback && m.model && m.model !== 'cache' && m.model !== 'YouTube Data API');
      if (existing && !stale) { skipped++; console.log(`  cached   ${job.mode}/${job.time} ${job.topic}`); continue; }
      if (existing && stale) console.log(`  rebuilding ${job.mode}/${job.time} ${job.topic} (had fallback steps)`);
      const t0 = Date.now();
      const pkg = await buildPackage({ topicText: job.topic, mode: job.mode, time: job.time, interests: '' });
      if (!pkg || !Array.isArray(pkg.roadmap) || !pkg.roadmap.length) throw new Error('empty package');
      if (pkg.videosNotice === 'quota' || pkg.videosNotice === 'error') {
        // YouTube quota is out right now: don't cache a package with an empty Videos section
        skipped++;
        console.log(`  WARN     ${job.mode}/${job.time} ${job.topic}: YouTube ${pkg.videosNotice} — not cached, rerun when quota resets`);
        if (pkg.videosNotice === 'quota') { console.log('YouTube daily quota reached — stopping pre-generation to protect the quota.'); break; }
        continue;
      }
      await setCachedPackage(key, pkg);
      built++;
      console.log(`  built    ${job.mode}/${job.time} ${job.topic} (${Math.round((Date.now() - t0) / 1000)}s)`);
    } catch (e) {
      failed++;
      console.log(`  FAILED   ${job.mode}/${job.time} ${job.topic}: ${e && e.message}`);
    }
  }
  console.log(`Done. built=${built} cached=${skipped} failed=${failed}`);
  process.exit(0);
})();
