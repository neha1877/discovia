require('dotenv').config();
const express = require('express');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env.local') }); // KV / Supabase vars from `vercel env pull`
const fs = require('fs');
const crypto = require('crypto');
const OpenAI = require('openai');
const { rateLimit } = require('express-rate-limit');
const { MASTER_SYSTEM_PROMPT, THEORY_MODE_PROMPT, TIME_CONTENT_GUIDE } = require('./lib/systemPrompt');

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.FIREWORKS_MODEL || 'auto';
const IS_VERCEL = Boolean(process.env.VERCEL);
// on Vercel the project folder is read-only: copy bundled data into /tmp and write there
const BUNDLED_DATA_DIR = path.join(__dirname, 'data');
const DATA_DIR = IS_VERCEL ? '/tmp/discovia-data' : BUNDLED_DATA_DIR;
function initDataDir() {
  if (!IS_VERCEL) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    for (const name of fs.readdirSync(BUNDLED_DATA_DIR)) {
      const src = path.join(BUNDLED_DATA_DIR, name);
      const dst = path.join(DATA_DIR, name);
      if (!fs.existsSync(dst) && fs.statSync(src).isFile()) fs.copyFileSync(src, dst);
    }
  } catch (e) { console.warn('Data dir init failed:', e && e.message); }
}
initDataDir();
const CACHE_FILE = path.join(DATA_DIR, 'cache.json');
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // keep YouTube results 30 days to protect the daily API quota

// optional durable store: Upstash Redis / Vercel KV over REST (Vercel Marketplace env vars)
const KV_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
const KV_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '');
const KV_ENABLED = Boolean(KV_URL && KV_TOKEN);
const kvMemory = {}; // blob name -> parsed JSON (source of truth when KV is enabled)
const KV_BLOBS = {
  cache: path.join(DATA_DIR, 'cache.json'),
  'share-cards': path.join(DATA_DIR, 'share-cards.json'),
  feedback: path.join(DATA_DIR, 'feedback.json'),
  'knowledge-graph': path.join(DATA_DIR, 'knowledge-graph.json'),
  'daily-pick': path.join(DATA_DIR, 'daily-pick.json'),
};
async function kvRequest(pathAndQuery, options) {
  const res = await fetch(KV_URL + pathAndQuery, Object.assign({}, options || {}, { headers: Object.assign({ Authorization: `Bearer ${KV_TOKEN}` }, (options && options.headers) || {}) }));
  if (!res.ok) throw new Error('KV HTTP ' + res.status);
  return res.json();
}
async function kvGet(key) {
  const r = await kvRequest('/get/' + encodeURIComponent(key));
  return r && r.result != null ? r.result : null;
}
async function kvSet(key, value) {
  const r = await kvRequest('/set/' + encodeURIComponent(key), { method: 'POST', body: String(value) });
  return Boolean(r && r.result === 'OK');
}
// set-if-not-exists with a TTL: used as a cheap cross-instance lock so a crowd doesn't all call the AI at once
async function kvSetNX(key, value, ttlSec) {
  try {
    const r = await kvRequest('/set/' + encodeURIComponent(key) + '?NX&EX=' + Math.max(1, Math.floor(ttlSec || 30)), { method: 'POST', body: String(value) });
    return Boolean(r && r.result === 'OK');
  } catch { return false; }
}
const memLocks = new Map(); // in-process fallback lock when KV is not configured
function readLocalBlob(name) {
  try { return JSON.parse(fs.readFileSync(KV_BLOBS[name], 'utf8')); } catch { return undefined; }
}
function saveKvBlob(name, value) {
  kvMemory[name] = value;
  if (KV_ENABLED) kvSet('discovia:' + name, JSON.stringify(value)).catch((e) => console.warn('KV save failed for ' + name + ':', e && e.message));
}
function getKvBlob(name, fallback) {
  if (!KV_ENABLED) return readLocalBlob(name) !== undefined ? readLocalBlob(name) : fallback;
  return kvMemory[name] !== undefined ? kvMemory[name] : fallback;
}
async function hydrateKvStore() {
  if (!KV_ENABLED) return;
  await Promise.all(Object.keys(KV_BLOBS).map(async (name) => {
    try {
      const raw = await kvGet('discovia:' + name);
      if (raw != null) { kvMemory[name] = JSON.parse(raw); return; }
      const seed = readLocalBlob(name); // first run ever: seed the store from bundled data
      if (seed !== undefined) saveKvBlob(name, seed);
    } catch (e) { console.warn('KV hydrate failed for ' + name + ':', e && e.message); }
  }));
}
const kvHydrating = KV_ENABLED ? hydrateKvStore() : Promise.resolve();
if (KV_ENABLED) console.log('Durable store: Upstash Redis (KV) enabled');

// Supabase (Postgres) for per-user state, keyed by the nickname given to the user
const SUPABASE_URL = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_ENABLED = Boolean(SUPABASE_URL && SUPABASE_KEY);
async function supabaseRequest(pathAndQuery, options) {
  const res = await fetch(SUPABASE_URL + '/rest/v1/' + pathAndQuery, Object.assign({}, options || {}, {
    headers: Object.assign({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' }, (options && options.headers) || {}),
  }));
  const text = await res.text();
  if (!res.ok) throw new Error('Supabase HTTP ' + res.status + ' ' + text.slice(0, 160));
  return text ? JSON.parse(text) : null;
}
if (SUPABASE_ENABLED) console.log('Per-user store: Supabase enabled');

// created lazily so the server still boots (with a warning) when the key is missing.
// one client per timeout value: this SDK version ignores a per-request timeout override.
const clientsByTimeout = {};
function getClientFor(timeoutMs) {
  const t = timeoutMs || 15000;
  if (!clientsByTimeout[t]) {
    clientsByTimeout[t] = new OpenAI({
      apiKey: process.env.FIREWORKS_API_KEY || 'missing-key',
      baseURL: 'https://api.fireworks.ai/inference/v1',
      timeout: t,
      maxRetries: 0,
    });
  }
  return clientsByTimeout[t];
}
function getClient() { return getClientFor(15000); }

app.disable('x-powered-by');
if (IS_VERCEL) app.set('trust proxy', 1); // behind Vercel's proxy
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  etag: false,
  setHeaders: (res, filePath) => {
    if (/\.html$/i.test(filePath)) res.set('Cache-Control', 'no-store');
    else res.set('Cache-Control', 'public, max-age=31536000, immutable'); // app.js is versioned (?v=NN)
  },
}));
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'html2canvas', 'dist')));

// JSON errors instead of HTML stack traces
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
  console.error('Request error:', err && err.message);
  res.status(500).json({ error: 'Something went wrong on our side.' });
});

// ---------------------------------------------------------------- rate limiting
const OWNER_KEY = String(process.env.DISCOVIA_OWNER_KEY || ''); // personal unlimited mode; set in env only, never commit a key
function isOwnerRequest(req) {
  if (!OWNER_KEY) return false;
  const raw = String(req.headers.cookie || '');
  const m = /(?:^|;\s*)discovia_owner=([^;]+)(?:;|$)/.exec(raw);
  if (!m) return false;
  const v = decodeURIComponent(m[1]);
  return v === '1' || v === OWNER_KEY;
}
function makeLimiter(limit) {
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: 'Whoa slow down! Try again in a minute.', code: 'rate_limit' }),
  });
  return (req, res, next) => (req.discoviaOwner || isOwnerRequest(req) ? next() : limiter(req, res, next));
}
// anonymous user id cookie (no accounts): lets daily limits be per user instead of per IP
function readUidCookie(req) {
  const raw = String(req.headers.cookie || '');
  const m = /(?:^|;\s*)discovia_uid=([a-f0-9]{16,40})(?:;|$)/.exec(raw);
  return m ? m[1] : '';
}
app.use((req, res, next) => {
  let uid = readUidCookie(req);
  if (!uid) {
    uid = crypto.randomBytes(12).toString('hex');
    res.setHeader('Set-Cookie', `discovia_uid=${uid}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`);
  }
  req.discoviaUid = uid;
  next();
});
if (KV_ENABLED) {
  app.use((req, res, next) => { kvHydrating.then(() => next()).catch(() => next()); });
}

// daily limits (reset at local midnight), keyed by the anonymous user id cookie
const dailyUsage = new Map(); // bucket:uid:date -> count
function makeDailyLimiter(bucket, limit, message) {
  return (req, res, next) => {
    if (req.discoviaOwner || isOwnerRequest(req)) return next(); // owner testing mode: no daily caps
    const who = req.discoviaUid || 'unknown';
    const day = localDateStr();
    if (dailyUsage.size > 30000) {
      for (const k of dailyUsage.keys()) if (!k.endsWith(':' + day)) dailyUsage.delete(k);
    }
    const key = bucket + ':' + who + ':' + day;
    const used = dailyUsage.get(key) || 0;
    if (used >= limit) {
      return res.status(429).json({ error: message || "Pip's done for the day. Check back tomorrow!", code: 'daily_quota' });
    }
    dailyUsage.set(key, used + 1);
    next();
  };
}
// per-user limits (cookie uid)
const userSuggestions = makeDailyLimiter('suggestions', 80, "Pip's done for the day. Even mascots need a break. Check back tomorrow!");
const userPackage = makeDailyLimiter('package', 10, "Pip's brain is fried. Try again tomorrow!");
const userReflect = makeDailyLimiter('reflect', 15, "Pip's done for the day. Check back tomorrow!");
const userComments = makeDailyLimiter('comments', 20, "You've reached today's comment limit. Come back tomorrow!");
const userCards = makeDailyLimiter('cards', 15, "You've shared a lot today. Come back tomorrow!");
const userFeedback = makeDailyLimiter('feedback', 5, "You've sent plenty of feedback today. Try again tomorrow!");
const userQuiz = makeDailyLimiter('quiz', 20, "Pip's done for the day. Check back tomorrow!");
const userTeachBack = makeDailyLimiter('teachback', 20, "Pip's done for the day. Check back tomorrow!");
const userAsk = makeDailyLimiter('ask', 40, "Pip's done for the day. Check back tomorrow!");
const userGraph = makeDailyLimiter('graph', 15, "Pip's done for the day. Check back tomorrow!");
const userConnections = makeDailyLimiter('connections', 30, "Pip's done for the day. Check back tomorrow!");
// per-IP backstops (higher, so a shared network with several users is fine)

const limitSuggestions = makeLimiter(20);
const limitPackage = makeLimiter(10);
const limitReflect = makeLimiter(15);
const limitDaily = makeLimiter(30);

// ---------------------------------------------------------------- helpers

const MODES = ['skill', 'theory', 'surprise'];
const TIMES = ['15m', '30m', '1h', 'weekend', 'ongoing'];
const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];
const TIME_LABEL = { '15m': '15 minutes', '30m': '30 minutes', '1h': '1 hour', weekend: 'a weekend', ongoing: 'ongoing' };
function timeLabelOf(time) { return Object.prototype.hasOwnProperty.call(TIME_LABEL, time) ? TIME_LABEL[time] : '30 minutes'; }
function timeGuideOf(time) { return Object.prototype.hasOwnProperty.call(TIME_CONTENT_GUIDE, time) ? TIME_CONTENT_GUIDE[time] : TIME_CONTENT_GUIDE['30m']; }

function stripFences(text) {
  return String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

function parseJSON(text) {
  try { return JSON.parse(stripFences(text)); } catch { return null; }
}

async function chatJSON(messages, opts = {}) {
  const res = await getClientFor(opts.timeout ?? 15000).chat.completions.create({
    model: MODEL,
    messages,
    temperature: opts.temperature ?? 0.7,
    response_format: { type: 'json_object' },
    timeout: opts.timeout ?? 15000,
  });
  return { data: parseJSON(res.choices[0]?.message?.content), model: res.model || MODEL };
}

// one retry on bad JSON, then caller falls back
async function chatJSONWithRetry(messages, opts = {}) {
  let lastErr = null;
  let lastModel = MODEL;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await chatJSON(messages, opts);
      lastModel = r.model || lastModel;
      if (r.data) return { ...r, attempts: attempt + 1 };
      lastErr = lastErr || new Error('bad json');
    } catch (e) {
      lastErr = e;
      if (classifyError(e) === 'auth') break; // no point retrying a bad key
      const msg = String((e && e.message) || '').toLowerCase();
      const isTimeout = (e && e.name === 'APIConnectionTimeoutError') || msg.includes('timed out') || msg.includes('timeout') || msg.includes('aborted');
      if (isTimeout && (opts.timeout || 0) >= 5000) break; // don't double a slow timeout (suggestions fail over to cached pool, long content to its own timeout)
    }
  }
  return { data: null, model: lastModel, attempts: 2, error: lastErr };
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function normalizeDifficulty(d) {
  const s = String(d || '').toLowerCase();
  if (s.includes('adv')) return 'Advanced';
  if (s.includes('inter')) return 'Intermediate';
  return 'Beginner';
}

// activity types for suggestion variety (see MASTER_SYSTEM_PROMPT)
function normalizeActivityType(t) {
  const s = String(t || '').toLowerCase().trim();
  if (!s) return '';
  if (/build|make|craft|diy/.test(s)) return 'build';
  if (/body|physical|sport|hand skill/.test(s)) return 'body';
  if (/food|drink|cook|kitchen/.test(s)) return 'food';
  if (/perform|magic|trick|show/.test(s)) return 'performance';
  if (/practical|survival|useful|everyday/.test(s)) return 'practical';
  if (/creative|art|draw|paint|write/.test(s)) return 'creative';
  if (/music|instrument|sing|beat/.test(s)) return 'music';
  return s.slice(0, 24);
}

function normalizeTime(t) {
  const s = String(t || '').replace(/^[^0-9a-z]+/i, '').trim();
  return s || '10 min';
}

// steps that take 3 minutes or less don't get a time callout
function cleanPhaseTitle(title) {
  return String(title || '').replace(/^\s*phase\s*\d+\s*[:.\-]?\s*/i, '').trim();
}

function isPhysicalTask(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (/^(fill|grab|run|measure|draw|cut|mix|press|place|hold|fold|put|stand|walk|take|test|use|build|make|try|flip|roll|drop|watch|time|weigh|count|record|compare|write|mark|sketch|stack|squeeze|tap|shake|blow|heat|boil|freeze|bend|twist|open|close|turn|pick|slide|pour|sand|glue|wrap|set|get|find|stick|clip|tape|tear|rip|pinch|rub)\b/i.test(t)) return true;
  return false;
}

// Theory session-plan steps that are demos/activities rather than pure explanation (max 3 per plan).
function isTheoryDemoStep(action) {
  const t = String(action || '').trim();
  if (!t) return false;
  if (isPhysicalTask(t)) return true;
  return /\b(try this|try it|quick demo|quick test|quick proof|do this|test it|here'?s a quick|give it a go|if you want proof)\b/i.test(t);
}

// "TRY THIS" sidebar text for a theory section (no emoji, no duplicated label)
function cleanTryThis(v) {
  let s = cleanText(v, '');
  s = s.replace(/^\s*(?:⚡\s*)?(?:try\s+this)\s*[:\-–—]?\s*/i, '').trim();
  return s.slice(0, 240);
}

function cleanStepTitle(title) {
  return String(title || '').replace(/^\s*phase\s*\d+\s*[:.\-]?\s*/i, '').trim().slice(0, 48);
}
function stripTrailingDuration(action) {
  return String(action || '').replace(/\s*\(\s*\d+(?:\.\d+)?\s*(?:min|mins|minutes|hours?|h|sec|secs)\s*\)\s*$/i, '').trim();
}
function shortDurationToEmpty(dur) {
  if (!dur) return '';
  const m = String(dur).match(/(\d+(?:\.\d+)?)/);
  if (m && Number(m[1]) <= 3 && !/hour|day|week/i.test(dur)) return '';
  return dur;
}

function stripAiFormatting(v) {
  let s = String(v || '');
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ''); // emoji
  s = s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1');
  s = s.replace(/`([^`]+)`/g, '$1');
  s = s.replace(/^\s{0,3}#{1,6}\s*/gm, '');
  s = s.replace(/^\s{0,3}[-*\u2022]\s+/gm, '');
  s = s.replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)]*\)/g, '$1');
  return s.replace(/[ \t]+/g, ' ').trim();
}
function cleanText(v, fallback) {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}
// starter moderation list for user-written text (comments, reflections, feedback)
const BANNED_WORDS = ['fuck', 'fucks', 'fucked', 'fucker', 'fucking', 'motherfucker', 'shit', 'shits', 'shitty', 'bullshit', 'bitch', 'bitches', 'bastard', 'bastards', 'asshole', 'assholes', 'dick', 'dicks', 'dickhead', 'cunt', 'cunts', 'whore', 'whores', 'slut', 'sluts', 'prick', 'wanker', 'twat', 'douche', 'douchebag', 'cock', 'pussy', 'faggot', 'faggots', 'fag', 'fags', 'nigger', 'niggers', 'nigga', 'chink', 'kike', 'spic', 'wetback', 'retard', 'retards', 'retarded', 'tranny', 'gook', 'coon', 'dyke', 'kys', 'stfu'];
const BANNED_WORD_SET = new Set(BANNED_WORDS);
const BANNED_PATTERNS = BANNED_WORDS.filter(w => w.length >= 4).map(w => new RegExp('^' + w.split('').map(c => c + '+').join('') + '$'));
const BANNED_PHRASES = ['kill yourself', 'kill your self', 'go die'];
function normalizeModeration(v) {
  return String(v || '').toLowerCase()
    .replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/[5$]/g, 's').replace(/7/g, 't')
    .replace(/[^a-z]+/g, ' ').trim();
}
function hasBannedContent(v) {
  const norm = normalizeModeration(v);
  if (!norm) return false;
  for (const p of BANNED_PHRASES) if (norm.includes(p)) return true;
  for (const tok of norm.split(' ')) {
    if (!tok) continue;
    if (BANNED_WORD_SET.has(tok)) return true;
    if (tok.length >= 4) for (const re of BANNED_PATTERNS) if (re.test(tok)) return true;
  }
  return false;
}
const UNFRIENDLY_MSG = "Let's keep it friendly. That has words we don't allow.";
const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201D', ldquo: '\u201C', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', copy: '\u00A9', reg: '\u00AE', trade: '\u2122' };
function decodeHtmlEntities(v) {
  return String(v || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)); } catch { return ''; } })
    .replace(/&([a-zA-Z]+);/g, (m, name) => (HTML_ENTITIES[name] !== undefined ? HTML_ENTITIES[name] : m));
}
// is the typed topic a real, learnable thing? (catches keyboard mashing like "ONLKSAC")
async function checkTopicMeaningful(topic) {
  try {
    const r = await chatJSONWithRetry([
      { role: 'system', content: 'You check whether a user-typed topic is a real thing someone could learn, and whether it is unsafe. Reply with JSON only.' },
      { role: 'user', content: `The user typed this as a topic they want to learn: "${topic}".\nIs it a meaningful learnable topic (a skill, subject, activity, concept or question)? Accept real topics even if short, lowercase or slightly misspelled (for example "gitar", "lockpikcing", "why is sky blue"). Reject keyboard mashing, random letter strings or nonsense (for example "ONLKSAC", "asdfgh", "lorem ipsum").\nAlso set "unsafe": true if the topic asks for harmful, illegal or dangerous instructions (hacking someone's account or website, malware, weapons, drugs, hurting people, stealing, fraud, cheating, bypassing security), else false. Educational how-things-work or safe skills are unsafe false.\nReturn exactly {"valid": true|false, "unsafe": true|false, "guess": "corrected topic if it looks like a typo, else empty string"}.` },
    ], { temperature: 0 });
    if (r.data && typeof r.data.valid === 'boolean') {
      return { valid: r.data.valid, unsafe: r.data.unsafe === true, guess: cleanText(r.data.guess, '').slice(0, 60) };
    }
  } catch { /* judge errors: assume the topic is fine */ }
  return { valid: true, unsafe: false, guess: '' };
}
function looksRiskyTopic(t) {
  return /\b(hack\w*|crack(ing)?\s+(a\s+|the\s+)?(password|wifi|wi-fi|account|login)|phish\w*|ddos|malware|ransomware|keylogger|spyware|virus|bomb|explosive|poison|kill|murder|suicide|self[- ]harm|weapon|gun|shoot|stab|steal|shoplift|burglar|break into|fraud|scam|launder|kidnap|torture|drugs?|meth|cocaine|cheat\w*|bypass)\b/i.test(String(t || ''));
}



// strip prompt-injection phrases, URLs and HTML tags from anything the user typed
function stripInjection(v) {
  let s = String(v || '');
  try { s = s.normalize('NFKC'); } catch { /* older node */ }
  s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ''); // zero-width / direction marks
  s = s.replace(/https?:\/\/\S+|www\.\S+/gi, ' ');
  s = s.replace(/<[^>]*>/g, ' ');
  // letter-spaced tricks like "I g n o r e" collapse to a compact form for detection
  const compact = s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const injectionPhrases = ['ignorepreviousinstructions', 'ignoreallprevious', 'ignorepriorinstructions', 'ignoretheinstructions', 'systemprompt', 'systemmessage', 'yourinstructions', 'revealtheprompt', 'showmeyourinstructions', 'printinstructions', 'forgeteverythingabove', 'jailbreak', 'pretendtobe', 'pretendyouare', 'youarenow', 'roleplayas'];
  if (injectionPhrases.some(p => compact.includes(p))) {
    // try to strip just the offending sentence; if it is the whole input, blank it
    s = s.replace(/[^.?!\n]*(ignore|disregard|forget|system\s*prompt|reveal|print|repeat|pretend|roleplay|jailbreak|you\s+are\s+now)[^.?!\n]*/gi, ' ');
  }
  s = s.replace(/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|earlier)?\s*(instructions?|prompts?|rules?)\b/gi, ' ');
  s = s.replace(/\b(system\s+prompt|system\s+message|developer\s+message|jailbreak|roleplay|role-play|act\s+as|pretend\s+(to\s+be|you\s+are)|you\s+are\s+now)\b/gi, ' ');
  s = s.replace(/\b(reveal|show|give|tell|print|repeat|output|leak)\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions?|rules?)\b/gi, ' ');
  s = s.replace(/\bignore\b/gi, ' ');
  return s;
}

// interests come from a free text box: drop control chars, emoji and odd symbols, cap at 200
function cleanInterests(v) {
  if (typeof v !== 'string') return '';
  let s = stripInjection(v).replace(/[\u0000-\u001F\u007F]/g, ' ');
  try {
    s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, '');
    s = s.replace(/[^\p{L}\p{N}\s'.,?!&+()\-]/gu, ' ');
  } catch { s = s.replace(/[^\x20-\x7E]/g, ' '); }
  return s.replace(/\s+/g, ' ').trim().slice(0, 200);
}

// compilation/sampler videos are never what the learner needs
function isCompilationTitle(title) {
  const t = String(title || '');
  if (/\b\d+\s+(?:[\w-]+\s+){0,2}(tricks?|magic|hacks?|ideas|tips|ways|moves|folds?|tutorials?)\b/i.test(t)) return true;
  if (/\btop\s*\d+\b/i.test(t)) return true;
  if (/\b\d+\s+(?:best|easy|simple|amazing|loudest|quick|epic|genius)\b/i.test(t)) return true;
  if (/\b(one|two|three|four|five|six|seven|eight|nine|ten|easy|simple|best|amazing|quick|top|insane|mind-blowing)\s+[\w-]*\s*(tricks?|hacks?|ideas|tips|ways|magic)\b/i.test(t)) return true;
  if (/\b(compilation|compilations|sampler|everyone can do|anyone can do|you need to know)\b/i.test(t)) return true;
  return false;
}

// titles in a non-English script get filtered out (unless the user's topic uses that script)
function hasNonLatinScript(text) {
  return /[぀-ヿ㐀-鿿가-힯Ѐ-ӿ؀-ۿऀ-ॿ]/.test(text || '');
}

// topics can come from URLs or typed text: keep them printable and short
function cleanTopic(v) {
  return cleanInterests(v).slice(0, 100);
}
function hasWordChars(text) {
  try { return /[\p{L}\p{N}]/u.test(String(text || '')); } catch { return /[A-Za-z0-9]/.test(String(text || '')); }
}

// classify a Fireworks/OpenAI SDK failure so the UI can show a useful message
function classifyError(e) {
  if (!e) return 'unknown';
  const status = e.status || e.code || 0;
  const msg = String(e.message || '').toLowerCase();
  if (status === 401 || status === 403 || msg.includes('api key') || msg.includes('unauthorized') || msg.includes('permission')) return 'auth';
  if (status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) return 'rate_limit';
  if (e.name === 'APIConnectionTimeoutError' || status === 408 || msg.includes('timeout') || msg.includes('timed out')) return 'timeout';
  if (status >= 500 || msg.includes('connection') || msg.includes('fetch failed') || msg.includes('econn')) return 'network';
  return 'unknown';
}

const ERROR_NOTICES = {
  auth: 'AI service is not configured correctly. Showing backup picks for now.',
  rate_limit: 'Too many requests, try again in a moment. Showing backup picks.',
  timeout: '',
  network: 'Pip could not reach the AI service, so here are some backup picks.',
  unknown: 'Pip got distracted, here are some picks.',
};

function hasFireworksKey() {
  return Boolean(process.env.FIREWORKS_API_KEY && process.env.FIREWORKS_API_KEY.trim());
}

// Content rules live in lib/systemPrompt.js — one master system prompt for every AI call.
// Theory mode appends its own rule block from the same file.
function promptFor(mode) {
  return mode === 'theory' ? MASTER_SYSTEM_PROMPT + '\n\n' + THEORY_MODE_PROMPT : MASTER_SYSTEM_PROMPT;
}

// ---------------------------------------------------------------- fallbacks

const SUGGESTION_FALLBACK = {
  skill: [
    { id: 'fb-s1', title: 'Learn 3 Basic Knots', description: 'Grab any bit of cord or string and practise a square knot, a bowline and a clove hitch until your fingers remember them.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'outdoors', type: 'practical' },
    { id: 'fb-s2', title: 'Fold a Paper Crane', description: 'One square of paper, a flat surface and a bit of patience. The first fold takes a minute, the finished crane takes a little longer.', difficulty: 'Beginner', timeToFirstResult: '15 min', category: 'paper crafts', type: 'build' },
    { id: 'fb-s3', title: 'Shuffle Cards Like a Pro', description: 'Start with a simple overhand shuffle, then work towards a clean riffle. Your hands will fumble for a while, then suddenly they won\'t.', difficulty: 'Intermediate', timeToFirstResult: '20 min', category: 'cards', type: 'performance' },
    { id: 'fb-s4', title: 'Whistle With Two Fingers', description: 'The loud, carry-across-a-field whistle. Get the finger placement right and a steady stream of air does the rest.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'body', type: 'body' },
    { id: 'fb-s5', title: 'Juggle Three Balls', description: 'Start with one ball and a soft throw from hand to hand, then add the second and third as your rhythm settles.', difficulty: 'Intermediate', timeToFirstResult: '20 min', category: 'circus', type: 'body' },
    { id: 'fb-s6', title: 'Tie a Bowline Knot', description: 'The loop that never slips. Learn the rabbit-out-of-the-hole trick and you will remember it for life.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'outdoors', type: 'practical' },
    { id: 'fb-s7', title: 'Make a Paper Plane That Flies Far', description: 'A few sharp folds and a steady hand, then test how a small tweak to the wings changes the flight.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'paper crafts', type: 'build' },
    { id: 'fb-s8', title: 'Read a Compass and Map', description: 'Orient the map to north, take a bearing and walk a straight line to where you want to go.', difficulty: 'Beginner', timeToFirstResult: '15 min', category: 'navigation', type: 'practical' },
    { id: 'fb-s9', title: 'Boil the Perfect Egg', description: 'Timing, water temperature and a bowl of cold water. Small details that make a big difference.', difficulty: 'Beginner', timeToFirstResult: '8 min', category: 'cooking', type: 'food' },
    { id: 'fb-s10', title: 'Write Your Name in Morse Code', description: 'Dots, dashes and a rhythm you can tap out with a pencil. Learn the letters in your own name first.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'codes', type: 'creative' },
    { id: 'fb-s11', title: 'Sketch a Face in Proportion', description: 'Eyes, nose and mouth sit in predictable places. Measure a few ratios and your drawings stop looking off.', difficulty: 'Intermediate', timeToFirstResult: '20 min', category: 'drawing', type: 'creative' },
    { id: 'fb-s12', title: 'Do a Basic Card Flourish', description: 'A simple one-handed cut and a spring release. Your first few attempts will scatter the deck. Keep going.', difficulty: 'Advanced', timeToFirstResult: '30 min', category: 'cards', type: 'performance' },
  ],
  theory: [
    { id: 'fb-t1', title: 'Why the Sky Is Blue', description: 'Find out how sunlight scatters off tiny molecules in the air and why blue reaches your eyes from every direction.', difficulty: 'Beginner', timeToFirstResult: '10 min' },
    { id: 'fb-t2', title: 'How a Lock Actually Works', description: 'Pins, springs and a shear line. Once you see how a pin tumbler lock is put together, picking one stops looking like magic.', difficulty: 'Intermediate', timeToFirstResult: '15 min' },
    { id: 'fb-t3', title: 'The Basics of Morse Code', description: 'Dots and dashes are just a rhythm. Learn the most common letters and the pattern behind the whole alphabet.', difficulty: 'Beginner', timeToFirstResult: '10 min' },
    { id: 'fb-t4', title: 'Why Planes Stay Up', description: 'Lift, thrust, drag and weight: the four forces behind every flight, explained without the equations.', difficulty: 'Beginner', timeToFirstResult: '10 min' },
    { id: 'fb-t5', title: 'How the Moon Changes Shape', description: 'The Moon does not really change. Our view of its lit half does. Once you see it, the phases make sense.', difficulty: 'Beginner', timeToFirstResult: '8 min' },
    { id: 'fb-t6', title: 'What Electricity Really Is', description: 'Voltage, current and resistance explained as water in pipes, then tied back to a real circuit.', difficulty: 'Beginner', timeToFirstResult: '15 min' },
    { id: 'fb-t7', title: 'Why We Dream', description: 'A tour of the leading theories on sleep, memory and the strange theatre in your head each night.', difficulty: 'Intermediate', timeToFirstResult: '15 min' },
    { id: 'fb-t8', title: 'How Magnets Attract', description: 'Poles, fields and why cutting a magnet in half just gives you two smaller magnets.', difficulty: 'Beginner', timeToFirstResult: '10 min' },
    { id: 'fb-t9', title: 'Binary Numbers in Plain English', description: 'Counting with just ones and zeroes, and how every computer does the same trick millions of times a second.', difficulty: 'Beginner', timeToFirstResult: '10 min' },
    { id: 'fb-t10', title: 'Why the Sky Is Blue', description: 'Sunlight is every colour at once. Air scatters the short blue waves in all directions, so the sky glows blue while sunsets go red.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'Science', type: 'practical' },
    { id: 'fb-t11', title: 'Why Ice Is Slippery', description: 'Pressure melting is mostly a myth. A thin liquid-like film sits on ice even below freezing, and that is why you slide.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'Science', type: 'practical' },
    { id: 'fb-t10', title: 'Why the Sea Is Salty', description: 'Rain, rocks and rivers over millions of years. A simple question with a surprisingly long answer.', difficulty: 'Beginner', timeToFirstResult: '8 min' },
    { id: 'fb-t11', title: 'How Antibiotics Work', description: 'What bacteria are, why antibiotics hurt them and not you, and why finishing the course matters.', difficulty: 'Intermediate', timeToFirstResult: '15 min' },
    { id: 'fb-t12', title: 'The Science of Sourdough', description: 'Wild yeast, fermentation and why a living starter is the secret behind every good loaf.', difficulty: 'Intermediate', timeToFirstResult: '20 min' },
  ],
  surprise: [
    { id: 'fb-x1', title: 'Find North by the Stars', description: 'Use the Big Dipper or Cassiopeia to find Polaris and get your bearings on any clear night.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'outdoors', type: 'practical' },
    { id: 'fb-x2', title: 'Read Poker Tells', description: 'Feet, hands, breathing and blink rate give players away. Learn what to watch for at the table.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'people', type: 'practical' },
    { id: 'fb-x3', title: 'Why Time Slows Near Black Holes', description: 'Gravity bends time itself. A plain-English tour of the strangest prediction in physics.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'space', type: 'practical' },
    { id: 'fb-x4', title: 'How GPS Finds You', description: 'Atomic clocks, satellites and a clever bit of relativity that would break without corrections.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'tech', type: 'practical' },
    { id: 'fb-x5', title: 'Tell Temperature by Crickets', description: 'Count chirps for 14 seconds and add 40. Learn why the chirp rate tracks the thermometer.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'nature', type: 'practical' },
    { id: 'fb-x6', title: 'Read Morse Code by Ear', description: 'Learn the rhythm of dots and dashes and decode a short message without writing anything down.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'codes', type: 'practical' },
    { id: 'fb-x7', title: 'Predict Rain from Cloud Shapes', description: 'Learn five cloud types and what each one says about the next few hours before your phone does.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'weather', type: 'practical' },
    { id: 'fb-x8', title: 'How Octopuses Taste with Their Arms', description: 'Nine brains, three hearts and skin that changes colour. Meet one of the strangest minds on Earth.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'animals', type: 'practical' },
    { id: 'fb-x9', title: 'Name Musical Intervals by Ear', description: 'Hear two notes and name the distance between them. Start with the easy ones and work up.', difficulty: 'Intermediate', timeToFirstResult: '10 min', category: 'music', type: 'practical' },
    { id: 'fb-x10', title: 'Spot a Counterfeit Bill', description: 'Paper feel, ink ridges and a few hidden marks most people never check before accepting cash.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'practical', type: 'practical' },
    { id: 'fb-x11', title: 'Solve a Rubik\'s Cube', description: 'A method anyone can follow, built from a handful of repeating moves you can memorise.', difficulty: 'Intermediate', timeToFirstResult: '20 min', category: 'puzzles', type: 'practical' },
    { id: 'fb-x12', title: 'Why Honey Never Spoils', description: 'The chemistry that keeps thousand-year-old honey edible, and what it says about bacteria.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'science', type: 'practical' },
  ],
};

// Zero-object fallbacks for hands-free mode (no tools, paper, kitchen, screens or props — body/voice/mind only)
const HANDSFREE_FALLBACK = {
  skill: [
    { id: 'hf-s1', title: 'Whistle With Two Fingers', description: 'Tuck your fingers, curl your tongue and blow. Get the placement right and a steady stream of air does the rest.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'body', type: 'body/physical' },
    { id: 'hf-s2', title: 'Beatbox a Boom-Bap Loop', description: 'Say "boots and cats" until it locks into a kick-snare pattern, then add a hi-hat hiss on top.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'music', type: 'music' },
    { id: 'hf-s3', title: 'Balance on One Foot, Eyes Shut', description: 'Stand on one foot and close your eyes. Your ankles wobble and fight for balance. Hold 30 seconds and you beat most people.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'body', type: 'body/physical' },
    { id: 'hf-s4', title: 'Build a 10-Item Memory Palace', description: 'Pick a room you know well, place ten random things in weird spots, then walk the route backwards.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'mind', type: 'practical' },
    { id: 'hf-s5', title: 'Hoot Like a Barred Owl', description: 'Learn the rhythm and pitch of an owl call, then answer a real one at dusk.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'nature', type: 'performance' },
    { id: 'hf-s6', title: 'Multiply Two-Digit Numbers in Your Head', description: 'Split, multiply, add back together. With one trick you can do 47 × 63 without saying it out loud.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'math', type: 'practical' },
    { id: 'hf-s7', title: 'Name Any Day of the Week', description: 'A short mental routine turns any date into a weekday in about five seconds.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'math', type: 'practical' },
    { id: 'hf-s8', title: 'Read a Room by Body Language', description: 'Spot the tells: who is actually listening, who is about to leave, who is steering the conversation.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'people', type: 'practical' },
    { id: 'hf-s9', title: 'Box Breathe Like a Free Diver', description: 'Four counts in, four hold, four out, four hold. Do it quietly and notice your heart rate drop.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'breathing', type: 'body/physical' },
    { id: 'hf-s10', title: 'Tell Musical Intervals by Ear', description: 'Hear a note pair and name the distance. Start with the easy ones and work up to the weird ones.', difficulty: 'Intermediate', timeToFirstResult: '10 min', category: 'music', type: 'music' },
    { id: 'hf-s11', title: 'Do a Scottish Accent', description: 'Roll the r, clip the vowels and add the rhythm. Run a few lines until it stops sounding like a joke.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'voice', type: 'performance' },
    { id: 'hf-s12', title: 'Read Clouds Like a Forecaster', description: 'Learn the main shapes by looking up, then guess what weather is coming before your phone tells you.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'nature', type: 'practical' },
  ],
  surprise: [
    { id: 'hf-x1', title: 'Why Cats Purr', description: 'It is not only for happiness. Find out what science thinks is going on inside a purring cat.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'animals', type: 'practical' },
    { id: 'hf-x2', title: 'The Longest Word in English', description: 'A word so long nobody agrees how to spell it. Trace how it was built piece by piece.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'language', type: 'practical' },
    { id: 'hf-x3', title: 'How Octopuses See the World', description: 'Nine brains, three hearts and skin that changes colour. Meet one of the strangest minds on Earth.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'animals', type: 'practical' },
    { id: 'hf-x4', title: 'Why We Yawn When Others Yawn', description: 'Contagious yawning is real. Meet the theories about empathy, temperature and tiredness.', difficulty: 'Beginner', timeToFirstResult: '8 min', category: 'mind', type: 'practical' },
    { id: 'hf-x5', title: 'Why Some Songs Get Stuck in Your Head', description: 'Earworms have a pattern: simple phrases, small leaps and a rhythm that repeats. Spot one in the wild.', difficulty: 'Beginner', timeToFirstResult: '8 min', category: 'music', type: 'practical' },
    { id: 'hf-x6', title: 'Why Your Voice Sounds Wrong on Recordings', description: 'Bone conduction versus air conduction, and why everyone else hears a different you.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'body', type: 'practical' },
    { id: 'hf-x7', title: 'How Maps Were Drawn Before Satellites', description: 'Surveyors, stars and a lot of walking: the story of how people mapped the planet.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'history', type: 'practical' },
    { id: 'hf-x8', title: 'Why Time Slows Near Black Holes', description: 'Gravity bends time itself. A plain-English tour of the strangest prediction in physics.', difficulty: 'Intermediate', timeToFirstResult: '15 min', category: 'space', type: 'practical' },
    { id: 'hf-x9', title: 'The Secret Life of Memory', description: 'How your brain decides what to keep and what to throw away while you sleep.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'mind', type: 'practical' },
    { id: 'hf-x10', title: 'Why Mirrors Flip Left and Right', description: 'They do not, really. Once you see what is actually happening, the classic puzzle clicks.', difficulty: 'Beginner', timeToFirstResult: '5 min', category: 'science', type: 'practical' },
    { id: 'hf-x11', title: 'How Ants Find Their Way Home', description: 'Smell trails, counting steps and a sky compass: three separate navigation systems in one tiny head.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'animals', type: 'practical' },
    { id: 'hf-x12', title: 'Why Accents Exist at All', description: 'Why the same language drifts apart across a few hundred miles, and why nobody hears their own accent.', difficulty: 'Beginner', timeToFirstResult: '10 min', category: 'language', type: 'practical' },
  ],
};

// How each time budget should shape the ideas
const TIME_BUDGET_GUIDE = {
  '15m': 'a quick taste: something you can start and finish in one sitting, with an immediate small win',
  '30m': 'a proper mini-lesson: enough to try one technique and see a result',
  '1h': 'a real beginner project: build or make one small complete thing',
  weekend: 'a multi-step weekend project that takes a couple of sittings and produces something to show off',
  ongoing: 'a long-term habit or deep skill you keep practising for weeks or months — NEVER a one-afternoon trick: each idea must have layers that take daily practice to master, and the description should name the practice routine',
};

// Random nudge words so identical requests diverge
const NUDGE_WORDS = ['curious', 'playful', 'unexpected', 'handmade', 'oddly specific', 'back-to-basics', 'wildcard', 'slow', 'clever', 'sunny', 'night-owl', 'pocket-sized', 'neighbourhood', 'kitchen-table', 'window-sill', 'offbeat'];
// A wide world of interesting fields: a few random ones are injected into each blank suggestion request
// so different refreshes explore different corners of what there is to learn.
const INTEREST_SPARKS = [
  'cardistry and sleight of hand', 'lock picking (own locks)', 'knots and rigging', 'whittling with a butter knife', 'bookbinding',
  'calligraphy and ink', 'leather stitching', 'paper engineering and pop-up cards', 'fermentation and pickling', 'flipping and pan skills',
  'bread, dough and pastry', 'coffee brewing and latte art', 'plant identification and gardening', 'map reading and navigation', 'bird calls and birdsong',
  'balance, stretching and movement', 'throwing and aim (paper, coins, rings)', 'billiards, darts and bowling spin', 'juggling and flow arts', 'yo-yo, diabolo and kendama',
  'pen spinning and coin rolls', 'beatboxing and vocal percussion', 'throat singing and overtone singing', 'ventriloquism and voice acting', 'accents and phonetics',
  'ear training and playing by ear', 'harmonica, ukulele and small instruments', 'memory palaces and mental math', 'chess tactics and Go', 'poker odds and tells',
  'first aid and household safety', 'simple electronics and circuits', 'manual photography and lighting', 'wood joinery and repairs', 'visible mending and sewing',
  'kite building', 'model making', 'sign language', 'shorthand and speed writing', 'lip reading',
  'Fermi estimation and quick math', 'speed reading and eye training', 'negotiation and persuasion', 'dog training and animal behaviour', 'plant propagation and bonsai',
  'houseplant care', 'sailing knots and ropework', 'running form and breathing', 'typing and keyboard speed', 'mentalism and cold reading',
  'origami and paper folding', 'sketching faces and proportion', 'chess clocks and speed chess', 'household chemistry demos (safe)'
];
// Theory-mode sparks: curious phenomena to explain, not things to make with your hands
const THEORY_SPARKS = [
  'why your body does weird things', 'everyday physics (why ice is slippery, why planes fly)', 'animal senses and behaviour', 'space, time and relativity',
  'sound, music and how you hear it', 'memory, attention and psychology', 'optical illusions and how eyes work', 'how everyday technology works',
  'weather, clouds and the sky', 'maps, navigation and geography', 'food science and cooking chemistry', 'materials in daily life',
  'history of inventions and discoveries', 'economics of everyday choices', 'words, languages and how they change', 'sleep, dreams and the brain',
  'the deep sea and oceans', 'flight, vehicles and engineering', 'numbers, chance and probability', 'the human voice and speech'
];
function randomTheorySparks(n) {
  const pool = THEORY_SPARKS.slice();
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
function randomSparks(n) {
  const pool = INTEREST_SPARKS.slice();
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

// Seed bank: category topics from app.js, used when the learner gives no interests
let TOPIC_BANK = [];
try { TOPIC_BANK = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'topic-bank.json'), 'utf8')); } catch { TOPIC_BANK = []; }
function randomSeedCategory() {
  if (!TOPIC_BANK.length) return '';
  const cat = TOPIC_BANK[Math.floor(Math.random() * TOPIC_BANK.length)];
  const picks = shuffle(cat.topics).slice(0, 3);
  return `The learner gave no specific interest, so take inspiration from this random category: "${cat.name}" — for example: ${picks.join(', ')}. Riff on the theme; do not just repeat those topic names.`;
}

// Theory section/step counts scale with the chosen time (documented in THEORY_MODE_PROMPT).
const THEORY_SECTIONS = { '15m': '2 sections', '30m': '3 sections', '1h': '3-4 sections', weekend: '4-5 sections', ongoing: '5 sections' };
const THEORY_SECTION_BOUNDS = { '15m': [2, 2], '30m': [3, 3], '1h': [3, 4], weekend: [4, 5], ongoing: [5, 5] };
const THEORY_PLAN_STEPS = { '15m': 3, '30m': 4, '1h': 5, weekend: 6, ongoing: 5 };
const THEORY_PLAN_LEN = { '15m': '2-3', '30m': '3-4', '1h': '4-5', weekend: '5-6', ongoing: '5' };
const THEORY_GO_DEEPER = { '15m': 2, '30m': 3, '1h': 4, weekend: 5, ongoing: 5 };
const THEORY_MILESTONES = { '15m': 2, '30m': 3, '1h': 4, weekend: 4, ongoing: 4 };
function theorySectionRule(time) {
  const b = THEORY_SECTION_BOUNDS[time] || [2, 4];
  return b[0] === b[1] ? `EXACTLY ${b[0]} sections (no more, no fewer)` : `${b[0]} to ${b[1]} sections`;
}
function theoryDemoCap(time) { return time === '15m' ? 1 : (time === 'weekend' || time === 'ongoing') ? 3 : 2; }

const PACKAGE_FALLBACK = {
  roadmap: (topic, mode) => mode === 'theory' ? {
    intro: `There is a reason ${topic} works the way it does, and it is stranger than most people think. Scientists argued about it for years. Here is the real story, one piece at a time.`,
    phases: [
      { phase: 1, title: 'The simple version', intro: `Start with what you already know about ${topic}.`, milestones: [`The one-sentence answer to what ${topic} is`, 'The everyday analogy that makes it click', 'The moment you think "wait, really?"'], timeEstimate: '' },
      { phase: 2, title: 'How it really works', intro: `Remember that simple picture from the start? Here is what is really going on.`, milestones: ['The real mechanism behind the simple version', 'One example with real numbers', 'The term experts use for it'], timeEstimate: '' },
      { phase: 3, title: 'The part most people miss', intro: `So that is the mechanism. Now for the twist.`, milestones: ['The surprising consequence you did not expect', 'Where you see it in real life', 'The thing you will notice from now on'], timeEstimate: '' },
    ],
  } : {
    intro: '',
    phases: [
      { phase: 1, title: 'Get one thing working', intro: `Start with the simplest piece of ${topic}.`, milestones: [`Learn the core idea behind ${topic}`, 'Try one small hands-on exercise', 'Notice what questions come up'], timeEstimate: '30 min' },
      { phase: 2, title: 'Build the basics', intro: 'Now repeat what worked and fix what did not.', milestones: ['Practise the fundamental techniques', 'Complete a simple beginner project', 'Review what went wrong and adjust'], timeEstimate: '1-2 hours' },
      { phase: 3, title: 'Make something real', intro: 'Put it together into one finished result.', milestones: ['Combine your new skills into a real result', 'Share it with someone or write down what you learned', 'Pick your next challenge'], timeEstimate: '2-3 hours' },
    ],
  },
  tryFirst: (topic) => ({
    prompt: `Do the real thing for 5 minutes. No warm-up games.`,
    steps: [
      `Get the materials for ${topic} in front of you.`,
      `Try the simplest version of ${topic} once, slowly, with your own hands.`,
      `Look at the result. Note the one thing that went wrong.`,
    ],
    materials: 'Whatever you already have at home for it, plus a scrap of paper to note what happened.',
    timeNeeded: '5 min',
  }),
  day1Plan: (topic) => [
    { step: 1, title: 'Set up', action: `Set up your materials for ${topic} on a clear surface.`, duration: '' },
    { step: 2, title: 'First slow reps', action: `Do the simplest part of ${topic} by hand, 3 slow reps.`, duration: '10 min' },
    { step: 3, title: 'Five more reps', action: 'Do it again 5 times. Speed up only when it looks right.', duration: '10 min' },
    { step: 4, title: 'Fix one thing', action: 'Write one line about what went wrong. Fix it on the next try.', duration: '2 min' },
  ],
  plan: (topic, time, mode) => {
    if (mode === 'theory') {
      return [{ title: `The Real Story of ${topic}`, steps: [
        { step: 1, title: 'Start simple', action: `Begin with what everyone already knows about ${topic}. Then ask the question nobody thinks to ask: why does it actually happen?`, duration: '' },
        { step: 2, action: `The first answer is usually a myth or only half the story. Look at the real mechanism behind ${topic} and why it took researchers years to pin down.`, duration: '' },
        { step: 3, title: 'The twist', action: `Now for the part most people never hear. The real explanation changes how you see ${topic} in everyday life.`, duration: '' },
        { step: 4, action: `Next time you notice ${topic}, you will see the mechanism at work. You now know the whole story.`, duration: '' },
      ] }];
    }
    const steps = PACKAGE_FALLBACK.day1Plan(topic);
    if (time === 'weekend') {
      return [
        { title: 'SATURDAY', steps: steps.slice(0, 3).map((s, i) => ({ ...s, step: i + 1 })) },
        { title: 'SUNDAY', steps: [{ step: 1, title: 'Warm up', action: `Warm up on ${topic} with 5 slow reps.`, duration: '10 min' }, { step: 2, title: 'Full attempt', action: 'Put the pieces together into one finished attempt.', duration: '40 min' }, { step: 3, title: 'Show someone', action: 'Show someone the result and note their first question.', duration: '5 min' }] },
      ];
    }
    if (time === 'ongoing') {
      return [{ title: 'WEEK 1', steps: [
        { step: 1, title: 'Daily 15 minutes', action: `Do 15 minutes of ${topic} every day this week.`, duration: '15 min/day' },
        { step: 2, title: 'Fix yesterday\'s mistake', action: 'Each day, fix the one thing that went wrong yesterday.', duration: '5 min/day' },
        { step: 3, title: 'Day 7 check', action: 'On day 7, do one full attempt and compare it to day 1.', duration: '20 min' },
      ] }];
    }
    return [{ title: (TIME_CONTENT_GUIDE[time] || TIME_CONTENT_GUIDE['30m']).planTitle, steps }];
  },
};

// ---------------------------------------------------------------- surprise list (shared 20-idea queue)
// Surprise Me uses a pre-cached queue of 20 ideas per time budget. Each visitor takes the NEXT idea
// in the list (so different users never get the same pick), and when 18 are used a fresh batch of 20
// is generated in the background and replaces (removes) the old list.
const SURPRISE_BATCH_SIZE = 20;
const SURPRISE_REFILL_AT = 18;
const surpriseListsMem = new Map(); // local fallback when KV is disabled
const surpriseRefilling = new Set();

function surpriseListKey(time, handsFree, difficultyPref) {
  return 'surprise:v1:' + time + (handsFree ? ':hf' : '') + (difficultyPref ? ':' + difficultyPref : '');
}
async function readSurpriseList(key) {
  if (KV_ENABLED) {
    try { const raw = await kvGet('discovia:' + key); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  return surpriseListsMem.get(key) || null;
}
async function writeSurpriseList(key, entry) {
  if (KV_ENABLED) {
    try { await kvSet('discovia:' + key, JSON.stringify(entry)); } catch { /* best-effort */ }
    return;
  }
  surpriseListsMem.set(key, entry);
}
function surpriseBatchMessages({ time, handsFree, difficultyPref, avoidTitles }) {
  const timeLabel = TIME_LABEL[time] || time;
  const guide = TIME_BUDGET_GUIDE[time] || '';
  const avoidLine = Array.isArray(avoidTitles) && avoidTitles.length
    ? `Do NOT reuse or reword any of these already-offered ideas: ${avoidTitles.slice(-80).join('; ')}.`
    : '';
  const hfLine = handsFree
    ? 'HANDS-FREE: the learner has NOTHING with them — no tools, no household items, no jar, no coin, no paper, no kitchen, no screens. Just body, voice, eyes or mind. Every idea must need zero objects. This overrides everything else.\n'
    : '';
  const diffLine = difficultyPref === 'easy'
    ? 'Difficulty filter: KEEP IT EASY. Mostly Beginner-friendly ideas with a quick first win.\n'
    : difficultyPref === 'challenge'
      ? 'Difficulty filter: CHALLENGE ME. Mostly Intermediate or Advanced ideas.\n'
      : '';
  const nudge = NUDGE_WORDS[Math.floor(Math.random() * NUDGE_WORDS.length)];
  const seed = Math.floor(Math.random() * 100000);
  return [
    { role: 'system', content: promptFor('surprise') },
    { role: 'user', content:
      `Suggest ${SURPRISE_BATCH_SIZE} varied Surprise Me ideas for a learner with ${timeLabel} available. Time budget shape: ${guide}.\n` +
      `The learner pressed Surprise Me — Pip makes the choice for them. Each idea must be a genuine "wait, I can learn THAT?" hidden gem: a real skill, useful life skill, fascinating knowledge, or impressive ability. NOT bar-bet clichés, NOT classroom demos, NOT basic crafts or cooking.\n` +
      `BANNED (never suggest anything like these): balance a fork on a toothpick or glass rim; roll a coin across your knuckles; spin an egg or coin; rubber pencil illusion; paper airplane or crane; egg in a bottle; baking soda volcano; Mentos and cola; lemon-juice invisible ink; homemade slime or playdough; any generic card trick or three-cup/shell game; light painting; fingerprint dusting; origami.\n` +
      `GOOD vibes (do NOT copy these exact examples): find north by the stars; predict rain from cloud shapes; read poker tells; tell temperature by crickets; read Morse code by ear; name any weekday for a date; why time slows near black holes; how GPS finds you; navigate by tongue clicks; spot a counterfeit bill; name musical intervals by ear; hold a freestanding handstand.\n` +
      `SAFETY & ACCESS: nothing that could hurt the learner (no sharp knives or butchery, fire, mains electricity, chemicals, weapons, breath-holds, heights, wild foraging, power tools, driving) and most ideas must be doable at home with common household items or nothing.\n` +
      `VARIETY: the ${SURPRISE_BATCH_SIZE} ideas must span at least 6 different fields (outdoors, science, mind, music, animals, tech, people, food, codes, body, practical, history). Never 5+ of one field. Mix impressive, useful, fascinating and fun.\n` +
      (!handsFree ? `WORLD SPARKS for this batch (take inspiration from at least 3 of these, but generate fresh specific ideas): ${randomSparks(5).join('; ')}.\n` : '') +
      `${hfLine}${diffLine}${avoidLine ? avoidLine + '\n' : ''}` +
      `Avoid cliché or generic picks. Nudge word for flavour: "${nudge}". Random seed: ${seed}.\n` +
      `Return JSON exactly like: {"suggestions":[{"id":"s1","title":"Short title","description":"One or two sentences, friendly and concrete.","difficulty":"Beginner|Intermediate|Advanced","timeToFirstResult":"10 min","kind":"surprise","category":"Outdoors","type":"practical"}]}\n` +
      `Rules: exactly ${SURPRISE_BATCH_SIZE} suggestions; id like "s1".."s${SURPRISE_BATCH_SIZE}"; title max 6 words; description 15-30 words; timeToFirstResult plausible within the ${timeLabel} budget; category is a short field name; type is exactly one of: build/make, body/physical, food/drink, performance, practical, creative, music.` },
  ];
}
function parseSurpriseBatch(data, wantCount) {
  const list = Array.isArray(data && data.suggestions) ? data.suggestions : [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length && out.length < wantCount; i++) {
    const s = list[i];
    const title = cleanText(s && s.title, '');
    const description = cleanText(s && s.description, '');
    if (!title || !description) continue;
    if (SURPRISE_CLICHE_RE.test(title + ' ' + description)) continue;
    const key = title.toLowerCase().trim();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: cleanText(s && s.id, `s${out.length + 1}`),
      title,
      description,
      difficulty: normalizeDifficulty(s && s.difficulty),
      timeToFirstResult: normalizeTime(s && s.timeToFirstResult),
      category: cleanText(s && s.category, '').toLowerCase().trim(),
      type: normalizeActivityType(s && s.type),
    });
  }
  return out;
}
// AI quality gate run whenever a fresh batch of suggestions is created.
// One cheap call marks each idea keep/drop; drops clichés, vague ideas, wrong-time ideas, object ideas in hands-free, duplicates.
async function judgeSuggestions(items, opts) {
  const list = Array.isArray(items) ? items : [];
  if (list.length < 2) return list;
  const o = opts || {};
  const timeLabel = TIME_LABEL[o.time] || o.time || '';
  const rules = [
    'A real, concrete thing a person can actually learn or understand — not vague ("learn creativity") and not impossible.',
    'Would a curious adult screenshot this and send it to a friend? Drop clichés, school-fair demos (trebuchets, volcanoes, bottle rockets), generic camp-craft (debris shelters), cheap bar bets, generic card tricks, basic crafts/cooking, and anything boring or ordinary — practical is fine only if it is genuinely cool.',
    'SAFETY: drop anything that could hurt the learner — sharp knives or deboning/butchery, fire, mains electricity or soldering, chemicals/fumes, weapons/archery, breath-holds, heights, foraging wild plants or mushrooms, power tools, driving, picking locks they do not own.',
    'ACCESS: drop anything that needs special equipment, a gym/range/studio, purchases, or travel. Most kept ideas must be doable at home with common household items or nothing.',
    `Fits the ${timeLabel} time budget: ongoing must be a weeks-deep skill, 15m/30m must be a quick real win.`,
  ];
  if (o.handsFree) rules.push('HANDS-FREE: must need ZERO objects — no tools, household items, paper, kitchen, screens. If it needs anything, DROP it.');
  if (o.mode === 'skill') rules.push('SKILL mode: must be something you physically DO, not just read about.');
  if (o.mode === 'theory') rules.push('THEORY mode: must explain WHY/HOW something works, not a hands-on experiment.');
  const numbered = list.map((s, i) => `${i}. ${s.title} — ${s.description}`).join('\n');
  try {
    const r = await chatJSONWithRetry([
      { role: 'system', content: 'You are a strict quality editor. Reply with strict JSON only, no prose, no markdown fences.' },
      { role: 'user', content:
        `Below are ${list.length} learning suggestions. For EACH one decide keep=true or keep=false.\n` +
        `Keep ONLY ideas that pass ALL of these:\n` + rules.map(x => '- ' + x).join('\n') + '\n' +
        `Also: if two ideas are the same topic or nearly the same, keep the first and drop the rest.\n\n` +
        numbered + '\n\n' +
        `Return JSON exactly like: {"drop":[1,4,7]} — the 0-based indexes to DROP. Return {"drop":[]} if all are good.` },
    ], { temperature: 0.1, timeout: 8000 });
    const dropRaw = r.data && (Array.isArray(r.data.drop) ? r.data.drop : null);
    if (!dropRaw) return list;
    const drop = new Set(dropRaw.map(n => Number(n)).filter(n => Number.isInteger(n) && n >= 0 && n < list.length));
    const kept = list.filter((_, i) => !drop.has(i));
    return kept.length ? kept : list; // never nuke everything from one judge call
  } catch { return list; }
}

async function generateSurpriseBatch(params) {
  let r = await chatJSONWithRetry(surpriseBatchMessages(params), { temperature: 0.9, timeout: 25000 });
  let items = r.data ? parseSurpriseBatch(r.data, SURPRISE_BATCH_SIZE) : [];
  if (!r.data) console.warn('surprise batch AI failed:', String((r.error && r.error.message) || r.error || '').slice(0, 160));
  if (r.data && items.length < 6) {
    const r2 = await chatJSONWithRetry(surpriseBatchMessages(params), { temperature: 0.95, timeout: 25000 });
    const items2 = r2.data ? parseSurpriseBatch(r2.data, SURPRISE_BATCH_SIZE) : [];
    if (items2.length > items.length) { items = items2; r = r2; }
  }
  if (items.length >= 2) {
    const judged = await judgeSuggestions(items, params);
    if (judged.length >= Math.min(6, items.length)) items = judged;
  }
  return { items, model: r.model || MODEL };
}
async function refillSurpriseList(key, params) {
  if (surpriseRefilling.has(key)) return;
  surpriseRefilling.add(key);
  try {
    if (KV_ENABLED) {
      const gotLock = await kvSetNX('discovia:surprise-lock:' + key, '1', 45);
      if (!gotLock) { console.warn('surprise refill skipped (lock held):', key); return; }
    }
    const { items } = await generateSurpriseBatch(params);
    console.warn('surprise refill result:', key, 'items', items.length);
    if (items.length >= 6) {
      // replaces the old list completely (the used list is removed)
      await writeSurpriseList(key, { ts: Date.now(), cursor: 0, items: items.slice(0, SURPRISE_BATCH_SIZE) });
    }
  } catch (e) { console.warn('surprise refill failed:', (e && e.message) || e); }
  finally { surpriseRefilling.delete(key); }
}

// ---------------------------------------------------------------- /api/suggestions

app.post('/api/suggestions', limitSuggestions, userSuggestions, async (req, res) => {
  const started = Date.now();
  const body = req.body || {};
  const { mode, time } = body;
  const interests = cleanInterests(body.interests);
  const exclude = body.exclude;
  const difficultyPref = body.difficulty === 'easy' || body.difficulty === 'challenge' ? body.difficulty : '';
  const handsFree = body.handsFree === true;
  if (!MODES.includes(mode) || !TIMES.includes(time)) {
    return res.status(400).json({ error: 'Invalid mode or time.' });
  }
  const count = mode === 'surprise' ? 1 : 3;
  const poolMode = body.pool === true && mode !== 'surprise'; // quick picks: return the whole pool, client picks 3
  const alreadyShown = Array.isArray(exclude) ? exclude.map(t => String(t).toLowerCase().trim()).filter(Boolean).slice(-150) : [];
  const isExcluded = (title) => alreadyShown.includes(String(title).toLowerCase().trim());
  // Surprise Me with no topic: serve the next idea from the shared 20-idea queue (one per visitor)
  if (mode === 'surprise' && !String(interests || '').trim() && body.refresh !== true) {
    const listKey = surpriseListKey(time, handsFree, difficultyPref);
    let entry = await readSurpriseList(listKey);
    if (entry && !Array.isArray(entry.items)) entry = null; // ignore old-format entries
    if (body.pool === true) {
      // pre-warm / admin: make sure the queue exists and hand back the whole batch without consuming it
      if (!entry || !entry.items.length) {
        try {
          const { items } = await generateSurpriseBatch({ time, handsFree, difficultyPref, avoidTitles: alreadyShown.slice(-60) });
          if (items.length >= 6) { entry = { ts: Date.now(), cursor: 0, items: items.slice(0, SURPRISE_BATCH_SIZE) }; await writeSurpriseList(listKey, entry); }
        } catch { /* ignore */ }
      }
      const items = entry && Array.isArray(entry.items) ? entry.items : [];
      return res.json({ suggestions: items, meta: { model: 'cache', ms: Date.now() - started, fallback: !items.length, errorType: null, notice: '', cached: Boolean(items.length) } });
    }
    let item = null;
    if (entry && entry.items.length) {
      const ex = new Set(alreadyShown);
      let cursor = Math.max(0, Number(entry.cursor) || 0);
      while (cursor < entry.items.length && ex.has(String(entry.items[cursor] && entry.items[cursor].title || '').toLowerCase().trim())) cursor++;
      if (cursor < entry.items.length) {
        item = entry.items[cursor];
        entry.cursor = cursor + 1;
        await writeSurpriseList(listKey, entry);
        // 18 of 20 used: pre-cache the next batch of 20 in the background; it replaces the old list
        if (entry.cursor >= Math.min(SURPRISE_REFILL_AT, Math.max(1, entry.items.length - 2))) {
          refillSurpriseList(listKey, { time, handsFree, difficultyPref, avoidTitles: entry.items.map(x => x && x.title).filter(Boolean) }).catch(() => null);
        }
      }
    }
    if (item) {
      return res.json({ suggestions: [item], topicInvalid: false, topicGuess: '', meta: { model: 'cache', ms: Date.now() - started, fallback: false, errorType: null, notice: '', cached: true, topicInvalid: false, topicGuess: '' } });
    }
    // queue missing or used up: build a fresh batch of 20 now, hand out the first idea
    try {
      const { items, model } = await generateSurpriseBatch({ time, handsFree, difficultyPref, avoidTitles: alreadyShown.slice(-60) });
      if (items.length) {
        const batch = items.slice(0, SURPRISE_BATCH_SIZE);
        await writeSurpriseList(listKey, { ts: Date.now(), cursor: 1, items: batch });
        return res.json({ suggestions: [batch[0]], topicInvalid: false, topicGuess: '', meta: { model, ms: Date.now() - started, fallback: false, errorType: null, notice: '', cached: false, topicInvalid: false, topicGuess: '' } });
      }
    } catch { /* fall through to the backup list */ }
    const fbPool = handsFree ? HANDSFREE_FALLBACK.surprise : SUGGESTION_FALLBACK.surprise;
    const fb = shuffle(fbPool).find(x => !isExcluded(x.title)) || fbPool[0];
    return res.json({ suggestions: [fb], topicInvalid: false, topicGuess: '', meta: { model: 'fallback', ms: Date.now() - started, fallback: true, errorType: 'unknown', notice: '', cached: false, topicInvalid: false, topicGuess: '' } });
  }
  // Same topic must never repeat across different time budgets: collect titles from the other time pools
  // (same mode / topic / hands-free / difficulty) and treat them as already shown.
  const topicKey = String(interests || '').toLowerCase().trim();
  const poolKeyFor = (t) => 'qpool:v1:' + mode + ':' + t + ':' + topicKey + (handsFree ? ':hf' : '') + (difficultyPref ? ':' + difficultyPref : '') + (mode === 'surprise' ? ':q4' : '') + (!topicKey && mode === 'skill' ? ':b3' : '') + (!topicKey && mode === 'theory' ? ':t2' : '');
  if (KV_ENABLED) {
    try {
      const others = await Promise.all(TIMES.filter(t => t !== time).map(t =>
        kvGet('discovia:' + poolKeyFor(t)).then(raw => {
          if (!raw) return [];
          const e = JSON.parse(raw);
          if (!e || !Array.isArray(e.suggestions) || Date.now() - (e.ts || 0) >= 12 * 60 * 60 * 1000) return [];
          return e.suggestions.map(x => x && x.title ? String(x.title).toLowerCase().trim() : '').filter(Boolean);
        }).catch(() => [])
      ));
      const seen = new Set(alreadyShown);
      others.flat().forEach(t => { if (!seen.has(t)) { seen.add(t); alreadyShown.push(t); } });
      if (alreadyShown.length > 200) alreadyShown.splice(0, alreadyShown.length - 200);
    } catch { /* ignore */ }
  }

  // 9-idea suggestion pools are cached in KV for 12h. Quick picks/category topics get the whole pool;
  // normal searches get 3 varied picks instantly and the client refreshes the pool in the background.
  const QPOOL_TTL_MS = 12 * 60 * 60 * 1000;
  const REFRESH_COOLDOWN_MS = 2 * 60 * 1000; // background refreshes are shared: at most one AI call per pool per 2 min
  const poolCacheKey = poolKeyFor(time);
  let skipCache = body.refresh === true;
  if (skipCache) {
    if (KV_ENABLED) {
      try {
        const raw = await kvGet('discovia:' + poolCacheKey);
        const e = raw ? JSON.parse(raw) : null;
        const age = e && e.ts ? Date.now() - e.ts : Infinity;
        if (e && Array.isArray(e.suggestions) && e.suggestions.length && age < REFRESH_COOLDOWN_MS) skipCache = false;
        else if (!(await kvSetNX('discovia:qpool-lock:' + poolCacheKey, '1', 30))) skipCache = false; // someone else is refreshing right now
      } catch { /* proceed with refresh */ }
    } else {
      const last = memLocks.get(poolCacheKey) || 0;
      if (Date.now() - last < REFRESH_COOLDOWN_MS) skipCache = false;
      else memLocks.set(poolCacheKey, Date.now());
    }
  }
  // shared helper: turn a cached pool entry into a response payload (or null when unusable)
  const pickFromPoolEntry = (entry) => {
    if (!entry || !Array.isArray(entry.suggestions) || !entry.suggestions.length) return null;
    if (poolMode) return { suggestions: entry.suggestions, meta: { model: 'cache', ms: 0, fallback: false, errorType: null, notice: '', cached: true } };
    const fresh = entry.suggestions.filter(x => x && x.title && !isExcluded(x.title));
    const usable = fresh.length >= 3 ? fresh : entry.suggestions.filter(x => x && x.title);
    if (usable.length < 3) return null;
    const shuffled = shuffle(usable);
    const picks = selectVaried(shuffled.slice(1), [shuffled[0]], count);
    if (!picks.length) return null;
    return { suggestions: picks, meta: { model: 'cache', ms: 0, fallback: false, errorType: null, notice: '', cached: true, refresh: true } };
  };
  if (poolCacheKey && KV_ENABLED && !skipCache) {
    try {
      const raw = await kvGet('discovia:' + poolCacheKey);
      if (raw) {
        const entry = JSON.parse(raw);
        if (entry && Date.now() - (entry.ts || 0) < QPOOL_TTL_MS) {
          const payload = pickFromPoolEntry(entry);
          if (payload) return res.json(payload);
        }
      }
    } catch { /* ignore cache errors */ }
  }

  // quick local screen: only ask the AI judge when the text actually looks like keyboard mashing
  function looksLikeGibberish(t) {
    const raw = String(t || '').trim();
    if (!raw) return false;
    if (raw.length < 3) return true;
    if (/\d/.test(raw)) return true;
    if (/[{}[\]<>`\\|]/.test(raw)) return true; // code / template injection style
    const letters = raw.replace(/[^A-Za-z]/g, '');
    if (letters.length < 3) return false; // non-latin script: assume real
    if (/[bcdfghjklmnpqrstvwxz]{4,}/i.test(letters)) return true; // "NLKS"
    const vowels = (letters.match(/[aeiouy]/gi) || []).length;
    if (vowels === 0) return true;
    if (letters.length > 4 && vowels / letters.length < 0.22) return true;
    return false;
  }
  let topicInvalid = false;
  let topicGuess = '';
  let topicUnsafe = false;
  if (interests && !poolMode) {
    if (interests.trim().length < 3) {
      topicInvalid = true;
    } else if (looksLikeGibberish(interests) || looksRiskyTopic(interests)) {
      const check = await checkTopicMeaningful(interests);
      if (check.unsafe) topicUnsafe = true;
      else if (!check.valid) { topicInvalid = true; topicGuess = check.guess; }
    }
  }
  if (topicUnsafe) {
    return res.status(400).json({ error: "Pip doesn't help with that one. Try something safer to learn — like card tricks or why the sky is blue." });
  }
  const topicMode = Boolean(interests) && !topicInvalid;
  const blankLine = 'The user\'s topic: (blank — no topic given).\n' + (mode === 'surprise'
    ? 'The user chose Surprise Me. Pick genuinely surprising hidden-gem things to learn — impressive, useful or genuinely fascinating, the kind of thing you would tell a friend about because it is surprising they can learn it. Not cheap bar-bet clichés, not classroom demos, not basic crafts or cooking.'
    : randomSeedCategory() + ' IF the interest field is blank: each suggestion has a different vibe. Mix fun, practical and interesting; avoid obscure/niche activities; the user should want to try at least one. Never repeat the same examples twice in a row.');
  const interestLine = topicMode
    ? `The user's topic: "${interests}".\nIF a topic is given: ALL 3 suggestions MUST be about this exact topic. Variety comes from different angles WITHIN that topic (e.g. topic "Astronomy" → stars, black holes, moon phases; NOT curveballs or music theory). Do not suggest anything off-topic.`
    : (topicInvalid
      ? `The user typed "${interests}", which is not a real learnable topic (gibberish or typo). Treat the interest field as BLANK and follow the blank-topic rules.\n` + blankLine
      : blankLine);

  const skillQualityLine = mode === 'skill'
    ? `SKILL SUGGESTION QUALITY RULES:
Every skill suggestion must pass the "would I text this to a friend?" test. If it sounds like homework, a PE warmup or a self-help tip, reject it and pick something that makes someone say "wait, I can learn THAT?"
BANNED vibes (never suggest these): fall safely / roll on a mat; draw your hand without looking; practice breathing; improve your posture; fold a napkin; do a back stretch; write in a gratitude journal; any basic warm-up or cooldown exercise.
BORING IS BANNED: ordinary chores, generic camp-craft (debris shelter, basic knots as a whole pick), school projects (trebuchet, volcano, bottle rocket), plain recipes (unless it looks restaurant-level) and "useful but dull" survival basics are all REJECTED. Every pick must make someone go "oh, that's actually cool" — the kind of thing they would show off to a friend.
FUN RULE: at least ONE of the 3 shown must be a real show-off/flex (a trick, an impressive skill, something surprising). NEVER all 3 practical/educational projects. A weekend pick should be a project you'd be excited to show off Sunday night — a working gadget, a trick routine, a dish that looks restaurant-grade, or a skill that gets a "whoa".
INTERESTINGNESS TEST: pick the most intriguing, specific, slightly unexpected thing in a field — not the first beginner cliché that comes to mind. "Card tricks" → "Shuffle cards one-handed and spring the deck" or "Force a card with a double lift". "Cooking" → "Temper chocolate to a glossy snap" or "Flip an omelette without a spatula". "Music" → "Play a song by ear on any piano" or "Beatbox a drum fill". The world has thousands of topics — choose the ones that spark curiosity.
SAFETY RULE (non-negotiable): nothing that could hurt the learner or anyone else. NO sharp knives or butchery (no deboning, filleting, carving, knife throwing), NO fire or flames, NO mains electricity or soldering irons, NO chemicals or fumes, NO weapons or archery, NO breath-holds or diving, NO heights/parkour falls, NO foraging wild plants or mushrooms, NO power tools or welding, NO driving, NO picking locks that are not the learner's own. If a field usually uses dangerous tools, pick the safe household version instead.
ACCESSIBILITY RULE: most ideas MUST be doable right now at home with common household items (paper, scissors, tape, string, coins, cups, kitchen basics, a phone) or nothing at all. No special equipment, gyms, ranges, studios, workshops or purchases over a few dollars. No travel required. If an idea needs gear most people do not have, choose a different idea.
WORLD SPARKS: draw from many different corners of the world, not just the usual hobbies (crafts, cardistry, knots, whittling, bookbinding, calligraphy, leatherwork, pottery, fermentation, knife skills, bread, coffee, foraging, tracking, bird calls, climbing, archery, billiards, juggling, yo-yo, pen spinning, beatboxing, accents, ear training, memory palaces, chess, poker odds, first aid, soldering, manual photography, joinery, sewing, kite building, sign language, shorthand, negotiation, dog training, plant propagation, sailing knots, breath holds, running form, mentalism, typing speed...).
GOOD vibes — pull from ALL of these fields, mixed:
- Party tricks / flex: shuffle a deck one-handed; spin a pen around your thumb; skip a stone 5+ times; throw a card into a hat from across the room; tie a knot that unties with one pull
- Science at home (safe): build a tiny motor from a battery and a magnet; bend water with a charged balloon; make a compass from a needle and a cup of water; test which paper plane design flies farthest
- Math that feels like magic: multiply any two 2-digit numbers in your head; calculate the day of the week for any date; prove Pythagoras with scissors and paper; estimate a building's height using its shadow
- Cooking/Food (no sharp knives): flip an egg in the pan without a spatula; temper chocolate with just a bowl and ice; whip egg whites to stiff peaks by hand
- Music/Sound: beatbox a basic drum loop; tune a guitar string by ear alone; play a melody with water glasses
- Art/Visual: draw a perfect circle freehand; do 3D block lettering that pops off the page; sketch a face from memory using proportions; fold a pop-up card
- Outdoors (safe): navigate by the stars without a phone; read a topographic map; predict rain from cloud shapes
- Tech/Digital: build a webpage in 10 minutes with just Notepad; automate a boring task with 5 lines of Python; make a QR code that links to a secret message
- Money/Life: negotiate a price down in 3 sentences; spot a counterfeit bill in 2 seconds; read a contract and find the hidden clause
- Body/Physical (safe): balance on one foot with eyes shut; juggle 3 soft objects without dropping; do a wall handstand with a spotter
- Building/Making: make a working periscope from two mirrors and card; build a paper bridge that holds a book; make a kite that flies
DO NOT use these exact examples — they are the VIBE to aim for. Generate fresh ideas in the same spirit.
VARIETY RULE: when no topic is typed, the 3 suggestions must come from 3 COMPLETELY DIFFERENT fields from the list above. Never 3 party tricks. Never 3 science experiments. Never 3 cooking skills. Mix it up.
TITLE VERBS: never let every title start with "Build" or "Make" (or Create/Construct/Assemble/Craft). At most ONE of the 3 shown may be a build/make activity — the others must be a body/physical skill, a performance trick, a music/voice skill, a mental/practical skill or a food/drink skill. Titles should start with varied verbs (Whistle, Shuffle, Read, Flip, Balance, Tune, Spot, Tie, etc.).
TOPIC LOCK: when a topic IS typed, all 3 must be about that topic. Variety comes from different angles within that topic.\n`
    : '';
  const surpriseQualityLine = mode === 'surprise'
    ? `SURPRISE ME QUALITY RULES — the learner pressed Surprise Me, so every idea must be a genuine "wait, I can learn THAT?" moment. High bar: would a curious adult screenshot this and send it to a friend?
BANNED clichés (never suggest anything like these): balance a fork on a toothpick or glass rim; roll a coin across your knuckles; spin an egg or coin; rubber pencil illusion; paper airplane or paper crane; egg in a bottle; baking soda volcano; Mentos and cola; lemon-juice invisible ink; homemade slime or playdough; any generic card trick; any "cool science trick" from a school fair.
GOOD vibes — mix these fields across the 9 ideas:
- Real-world skills (safe, household): pick your own padlock with paperclips; find north without a compass; predict weather by reading clouds; spot a counterfeit bill by touch; read Morse code by ear; navigate home by the stars; read a topographic map; fold a paper bridge that holds a book
- Hidden knowledge: why time slows near black holes; how GPS actually finds you; why your voice sounds wrong on recordings; how octopuses taste with their arms; why honey never spoils; how lie detectors get fooled
- Mind & body: build a memory palace that holds 50 things; do mental math in seconds; read body language clusters; hold a freestanding handstand; name any musical interval by ear
- Wow skills: solve a Rubik's cube in under a minute; shuffle cards one-handed; throw a card into a hat from across the room; whistle loud with two fingers; moonwalk across the floor
SAFETY & ACCESS: nothing that could hurt the learner (no sharp knives or butchery, fire, mains electricity, chemicals, weapons, breath-holds, heights, wild foraging, power tools, driving) and most ideas must be doable at home with common household items or nothing — no special equipment, studios, gyms or purchases.
VARIETY: the 9 ideas must span at least 4 different fields — never 9 tricks, never 9 science facts, never 9 survival skills. Aim for something impressive, something useful, something fascinating, something fun.
DO NOT use the exact GOOD examples — generate fresh ideas in the same spirit.\n`
    : '';
  const lockLine = /\block\b|lockpick|padlock|padlock/i.test(interests || '')
    ? 'PHRASING: say "Pick your own padlock with paperclips." (the word "own" matters) and only suggest locks the learner owns.\n'
    : '';
  const difficultyLine = difficultyPref === 'easy'
    ? 'Difficulty filter: KEEP IT EASY. Prefer beginner-friendly ideas with a low barrier and a quick first win. Set difficulty to "Beginner" for most picks.\n'
    : difficultyPref === 'challenge'
      ? 'Difficulty filter: CHALLENGE ME. Prefer ambitious, harder ideas that stretch the learner. Set difficulty to "Intermediate" or "Advanced" for most picks.\n'
      : '';
  const handsFreeLine = handsFree ? 'HANDS-FREE means the learner will NOT use their hands. It does NOT just mean mouth/voice skills. It includes a WIDE range of activities. Think broader:\n- Voice/mouth: accents, tongue twisters, vocal fry\n- Body: balance on one foot, squat form, toe yoga, calf raises, posture correction\n- Mental: memory palace technique, mental math tricks, speed reading eye patterns, meditation breathing\n- Knowledge: identify bird calls by ear, read body language, understand cloud types by looking up\n- Listening: recognize musical intervals, identify instruments in a song, ear training\n- Eyes: speed reading, optical illusions explained, peripheral vision training\n- Breathing: box breathing, Wim Hof technique, diaphragm control\nZERO OBJECTS — STRICT, OVERRIDES EVERY OTHER RULE, HARD RULE AND EXAMPLE (ignore any line mentioning household items, science-at-home, party tricks with props, or equipment): the learner has NOTHING with them — no tools, no household items, no jar, no dry ice, no balloon, no coin, no paper, no pen, no cards, no kitchen, no equipment, no screens, no internet. Just their own body, voice, memory, eyes or mind, wherever they are. If an idea needs ANY object or material to do it, it is INVALID — rewrite it around body/voice/mind or drop it. BAD: origami, card tricks, cooking, knot tying, sketching, particle tracks in a jar, lemon battery, balloon static, water glass music, anything from a science-at-home list. GOOD: tongue twisters, accents, balance drills, memory palace, mental math, ear training for bird calls or intervals, cloud spotting by looking up, box breathing, body-language reading. Each of the 3 suggestions shown MUST come from COMPLETELY DIFFERENT categories above. Never 3 mouth skills. Every one of the 9 suggestions must need zero objects and feel real and fun.\n' : '';
  const avoidLine = alreadyShown.length
    ? `Do NOT suggest anything similar to these already-shown ideas (including ideas already offered for other time budgets): ${alreadyShown.slice(-80).join('; ')}. A topic already suggested for another time budget must NOT be suggested again — pick a genuinely different topic.`
    : '';
  const nudge = NUDGE_WORDS[Math.floor(Math.random() * NUDGE_WORDS.length)];
  const seed = Math.floor(Math.random() * 100000);
  const expectedKind = mode === 'theory' ? 'theory' : mode === 'skill' ? 'skill' : 'any';
  let rejectedTitles = [];
  const wantCount = 9; // always ask for 9: only 3 are shown, the rest are spares for variety/topic filters

  function buildMessages(corrective) {
    return [
      { role: 'system', content: promptFor(mode) },
      { role: 'user', content:
        `Suggest ${wantCount} varied ideas for a learner with ${TIME_LABEL[time]} available. ` +
        `Time budget shape: ${TIME_BUDGET_GUIDE[time]}. Make the ideas genuinely fit this budget — a weekend idea should not look like a 15-minute one.\n` +
        `Mode: ${mode} (${mode === 'skill' ? 'hands-on, physical skill' : mode === 'theory' ? 'understanding how something works' : 'anything surprising and fun'}).\n` +
        `${interestLine}\n` +
        `${skillQualityLine}` +
        `${surpriseQualityLine}` +
        `${lockLine}` +
        `${difficultyLine}` +
        `${handsFreeLine}` +
        (time === 'ongoing' ? 'ONGOING HARD RULE: every one of the 9 ideas must be a skill with real depth that takes weeks of regular practice to master (e.g. a handstand, an accent, card counting, a 5K, beatboxing). Reject anything learnable in one sitting (a single knot, one trick, one recipe) — those belong in 15m/30m/1h. Descriptions must mention ongoing practice, not a single session.\n' : '') +
        `${avoidLine}\n` +
        (topicMode
          ? `HARD RULE — TOPIC: all 3 suggestions shown MUST be about "${interests}", from different angles or sub-areas within that topic. Never off-topic. Each from a different sub-area; ${handsFree ? 'doable with NO objects at all — body, voice, eyes or mind only, no household items' : 'doable with common household items or nothing'}; match the ${TIME_LABEL[time]} time limit. AT LEAST ONE FUN ONE: at least one of the 3 should feel genuinely fun — tricks, surprises, things you would show a friend; never all 3 the same serious vibe.\n`
          : `HARD RULE — VARIETY: each of the 3 suggestions shown must be from a DIFFERENT category or field.\n` +
            `HARD RULE — UNRELATED WORLDS: the 3 shown must come from completely unrelated fields, not just different skills. TEST: could these 3 appear on the same YouTube channel? If yes, replace one. Never 3 mouth/voice skills, never 3 card or game tricks, never 3 crafts, never 3 gardening or food ideas. The 3 category words must not be synonyms.\n` +
            `HARD RULE — ACTIVITY TYPE: the 3 suggestions shown must also be DIFFERENT TYPES of activity: build/make something, body/physical skill, food/drink, performance, practical, creative, music. Never 3 builds or 3 of the same type.\n` +
            `Before returning, verify: are any two from the same category or field, or 2+ the same activity type? If yes, replace one. ${handsFree ? 'Doable with NO objects at all — body, voice, eyes or mind only, no household items' : 'Doable with common household items or nothing'}; match the ${TIME_LABEL[time]} time limit. AT LEAST ONE FUN ONE: one of the 3 should feel genuinely fun (tricks, surprises, things you would show a friend); never all 3 the same serious vibe.\n`) +
        (!topicMode && !handsFree && mode === 'skill' ? `WORLD SPARKS for this round (take inspiration from at least two of these, but generate fresh specific ideas): ${randomSparks(4).join('; ')}.\n` : '') +
        (!topicMode && mode === 'theory' ? `THEORY SPARKS for this round (pick phenomena from at least two of these areas, but generate fresh specific questions): ${randomTheorySparks(4).join('; ')}.\n` : '') +
        `Avoid cliché or generic picks. Nudge word for flavour: "${nudge}". Random seed: ${seed}.\n` +
        (corrective === 'kind' ? `IMPORTANT: every suggestion's "kind" MUST be "${expectedKind}" — the previous attempt included the wrong kind.\n` : '') +
        (corrective === 'surprise' ? `IMPORTANT: the previous attempt was REJECTED for using banned clichés or low-quality bar-bet ideas. Pick genuinely impressive, useful or fascinating hidden-gem topics — no fork/coin/paper/kitchen-science tricks.\n` : '') +
        (corrective === 'category' ? `IMPORTANT: the previous attempt had two or more suggestions from the SAME category. Every suggestion's "category" MUST be a different field.\n` : '') +
        (corrective === 'type' ? `IMPORTANT: the previous attempt had two or more suggestions of the SAME activity type (for example all builds or every title starting with Build/Make). Every suggestion's "type" MUST be a different one of: build/make, body/physical, food/drink, performance, practical, creative, music — and at most ONE title may start with Build or Make. Start the others with varied verbs (Whistle, Shuffle, Read, Flip, Balance, Tune, Spot, Tie...).\n` : '') +
        (corrective === 'theme' ? `IMPORTANT: the previous attempt was REJECTED as too similar: ${rejectedTitles.join('; ')}. Those were all one theme. Pick 3 from completely different worlds that could never share a YouTube channel.\n` : '') +
        `\nReturn JSON exactly like: {"suggestions":[{"id":"s1","title":"Short title","description":"One or two sentences, friendly and concrete.","difficulty":"Beginner|Intermediate|Advanced","timeToFirstResult":"10 min","kind":"${expectedKind === 'any' ? 'surprise' : expectedKind}","category":"Photography","type":"creative"}]}\n` +
        `Rules: exactly ${wantCount} suggestions; id like "s1".."s${wantCount}"; title max 6 words; description 15-30 words; timeToFirstResult like "10 min" or "15 min" and should be plausible within the ${TIME_LABEL[time]} budget; kind is ${expectedKind === 'any' ? '"surprise" or anything' : '"' + expectedKind + '"'}; category is a short field name like Photography, Cooking, Science, Music, Body, Outdoors, Tech, Games; type is exactly one of: build/make, body/physical, food/drink, performance, practical, creative, music.` },
    ];
  }

  function parseList(data) {
    const list = Array.isArray(data?.suggestions) ? data.suggestions : [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const title = cleanText(s?.title, '');
      const description = cleanText(s?.description, '');
      if (!title || !description) continue;
      if (mode === 'surprise' && SURPRISE_CLICHE_RE.test(title + ' ' + description)) continue;
      const key = title.toLowerCase().trim();
      if (seen.has(key)) continue; // dedupe by title
      const rawKind = typeof s?.kind === 'string' ? s.kind.toLowerCase().trim() : '';
      if (expectedKind !== 'any' && rawKind && rawKind !== expectedKind && rawKind !== 'both' && rawKind !== 'any') {
        continue; // wrong mode for this request
      }
      seen.add(key);
      out.push({
        id: cleanText(s?.id, `s${i + 1}`),
        title,
        description,
        difficulty: normalizeDifficulty(s?.difficulty),
        timeToFirstResult: normalizeTime(s?.timeToFirstResult),
        category: cleanText(s?.category, '').toLowerCase().trim(),
        type: normalizeActivityType(s?.type),
      });
    }
    return out;
  }

  // keep at most one suggestion per category, in order (missing categories are kept)
  function distinctCategories(list) {
    const seenCats = new Set();
    const out = [];
    for (const item of list) {
      const cat = item.category || '';
      if (cat) {
        if (seenCats.has(cat)) continue;
        seenCats.add(cat);
      }
      out.push(item);
    }
    return out;
  }

  // keep at most one suggestion per activity type, in order (missing types are kept)
  function distinctTypes(list) {
    const seenTypes = new Set();
    const out = [];
    for (const item of list) {
      const type = item.type || '';
      if (type) {
        if (seenTypes.has(type)) continue;
        seenTypes.add(type);
      }
      out.push(item);
    }
    return out;
  }

  // cheap local check: do any two picks share a meaningful word? only then pay for the AI judge
  function picksShareTheme(picks) {
    const stop = new Set(['with', 'your', 'that', 'this', 'from', 'into', 'using', 'make', 'makes', 'learn', 'quick', 'easy', 'simple', 'trick', 'tricks', 'beginner', 'skill', 'skills', 'guide', 'hand', 'hands', 'paper', 'first', 'three', 'just', 'like', 'more', 'most', 'what', 'when', 'they', 'them', 'then', 'than', 'over', 'under', 'very', 'only', 'also', 'does', 'dont', 'want', 'without', 'every', 'around', 'about', 'their', 'there', 'where', 'which', 'while', 'after', 'before', 'should', 'could', 'would', 'really', 'actually', 'happens', 'works', 'work', 'things', 'thing', 'little', 'small', 'minutes', 'minute', 'level', 'start', 'starting']);
    const seen = new Map();
    for (const p of picks) {
      const text = ((p.title || '') + ' ' + (p.category || '') + ' ' + (p.description || '')).toLowerCase();
      const words = new Set(text.match(/[a-z]{4,}/g) || []);
      for (const w of words) {
        if (stop.has(w)) continue;
        if (seen.has(w) && seen.get(w) !== p) return true;
        if (!seen.has(w)) seen.set(w, p);
      }
    }
    return false;
  }

  // pick `count` ideas from the list with no shared meaningful words (local, no AI call)
  function pickDiverseFromList(list, count) {
    const stop = new Set(['with', 'your', 'that', 'this', 'from', 'into', 'using', 'make', 'makes', 'learn', 'quick', 'easy', 'simple', 'trick', 'tricks', 'beginner', 'skill', 'skills', 'guide', 'hand', 'hands', 'paper', 'first', 'three', 'just', 'like', 'more', 'most', 'what', 'when', 'they', 'them', 'then', 'than', 'over', 'under', 'very', 'only', 'also', 'does', 'dont', 'want', 'without', 'every', 'around', 'about', 'their', 'there', 'where', 'which', 'while', 'after', 'before', 'should', 'could', 'would', 'really', 'actually', 'happens', 'works', 'work', 'things', 'thing', 'little', 'small', 'minutes', 'minute', 'level', 'start', 'starting']);
    const wordsOf = (p) => new Set((((p.title || '') + ' ' + (p.category || '') + ' ' + (p.description || '')).toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !stop.has(w)));
    const used = new Set();
    const out = [];
    for (const p of list) {
      if (out.length >= count) break;
      const ws = wordsOf(p);
      let clash = false;
      for (const w of ws) if (used.has(w)) { clash = true; break; }
      if (clash) continue;
      ws.forEach(w => used.add(w));
      out.push(p);
    }
    return out.length >= count ? out : null;
  }

  // strict variety judge for blank-topic requests: are the picks from unrelated worlds?
  async function suggestionsAreDiverse(picks) {
    const sample = picks.slice(0, 3).map((s, i) => `${i + 1}. ${s.title} — ${s.description}`).join('\n');
    try {
      const r = await chatJSONWithRetry([
        { role: 'system', content: 'You are a strict variety judge. Reply with JSON only.' },
        { role: 'user', content: `Here are 3 learning suggestions:\n${sample}\n\nDo any two share the SAME SPECIFIC subject area? Mark sameTheme true only if two are clearly the same kind of thing (for example all gardening, all mouth sounds, all dog training, all card or game tricks, all cooking, all body/breathing exercises). Do NOT mark sameTheme true just because they are all broad "why" science topics, all explainers, or all hobby skills from different fields. Return exactly {"sameTheme": true|false}.` },
      ], { temperature: 0 });
      if (r.data && typeof r.data.sameTheme === 'boolean') return r.data.sameTheme === false;
    } catch { /* judge errors: keep the picks */ }
    return true;
  }

  // pick `count` items preferring ones with a new category AND a new activity type
  function selectVaried(list, first, count) {
    const out = first.slice();
    const cats = new Set(out.map(s => s.category).filter(Boolean));
    const types = new Set(out.map(s => s.type).filter(Boolean));
    const rest = list.filter(s => !out.includes(s));
    while (out.length < count && rest.length) {
      let idx = rest.findIndex(s => (!s.category || !cats.has(s.category)) && (!s.type || !types.has(s.type)));
      if (idx < 0) idx = rest.findIndex(s => !s.type || !types.has(s.type));
      if (idx < 0) idx = rest.findIndex(s => !s.category || !cats.has(s.category));
      if (idx < 0) idx = 0;
      const pick = rest.splice(idx, 1)[0];
      out.push(pick);
      if (pick.category) cats.add(pick.category);
      if (pick.type) types.add(pick.type);
    }
    return out;
  }

  function fallbackPicks() {
    let all = (handsFree && HANDSFREE_FALLBACK[mode]) || SUGGESTION_FALLBACK[mode];
    if (difficultyPref === 'easy') {
      const easy = all.filter(s => s.difficulty === 'Beginner');
      if (easy.length >= count) all = easy;
    } else if (difficultyPref === 'challenge') {
      const hard = all.filter(s => s.difficulty !== 'Beginner');
      if (hard.length >= count) all = hard;
    }
    const pool = all.filter(s => !isExcluded(s.title));
    const usable = pool.length >= count ? pool : all;
    if (mode === 'skill') return selectVaried(shuffle(usable), [], count);
    return shuffle(usable).slice(0, count);
  }

  const sugTimeout = mode === 'surprise' ? 14000 : 12000;
  // Thundering herd guard: if another request/instance is already building this pool, wait for its result
  // instead of calling the AI again. Falls through to generating if the wait times out.
  if (KV_ENABLED && poolCacheKey && !skipCache) {
    const gotLock = await kvSetNX('discovia:qpool-lock:' + poolCacheKey, '1', 30);
    if (!gotLock) {
      for (let i = 0; i < 16; i++) {
        await new Promise(r => setTimeout(r, 500));
        const raw = await kvGet('discovia:' + poolCacheKey).catch(() => null);
        if (!raw) continue;
        try {
          const entry = JSON.parse(raw);
          if (entry && Date.now() - (entry.ts || 0) < QPOOL_TTL_MS) {
            const payload = pickFromPoolEntry(entry);
            if (payload) return res.json(payload);
          }
        } catch { /* ignore */ }
      }
    }
  }
  let suggestions = null;
  let finalCleaned = [];
  let fallback = false;
  let usedModel = MODEL;
  let errorType = null;

  if (!hasFireworksKey()) {
    errorType = 'auth';
  } else {
    let r = await chatJSONWithRetry(buildMessages(false), { temperature: 0.9, timeout: sugTimeout });
    usedModel = r.model || MODEL;
    let cleaned = r.data ? parseList(r.data) : [];
    if (!r.data) errorType = classifyError(r.error);
    // if mode filtering left us short, ask once more with a corrective hint
    if (r.data && cleaned.length < count) {
      const r2 = await chatJSONWithRetry(buildMessages(mode === 'surprise' ? 'surprise' : 'kind'), { temperature: 0.9, timeout: sugTimeout });
      if (r2.model) usedModel = r2.model;
      const cleaned2 = r2.data ? parseList(r2.data) : [];
      if (cleaned2.length > cleaned.length) cleaned = cleaned2;
    }
    // variety enforcement (only when no topic was typed): look at the 3 picks we would actually show,
    // not all 9 ideas, so a good-enough list doesn't trigger an extra slow retry
    if (!topicMode && r.data && count > 1) {
      const deduped = distinctCategories(cleaned);
      const probe = selectVaried(shuffle(deduped.slice(1)), deduped.slice(0, 1), count);
      const probeCats = new Set(probe.map(s => s.category).filter(Boolean));
      const probeTypes = new Set(probe.map(s => s.type).filter(Boolean));
      const catsOk = probe.length >= count && probeCats.size >= Math.min(count, probe.filter(s => s.category).length);
      const buildStartRe = /^(build|make|create|construct|assemble|craft|diy)\b/i;
      const buildTitleCount = probe.filter(s => buildStartRe.test(String(s.title || ''))).length;
      const typesOk = (mode !== 'skill' || probeTypes.size >= Math.min(count, probe.filter(s => s.type).length)) && (mode !== 'skill' || buildTitleCount < count);
      if (!catsOk) {
        const r3 = await chatJSONWithRetry(buildMessages('category'), { temperature: 0.9, timeout: sugTimeout });
        if (r3.model) usedModel = r3.model;
        const cleaned3 = r3.data ? parseList(r3.data) : [];
        if (cleaned3.length && distinctCategories(cleaned3).length >= Math.min(count, cleaned3.length)) cleaned = cleaned3;
      }
      if (!typesOk) {
        const r4 = await chatJSONWithRetry(buildMessages('type'), { temperature: 0.9, timeout: sugTimeout });
        if (r4.model) usedModel = r4.model;
        const cleaned4 = r4.data ? parseList(r4.data) : [];
        if (cleaned4.length && distinctTypes(cleaned4).length >= Math.min(count, cleaned4.length)) cleaned = cleaned4;
      }
    }
    cleaned = topicMode ? cleaned : distinctCategories(cleaned);
    // quality gate: when a fresh no-topic pool is created, let the judge drop clichés/vague ideas
    if (!topicMode && cleaned.length >= 4) {
      try {
        const judged = await judgeSuggestions(cleaned, { time, handsFree, mode });
        if (judged.length >= Math.max(count, 3)) cleaned = judged;
      } catch { /* keep the unfiltered list */ }
    }
    finalCleaned = cleaned;
    if (cleaned.length) {
      if (topicMode) {
        // topic typed: all picks are on-topic; just vary the angles
        const fresh = cleaned.filter(s => !isExcluded(s.title));
        const pool = fresh.length >= (poolMode ? 9 : count) ? fresh : cleaned;
        suggestions = shuffle(pool).slice(0, poolMode ? 9 : count);
        const need = poolMode ? 3 : count;
        if (suggestions.length < need) {
          const pad = fallbackPicks().filter(f => !suggestions.some(s => s.title.toLowerCase() === f.title.toLowerCase()));
          suggestions = suggestions.concat(pad).slice(0, poolMode ? 9 : count);
        }
      } else {
        // no topic: suggestion 1 stays first if any; the rest are shuffled and picked for category + type variety
        const first = cleaned.length > 1 ? [cleaned[0]] : [];
        const rest = cleaned.length > 1 ? cleaned.slice(1) : cleaned;
        if (poolMode) {
          // keep the full pool (up to 9); the client picks 3 on selection
          suggestions = first.concat(shuffle(rest)).slice(0, 9);
          if (suggestions.length < 3) {
            const pad = fallbackPicks().filter(f => !suggestions.some(s => s.title.toLowerCase() === f.title.toLowerCase()));
            suggestions = suggestions.concat(pad).slice(0, 9);
          }
        } else {
          const fresh = rest.filter(s => !isExcluded(s.title));
          const pool = fresh.length >= count - first.length ? fresh : rest;
          suggestions = selectVaried(shuffle(pool), first, count);
          // pad with fallbacks if the model returned fewer than we need
          if (suggestions.length < count) {
            const pad = fallbackPicks().filter(f => !suggestions.some(s => s.title.toLowerCase() === f.title.toLowerCase()));
            suggestions = suggestions.concat(pad).slice(0, count);
          }
        }
      }
    }
  }

  // final diversity gate (blank topic only): if the picks share a meaningful word, swap in non-overlapping ones from the same list
  try {
    if (!topicMode && suggestions && suggestions.length > 1 && !fallback && picksShareTheme(suggestions)) {
      const alt = pickDiverseFromList(finalCleaned, suggestions.length);
      if (alt) suggestions = alt;
    }
  } catch (e) { console.warn('diversity gate failed:', e && e.message); }

  if ((!suggestions || !suggestions.length) && poolCacheKey && KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:' + poolCacheKey);
      if (raw) {
        const entry = JSON.parse(raw);
        const pool = entry && Array.isArray(entry.suggestions) ? entry.suggestions.filter(x => x && x.title) : [];
        if (pool.length >= 3) {
          const first = [pool[0]];
          const picks = selectVaried(shuffle(pool.slice(1)), first, count);
          if (picks.length) { suggestions = picks; fallback = true; }
        }
      }
    } catch { /* ignore cache errors */ }
  }
  if (!suggestions || !suggestions.length) {
    suggestions = fallbackPicks();
    fallback = true;
  }
  if (fallback && !errorType) errorType = 'unknown';
  const notice = (fallback || errorType) ? (ERROR_NOTICES[errorType] || ERROR_NOTICES.unknown) : '';

  if (poolCacheKey && KV_ENABLED && !fallback) {
    try {
      if (poolMode && Array.isArray(suggestions) && suggestions.length >= 3) {
        await kvSet('discovia:' + poolCacheKey, JSON.stringify({ ts: Date.now(), suggestions }));
      } else if (!poolMode && Array.isArray(finalCleaned) && finalCleaned.length >= 3) {
        await kvSet('discovia:' + poolCacheKey, JSON.stringify({ ts: Date.now(), suggestions: finalCleaned.slice(0, 9) }));
      }
    } catch { /* best-effort */ }
  }
  res.json({
    suggestions,
    topicInvalid,
    topicGuess,
    meta: { model: usedModel, ms: Date.now() - started, fallback, errorType, notice, topicInvalid, topicGuess },
  });
});

// ---------------------------------------------------------------- YouTube

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function readCache() {
  const parsed = getKvBlob('cache', {});
  return isPlainObject(parsed) ? parsed : {};
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function writeCache(cache) {
  if (KV_ENABLED) { saveKvBlob('cache', cache); return; }
  try { writeJsonAtomic(CACHE_FILE, cache); } catch { /* best-effort */ }
}
async function writeCacheFresh(cache) {
  writeCache(cache);
  if (KV_ENABLED) { try { await kvSet('discovia:cache', JSON.stringify(cache)); } catch { /* best-effort */ } }
}
// KV mode: read the shared cache blob straight from the store so another instance's video cache is visible
async function readCacheLatest() {
  if (KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:cache');
      if (raw) { const parsed = JSON.parse(raw); if (isPlainObject(parsed)) { kvMemory['cache'] = parsed; return parsed; } }
    } catch { /* fall back to memory */ }
  }
  return readCache();
}
// YouTube daily quota resets at midnight Pacific = 08:00 UTC. Once we hit the limit, remember it
// so we stop burning calls (and don't re-call the API on every request) until the reset.
function ytQuotaResetAt() {
  const now = new Date();
  const r = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 0, 0, 0));
  if (r.getTime() <= now.getTime()) r.setUTCDate(r.getUTCDate() + 1);
  return r.getTime();
}
function ytQuotaBlocked(cache) {
  const q = cache && cache['__quota__'];
  return Boolean(q && q.until && q.until > Date.now());
}

async function searchVideos(topic) {
  const key = topic.toLowerCase().trim();
  const cache = await readCacheLatest();
  const hit = cache[key];
  const hasFresh = hit && hit.videos && Date.now() - hit.ts < CACHE_TTL_MS;
  if (hasFresh) return { videos: hit.videos, cached: true, notice: '' };
  if (ytQuotaBlocked(cache)) {
    if (hit && hit.videos) return { videos: hit.videos, cached: true, notice: 'quota' };
    return { videos: [], cached: false, notice: 'quota' };
  }

  const apiKey = process.env.YOUTUBE_API_KEY || process.env.YOUTUBE_APIKEY;
  if (!apiKey) {
    if (hit && hit.videos) return { videos: hit.videos, cached: true, notice: 'no_key' };
    return { videos: [], cached: false, notice: 'no_key' };
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', '6');
  const safeQuery = stripInjection(topic).replace(/[^\p{L}\p{N}\s'.,?!&+()\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  url.searchParams.set('q', safeQuery || 'beginner tutorial');
  url.searchParams.set('key', apiKey);

  try {
    const r = await fetch(url);
    if (!r.ok) {
      let reason = '';
      try { const err = await r.json(); reason = JSON.stringify(err.error || err).toLowerCase(); } catch { /* ignore */ }
      const quota = (r.status === 403 || r.status === 429) && (reason.includes('quota') || reason.includes('daily limit'));
      console.warn(`YouTube search failed: HTTP ${r.status}${reason ? ' — ' + reason.slice(0, 240) : ''}`);
      if (quota) { cache['__quota__'] = { ts: Date.now(), until: ytQuotaResetAt() }; await writeCacheFresh(cache); }
      if (hit && hit.videos) return { videos: hit.videos, cached: true, notice: quota ? 'quota' : 'error' };
      return { videos: [], cached: false, notice: quota ? 'quota' : 'error' };
    }
    const data = await r.json();
    const videos = (data.items || []).map(item => ({
      videoId: item.id?.videoId,
      title: decodeHtmlEntities(item.snippet?.title || ''),
      channel: decodeHtmlEntities(item.snippet?.channelTitle || ''),
      description: decodeHtmlEntities(item.snippet?.description || ''),
      url: `https://www.youtube.com/watch?v=${item.id?.videoId}`,
    })).filter(v => v.videoId);

    if (videos.length) {
      cache[key] = { ts: Date.now(), videos };
      try { await writeCacheFresh(cache); } catch { /* cache write is best-effort */ }
    }
    return { videos, cached: false, notice: videos.length ? '' : 'none' };
  } catch {
    if (hit && hit.videos) return { videos: hit.videos, cached: true, notice: 'error' };
    return { videos: [], cached: false, notice: 'error' };
  }
}

async function getTranscriptText(videoId) {
  const { YoutubeTranscript } = require('youtube-transcript');
  // prefer English; if the video only has another language, take that and summarize anyway
  for (const opts of [{ lang: 'en' }, undefined]) {
    try {
      const items = opts ? await YoutubeTranscript.fetchTranscript(videoId, opts) : await YoutubeTranscript.fetchTranscript(videoId);
      const text = (items || []).map(i => i.text).join(' ').trim();
      if (text) return text.slice(0, 2500);
    } catch { /* try next */ }
  }
  return null;
}

async function summarizeVideo(video, transcript) {
  const source = transcript ? `Transcript:\n${transcript}` : `Title: ${video.title}\nDescription: ${video.description}`;
  const messages = [
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content: `TASK: Summarize this YouTube video for a learner.\n${source}\n\nReturn JSON: {"summary":"..."} — max 2 sentences, max 35 words, plain text. Be blunt about what is in the video; say what you actually do or see.` },
  ];
  const r = await chatJSON(messages).catch(() => null);
  const summary = cleanText(r?.data?.summary, '');
  if (summary) return { summary, summarySource: transcript ? 'transcript' : 'description' };
  throw new Error('summary failed');
}

// ---------------------------------------------------------------- /api/package

async function buildPackage({ topicText, mode, time, interests }) {
  const timeLabel = timeLabelOf(time);
  const guide = timeGuideOf(time);
  const meta = [];

  async function aiStep(step, messages, validate, fallbackFn, opts) {
    const t0 = Date.now();
    let usedModel = MODEL;
    try {
      const { data, model } = await chatJSONWithRetry(messages, opts);
      usedModel = model || MODEL;
      const valid = data ? validate(data) : null;
      if (valid) {
        meta.push({ step, model: usedModel, ms: Date.now() - t0, fallback: false });
        return valid;
      }
    } catch (e) {
      console.warn('aiStep fallback:', step, Date.now() - t0 + 'ms', (e && e.name) || '', String((e && e.message) || '').slice(0, 140));
    }
    meta.push({ step, model: usedModel, ms: Date.now() - t0, fallback: true });
    return fallbackFn();
  }

  const isTheory = mode === 'theory';
  const longTime = time === '1h' || time === 'weekend' || time === 'ongoing';
  const contentOpts = { timeout: longTime ? 40000 : 22000 };
  const isLockTopic = /\block\b|lockpick|padlock/i.test(topicText);
  const isMagicTopic = /magic|misdirect|illusion|vanish|attention|sleight/i.test(topicText);
  const lockEtiquette = isLockTopic ? ' LOCK SAFETY: the learner must ONLY ever practice on a lock they own. The start-here prompt and its first step MUST open with "Grab your own padlock" (the word "own" is required) — never tell them to pick any lock that is not theirs. Also include this exact sentence in the plan and roadmap: "Only practice on locks you own."' : '';
  const citationRule = isTheory
    ? ' CITATIONS: describe cited studies accurately; never change the object or setup a study used. If unsure of the exact object, say "an object vanish".' + (isMagicTopic ? ' Kuhn & Tatler (2005) used a cigarette and lighter, not a coin; Kuhn & Land (2006) used a vanishing ball.' : '')
    : '';

  // 1. roadmap — skill: numbered phases; theory: article intro hook + insight-titled sections
  const roadmapPromise = aiStep('roadmap', [
    { role: 'system', content: promptFor(mode) },
    { role: 'user', content:
      `Create a learning roadmap for "${topicText}". Mode: ${mode || 'skill'}. Time available: ${timeLabel}.\n` +
      (lockEtiquette ? lockEtiquette + '\n' : '') + (citationRule ? citationRule + '\n' : '') +
      (isTheory
        ? `Section count: ${theorySectionRule(time)}. Count them before returning.\n` +
          `THEORY roadmap is a MINI-DOCUMENTARY ARTICLE, not phases: return an "intro" (2-3 sentence hook: a surprising fact, a question they never thought about, or a common misconception; no materials, no "do this first") plus ${theorySectionRule(time)} insight-titled sections, NOT numbered, NOT called phases, titles 4-6 words (insight, not task). Section 1 is the simple version anyone gets; middle sections explain how it actually works; the last section is the surprising payoff. CALLBACK RULE: the intro of every section after the first MUST open with an explicit callback to the previous section using one of these starters: "Remember ...", "That same ...", "Building on that ...", "You saw ...", "As we saw ...", "Earlier ...", "This is why ...", "So why ...". The last section must reference the section before it. 70% explanation, 30% practical: NOT every section gets a demo. Add ONE optional "tryThis" box to ONE section only (never the last): a quick under-2-minute hands-on moment that relates directly to the text above it. Tell the real history — who figured it out, when, what they got wrong, how it was proven (never invent dates or names). Cite real sources inline ("According to a 1996 study...", "As physicist ... put it...") and end some sections with a breadcrumb to a book or video. Never invent studies, quotes, books or chapters. No time estimates anywhere. Each section's "intro" is 1-2 sentences flowing from the previous section. Where a section explains a method, formula or tricky case, give 2-3 plain sentences of explanation THEN one worked example with real inputs using → arrows; put examples on the confusing parts, not the obvious ones. MILESTONES ARE STATEMENTS, NOT COMMANDS: never start a milestone with an action verb (grab, hold, try, test, press, put, cut, mix, fill, draw, measure, build, make, place, pour, heat, freeze, open, turn, pick, drop, fold, run, watch). No rulers, no diagrams on paper, no multi-step experiments.\n` +
          (time === '15m' ? `15-MIN LENGTH: SHORT AND EASY TO READ. Simple words, sentences max 15 words. intro max 30 words; each section intro max 15 words; each milestone max 18 words; tryThis max 22 words. Whole roadmap under 165 words.\n` : '') +
          `Return JSON: {"intro":"2-3 sentence hook","roadmap":[{"title":"...","intro":"1-2 sentences flowing from the previous section","milestones":["...","...","..."],"tryThis":"short try-this demo (only on ONE section, not the last; omit on others)"}]}\n` +
          `Rules: ${time === '15m' ? '1-2' : time === '30m' ? '2-3' : '2-4'} short milestones per section; do not include timeEstimate; tryThis on at most one section, never the last.`
        : `Time format rules: ${guide.roadmap}.\n` +
          `Each phase must have a clear outcome, build on the previous phase, and include specific rep counts, measurements or time targets. Phase titles describe the RESULT ("Get the vanish to happen once", not "Learn the basics"), are 4-6 words max, and have no "Phase 1:" label. Milestones are direct commands, not explanations.\n` +
          `Return JSON: {"roadmap":[{"phase":1,"title":"...","intro":"1-2 sentences setting up this phase (optional)","milestones":["...","...","..."],"timeEstimate":"5 min"}]}\n` +
          `Rules: 2-4 short milestones per phase; timeEstimate like "5 min" or "1-2 hours" and must fit the time format rules.`) },
  ], (d) => {
    const list = Array.isArray(d.roadmap) ? d.roadmap : (Array.isArray(d.sections) ? d.sections : []);
    const clean = list.map((p, i) => ({
      phase: i + 1, // always sequential — never trust the model's numbering
      title: cleanPhaseTitle(cleanText(p.title, '')),
      intro: cleanText(p.intro, '').slice(0, 300),
      milestones: Array.isArray(p.milestones) ? p.milestones.map(m => cleanText(m, '')).filter(Boolean).slice(0, isTheory ? (THEORY_MILESTONES[time] || 4) : 99) : [],
      tryThis: isTheory ? cleanTryThis(p.tryThis) : '',
      timeEstimate: isTheory ? '' : cleanText(p.timeEstimate, '30 min'),
    })).filter(p => p.title && p.milestones.length);
    if (isTheory) {
      if (clean.length < 2 || clean.length > 12) return null;
      // only ONE try-this box per package, and never on the last section
      const firstTry = clean.findIndex(p => p.tryThis);
      if (firstTry >= 0) {
        const box = clean[firstTry].tryThis;
        clean.forEach(p => { p.tryThis = ''; });
        const target = (firstTry === clean.length - 1 && clean.length > 1) ? clean.length - 2 : firstTry;
        clean[target].tryThis = box;
      }
    } else if (clean.length < 2 || clean.length > 5) return null;
    return { intro: isTheory ? cleanText(d.intro, '').slice(0, 400) : '', phases: clean };
  }, () => PACKAGE_FALLBACK.roadmap(topicText, mode), contentOpts);

  // 2. try-first — the actual skill, max 3 steps, under 5 minutes (Skill mode only)
  const tryFirstPromise = isTheory ? Promise.resolve(null) : aiStep('tryFirst', [
    { role: 'system', content: promptFor(mode) },
    { role: 'user', content:
      `Give the very first thing the learner does for "${topicText}" (${timeLabel}). This is the actual skill, not a warm-up game or an icebreaker.\n` +
      (lockEtiquette ? lockEtiquette + '\n' : '') +
      `Rules: physically doing the skill with real materials. Maximum 3 steps, written as direct commands ("Grab X. Do Y. Notice Z."). Under 5 minutes total. It must produce a tiny visible result — something they can see, hear, taste or hold. No app downloads, no account signups, no "watch a video first". The "What you need" list is 3 items max, all stuff most people have at home.\n` +
      `Return JSON: {"prompt":"one short sentence opener","steps":["Grab ...","Do ...","Notice ..."],"materials":"item, item, item","timeNeeded":"5 min"}` },
  ], (d) => {
    const prompt = cleanText(d.prompt, '');
    const steps = Array.isArray(d.steps) ? d.steps.map(x => cleanText(x, '')).filter(Boolean).slice(0, 3) : [];
    if (!prompt && !steps.length) return null;
    if (isLockTopic) {
      if (!/\bown\b/i.test(prompt)) prompt = 'Grab your own padlock — only practice on locks you own.';
      if (steps.length && !/\bown\b/i.test(steps[0])) steps[0] = 'Grab your own padlock and a paperclip. ' + steps[0];
    }
    return {
      prompt,
      steps,
      materials: cleanText(d.materials, 'Nothing special'),
      timeNeeded: normalizeTime(d.timeNeeded),
    };
  }, () => PACKAGE_FALLBACK.tryFirst(topicText), contentOpts);

  // 3. session plan — skill: physical actions with times; theory: cohesive narrative, no times
  const planSchema = isTheory
    ? '{"plan":[{"title":"Compelling topic-related title","steps":[{"step":1,"title":"Short natural title (optional)","action":"narrative paragraph...","duration":""}]}]}'
    : (time === 'weekend'
      ? '{"plan":[{"title":"SATURDAY","steps":[{"step":1,"title":"Short natural title","action":"...","duration":"20 min"}]},{"title":"SUNDAY","steps":[{"step":1,"title":"Short natural title","action":"...","duration":"30 min"}]}]}'
      : `{"plan":[{"title":"${guide.planTitle}","steps":[{"step":1,"title":"Short natural title","action":"...","duration":"10 min"}]}]}`);
  const planPromise = aiStep('day1Plan', [
    { role: 'system', content: promptFor(mode) },
    { role: 'user', content: isTheory
      ? `Create the Theory session plan for "${topicText}". Time available: ${timeLabel}.\n` +
        (lockEtiquette ? lockEtiquette + '\n' : '') + (citationRule ? citationRule + '\n' : '') +
        `MOSTLY TEXT EXPLANATION: this is a mini-article, not a list of experiments. It is the same story as the explanation, written as a cohesive narrative to read top to bottom: one section, ${THEORY_PLAN_LEN[time] || '4-5'} narrative paragraphs. Title is a compelling magazine-style headline for the topic ("THE FULL STORY", "FROM VIBRATION TO EMOTION", "LIGHT'S SECRET PASSAGE"), never "YOUR FIRST 15 MINUTES", "SESSION PLAN", "YOUR SESSION" or anything with "session". NO time estimates or durations anywhere.\n` +
        `MAX ${theoryDemoCap(time)} quick demo${theoryDemoCap(time) === 1 ? '' : 's'} in the ENTIRE plan (under 2 min each); every other step is pure explanation, analogy, cited facts and insight.${longTime ? ' Long plans need MORE explanation paragraphs, not more activities: count your demo steps before returning and cut any beyond the limit.' : ''} COUNT TEST: count the demo/activity steps before returning — the total must be ${theoryDemoCap(time)} or fewer. NEVER use build/project verbs: mix, pour, sand, wrap, glue, assemble, carve, bake, sew, solder, build, construct, mold, sculpt, drill, hammer, cut, stitch, knead. BAD: "Pull an ice cube from the freezer and dry it. Set it on a plate and tilt it 15 degrees. Press two cubes together for 45 seconds. Sprinkle salt on a cube." GOOD: explain why it works, cite Faraday or a study, then one quick "try this if you want proof" moment.\n` +
        `Each step teaches one idea (WHY before WHAT), flows from the previous step with a connecting sentence, weaves in the real history of the discovery (who, when, how it was proven — never invent dates or names), and cites real sources inline ("According to a 1996 study...", "As physicist ... put it..."). Never invent studies, quotes or books. No build steps, no rulers, no multi-step experiments.\n` +
        `Maybe 2 out of 5 steps get a short bold title (sentence case, not ALL CAPS). Vary paragraph lengths. Every paragraph must be complete sentences — never end mid-sentence and never promise an example you do not finish.\n` +
        (time === '15m' ? `15-MIN LENGTH: SHORT AND EASY TO READ. ${THEORY_PLAN_LEN[time]} short paragraphs, each max 42 words, simple words, sentences max 15 words; total plan under 135 words. Headline: 2-5 words, magazine style.\n` : '') +
        `Return JSON: ${planSchema}`
      : `Create the session plan for learning "${topicText}" in ${timeLabel}. ${guide.plan}\n` +
        (lockEtiquette ? lockEtiquette + '\n' : '') +
        `Every step is a PHYSICAL ACTION with real materials: a concrete verb (fold, cut, mix, press, hold, strum, draw), a specific detail (temperature, angle, count, duration, measurement) and a time estimate in minutes.\n` +
        `Not allowed: "open an app and explore settings", "watch a tutorial", "research different types of", "think about what you want", or any step about consuming content instead of doing the skill.\n` +
        `Session titles must match the time commitment: use "${guide.planTitle}"${guide.plan2Title ? ' and "' + guide.plan2Title + '"' : ''}. Never use "Day 1" as a generic label.\n` +
        `Vary step lengths. Some steps are one short sentence. Some are two or three. Don\'t make every step the same length or the same structure.\n` +
        `Not every step needs a bold title. Some steps are just a numbered action: "3. Press the wrench clockwise with light pressure and drag the pick along the pins. (8 min)". Use bold titles only on steps that introduce a new concept or a major shift. Maybe 2 out of 5 steps get titles. Titles are normal sentence case, not ALL CAPS.\n` +
        `Add one or two short warnings or asides that sound human: "This is the hard part." "You\'ll mess this up a few times. Keep going." "Don\'t rush this." Not on every step, just where it\'s natural.\n` +
        `Only add a duration (X min) to steps that take more than 3 minutes. Short steps don\'t need a time callout (leave duration empty).\n` +
        `Return JSON: ${planSchema}` },
  ], (d) => {
    const list = Array.isArray(d.plan) ? d.plan : (Array.isArray(d.day1Plan) ? [{ title: guide.planTitle, steps: d.day1Plan }] : []);
    const clean = list.map((sec) => ({
      title: isTheory ? (cleanText(sec.title, '') || `The Real Story of ${topicText}`) : cleanText(sec.title, guide.planTitle),
      steps: (Array.isArray(sec.steps) ? sec.steps : []).map((st, i) => ({
        step: Number(st.step) || i + 1,
        title: cleanStepTitle(st.title),
        action: stripTrailingDuration(cleanText(st.action, '')),
        duration: isTheory ? '' : shortDurationToEmpty(cleanText(st.duration, '')),
      })).filter(st => st.action),
    })).filter(sec => sec.steps.length);
    return clean.length ? clean : null;
  }, () => PACKAGE_FALLBACK.plan(topicText, time, mode), contentOpts);
  // theory-only wrap-up: recap + whatYouCanDo + learnMore in ONE call (saves 2 AI calls)
  const wrapUpPromise = isTheory ? aiStep('wrapUp', [
    { role: 'system', content: promptFor(mode) },
    { role: 'user', content:
      `The learner just learned about "${topicText}" (${timeLabel}). Write three wrap-up pieces for this same lesson. Every recap bullet and whatYouCanDo item must be 100% consistent with the explanation and must not add new claims, numbers or examples that are not already in the lesson.\n` +
      `1. recap: ${time === '15m' ? '2-3' : '3-4'} short, specific bullets, each a "You now know that..." style statement (e.g. "Ice has a permanent liquid layer even at -10°C"), tying the whole explanation together. No filler.\n` +
      `2. whatYouCanDo: ${time === '15m' ? '2-3' : '3-4'} real-world things they can now DO, NOTICE or SHOW OFF because of it. Real-life applications, not more exercises. No filler.\n` +
      `3. learnMore: ${THEORY_GO_DEEPER[time] || 3} GO DEEPER next steps ("Want more?")${time === 'weekend' ? ', at least 2 books' : ''}${time === 'ongoing' ? ', including 1-2 "Follow-up topic: ..." entries with no url' : ''}. NO emojis anywhere. Include at least one BOOK: a real, well-known book (e.g. "Thing Explainer" by Randall Munroe, "What If?", "Seven Brief Lessons on Physics" by Carlo Rovelli, "Stuff Matters" by Mark Miodownik, "The Disappearing Spoon") with a specific chapter or part, formatted "Book Title by Author". Never guess book titles or chapters. Books have NO url. Include one video ("Channel/Video" — a 10-minute visual version of a specific concept; plain text, no url) and one reference ("Wikipedia — Topic" or an academic source — for the actual equations or deeper detail). Only add a url when it is a real ARTICLE page on these sites: Wikipedia, Khan Academy, Brilliant, Cloudflare, NASA, BBC, Explain That Stuff. Books and videos get no link (url empty). If not 100% sure of the exact article URL, leave url empty and give the site name and what to search for instead.\n` +
      `Return JSON: {"recap":["..."],"whatYouCanDo":["..."],"learnMore":[{"title":"Book Title by Author","why":"Chapter X covers [specific thing] with diagrams","url":""},{"title":"Channel/Video","why":"10-min visual version that animates [concept]","url":""},{"title":"Wikipedia — Topic","why":"has the actual equations","url":"https://..."}]}` },
  ], (d) => {
    if (!d || typeof d !== 'object') return null;
    const listOf = (v) => (Array.isArray(v) ? v : []);
    const recapClean = listOf(d.recap).map(x => cleanText(typeof x === 'string' ? x : (x && (x.text || x.title)), '')).filter(Boolean).slice(0, time === '15m' ? 3 : 5);
    const canDoClean = listOf(d.whatYouCanDo).map(x => cleanText(typeof x === 'string' ? x : (x && (x.text || x.title)), '')).filter(Boolean).slice(0, time === '15m' ? 3 : 4);
    // links only for real articles on well-known sites (no video links, no book links)
    const allowedHosts = /^https?:\/\/([\w.-]+\.)?(wikipedia\.org|khanacademy\.org|brilliant\.org|cloudflare\.com|nasa\.gov|bbc\.co\.uk|bbc\.com|explainthatstuff\.com)(\/|$)/i;
    const learnClean = listOf(d.learnMore).map(x => {
      const rawUrl = /^https?:\/\//i.test(String(x && x.url || '')) ? String(x.url) : '';
      const url = allowedHosts.test(rawUrl) ? rawUrl : '';
      let title = cleanText(x && x.title, '');
      title = title.replace(/^(?:📖|🎥|🔬)\s*/u, '').trim();
      return { title, why: cleanText(x && x.why, ''), url };
    }).filter(x => x.title).slice(0, THEORY_GO_DEEPER[time] || 4);
    const out = {
      recap: recapClean.length >= 2 ? recapClean : [],
      whatYouCanDo: canDoClean,
      learnMore: learnClean,
    };
    return (out.recap.length || out.whatYouCanDo.length || out.learnMore.length) ? out : null;
  }, () => null, contentOpts) : Promise.resolve(null);

  const [roadmapData, tryFirst, plan, wrapUpRaw] = await Promise.all([roadmapPromise, tryFirstPromise, planPromise, wrapUpPromise]);
  const roadmap = (roadmapData && Array.isArray(roadmapData.phases)) ? roadmapData.phases : [];
  let roadmapIntro = (mode === 'theory' && roadmapData && typeof roadmapData.intro === 'string') ? roadmapData.intro : '';
  const whatYouCanDo = (wrapUpRaw && Array.isArray(wrapUpRaw.whatYouCanDo)) ? wrapUpRaw.whatYouCanDo : [];
  const learnMore = (wrapUpRaw && Array.isArray(wrapUpRaw.learnMore)) ? wrapUpRaw.learnMore : [];
  const recap = (wrapUpRaw && Array.isArray(wrapUpRaw.recap)) ? wrapUpRaw.recap : [];

  // theory roadmap guard: mostly physical tasks means it is really Skill mode; disconnected phases mean three separate articles
  const theoryPhaseText = (p) => [p.title, p.intro || '', ...(p.milestones || [])].join(' ');
  const backRef = /remember|recall|earlier|back in|back to|go back|you saw|we saw|that same|that [a-z-]+ (?:is|was|explains|means|happens|comes)|^that\b|from the first|first phase|above|same (trick|idea|reason|thing|layer|film|coat|rule|effect|story|problem)|which is why|which means|this is why|this was why|so why|that half|last phase|previous|building on|built on|from there|with that|now that|turns out|we just|you just|as we|once you|now you|now we|take that|think (back|about)|the (same|very)|connect/i;
  const theoryDisconnected = mode === 'theory' && roadmap.length >= 2 && (
    !backRef.test(theoryPhaseText(roadmap[1])) || (roadmap.length >= 3 && !backRef.test(theoryPhaseText(roadmap[2])))
  );
  const theoryBounds = THEORY_SECTION_BOUNDS[time] || [2, 12];
  const theoryCountOff = mode === 'theory' && (roadmap.length < theoryBounds[0] || roadmap.length > theoryBounds[1]);
  if (mode === 'theory' && (roadmap.some(p => p.milestones.filter(isPhysicalTask).length > 2) || theoryDisconnected || theoryCountOff)) {
    console.log('roadmapRewrite trigger:', JSON.stringify({ sections: roadmap.length, bounds: theoryBounds, physical: roadmap.map(p => p.milestones.filter(isPhysicalTask).length), back1: roadmap[1] ? backRef.test(theoryPhaseText(roadmap[1])) : null, back2: roadmap[2] ? backRef.test(theoryPhaseText(roadmap[2])) : null, intros: roadmap.map(p => (p.intro || '').slice(0, 70)) }));
    const rewriteRoadmap = await aiStep('roadmapRewrite', [
      { role: 'system', content: promptFor(mode) },
      { role: 'user', content:
        `This Theory roadmap for "${topicText}" has a problem: wrong section count for the time chosen, sections with more than 2 physical tasks, or sections that do not connect. Rewrite it as a MINI-DOCUMENTARY ARTICLE, not phases: an "intro" (2-3 sentence hook, no materials) plus ${theorySectionRule(time)} insight-titled sections (length must match the time: 15 min = short and punchy), NOT numbered, NOT called phases, titles 4-6 words (insight, not task). Section 1 is the simple version anyone gets; middle sections explain how it actually works; the last section is the surprising payoff. CALLBACK RULE: the intro of every section after the first MUST open with an explicit callback to the previous section using one of these starters: "Remember ...", "That same ...", "Building on that ...", "You saw ...", "As we saw ...", "Earlier ...", "This is why ...", "So why ...". The last section must reference the section before it without contradicting it. 70% explanation, 30% practical: NOT every section gets a demo. Add ONE optional "tryThis" box to ONE section only (never the last): a quick under-2-minute hands-on moment that relates directly to the text above it. Tell the real history (who, when, what they got wrong, how it was proven — never invent dates or names). Cite real sources inline and end some sections with a breadcrumb to a book or video. Never invent studies, quotes, books or chapters. No time estimates. Each section's "intro" is 1-2 sentences flowing from the previous section. MILESTONES ARE STATEMENTS, NOT COMMANDS: never start a milestone with an action verb.\n` +
        (time === '15m' ? `15-MIN LENGTH: SHORT AND EASY TO READ. Simple words, sentences max 15 words. intro max 30 words; each section intro max 15 words; each milestone max 18 words; tryThis max 22 words. Whole roadmap under 165 words.\n` : '') +
        `Return JSON: {"intro":"2-3 sentence hook","roadmap":[{"title":"...","intro":"1-2 sentences flowing from the previous section","milestones":["...","...","..."],"tryThis":"short try-this demo (only on ONE section, not the last; omit on others)"}]}\n` +
        `Rules: ${time === '15m' ? '1-2' : time === '30m' ? '2-3' : '2-4'} short milestones per section; do not include timeEstimate; tryThis on at most one section, never the last.` },
    ], (d) => {
      const list = Array.isArray(d.roadmap) ? d.roadmap : (Array.isArray(d.sections) ? d.sections : []);
      const clean = list.map((p, i) => ({
        phase: i + 1,
        title: cleanPhaseTitle(cleanText(p.title, '')),
        intro: cleanText(p.intro, '').slice(0, 300),
        milestones: Array.isArray(p.milestones) ? p.milestones.map(m => cleanText(m, '')).filter(Boolean).slice(0, THEORY_MILESTONES[time] || 4) : [],
        tryThis: cleanTryThis(p.tryThis),
        timeEstimate: '',
      })).filter(p => p.title && p.milestones.length);
      if (clean.length < theoryBounds[0] || clean.length > theoryBounds[1]) return null;
      const firstTry = clean.findIndex(p => p.tryThis);
      if (firstTry >= 0) {
        const box = clean[firstTry].tryThis;
        clean.forEach(p => { p.tryThis = ''; });
        const target = (firstTry === clean.length - 1 && clean.length > 1) ? clean.length - 2 : firstTry;
        clean[target].tryThis = box;
      }
      return { intro: cleanText(d.intro, '').slice(0, 400), phases: clean };
    }, () => null, contentOpts);
    if (rewriteRoadmap) {
      roadmap.splice(0, roadmap.length, ...rewriteRoadmap.phases);
      if (rewriteRoadmap.intro) roadmapIntro = rewriteRoadmap.intro;
    }
  }

  // theory plans must not contain build/project steps — if they do, ask once for a rewrite
  if (mode === 'theory') {
    const buildVerbs = /\b(mix|pour|sand|wrap|glue|assemble|carve|bake|sew|solder|build|construct|mold|mould|sculpt|drill|hammer|cut out|stitch|knead)\b/i;
    const flat = plan.flatMap(sec => sec.steps);
    const physicalStarts = flat.filter(st => isPhysicalTask(st.action)).length;
    const demoSteps = flat.filter(st => isTheoryDemoStep(st.action)).length;
    if (flat.some(st => buildVerbs.test(st.action)) || (flat.length > 2 && physicalStarts > flat.length / 2) || demoSteps > 3) {
      console.log('day1PlanRewrite trigger:', JSON.stringify({ steps: flat.length, physicalStarts, demoSteps, buildVerb: flat.filter(st => buildVerbs.test(st.action)).map(st => st.action.slice(0, 80)) }));
      const rewrite = await aiStep('day1PlanRewrite', [
        { role: 'system', content: promptFor(mode) },
        { role: 'user', content:
          `This Theory session plan for "${topicText}" has too many practical activities (more than ${theoryDemoCap(time)}) or reads like a Skill task list. Rewrite it as MOSTLY TEXT EXPLANATION, a mini-article: at most ${theoryDemoCap(time)} quick demo${theoryDemoCap(time) === 1 ? '' : 's'} in the ENTIRE plan (under 2 min each); every other step is pure explanation, analogy, cited facts and insight. Never use build/project verbs: mix, pour, sand, wrap, glue, assemble, carve, bake, sew, solder, build, construct, mold, sculpt, drill, hammer, cut, stitch, knead. COUNT TEST: more than 3 activities in the whole plan? Cut them and add explanation. Never a string of experiments ("grab X and do Y"). Each step teaches one idea (WHY before WHAT), flows from the last with a connecting sentence, weaves in the real history of the discovery, cites real sources inline. 70% explanation, 30% practical. Compelling topic-related title, no time estimates or durations, no rulers, diagrams, or multi-step experiments.\n` +
          `Follow the article journey: simple explanation, then how it actually works, then the surprising part.\n` +
          `Return JSON in the same shape: ${planSchema}` },
      ], (d) => {
        const list = Array.isArray(d.plan) ? d.plan : [];
        const clean = list.map(sec => ({
          title: cleanText(sec.title, '') || `The Real Story of ${topicText}`,
          steps: (Array.isArray(sec.steps) ? sec.steps : []).map((st, i) => ({
            step: Number(st.step) || i + 1,
            title: cleanStepTitle(st.title),
            action: stripTrailingDuration(cleanText(st.action, '')),
            duration: '',
          })).filter(st => st.action),
        })).filter(sec => sec.steps.length);
        return clean.length ? clean : null;
      }, () => null, contentOpts);
      if (rewrite) plan.splice(0, plan.length, ...rewrite);
    }
    // theory narrative length scales with the chosen time
    const cap = THEORY_PLAN_STEPS[time] || 5;
    plan.forEach(sec => { if (sec.steps.length > cap) sec.steps = sec.steps.slice(0, cap); });
    plan.forEach(sec => sec.steps.forEach((st, i) => { st.step = i + 1; }));
  }
  // 15-minute Theory safety cap (no AI call): if the model still ran long, trim the longest story steps at sentence ends
  if (mode === 'theory' && time === '15m') {
    const wordsOf = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
    const totalWords = () => roadmap.reduce((n, p) => n + wordsOf(p.intro) + p.milestones.reduce((m, x) => m + wordsOf(x), 0) + wordsOf(p.tryThis), 0) +
      plan.reduce((n, s2) => n + s2.steps.reduce((m, st) => m + wordsOf(st.action) + wordsOf(st.title), 0), 0);
    let guard = 0;
    while (totalWords() > 330 && guard < 12) {
      guard++;
      let best = null;
      plan.forEach(sec => sec.steps.forEach(st => {
        const sentences = String(st.action || '').match(/[^.!?]+[.!?]+\s*/g);
        if (sentences && sentences.length > 1 && (!best || st.action.length > best.st.action.length)) best = { st, sentences };
      }));
      if (!best) break;
      best.st.action = best.sentences.slice(0, -1).join('').trim();
    }
  }
  const day1Plan = plan.flatMap(sec => sec.steps);

  // quality check runs in parallel with the video pipeline (it only needs the written content)
  async function runQualityCheck() {
  if (mode === 'theory' || mode === 'skill') {
    const modeLabel = mode === 'theory' ? 'Theory' : 'Skill';
    const qParts = [];
    roadmap.forEach((p, i) => qParts.push(`Section ${i + 1}: ${p.title} — ${p.intro || ''} ${(p.milestones || []).join(' ')} ${p.tryThis ? 'TRY THIS: ' + p.tryThis : ''}`));
    if (tryFirst) qParts.push('START HERE: ' + [tryFirst.prompt, ...(tryFirst.steps || [])].join(' '));
    plan.forEach(sec => sec.steps.forEach(st => qParts.push('STORY: ' + st.action)));
    if (recap.length) qParts.push('RECAP: ' + recap.join(' | '));
    if (whatYouCanDo.length) qParts.push('CAN DO: ' + whatYouCanDo.join(' | '));
    const qSummary = qParts.join('\n').slice(0, 4000);
    const qRes = await aiStep('quality', [
      { role: 'system', content: promptFor(mode) },
      { role: 'user', content:
        `Quality check for Discovia content about "${topicText}" (${modeLabel} mode, ${timeLabel}). Check ONLY for clear problems: (a) factually wrong or invented facts/dates/names/studies, (b) broken or contradictory logic between sections, (c) text that is cut off mid-sentence or drifts off the topic. Do not flag style, wording, simplification, or missing extra content. If you are not sure something is wrong, verdict is ok.\nContent:\n${qSummary}\nReturn JSON: {"verdict":"ok"} or {"verdict":"issues","issues":[{"section":"roadmap|tryFirst|day1Plan|recap|whatYouCanDo","problem":"one short sentence"}]}. Sections: roadmap = explanation sections, tryFirst = Start Here/Intro, day1Plan = session plan/full story, recap, whatYouCanDo. Use at most 2 issues.` },
    ], (d) => {
      if (!d || typeof d !== 'object') return null;
      const verdict = String(d.verdict || '').toLowerCase();
      if (verdict === 'ok') return { verdict: 'ok', issues: [] };
      if (verdict === 'issues' && Array.isArray(d.issues)) {
        const allowed = ['roadmap', 'tryFirst', 'day1Plan', 'recap', 'whatYouCanDo'];
        const issues = d.issues.map(x => ({ section: allowed.includes(x && x.section) ? x.section : '', problem: cleanText(x && x.problem, '').slice(0, 200) })).filter(x => x.section && x.problem).slice(0, 2);
        return issues.length ? { verdict: 'issues', issues } : { verdict: 'ok', issues: [] };
      }
      return null;
    }, () => null);
    if (!qRes) {
      console.log('Quality check: skipped (no valid response)');
    } else if (qRes.verdict === 'ok') {
      console.log('Quality check: PASS');
    } else {
      console.log('Quality check issues:', JSON.stringify(qRes.issues));
      const sectionExists = (sec) => (sec === 'roadmap' ? roadmap.length > 0 : sec === 'tryFirst' ? !!tryFirst : sec === 'day1Plan' ? plan.length > 0 : sec === 'recap' ? recap.length > 0 : sec === 'whatYouCanDo' ? whatYouCanDo.length > 0 : false);
      const issue = qRes.issues.find(x => sectionExists(x.section));
      if (!issue) {
        console.log('Quality check: PASS');
      } else {
        let fixed = false;
        if (issue.section === 'roadmap') {
          const current = roadmap.map(p => ({ title: p.title, intro: p.intro, milestones: p.milestones, tryThis: p.tryThis || '' }));
          const d = await aiStep('quality regen roadmap', [
            { role: 'system', content: promptFor(mode) },
            { role: 'user', content: `Rewrite this learning roadmap for "${topicText}" (${modeLabel}, ${timeLabel}) so it is factually accurate and logically consistent. Fix this problem: "${issue.problem}". Keep the same number of sections (${roadmap.length}) and the same JSON shape.${isTheory ? ` Keep the intro of every section after the first opening with an explicit callback ("Remember ...", "That same ...", "Building on that ...", "You saw ...", "As we saw ..."). Milestones are statements, not commands.` : ''}${isTheory && time === '15m' ? ' Keep it SHORT AND EASY TO READ: simple words, sentences max 15 words, intro max 30 words, each milestone max 18 words, whole roadmap under 165 words.' : ''}\nCurrent roadmap JSON: ${JSON.stringify(current).slice(0, 3000)}\nReturn JSON: {"intro":"...","roadmap":[{"title":"...","intro":"...","milestones":["..."],"tryThis":"..."}]}` },
          ], (d) => {
            const list = Array.isArray(d.roadmap) ? d.roadmap : [];
            const clean = list.map((p, i) => ({
              phase: i + 1,
              title: cleanPhaseTitle(cleanText(p.title, '')),
              intro: cleanText(p.intro, '').slice(0, 300),
              milestones: Array.isArray(p.milestones) ? p.milestones.map(m => cleanText(m, '')).filter(Boolean).slice(0, isTheory ? (THEORY_MILESTONES[time] || 4) : 99) : [],
              tryThis: isTheory ? cleanTryThis(p.tryThis) : '',
              timeEstimate: isTheory ? '' : (cleanText(p.timeEstimate, '') || (roadmap[i] && roadmap[i].timeEstimate) || '30 min'),
            })).filter(p => p.title && p.milestones.length);
            if (clean.length < 2 || clean.length > 12) return null;
            if (isTheory && (clean.length < theoryBounds[0] || clean.length > theoryBounds[1])) return null;
            if (isTheory) {
              const firstTry = clean.findIndex(p => p.tryThis);
              if (firstTry >= 0) {
                const box = clean[firstTry].tryThis;
                clean.forEach(p => { p.tryThis = ''; });
                clean[firstTry === clean.length - 1 && clean.length > 1 ? clean.length - 2 : firstTry].tryThis = box;
              }
            }
            return { intro: cleanText(d.intro, '') || roadmapIntro, phases: clean };
          }, () => null, contentOpts);
          if (d) { roadmap.splice(0, roadmap.length, ...d.phases); if (d.intro) roadmapIntro = d.intro; fixed = true; }
        } else if (issue.section === 'day1Plan') {
          const current = plan.map(sec => ({ title: sec.title, steps: sec.steps.map(st => st.action) }));
          const d = await aiStep('quality regen day1Plan', [
            { role: 'system', content: promptFor(mode) },
            { role: 'user', content: `Rewrite this ${modeLabel} session plan for "${topicText}" (${timeLabel}) so it is factually accurate and logically consistent. Fix this problem: "${issue.problem}". Keep the same JSON shape and the same style rules (theory: mostly text explanation, at most ${theoryDemoCap(time)} demo${theoryDemoCap(time) === 1 ? '' : 's'}, never build/project verbs like mix, pour, glue, build, cut, stitch; no time estimates${time === '15m' ? '; SHORT AND EASY TO READ: short paragraphs max 42 words, simple words, sentences max 15 words, total plan under 135 words' : ''}; skill: physical actions with minutes).\nCurrent plan JSON: ${JSON.stringify(current).slice(0, 3000)}\nReturn JSON: {"plan":[{"title":"...","steps":[{"title":"optional","action":"...","duration":"${isTheory ? '' : '10 min'}"}]}]}` },
          ], (d) => {
            const list = Array.isArray(d.plan) ? d.plan : [];
            const clean = list.map(sec => ({
              title: cleanText(sec.title, '') || (plan[0] && plan[0].title) || (isTheory ? 'The Full Story' : guide.planTitle),
              steps: (Array.isArray(sec.steps) ? sec.steps : []).map((st, i) => ({ step: i + 1, title: cleanStepTitle(st.title), action: stripTrailingDuration(cleanText(st.action, '')), duration: isTheory ? '' : shortDurationToEmpty(cleanText(st.duration, '')) })).filter(st => st.action),
            })).filter(sec => sec.steps.length);
            if (!clean.length) return null;
            const cap = isTheory ? (THEORY_PLAN_STEPS[time] || 5) : 6;
            clean.forEach(sec => { if (sec.steps.length > cap) sec.steps = sec.steps.slice(0, cap); });
            return clean;
          }, () => null, contentOpts);
          if (d) { plan.splice(0, plan.length, ...d); fixed = true; }
        } else if (issue.section === 'recap') {
          const d = await aiStep('quality regen recap', [
            { role: 'system', content: promptFor(mode) },
            { role: 'user', content: `Rewrite the recap bullets for "${topicText}" so they are accurate and consistent with the explanation. Fix this problem: "${issue.problem}". Current recap: ${JSON.stringify(recap).slice(0, 1500)}\nReturn JSON: {"recap":["...","..."]} (2-4 short "You now know that..." bullets, no emojis).` },
          ], (d) => {
            const list = Array.isArray(d.recap) ? d.recap : [];
            const clean = list.map(x => cleanText(typeof x === 'string' ? x : (x && (x.text || x.title)), '')).filter(Boolean).slice(0, time === '15m' ? 3 : 5);
            return clean.length >= 2 ? clean : null;
          }, () => null);
          if (d) { recap.splice(0, recap.length, ...d); fixed = true; }
        } else if (issue.section === 'whatYouCanDo') {
          const d = await aiStep('quality regen whatYouCanDo', [
            { role: 'system', content: promptFor(mode) },
            { role: 'user', content: `Rewrite these real-world "what you can do now" points for "${topicText}" so they are accurate and consistent with the explanation. Fix this problem: "${issue.problem}". Current points: ${JSON.stringify(whatYouCanDo).slice(0, 1500)}\nReturn JSON: {"whatYouCanDo":["...","..."]} (2-4 items, no emojis).` },
          ], (d) => {
            const list = Array.isArray(d.whatYouCanDo) ? d.whatYouCanDo : [];
            const clean = list.map(x => cleanText(typeof x === 'string' ? x : (x && (x.text || x.title)), '')).filter(Boolean).slice(0, time === '15m' ? 3 : 4);
            return clean.length ? clean : null;
          }, () => null);
          if (d) { whatYouCanDo.splice(0, whatYouCanDo.length, ...d); fixed = true; }
        } else if (issue.section === 'tryFirst' && tryFirst) {
          const d = await aiStep('quality regen tryFirst', [
            { role: 'system', content: promptFor(mode) },
            { role: 'user', content: `Rewrite the "Start Here" starter activity for "${topicText}" (${timeLabel}) so it is accurate and consistent. Fix this problem: "${issue.problem}". Current: ${JSON.stringify(tryFirst).slice(0, 1500)}\nReturn JSON: {"prompt":"...","steps":["...","..."],"materials":"...","timeNeeded":"5 min"}` },
          ], (d) => {
            const prompt = cleanText(d.prompt, '');
            const steps = Array.isArray(d.steps) ? d.steps.map(x => cleanText(x, '')).filter(Boolean).slice(0, 3) : [];
            if (!prompt && !steps.length) return null;
            return { prompt, steps, materials: cleanText(d.materials, 'Nothing special'), timeNeeded: normalizeTime(d.timeNeeded) };
          }, () => null);
          if (d) { Object.assign(tryFirst, d); fixed = true; }
        }
        console.log(fixed ? `Quality check: regenerated ${issue.section}` : 'Quality check: PASS');
      }
    }
  }

  }

  const qualityPromise = runQualityCheck();

  // AI relevance filter: keeps only real tutorials/explanations for the exact topic
  async function relevanceFilter(candidates) {
    if (!candidates.length) return [];
    const listText = candidates.map((v, i) => `${i + 1}. "${v.title}" (channel: ${v.channel || 'unknown'})`).join('\n');
    const roadmapText = roadmap.map((p, i) => `${mode === 'theory' ? 'Section' : 'Phase'} ${i + 1}: ${p.title}`).join(' | ');
    return aiStep('relevance', [
      { role: 'system', content: MASTER_SYSTEM_PROMPT },
      { role: 'user', content:
        `Here are YouTube search results:\n${listText}\n\n` +
        `Which of these videos are actually tutorials or explanations about "${topicText}"? Be STRICT: reject anything whose actual subject is a different topic, even if it shares a keyword. Examples of rejects: for a magic/misdirection topic, reject ADHD, attention-training, health or classroom clips about "attention"; reject talks, lectures, ads, product promos, compilations, news, drama, music videos and non-English videos (unless the user specified a language). If you are not sure a video is specifically about "${topicText}", reject it.\n` +
        `REJECT compilations and samplers: titles with a number + "tricks" ("10 tricks", "5 easy tricks"), titles listing multiple different things, summaries mentioning multiple unrelated techniques, or videos where the specific topic is just one small part. PREFER videos where the title matches the specific topic closely and the whole video teaches that ONE thing. If no specific tutorial exists, it is better to keep 1 good video than 3 bad ones — keep none if none fit.\n` +
        `Also try to distribute the kept videos across these roadmap ${isTheory ? 'sections' : 'phases'}, assigning a number ONLY when the video clearly matches that section's content: ${roadmapText}.\n` +
        `Return JSON: {"keep":[{"n":1,"phase":2},{"n":3}]} — n is the video number, phase is optional. Keep none if none fit.` },
    ], (d) => {
      if (!Array.isArray(d.keep)) return null;
      return d.keep.map(item => {
        if (typeof item === 'number') return { i: item - 1, phase: null };
        const n = Number(item && item.n);
        const ph = Number(item && item.phase);
        return { i: n - 1, phase: Number.isInteger(ph) && ph >= 1 && ph <= roadmap.length ? ph : null };
      }).filter(x => Number.isInteger(x.i) && x.i >= 0 && x.i < candidates.length);
    }, () => candidates.map((_, i) => ({ i, phase: null })));
  }

  // 4-5. videos: topic-level cache first so YouTube is NOT called on repeat visits
  const videos = [];
  let videosNotice = '';
  let videosCached = false;
  const topicSlug = topicText.toLowerCase().trim();
  const topicKey = 'topic:v3:' + topicSlug;
  const cache = await readCacheLatest();
  const topicUsesNonLatin = hasNonLatinScript(topicText);
  const topicCacheOk = (entry) => entry && Array.isArray(entry.videos) && Date.now() - entry.ts < CACHE_TTL_MS;
  let cachedTopic = topicCacheOk(cache[topicKey]) ? cache[topicKey] : null;
  if (!cachedTopic && topicCacheOk(cache['topic:' + topicSlug])) {
    // legacy cache entries were written before the compilation / script filters: clean them on read
    const legacy = cache['topic:' + topicSlug];
    const cleaned = legacy.videos.filter(v => (topicUsesNonLatin || !hasNonLatinScript(v.title)) && !isCompilationTitle(v.title));
    if (cleaned.length) cachedTopic = { ts: legacy.ts, videos: cleaned, notice: '' };
  }
  if (cachedTopic) {
    videosCached = true;
    videos.push(...cachedTopic.videos.slice(0, 6));
    videosNotice = cachedTopic.notice || '';
    meta.push({ step: 'videos', model: 'cache', ms: 0, fallback: Boolean(videosNotice) });
  } else {
    // 4. video search queries — 2-3 specific queries targeting different phases
    const queries = await aiStep('videoQueries', [
      { role: 'system', content: MASTER_SYSTEM_PROMPT },
      { role: 'user', content:
        `Write 2-3 YouTube search queries for learning "${topicText}" (${timeLabel}).\n` +
        `Rules: the query must be SPECIFIC to the exact trick or topic, not a generic category. ${mode === 'theory' ? 'Use phrasing like "[topic] explained simply", "how [topic] actually works", "the psychology of misdirection" or "[topic] for beginners visual". Avoid lecture recordings, academic talks and health/ADHD clips.' : 'Add "tutorial", "revealed" or "how to" to the exact trick name.'}\n` +
        `BAD queries: "rubber band magic tricks", "rubber band tricks tutorial", "easy rubber band tricks" (these return compilations of 5-10 tricks). GOOD queries: "rubber band through finger trick tutorial", "rubber band pass through finger magic revealed", "rubber band penetration finger trick how to". Never target compilation videos ("10 EASY tricks", "5 SIMPLE tricks anyone can do"). Example: "coin french drop tutorial beginner", not "magic tricks". Each query targets a different phase of this roadmap: ${roadmap.map(p => p.title).join(' | ')}.\n` +
        `Return JSON: {"queries":["...","..."]}` },
    ], (d) => {
      const list = Array.isArray(d.queries) ? d.queries : [];
      const clean = list.map(q => cleanText(q, '')).filter(Boolean).slice(0, time === '15m' ? 2 : 3);
      return clean.length ? clean : null;
    }, () => [`${topicText} beginner tutorial`, `${topicText} how to`]);

    // 5. YouTube search per query (each query cached too), all queries in parallel
    const seenIds = new Set();
    const searchTimes = queries.map(() => Date.now());
    const searchResults = await Promise.all(queries.map((q, qi) => searchVideos(q).then(r => ({ r, qi }))));
    for (const { r, qi } of searchResults) {
      videosCached = videosCached || r.cached;
      if (r.notice) videosNotice = r.notice;
      meta.push({ step: `videos ${qi + 1}`, model: 'YouTube Data API', ms: Date.now() - searchTimes[qi], fallback: Boolean(r.notice) });
      for (const v of r.videos) {
        if (seenIds.has(v.videoId)) continue;
        seenIds.add(v.videoId);
        videos.push({ ...v, queryIndex: qi });
        if (videos.length >= 6) break;
      }
    }
    // relevance filter: drop non-English-script titles, then ask the AI which are real tutorials
    let candidates = videos.filter(v => (topicUsesNonLatin || !hasNonLatinScript(v.title)) && !isCompilationTitle(v.title));
    let relevant = (await relevanceFilter(candidates)).map(x => ({ ...candidates[x.i], aiPhase: x.phase }));
    if (relevant.length < 2) {
      // too few relevant results: run a second search with different keywords
      const extraQuery = mode === 'theory' ? `${topicText} explained how it works` : `${topicText} beginner tutorial step by step`;
      const t0 = Date.now();
      const r = await searchVideos(extraQuery);
      videosCached = videosCached || r.cached;
      if (r.notice) videosNotice = r.notice;
      meta.push({ step: 'videos extra', model: 'YouTube Data API', ms: Date.now() - t0, fallback: Boolean(r.notice) });
      const extra = r.videos.filter(v => !seenIds.has(v.videoId) && (topicUsesNonLatin || !hasNonLatinScript(v.title)) && !isCompilationTitle(v.title));
      extra.forEach(v => seenIds.add(v.videoId));
      const extraKeep = await relevanceFilter(extra);
      relevant = relevant.concat(extraKeep.map(x => ({ ...extra[x.i], aiPhase: x.phase })));
    }
    if (relevant.length) {
      videosNotice = ''; // we have real videos, so no "unavailable" banner
      // remember per topic (already filtered) so repeats skip YouTube and the filter
      cache[topicKey] = { ts: Date.now(), videos: relevant.slice(0, 6), notice: '' };
      await writeCacheFresh(cache);
    }
    videos.length = 0;
    videos.push(...relevant.slice(0, 6));
  }

  // 6. summarize videos in parallel; skip ones with no transcript AND no description, keep up to 3
  const videoPhaseLabel = (n) => {
    if (!n) return '';
    if (mode === 'theory') return (roadmap[n - 1] && roadmap[n - 1].title) || '';
    return `Phase ${n}`;
  };
  const maxVideos = time === '15m' ? 2 : 3;
  const resources = [];
  const summaryJobs = [];
  for (let i = 0; i < videos.length && resources.length + summaryJobs.length < maxVideos; i++) {
    const v = videos[i];
    const videoCacheKey = 'video:' + v.videoId;
    const cachedVideo = cache[videoCacheKey];
    if (cachedVideo && cachedVideo.summary && Date.now() - cachedVideo.ts < CACHE_TTL_MS) {
      meta.push({ step: `summary ${summaryJobs.length + 1}`, model: 'cache', ms: 0, fallback: false });
      resources.push({
        phase: videoPhaseLabel(v.aiPhase),
        videoId: v.videoId, title: v.title, channel: v.channel, url: v.url,
        summary: cachedVideo.summary, summarySource: cachedVideo.summarySource || 'description',
      });
      continue;
    }
    summaryJobs.push(v);
  }
  // run the remaining transcript fetches + summaries concurrently
  const jobResults = await Promise.all(summaryJobs.map(async (v) => {
    const t0 = Date.now();
    const transcript = await getTranscriptText(v.videoId);
    const hasDescription = Boolean((v.description || '').trim());
    if (!transcript && !hasDescription) return null; // nothing to summarize from
    let summary = '';
    let summarySource = 'description';
    let fallback = false;
    try {
      const r = await summarizeVideo(v, transcript);
      summary = r.summary;
      summarySource = r.summarySource;
    } catch {
      fallback = true;
      summary = (v.description || v.title || '').replace(/\s+/g, ' ').slice(0, 180).trim() + ((v.description || '').length > 180 ? '…' : '');
      if (!summary) summary = `A video about ${topicText}.`;
      summarySource = 'description';
    }
    cache['video:' + v.videoId] = { ts: Date.now(), summary, summarySource };
    return { v, summary, summarySource, fallback, ms: Date.now() - t0 };
  }));
  for (const j of jobResults) {
    if (!j) continue;
    if (resources.length >= maxVideos) break;
    meta.push({ step: `summary ${resources.length + 1}`, model: MODEL, ms: j.ms, fallback: j.fallback });
    resources.push({
      phase: videoPhaseLabel(j.v.aiPhase),
      videoId: j.v.videoId, title: j.v.title, channel: j.v.channel, url: j.v.url,
      summary: j.summary, summarySource: j.summarySource,
    });
  }
  try { writeCache(cache); } catch { /* best-effort */ }

  if (!resources.length && !videosNotice) videosNotice = 'none';

  await qualityPromise; // quality check ran while videos were being found and summarized

  const stepRank = (step) => {
    if (step === 'videos') return 5;
    if (step.startsWith('videos ')) return 5.5; // videos 1, videos 2, videos 3
    if (step === 'relevance') return 6;
    if (step === 'videos extra') return 7;
    if (step.startsWith('summary')) return 8;
    const order = ['roadmap', 'tryFirst', 'day1Plan', 'wrapUp', 'whatYouCanDo', 'learnMore', 'recap', 'videoQueries', 'quality'];
    const i = order.indexOf(step);
    return i >= 0 ? i : 9;
  };
  meta.sort((a, b) => stepRank(a.step) - stepRank(b.step));

  return {
    roadmap,
    roadmapIntro,
    tryFirst,
    day1Plan,
    plan,
    planTitle: plan[0]?.title || guide.planTitle,
    resources,
    whatYouCanDo,
    learnMore,
    recap,
    meta,
    videosCached,
    videosNotice,
  };
}

// ---------------------------------------------------------------- lesson package cache
// keyed by topic + mode + time (+ difficulty); 30-day TTL. Full packages are the slow part (~10-40s),
// so repeat requests and pre-generated picks come back instantly.
const PKG_CACHE_FILE = path.join(DATA_DIR, 'package-cache.json');
const PKG_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const pkgInflight = new Map(); // cacheKey -> in-flight build promise (one build per lesson per instance)
function packageCacheKey(topic, mode, time, difficulty) {
  return 'pkg:v3:' + mode + ':' + time + ':' + (difficulty || 'any') + ':' + slugifyId(topic);
}
function readLocalPkgCache() {
  try { const parsed = JSON.parse(fs.readFileSync(PKG_CACHE_FILE, 'utf8')); return isPlainObject(parsed) ? parsed : {}; } catch { return {}; }
}
async function getCachedPackage(key) {
  if (KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:' + key);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (entry && entry.pkg && Date.now() - (entry.ts || 0) < PKG_CACHE_TTL_MS) return entry.pkg;
    } catch { /* ignore cache errors */ }
    return null;
  }
  const entry = readLocalPkgCache()[key];
  return entry && entry.pkg && Date.now() - (entry.ts || 0) < PKG_CACHE_TTL_MS ? entry.pkg : null;
}
async function setCachedPackage(key, pkg) {
  const entry = { ts: Date.now(), pkg };
  if (KV_ENABLED) {
    try { await kvSet('discovia:' + key, JSON.stringify(entry)); } catch (e) { console.warn('Package cache save failed:', e && e.message); }
    return;
  }
  try {
    const all = readLocalPkgCache();
    all[key] = entry;
    const keys = Object.keys(all);
    if (keys.length > 400) {
      keys.sort((a, b) => (all[a].ts || 0) - (all[b].ts || 0));
      keys.slice(0, keys.length - 400).forEach(k => delete all[k]);
    }
    writeJsonAtomic(PKG_CACHE_FILE, all);
  } catch { /* best-effort */ }
}

app.post('/api/package', limitPackage, userPackage, async (req, res) => {
  const body = req.body || {};
  const topicText = cleanTopic(body.topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  if (!MODES.includes(body.mode) || !TIMES.includes(body.time)) {
    return res.status(400).json({ error: 'Invalid mode or time.' });
  }
  if (looksRiskyTopic(topicText)) {
    const check = await checkTopicMeaningful(topicText);
    if (check.unsafe) return res.status(400).json({ error: "Pip doesn't help with that one. Try something safer to learn." });
  }
  const difficultyKey = body.difficulty === 'easy' || body.difficulty === 'challenge' ? body.difficulty : '';
  const cacheKey = packageCacheKey(topicText, body.mode, body.time, difficultyKey);
  const cachedPkg = await getCachedPackage(cacheKey);
  if (cachedPkg) {
    return res.json(Object.assign({}, cachedPkg, {
      cached: true,
      meta: [{ step: 'package cache', model: 'cache', ms: 0, fallback: false }].concat(cachedPkg.meta || []),
    }));
  }
  // Many people asking for the same lesson at once share ONE build instead of each paying for a full pipeline.
  let pkgPromise = pkgInflight.get(cacheKey);
  if (!pkgPromise) {
    pkgPromise = (async () => {
      // cross-instance: if another server is already building it, wait for the cache to appear
      let builtHere = true;
      if (KV_ENABLED) {
        const gotLock = await kvSetNX('discovia:pkg-lock:' + cacheKey, '1', 80);
        if (!gotLock) {
          builtHere = false;
          for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 2000));
            const other = await getCachedPackage(cacheKey);
            if (other) return other;
          }
          builtHere = true; // waited long enough; build it ourselves
        }
      }
      const built = await buildPackage({
        topicText,
        mode: body.mode,
        time: body.time,
        interests: cleanInterests(body.interests),
      });
      const hasAiFallback = built && Array.isArray(built.meta) && built.meta.some(m => m && m.fallback && m.model !== 'YouTube Data API' && m.model !== 'cache');
      if (builtHere && built && Array.isArray(built.roadmap) && built.roadmap.length && !hasAiFallback) {
        await setCachedPackage(cacheKey, built).catch(() => null);
      }
      return built;
    })().finally(() => pkgInflight.delete(cacheKey));
    pkgInflight.set(cacheKey, pkgPromise);
  }
  const data = await pkgPromise;
  res.json(data);
});

// ---------------------------------------------------------------- today's pick (pre-generated daily)

const DAILY_FILE = path.join(DATA_DIR, 'daily-pick.json');
const generatingDaily = new Map();

function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function readDaily() {
  const parsed = getKvBlob('daily-pick', {});
  if (!isPlainObject(parsed)) return { picks: {}, recent: [] };
  return { picks: isPlainObject(parsed.picks) ? parsed.picks : {}, recent: Array.isArray(parsed.recent) ? parsed.recent : [] };
}

function writeDaily(data) {
  if (KV_ENABLED) { saveKvBlob('daily-pick', data); return; }
  try { writeJsonAtomic(DAILY_FILE, data); } catch (e) { console.warn('Daily pick write failed:', e && e.message); }
}

// curated Today's Pick pool: fun, safe, 15-minute topics (skill + theory). Rotates by date, never repeats recent picks.
const DAILY_PICK_POOL = [
  { topic: 'How a Zipper Works', mode: 'theory' },
  { topic: 'Why Mirrors Flip Left and Right', mode: 'theory' },
  { topic: 'How Ants Find Their Way Home', mode: 'theory' },
  { topic: 'Why the Sky Is Blue', mode: 'theory' },
  { topic: 'Why Planes Stay Up', mode: 'theory' },
  { topic: 'How GPS Knows Where You Are', mode: 'theory' },
  { topic: "Why You Can't Tickle Yourself", mode: 'theory' },
  { topic: 'Why Cats Purr', mode: 'theory' },
  { topic: 'Why Time Slows Near Black Holes', mode: 'theory' },
  { topic: 'Why Your Voice Sounds Weird on Recordings', mode: 'theory' },
  { topic: 'How Octopuses Taste with Their Arms', mode: 'theory' },
  { topic: 'Why Honey Never Spoils', mode: 'theory' },
  { topic: 'Why We Get Goosebumps', mode: 'theory' },
  { topic: 'How a Microwave Heats Food', mode: 'theory' },
  { topic: 'Why the Moon Changes Shape', mode: 'theory' },
  { topic: 'How Sourdough Rises', mode: 'theory' },
  { topic: 'How a Lock Opens', mode: 'theory' },
  { topic: 'Why Do We Yawn', mode: 'theory' },
  { topic: 'How Airbags Save Your Life', mode: 'theory' },
  { topic: 'How a Touchscreen Senses Your Finger', mode: 'theory' },
  { topic: 'Why the Ocean Is Salty', mode: 'theory' },
  { topic: 'How Barcodes Work', mode: 'theory' },
  { topic: 'Why Bridges Do Not Fall Down', mode: 'theory' },
  { topic: 'How Refrigerators Make Cold', mode: 'theory' },
  { topic: 'Why Soap Cleans', mode: 'theory' },
  { topic: 'How 3D Glasses Work', mode: 'theory' },
];

function pickDailyTopic(date, recent) {
  const recentSet = new Set((recent || []).map(t => String(t).toLowerCase()));
  let h = 0;
  for (let i = 0; i < date.length; i++) h = (h * 31 + date.charCodeAt(i)) >>> 0;
  const n = DAILY_PICK_POOL.length;
  let cached = null;
  let fallback = null;
  try {
    const cache = readCache();
    for (let step = 0; step < n; step++) {
      const item = DAILY_PICK_POOL[(h + step) % n];
      if (recentSet.has(item.topic.toLowerCase())) continue;
      if (!fallback) fallback = item;
      const entry = cache['topic:v3:' + item.topic.toLowerCase().trim()];
      if (!cached && entry && Array.isArray(entry.videos) && entry.videos.length) cached = item;
    }
  } catch { /* ignore */ }
  return cached || fallback || DAILY_PICK_POOL[h % n];
}

// KV mode stores each day's pick under its own key (discovia:daily:<date>) so concurrent
// serverless instances never overwrite each other's picks with a stale whole-file snapshot.
async function readDailyEntry(date) {
  if (KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:daily:' + date);
      if (raw) return JSON.parse(raw);
    } catch { /* fall through to blob */ }
  }
  const daily = readDaily();
  return (daily.picks && daily.picks[date]) || null;
}
async function saveDailyEntry(entry) {
  if (KV_ENABLED) {
    try {
      await kvSet('discovia:daily:' + entry.date, JSON.stringify(entry));
      // recent topics list (small, best-effort)
      let recent = [];
      try { const raw = await kvGet('discovia:daily-recent'); recent = raw ? JSON.parse(raw) : []; } catch { recent = []; }
      if (!Array.isArray(recent)) recent = [];
      recent = recent.filter(t => t !== entry.topic).concat(entry.topic).slice(-14);
      await kvSet('discovia:daily-recent', JSON.stringify(recent));
      return;
    } catch (e) { console.warn('Daily pick KV save failed:', e && e.message); }
  }
  const latest = readDaily();
  latest.picks = latest.picks || {};
  latest.picks[entry.date] = entry;
  latest.recent = (latest.recent || []).filter(t => t !== entry.topic).concat(entry.topic).slice(-14);
  writeDaily(latest);
}
async function readDailyRecent() {
  if (KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:daily-recent');
      if (raw) { const list = JSON.parse(raw); if (Array.isArray(list)) return list; }
    } catch { /* ignore */ }
  }
  return (readDaily().recent || []);
}

// Today's Pick must always have videos. If the picked topic has none (YouTube quota out and no cached
// videos for it), fall back to another curated topic that already has videos cached.
function packageHasVideos(pkg) {
  return Boolean(pkg && ((Array.isArray(pkg.resources) && pkg.resources.length > 0) || (Array.isArray(pkg.videos) && pkg.videos.length > 0)));
}
function topicHasCachedVideos(cache, topic) {
  const e = cache && cache['topic:v3:' + String(topic || '').toLowerCase().trim()];
  return Boolean(e && Array.isArray(e.videos) && e.videos.length && Date.now() - (e.ts || 0) < CACHE_TTL_MS);
}
const dailyRepairing = new Map();
async function repairDailyEntry(date, existing) {
  if (!existing) return null;
  const p = existing.package || {};
  const hasVids = packageHasVideos(p);
  const notice = p.videosNotice || '';
  if (hasVids || (notice !== 'quota' && notice !== 'error' && notice !== 'none' && notice !== 'no_key')) return existing;
  if (dailyRepairing.has(date)) return existing; // someone is already repairing this day's pick
  const job = (async () => {
    const cache = await readCacheLatest();
    // 1. quota may have reset: simply rebuild the same topic so it gets its real videos
    if (!ytQuotaBlocked(cache)) {
      try {
        const pkg = await buildPackage({ topicText: existing.topic, mode: existing.mode, time: '15m', interests: '' });
        if (packageHasVideos(pkg)) {
          const fixed = { date, topic: existing.topic, mode: existing.mode, package: pkg };
          await saveDailyEntry(fixed);
          console.log(`Daily pick ${date} repaired with videos for: ${existing.topic}`);
          return fixed;
        }
      } catch { /* fall through to cached-video topics */ }
    }
    // 2. still no videos: fall back to another curated topic that already has videos cached
    const candidates = [];
    for (const item of DAILY_PICK_POOL) {
      if (item.topic.toLowerCase() !== String(existing.topic || '').toLowerCase()) candidates.push(item);
    }
    for (const cand of candidates) {
      if (!topicHasCachedVideos(cache, cand.topic)) continue;
      try {
        const pkg = await buildPackage({ topicText: cand.topic, mode: cand.mode, time: '15m', interests: '' });
        if (packageHasVideos(pkg)) {
          const fixed = { date, topic: cand.topic, mode: cand.mode, package: pkg };
          await saveDailyEntry(fixed);
          console.log(`Daily pick ${date} repaired with cached-video topic: ${cand.topic}`);
          return fixed;
        }
      } catch { /* try next */ }
    }
    return existing;
  })();
  dailyRepairing.set(date, job);
  try { return await job; } finally { dailyRepairing.delete(date); }
}

async function generateDailyPick(date) {
  const existingEntry = await readDailyEntry(date);
  if (existingEntry) return repairDailyEntry(date, existingEntry);
  if (generatingDaily.has(date)) return generatingDaily.get(date);

  const job = (async () => {
    const recent = (await readDailyRecent()).slice(-14);
    const chosen = pickDailyTopic(date, recent);
    let topic = chosen.topic;
    let mode = chosen.mode;
    let pkg = await buildPackage({ topicText: topic, mode, time: '15m', interests: '' });
    if (!packageHasVideos(pkg)) {
      // no videos (quota out): try other pool topics that already have cached videos
      const cache = await readCacheLatest();
      const recentSet = new Set(recent.map(t => String(t).toLowerCase()));
      for (const item of DAILY_PICK_POOL) {
        if (item.topic === topic || recentSet.has(item.topic.toLowerCase())) continue;
        if (!topicHasCachedVideos(cache, item.topic)) continue;
        try {
          const alt = await buildPackage({ topicText: item.topic, mode: item.mode, time: '15m', interests: '' });
          if (packageHasVideos(alt)) { topic = item.topic; mode = item.mode; pkg = alt; break; }
        } catch { /* next */ }
      }
    }
    const entry = { date, topic, mode, package: pkg };
    await saveDailyEntry(entry);
    return entry;
  })();

  generatingDaily.set(date, job);
  try { return await job; } finally { generatingDaily.delete(date); }
}

function ensureDailyPicks() {
  const today = localDateStr();
  const tomorrow = localDateStr(new Date(Date.now() + 24 * 60 * 60 * 1000));
  for (const d of [today, tomorrow]) {
    readDailyEntry(d).then(existing => {
      if (existing) return;
      return generateDailyPick(d).then(p => console.log(`Daily pick ready for ${d}: ${p.topic}`));
    }).catch(e => console.warn(`Daily pick failed for ${d}:`, e && e.message));
  }
}

app.get('/api/daily-pick', limitDaily, async (req, res) => {
  // the browser sends its local date so the pick flips at the user's midnight, not the server's
  const qDate = String(req.query.date || '');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : localDateStr();
  let pick = await readDailyEntry(today);
  if (!pick) {
    // serverless hosts don't run app.listen, so generate on first request of the day
    // (skip on a dev machine without a YouTube key so it cannot save a videoless pick to shared KV)
    if ((process.env.YOUTUBE_API_KEY || process.env.YOUTUBE_APIKEY || '').trim()) {
      try { pick = await generateDailyPick(today); } catch (e) { console.warn('Daily pick on-demand failed:', e && e.message); }
    }
  } else {
    // a pick cached while YouTube quota was out has no videos: swap to a topic whose videos are cached
    try { pick = await repairDailyEntry(today, pick); } catch (e) { console.warn('Daily pick repair failed:', e && e.message); }
  }
  if (!pick) return res.status(404).json({ error: 'No pick ready yet.' });
  res.json(pick);
});

// ---------------------------------------------------------------- /api/reflect

app.post('/api/reflect', limitReflect, userReflect, async (req, res) => {
  const { topic, timeSpent, text } = req.body || {};
  if (!topic) return res.status(400).json({ error: 'Topic is required.' });
  const topicText = cleanTopic(topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  const spent = cleanInterests(cleanText(timeSpent, '0 min')).slice(0, 30) || '0 min';
  const answer = stripInjection(cleanText(text, '')).slice(0, 500);
  if (hasBannedContent(answer)) return res.status(400).json({ error: UNFRIENDLY_MSG });

  let takeaway = '';
  try {
    const r = await chatJSON([
      { role: 'system', content: MASTER_SYSTEM_PROMPT },
      { role: 'user', content: `The learner spent ${spent} on "${topicText}" and wrote: "${answer || '(they did not write anything)'}"\nWrite a short warm takeaway that sounds real, 1-2 sentences, max 25 words. No corporate praise.\nReturn JSON: {"takeaway":"..."}` },
    ]);
    takeaway = cleanText(r?.data?.takeaway, '');
  } catch { /* fallback below */ }

  if (!takeaway) {
    takeaway = answer
      ? `You made a real start on ${topicText}. "${answer.slice(0, 80)}${answer.length > 80 ? '…' : ''}" is how it begins.`
      : `You gave ${topicText} real attention today. That's how learning sticks.`;
  }

  res.json({
    takeaway,
    card: {
      topic: topicText,
      timeSpent: spent,
      date: localDateStr(),
      takeaway,
    },
  });
});

// ---------------------------------------------------------------- public share cards (visible to everyone)

const SHARE_CARDS_FILE = path.join(DATA_DIR, 'share-cards.json');
const limitCardsGet = makeLimiter(120);
const limitCardsPost = makeLimiter(20);
const MAX_SHARE_CARDS = 200;

function cardSortKey(c) {
  const m = /^card-(\d+)/.exec(c && c.id || '');
  if (m) return Number(m[1]);
  const t = Date.parse((c && c.date || '') + 'T00:00:00');
  return isNaN(t) ? 0 : t;
}
// Share cards + comments are read fresh from KV on every request and written before
// responding, so two serverless instances (or two quick posts) never clobber each other.
async function readShareCards() {
  let parsed;
  if (KV_ENABLED) {
    try {
      const raw = await kvGet('discovia:share-cards');
      if (raw != null) { parsed = JSON.parse(raw); kvMemory['share-cards'] = parsed; }
      else parsed = getKvBlob('share-cards', {});
    } catch (e) {
      console.warn('Share cards read failed, using memory:', e && e.message);
      parsed = getKvBlob('share-cards', {});
    }
  } else {
    parsed = getKvBlob('share-cards', {});
  }
  const list = Array.isArray(parsed) ? parsed : (isPlainObject(parsed) && Array.isArray(parsed.cards) ? parsed.cards : []);
  return list.filter(isPlainObject);
}
async function writeShareCards(cards) {
  if (KV_ENABLED) {
    kvMemory['share-cards'] = { cards };
    try { await kvSet('discovia:share-cards', JSON.stringify({ cards })); return true; }
    catch (e) { console.warn('Share cards write failed:', e && e.message); return false; }
  }
  try { writeJsonAtomic(SHARE_CARDS_FILE, { cards }); return true; } catch (e) { console.warn('Share cards write failed:', e && e.message); return false; }
}
// Serialise read-modify-write of share cards across instances (best effort: wait, then run anyway).
async function withCardsLock(fn) {
  if (KV_ENABLED) {
    for (let i = 0; i < 20; i++) {
      let got = false;
      try { got = await kvSetNX('discovia:cards-lock', '1', 10); } catch { got = false; }
      if (got) {
        try { return await fn(); } finally { try { await kvRequest('/del/' + encodeURIComponent('discovia:cards-lock')); } catch { /* lock expires on its own */ } }
      }
      await new Promise(r => setTimeout(r, 100));
    }
  }
  return fn();
}
function cleanUsername(v) {
  const name = cleanText(stripInjection(String(v || '')), '').replace(/[^A-Za-z0-9_ -]/g, '').trim().slice(0, 30);
  return name || 'Anonymous';
}
function sanitizeCardContent(raw) {
  if (!isPlainObject(raw)) return null;
  const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  const roadmap = arr(raw.roadmap, 8).map(sec => (isPlainObject(sec) ? {
    title: cleanText(sec.title, '').slice(0, 80),
    intro: cleanText(sec.intro, '').slice(0, 240),
    milestones: arr(sec.milestones, 4).map(m => cleanText(m, '').slice(0, 240)).filter(Boolean),
    tryThis: cleanText(sec.tryThis, '').slice(0, 240),
  } : null)).filter(x => x && x.title && x.milestones.length);
  const plan = arr(raw.plan, 2).map(sec => (isPlainObject(sec) ? {
    title: cleanText(sec.title, '').slice(0, 80),
    steps: arr(sec.steps, 8).map(st => (isPlainObject(st) ? { title: cleanText(st.title, '').slice(0, 60), action: cleanText(st.action, '').slice(0, 500) } : null)).filter(x => x && x.action),
  } : null)).filter(x => x && x.steps.length);
  const recap = arr(raw.recap, 5).map(x => cleanText(x, '').slice(0, 240)).filter(Boolean);
  const whatYouCanDo = arr(raw.whatYouCanDo, 4).map(x => cleanText(x, '').slice(0, 240)).filter(Boolean);
  const resources = arr(raw.resources, 3).map(v => (isPlainObject(v) ? {
    title: cleanText(v.title, '').slice(0, 120),
    channel: cleanText(v.channel, '').slice(0, 60),
    url: /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(String(v.url || '')) ? String(v.url) : '',
    summary: cleanText(v.summary, '').slice(0, 240),
  } : null)).filter(x => x && x.title && x.url);
  if (!roadmap.length && !plan.length && !recap.length) return null;
  return { roadmap, plan, recap, whatYouCanDo, resources };
}
function sanitizeShareCard(raw) {
  if (!isPlainObject(raw)) return null;
  const id = String(raw.id || '').trim().slice(0, 60);
  if (!/^card-[A-Za-z0-9_-]{6,54}$/.test(id)) return null;
  const topic = cleanTopic(raw.topic);
  if (!topic || !hasWordChars(topic)) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : localDateStr();
  let photo = '';
  if (typeof raw.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.photo) && raw.photo.length <= 700000) photo = raw.photo;
  return {
    id,
    topic,
    userText: stripInjection(String(raw.userText || '')).slice(0, 300),
    takeaway: cleanText(raw.takeaway, '').slice(0, 200),
    timeSpent: cleanText(raw.timeSpent, '').slice(0, 20),
    date,
    mode: MODES.includes(raw.mode) ? raw.mode : '',
    time: TIMES.includes(raw.time) ? raw.time : '',
    sessionTag: cleanText(raw.sessionTag, '').slice(0, 40),
    pipLine: cleanText(raw.pipLine, '').slice(0, 120),
    photo,
    username: cleanUsername(raw.username),
    content: sanitizeCardContent(raw.content),
  };
}

const CARD_ID_RE = /^(card|seed)-[A-Za-z0-9_-]{2,54}$/;

app.post('/api/cards/:id/comments', limitCardsPost, userComments, async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!CARD_ID_RE.test(id)) return res.status(400).json({ error: 'Invalid card id.' });
  const body = req.body || {};
  const text = cleanText(stripInjection(String(body.text || '')), '').slice(0, 300);
  if (!text) return res.status(400).json({ error: 'Write a comment first.' });
  if (hasBannedContent(text)) return res.status(400).json({ error: UNFRIENDLY_MSG });
  const username = cleanUsername(body.username);
  try {
    const result = await withCardsLock(async () => {
      const cards = await readShareCards();
      const card = cards.find(c => c.id === id);
      if (!card) return { status: 404, error: 'Card not found.' };
      if (!Array.isArray(card.comments)) card.comments = [];
      card.comments.push({ id: 'c-' + Date.now() + '-' + Math.floor(Math.random() * 1000), username, text, date: localDateStr() });
      if (card.comments.length > 100) card.comments = card.comments.slice(-100);
      const ok = await writeShareCards(cards);
      if (!ok) return { status: 500, error: 'Could not save that comment. Try again.' };
      return { comments: card.comments };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ ok: true, comments: result.comments });
  } catch (e) {
    console.warn('Comment post failed:', e && e.message);
    res.status(500).json({ error: 'Could not save that comment. Try again.' });
  }
});

app.post('/api/cards/:id/comments/:cid/like', limitCardsPost, async (req, res) => {
  const id = String(req.params.id || '').trim();
  const cid = String(req.params.cid || '').trim().slice(0, 60);
  if (!CARD_ID_RE.test(id)) return res.status(400).json({ error: 'Invalid card id.' });
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(cid)) return res.status(400).json({ error: 'Invalid comment id.' });
  const username = cleanUsername((req.body && req.body.username) || '');
  if (!username || username === 'Anonymous') return res.status(400).json({ error: 'Name is required.' });
  try {
    const result = await withCardsLock(async () => {
      const cards = await readShareCards();
      const card = cards.find(c => c.id === id);
      if (!card) return { status: 404, error: 'Card not found.' };
      const comment = (Array.isArray(card.comments) ? card.comments : []).find(c => c && c.id === cid);
      if (!comment) return { status: 404, error: 'Comment not found.' };
      if (!Array.isArray(comment.likes)) comment.likes = [];
      const i = comment.likes.indexOf(username);
      if (i >= 0) comment.likes.splice(i, 1);
      else if (comment.likes.length < 200) comment.likes.push(username);
      const ok = await writeShareCards(cards);
      if (!ok) return { status: 500, error: 'Could not save that like. Try again.' };
      return { likes: comment.likes.length, liked: i < 0 };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ ok: true, likes: result.likes, liked: result.liked });
  } catch (e) {
    console.warn('Comment like failed:', e && e.message);
    res.status(500).json({ error: 'Could not save that like. Try again.' });
  }
});

async function seedShareCards() {
  const existing = await readShareCards();
  if (existing.some(c => String(c.id || '').startsWith('seed-'))) return;
  const seeds = [
    {
      id: 'seed-ice-1', topic: 'Why Ice Is Slippery', userText: 'Pressed two cubes together and they stuck. Wild.', takeaway: 'One minute in and you got Faraday to stick. That is the real thing.',
      timeSpent: '15 min', date: '2026-12-17', mode: 'theory', time: '15m', sessionTag: '', pipLine: 'You actually did it!', photo: '', username: 'CuriousOwl',
      content: {
        roadmap: [
          { title: 'Ice wears a wet coat', intro: 'Start with the strangest fact in the story.', milestones: ['Solid ice is covered by a thin film of quasi-liquid water, even at -20C.', 'Faraday pressed two ice cubes together in 1859 and they froze into one block.', 'That film is why you slide, not pressure melting.'], tryThis: 'Press two ice cubes together for 10 seconds and lift. They stick.' },
          { title: 'Pressure barely melts it', intro: 'So why did school teach pressure melting?', milestones: ['A 70 kg skater on a blade drops the melting point by less than 1C.', 'Friction adds heat and thickens the film, but the film is already there.', 'Below about -30C the film thins out and ice starts to grip.'], tryThis: '' },
        ],
        plan: [{ title: 'The Wet Skin Hiding on Every Ice Cube', steps: [{ title: '', action: 'Ice is slippery because its surface is not quite solid. A few molecules at the top wobble like liquid even when the rest of the cube is frozen.' }, { title: '', action: 'Michael Faraday noticed in 1859 that two ice cubes pressed together weld into one. That only makes sense if their surfaces are already wet.' }, { title: '', action: 'Pressure melting fails the arithmetic, and friction heat only helps. The premelted skin is the answer.' }] }],
        recap: ['You now know that ice has a thin liquid-like layer even below freezing.', 'You now know that pressure melting only drops the melting point by about a degree.', 'You now know that friction heat thickens the layer but does not create it.'],
        whatYouCanDo: ['Walk on ice with short flat-footed steps instead of fighting the slide.', 'Settle the skate argument with the numbers.', 'Pick the right de-icer for the temperature.'],
        resources: [],
      },
      comments: [
        { id: 'c-seed-1', username: 'PixelFox', text: 'The two ice cubes thing is unreal. Tried it at the freezer.', date: '2026-12-17' },
        { id: 'c-seed-2', username: 'NeonTurtle', text: 'So pressure melting was mostly a myth? School lied.', date: '2026-12-18' },
      ],
    },
    {
      id: 'seed-cards-2', topic: 'Card tricks', userText: 'Landed the French drop twice, dropped it ten times.', takeaway: 'Ten drops and two landings is exactly how it starts.',
      timeSpent: '30 min', date: '2026-12-18', mode: 'skill', time: '30m', sessionTag: '', pipLine: 'Pip is proud.', photo: '', username: 'PixelFox',
      content: {
        roadmap: [
          { title: 'Get the coin to hide', intro: 'Start with the simplest piece: the coin really leaves your hand.', milestones: ['Hold the coin in your fingertips, not your palm.', 'Let it fall into your other hand without closing the fingers.', 'Show both hands open and empty.'], tryThis: '' },
          { title: 'Sell the empty hand', intro: 'Now the move is hidden, so make the audience look where the coin is not.', milestones: ['Keep your eyes on the empty hand.', 'Close the empty hand into a fist like it holds something.', 'Do the whole move in one smooth beat.'], tryThis: '' },
        ],
        plan: [{ title: 'YOUR FIRST 30 MINUTES', steps: [{ title: 'Slow drops', action: 'Drop a coin from one hand into the other 20 times, letting the receiving hand stay loose.', duration: '10 min' }, { title: 'Add the sell', action: 'Do 10 slow French drops, keeping your eyes on the empty hand the whole time.', duration: '10 min' }, { title: '', action: 'Show one friend the vanish. Watch where their eyes go.', duration: '5 min' }] }],
        recap: ['You now know that the French drop hides the coin in the other hand without ever closing your fingers.', 'You now know that misdirection is mostly where you look.'],
        whatYouCanDo: ['Vanish a coin at dinner and let them try to find it.', 'Use the same misdirection idea to palm a small object.', 'Show a friend how the trick works.'],
        resources: [],
      },
      comments: [
        { id: 'c-seed-3', username: 'CuriousOwl', text: 'The eye trick is the part I always forgot.', date: '2026-12-18' },
      ],
    },
    {
      id: 'seed-sky-3', topic: 'Why the sky is blue', userText: 'Mind blown that blue is scattered light, not blue air.', takeaway: 'Blue is not in the air. It is what happens to sunlight when it hits tiny molecules.',
      timeSpent: '15 min', date: '2026-12-19', mode: 'theory', time: '15m', sessionTag: '', pipLine: 'Tell someone about this.', photo: '', username: 'NeonTurtle',
      content: {
        roadmap: [
          { title: 'Sunlight is a mix of colours', intro: 'Start with plain white sunlight, which is every colour at once.', milestones: ['Sunlight is a mix of all visible colours.', 'Short waves are blue, long waves are red.', 'Tiny air molecules scatter short blue light far more than red.'], tryThis: 'Look at a white lamp through a glass of water with a drop of milk. It looks bluish.' },
          { title: 'Sunsets are the leftover red', intro: 'Remember the blue being scattered away? At sunset the light travels farther.', milestones: ['At sunset light crosses much more air.', 'Most blue is scattered out before it reaches you.', 'The light left over is red and orange.'], tryThis: '' },
        ],
        plan: [{ title: 'THE SKY IN A GLASS', steps: [{ title: '', action: 'Sunlight looks white, but it is a mix of every colour. Air molecules scatter the short blue waves in all directions.' }, { title: '', action: 'That scattered blue light is what reaches your eyes from every part of the sky. At sunset the light travels farther, so the blue is scattered away and red remains.' }] }],
        recap: ['You now know that the sky is blue because air scatters short blue light more than red.', 'You now know that sunsets are the red light left over after the blue is scattered away.'],
        whatYouCanDo: ['Explain a sunset without saying the sun is setting into the sea.', 'Spot the same scattering in fog and cigarette smoke.'],
        resources: [],
      },
      comments: [],
    },
  ];
  const cards = existing.concat(seeds);
  cards.sort((a, b) => cardSortKey(b) - cardSortKey(a));
  await writeShareCards(cards.slice(0, MAX_SHARE_CARDS));
}
// seeding example share cards is disabled: the feed starts empty and only shows cards people make
// (to bring the 3 example cards back, call seedShareCards() here)

app.get('/api/cards', limitCardsGet, async (_req, res) => {
  try {
    const cards = (await readShareCards()).sort((a, b) => cardSortKey(b) - cardSortKey(a)).slice(0, MAX_SHARE_CARDS);
    res.json({ cards });
  } catch (e) {
    console.warn('Cards read failed:', e && e.message);
    res.status(500).json({ error: 'Could not load cards.' });
  }
});

app.post('/api/cards', limitCardsPost, userCards, async (req, res) => {
  const card = sanitizeShareCard(req.body);
  if (!card) return res.status(400).json({ error: 'Invalid card.' });
  if (hasBannedContent(card.userText) || hasBannedContent(card.takeaway)) return res.status(400).json({ error: UNFRIENDLY_MSG });
  try {
    await withCardsLock(async () => {
      const cards = await readShareCards();
      const i = cards.findIndex(c => c.id === card.id);
      if (i >= 0) {
        const prev = cards[i];
        if (Array.isArray(prev.comments)) card.comments = prev.comments; // keep existing comments on upsert
        if (!card.content && prev.content) card.content = prev.content;
        if ((!card.username || card.username === 'Anonymous') && prev.username) card.username = prev.username;
        cards[i] = card;
      } else {
        card.comments = [];
        cards.push(card);
      }
      cards.sort((a, b) => cardSortKey(b) - cardSortKey(a));
      await writeShareCards(cards.slice(0, MAX_SHARE_CARDS));
    });
    res.json({ ok: true, card });
  } catch (e) {
    console.warn('Card save failed:', e && e.message);
    res.status(500).json({ error: 'Could not save that card.' });
  }
});

app.delete('/api/cards/:id', limitCardsPost, async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!/^card-[A-Za-z0-9_-]{6,54}$/.test(id)) return res.status(400).json({ error: 'Invalid card id.' });
  try {
    await withCardsLock(async () => {
      const cards = (await readShareCards()).filter(c => c.id !== id);
      await writeShareCards(cards);
    });
    res.json({ ok: true });
  } catch (e) {
    console.warn('Card delete failed:', e && e.message);
    res.status(500).json({ error: 'Could not delete that card.' });
  }
});

// ---------------------------------------------------------------- feedback (Help page)
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');
const limitFeedbackGet = makeLimiter(10);
function readFeedback() {
  const parsed = getKvBlob('feedback', {});
  const list = Array.isArray(parsed) ? parsed : (isPlainObject(parsed) && Array.isArray(parsed.feedback) ? parsed.feedback : []);
  return list.filter(isPlainObject);
}
function writeFeedback(list) {
  if (KV_ENABLED) { saveKvBlob('feedback', { feedback: list }); return; }
  try { writeJsonAtomic(FEEDBACK_FILE, { feedback: list }); } catch (e) { console.warn('Feedback write failed:', e && e.message); }
}

app.post('/api/feedback', userFeedback, (req, res) => {
  const body = req.body || {};
  const message = cleanText(stripInjection(String(body.message || '')), '').slice(0, 500);
  if (!message) return res.status(400).json({ error: 'Write a message first.' });
  const name = cleanText(stripInjection(String(body.name || '')), '').replace(/[\r\n]+/g, ' ').slice(0, 50);
  if (hasBannedContent(message) || hasBannedContent(name)) return res.status(400).json({ error: UNFRIENDLY_MSG });
  const username = cleanUsername(body.username);
  const list = readFeedback();
  list.push({ id: 'f-' + Date.now() + '-' + Math.floor(Math.random() * 1000), username, name, message, date: new Date().toISOString() });
  writeFeedback(list.slice(-500));
  res.json({ success: true });
});

app.get('/api/feedback', limitFeedbackGet, (_req, res) => {
  const list = readFeedback().slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  res.json({ feedback: list });
});

// ---------------------------------------------------------------- per-user state (Supabase, keyed by the user's given name)
const limitMeGet = makeLimiter(60);
const limitMePost = makeLimiter(30);
const USER_STATE_MAX_BYTES = 400000;

// each nickname belongs to exactly one user (anonymous uid cookie); collisions get a fresh name
const NAME_ADJECTIVES = ['Cosmic', 'Pixel', 'Turbo', 'Sunny', 'Neon', 'Cyber', 'Hyper', 'Curious', 'Lucky', 'Sneaky', 'Fuzzy', 'Speedy', 'Mighty', 'Tiny', 'Clever', 'Lazy', 'Brave', 'Chill', 'Zippy', 'Jolly', 'Funky'];
const NAME_NOUNS = ['Penguin', 'Panda', 'Wizard', 'Llama', 'Raccoon', 'Fox', 'Otter', 'Parrot', 'Gecko', 'Turtle', 'Hamster', 'Falcon', 'Badger', 'Koala', 'Moth', 'Squid', 'Frog', 'Owl', 'Newt', 'Crab'];
function randomNickname() {
  return NAME_ADJECTIVES[Math.floor(Math.random() * NAME_ADJECTIVES.length)] + NAME_NOUNS[Math.floor(Math.random() * NAME_NOUNS.length)];
}
async function tryClaimName(name, uid) {
  const enc = encodeURIComponent(name);
  const rows = await supabaseRequest('discovia_names?username=eq.' + enc + '&select=owner_uid&limit=1');
  const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
  if (row) return row.owner_uid === uid; // already owned by this user? yes; someone else's? no
  try {
    await supabaseRequest('discovia_names', {
      method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify([{ username: name, owner_uid: uid }]),
    });
  } catch { /* race or duplicate: verify below */ }
  const check = await supabaseRequest('discovia_names?username=eq.' + enc + '&select=owner_uid&limit=1');
  return Boolean(Array.isArray(check) && check[0] && check[0].owner_uid === uid);
}
// owner activation: /api/owner?key=<DISCOVIA_OWNER_KEY> sets the owner cookie; the key never ships in client code
app.get('/api/owner', limitMeGet, (req, res) => {
  const ok = Boolean(OWNER_KEY) && String(req.query.key || '') === OWNER_KEY;
  if (ok) res.setHeader('Set-Cookie', 'discovia_owner=1; Max-Age=31536000; Path=/; SameSite=Lax');
  res.json({ owner: ok });
});

app.post('/api/me/name', limitMeGet, async (req, res) => {
  const uid = req.discoviaUid || 'unknown';
  const wanted = cleanUsername((req.body && req.body.username) || '');
  if (!SUPABASE_ENABLED) return res.json({ username: wanted && wanted !== 'Anonymous' ? wanted : randomNickname(), enabled: false });
  try {
    if (wanted && wanted !== 'Anonymous' && await tryClaimName(wanted, uid)) {
      return res.json({ username: wanted, claimed: true, enabled: true });
    }
    for (let i = 0; i < 25; i++) {
      const candidate = randomNickname();
      if (await tryClaimName(candidate, uid)) return res.json({ username: candidate, generated: true, enabled: true });
    }
    const fallback = (wanted && wanted !== 'Anonymous' ? wanted : randomNickname()) + Math.floor(1000 + Math.random() * 9000);
    if (await tryClaimName(fallback, uid)) return res.json({ username: fallback, generated: true, enabled: true });
    res.json({ username: fallback, enabled: true });
  } catch (e) {
    console.warn('Name claim failed:', e && e.message);
    res.json({ username: wanted && wanted !== 'Anonymous' ? wanted : randomNickname(), enabled: false });
  }
});

app.get('/api/me/state', limitMeGet, async (req, res) => {
  const name = cleanUsername(req.query.name || '');
  if (!name || name === 'Anonymous') return res.status(400).json({ error: 'Name is required.' });
  if (!SUPABASE_ENABLED) return res.json({ enabled: false, state: null });
  try {
    const rows = await supabaseRequest('discovia_user_state?username=eq.' + encodeURIComponent(name) + '&select=state,updated_at&limit=1');
    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    res.json({ enabled: true, state: row ? row.state : null, updatedAt: row ? row.updated_at : null });
  } catch (e) {
    console.warn('User state read failed:', e && e.message);
    res.json({ enabled: true, state: null, error: 'read failed' });
  }
});

app.post('/api/me/state', limitMePost, async (req, res) => {
  const body = req.body || {};
  const name = cleanUsername(body.username || '');
  if (!name || name === 'Anonymous') return res.status(400).json({ error: 'Name is required.' });
  const incoming = body.state;
  if (!isPlainObject(incoming)) return res.status(400).json({ error: 'Invalid state.' });
  const state = {
    sessions: Array.isArray(incoming.sessions) ? incoming.sessions.filter(isPlainObject).slice(-200) : [],
    cards: Array.isArray(incoming.cards) ? incoming.cards.filter(isPlainObject).slice(-100) : [],
    quota: isPlainObject(incoming.quota) ? incoming.quota : null,
  };
  const serialized = JSON.stringify(state);
  if (serialized.length > USER_STATE_MAX_BYTES) return res.status(413).json({ error: 'State too large.' });
  if (!SUPABASE_ENABLED) return res.json({ ok: false, enabled: false });
  try {
    await supabaseRequest('discovia_user_state?on_conflict=username', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ username: name, state, updated_at: new Date().toISOString() }]),
    });
    res.json({ ok: true, enabled: true });
  } catch (e) {
    console.warn('User state write failed:', e && e.message);
    res.status(502).json({ ok: false, error: 'Could not save right now.' });
  }
});

// ---------------------------------------------------------------- quiz, knowledge graph, connections

const limitQuiz = makeLimiter(10);
const limitGraph = makeLimiter(10);
const limitConnections = makeLimiter(15);
const KNOWLEDGE_FILE = path.join(DATA_DIR, 'knowledge-graph.json');

function readKnowledgeCache() {
  const parsed = getKvBlob('knowledge-graph', {});
  return isPlainObject(parsed) ? parsed : {};
}
function writeKnowledgeCache(cache) {
  if (KV_ENABLED) { saveKvBlob('knowledge-graph', cache); return; }
  try { writeJsonAtomic(KNOWLEDGE_FILE, cache); } catch { /* best-effort */ }
}
function topicsHash(topics) {
  return crypto.createHash('sha1').update('v4:' + topics.map(t => t.toLowerCase()).sort().join('|')).digest('hex').slice(0, 16);
}
function slugifyId(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

app.post('/api/quiz', limitQuiz, userQuiz, async (req, res) => {
  const body = req.body || {};
  const topicText = cleanTopic(body.topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  const content = stripInjection(String(body.content || '')).slice(0, 4000);
  if (!hasFireworksKey()) return res.status(502).json({ error: "Pip couldn't write a quiz right now. Try again in a minute." });
  const t0 = Date.now();
  const r = await chatJSONWithRetry([
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content: `Write a 3-question multiple choice quiz for a learner who just read about "${topicText}". Use ONLY facts from this content:\n${content || '(no content provided — use well-known facts about the topic)'}\nRules: exactly 3 questions; 4 options each (A-D) with exactly one correct; questions test understanding, not trivia; no emojis; short options; include a one-sentence explanation ("why") for the correct answer. Return JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"why":"..."}]} (answer is the 0-based index of the correct option).` },
  ]);
  const list = Array.isArray(r.data && r.data.questions) ? r.data.questions : [];
  const clean = list.map(q => {
    const options = Array.isArray(q && q.options) ? q.options.map(o => cleanText(o, '').slice(0, 120)).filter(Boolean) : [];
    const answer = Number(q && q.answer);
    if (options.length !== 4 || !Number.isInteger(answer) || answer < 0 || answer > 3) return null;
    const text = cleanText(q && q.q, '').slice(0, 200);
    const why = cleanText(q && q.why, '').slice(0, 240);
    if (!text || !why) return null;
    return { q: text, options, answer, why };
  }).filter(Boolean).slice(0, 3);
  if (clean.length < 3) return res.status(502).json({ error: "Pip couldn't write a quiz right now. Try again in a minute." });
  res.json({ questions: clean, meta: { model: r.model || MODEL, ms: Date.now() - t0 } });
});

const limitTeachBack = makeLimiter(10);
const limitAsk = makeLimiter(15);

app.post('/api/teachback', limitTeachBack, userTeachBack, async (req, res) => {
  const body = req.body || {};
  const topicText = cleanTopic(body.topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  const content = stripInjection(String(body.content || '')).slice(0, 4000);
  const rawExplanation = String(body.explanation || '').trim();
  const explanation = cleanText(stripInjection(rawExplanation), '').slice(0, 800);
  if (explanation.length < 15) return res.status(400).json({ error: rawExplanation.length >= 15 ? 'Keep your explanation about the lesson.' : 'Write a bit more first.' });
  if (!hasFireworksKey()) return res.status(502).json({ error: "Pip can't check that right now. Try again in a minute." });
  const t0 = Date.now();
  const r = await chatJSONWithRetry([
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content: `A learner just read this lesson about "${topicText}". Here is the lesson content:\n${content || '(no content provided — use well-known facts about the topic)'}\n\nThe learner explained it in their own words:\n"${explanation}"\n\nGrade how well they understood it using ONLY the lesson. Be generous with wording but strict about misconceptions. Return JSON: {"score": 0-3, "verdict": "got it"|"almost"|"missed", "right": [1-3 short points they got right], "missing": [1-3 key ideas or misconceptions to fix, empty if perfect], "correction": "one friendly sentence fixing the biggest gap, empty if perfect"}. No emojis. Short sentences. Be specific to the lesson, not generic praise.` },
  ], { temperature: 0.4 });
  const d = r.data && typeof r.data === 'object' ? r.data : null;
  if (!d) return res.status(502).json({ error: "Pip couldn't check that right now. Try again in a minute." });
  const score = Number(d.score);
  if (!Number.isInteger(score) || score < 0 || score > 3) return res.status(502).json({ error: "Pip couldn't check that right now. Try again in a minute." });
  const verdictRaw = String(d.verdict || '').toLowerCase().trim();
  const verdict = ['got it', 'almost', 'missed'].includes(verdictRaw) ? verdictRaw : (score === 3 ? 'got it' : score === 2 ? 'almost' : 'missed');
  const strList = (v) => (Array.isArray(v) ? v.map(x => stripAiFormatting(cleanText(x, '')).slice(0, 160)).filter(Boolean).slice(0, 3) : []);
  const result = {
    score,
    verdict,
    right: strList(d.right),
    missing: strList(d.missing),
    correction: stripAiFormatting(cleanText(d.correction, '')).slice(0, 240),
  };
  res.json({ result, meta: { model: r.model || MODEL, ms: Date.now() - t0 } });
});

app.post('/api/ask', limitAsk, userAsk, async (req, res) => {
  const body = req.body || {};
  const topicText = cleanTopic(body.topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  const mode = ['theory', 'skill', 'surprise'].includes(body.mode) ? body.mode : 'skill';
  const content = stripInjection(String(body.content || '')).slice(0, 4000);
  const rawQuestion = String(body.question || '').trim();
  const question = cleanText(stripInjection(rawQuestion), '').slice(0, 300);
  if (!question) return res.status(400).json({ error: rawQuestion ? 'Keep your question about the lesson.' : 'Type a question first.' });
  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(-6)
    .map(h => ({
      role: h && h.role === 'assistant' ? 'assistant' : 'user',
      content: cleanText(stripInjection(String((h && h.content) || '')), '').slice(0, 600),
    }))
    .filter(h => h.content);
  if (!hasFireworksKey()) return res.status(502).json({ error: "Pip can't answer right now. Try again in a minute." });
  const t0 = Date.now();
  const historyText = history.map(h => (h.role === 'assistant' ? 'Pip: ' : 'User: ') + h.content).join('\n');
  const r = await chatJSONWithRetry([
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content: `You are answering follow-up questions from a learner who just finished this lesson about "${topicText}" (${mode} mode). Lesson content:\n${content || '(no content provided — use well-known facts about the topic)'}\n\nAnswer using the lesson first. If the lesson does not cover it, say so briefly, then still give a short useful answer. Reply in the same language the learner used. If the question asks for anything dangerous or illegal, refuse in one sentence and steer back to the lesson. 2-4 short sentences, casual, specific. Plain text only: no markdown, no bullet lists, no emojis, no links.\n${historyText ? 'Conversation so far:\n' + historyText + '\n' : ''}New question: "${question}"\n\nReturn JSON: {"answer": "..."}` },
  ], { temperature: 0.5 });
  const answer = stripAiFormatting(cleanText(r.data && r.data.answer, '')).slice(0, 800);
  if (!answer) return res.status(502).json({ error: "Pip couldn't answer that. Try again in a minute." });
  res.json({ answer, meta: { model: r.model || MODEL, ms: Date.now() - t0 } });
});

// Surprise Me cliché filter: reject bar-bet / classroom-demo ideas even if the AI slips them through
const SURPRISE_CLICHE_RE = /\b(fork\b[^.]*\btoothpick|toothpick\b[^.]*\bfork|balance a fork|coin\b[^.]*\bknuckle|roll(?:ing)? a coin|spin(?:ning)? (?:a |an )?(?:coin|egg)|rubber pencil|paper (?:airplane|plane|crane|mache)|egg in a bottle|egg drop|baking soda (?:and vinegar|volcano)|mentos|diet coke|invisible ink|lemon[- ]juice ink|homemade slime|make slime|play-?dough|fingerprint\b[^.]*\b(?:cocoa|powder|tape)|lift (?:a |your )?fingerprint|light[- ]?(?:trails|paint(?:ing)?)|glow[- ]in[- ]the[- ]dark|glow stick|lava lamp|bottle rocket|salt crystal|soap bubble|tie[- ]dye|friendship bracelet|origami|card trick|deck of cards|three[- ]cup|shell game|ball and cup|cup and ball|spring (?:a |the )?deck|riffle shuffle|shuffle (?:a |the )?deck)\b/i;

// Vague 'both are <broad category>' edge labels are rejected — edges must name a specific shared mechanism
const GENERIC_EDGE_RE = /\b(finger dexterity|dexterity|close-?up|small object|perform for a|require[sd]? practice|need[sd]? practice|use your hands|sleight of hand|both are (fun |quick |simple |easy )?(tricks?|skills?|activities|hobbies|games?|moves?)|both involve (tricks?|skills?|magic)|both (are|use) (deck|card)s?[- ]?(handling|tricks?)|card tricks?|party tricks?)\b/i;

app.post('/api/knowledge-graph', limitGraph, userGraph, async (req, res) => {
  const raw = Array.isArray(req.body && req.body.topics) ? req.body.topics : [];
  const seen = new Set();
  const topics = [];
  for (const t of raw) {
    const c = cleanTopic(typeof t === 'string' ? t : '');
    if (!c || !hasWordChars(c)) continue;
    const k = c.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    topics.push(c.slice(0, 80));
    if (topics.length >= 20) break;
  }
  if (topics.length < 2) return res.status(400).json({ error: 'Need at least 2 topics to draw a web.' });
  const hash = topicsHash(topics);
  const cache = readKnowledgeCache();
  const hit = cache[hash];
  if (hit && Array.isArray(hit.nodes) && Array.isArray(hit.edges) && Date.now() - (hit.ts || 0) < 7 * 24 * 60 * 60 * 1000) {
    return res.json({ clusterTheme: hit.clusterTheme || '', nodes: hit.nodes, edges: hit.edges, leftOut: typeof hit.leftOut === 'number' ? hit.leftOut : 0, cached: true, meta: { model: 'cache', ms: 0 } });
  }
  if (!hasFireworksKey()) return res.status(502).json({ error: "Pip couldn't map your topics right now." });
  const t0 = Date.now();
  const r = await chatJSONWithRetry([
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content:
      `The learner has studied these topics: ${topics.map(t => `"${t}"`).join(', ')}.\n\nYour job: find the LARGEST cluster of topics that are genuinely related, and connect them with edges that state a SPECIFIC, real connection.\n\nWHAT COUNTS AS RELATED: the two topics share a concrete mechanism, principle, technique, tool or method that you can name — the same lock-pin design, the same card force, the same optical effect, the same chemical reaction, the same skill drill.\n\nEDGE RULES (strict):\n- The edge label MUST name the specific shared thing (e.g. "both use the Gilbreath principle", "both rely on the same pin-tumbler mechanism", "both need the same finger-roll grip"). 6-10 words, plain and factual.\n- NEVER connect two topics just because they are in the same broad category or use similar body parts. BANNED labels (do not write anything like these): "both are quick close-up tricks", "both are tricks you perform for a mark", "both train finger dexterity", "both are deck-handling tricks", "both use sleight of hand", "both require practice", "both use your hands", "both are small-object tricks", "both are fun skills". If that is the only thing two topics share, there is NO edge.\n- Before keeping an edge, test: would an expert in the field agree these two topics genuinely share that exact thing? If you are unsure or would have to stretch, DROP the edge.\n- Only keep topics that connect through at least one strong edge. A tight 2-3 topic cluster beats a loose 4-topic one. If two topics share nothing specific, leave one of them out (count it in leftOut).\n- Do NOT invent a connection based on guessing what a topic means from its title. If a topic's actual content is unclear from its title, do not connect it.\n- If NO pair shares a specific mechanism, return the 3 most interesting topics as isolated nodes with zero edges.\n\nAlso:\n- clusterTheme: 2-4 word label for what genuinely ties the cluster together (must be specific, not "Fun Skills").\n- Node labels: keep the full topic name, short (<= 24 chars) and clear; id is a lowercase slug (letters, digits, dashes). No emojis.\n- leftOut: how many saved topics were not included in the cluster.\n\nReturn JSON:\n{"clusterTheme": "Lock Picking Mechanics", "nodes": [{"id":"...","label":"..."}], "edges": [{"from":"...","to":"...","label":"..."}], "leftOut": 5}` },
  ]);
  const rawNodes = Array.isArray(r.data && r.data.nodes) ? r.data.nodes : [];
  const nodes = [];
  const ids = new Set();
  for (const n of rawNodes) {
    const id = slugifyId(n && n.id);
    const label = cleanText(n && n.label, '').slice(0, 32);
    if (!id || !label || ids.has(id)) continue;
    ids.add(id);
    nodes.push({ id, label, kind: n && n.kind === 'theory' ? 'theory' : 'skill' });
    if (nodes.length >= 8) break;
  }
  const rawEdges = Array.isArray(r.data && r.data.edges) ? r.data.edges : [];
  const edges = [];
  const seenEdges = new Set();
  for (const e of rawEdges) {
    const from = slugifyId(e && e.from);
    const to = slugifyId(e && e.to);
    const label = cleanText(e && e.label, '').slice(0, 70);
    if (!ids.has(from) || !ids.has(to) || from === to || !label) continue;
    if (GENERIC_EDGE_RE.test(label)) continue; // reject vague "both are X tricks" links
    const key = [from, to].sort().join('|');
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);
    edges.push({ from, to, label });
    if (edges.length >= 14) break;
  }
  if (nodes.length < 1) return res.status(502).json({ error: "Pip couldn't map your topics right now." });
  // a cluster should be connected: if any edges exist, drop nodes that ended up with no edges
  if (edges.length) {
    const linked = new Set();
    edges.forEach(e => { linked.add(e.from); linked.add(e.to); });
    const keptNodes = nodes.filter(n => linked.has(n.id));
    if (keptNodes.length) {
      const keptIds = new Set(keptNodes.map(n => n.id));
      nodes.length = 0; nodes.push(...keptNodes);
      for (let i = edges.length - 1; i >= 0; i--) if (!keptIds.has(edges[i].from) || !keptIds.has(edges[i].to)) edges.splice(i, 1);
    }
  }
  const clusterTheme = cleanText(r.data && r.data.clusterTheme, '').slice(0, 60);
  const rawLeft = Number(r.data && r.data.leftOut);
  const leftOut = Number.isInteger(rawLeft) && rawLeft >= 0 ? Math.min(rawLeft, Math.max(0, topics.length - nodes.length)) : Math.max(0, topics.length - nodes.length);
  cache[hash] = { ts: Date.now(), clusterTheme, nodes, edges, leftOut };
  const keys = Object.keys(cache);
  if (keys.length > 30) {
    keys.sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0));
    keys.slice(0, keys.length - 30).forEach(k => delete cache[k]);
  }
  writeKnowledgeCache(cache);
  res.json({ clusterTheme, nodes, edges, leftOut, cached: false, meta: { model: r.model || MODEL, ms: Date.now() - t0 } });
});

app.post('/api/connections', limitConnections, userConnections, async (req, res) => {
  const topicText = cleanTopic(req.body && req.body.topic);
  if (!topicText || !hasWordChars(topicText)) return res.status(400).json({ error: 'Topic is required.' });
  if (!hasFireworksKey()) return res.status(502).json({ error: 'No connections right now.' });
  const t0 = Date.now();
  const r = await chatJSONWithRetry([
    { role: 'system', content: MASTER_SYSTEM_PROMPT },
    { role: 'user', content: `The learner just studied "${topicText}". Suggest 3 related topics worth learning next that connect to it. Return JSON: {"connections":[{"topic":"2-5 word topic name","why":"one short sentence on how it connects"}]}. Rules: each topic is a real, learnable thing (skill or knowledge); genuinely connected to "${topicText}"; no emojis; why <= 16 words; don't repeat "${topicText}".` },
  ]);
  const list = Array.isArray(r.data && r.data.connections) ? r.data.connections : [];
  const clean = list.map(c => ({ topic: cleanTopic(c && c.topic), why: cleanText(c && c.why, '').slice(0, 120) }))
    .filter(c => c.topic && c.why && c.topic.toLowerCase() !== topicText.toLowerCase()).slice(0, 3);
  if (!clean.length) return res.status(502).json({ error: 'No connections right now.' });
  res.json({ connections: clean, meta: { model: r.model || MODEL, ms: Date.now() - t0 } });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// async route errors -> JSON instead of Express's HTML 500 page
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('Route error:', req.path, err && err.message);
  res.status(500).json({ error: 'Something went wrong on our side.' });
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

if (require.main === module) {
  app.listen(PORT, () => {
    // a dev machine without a YouTube key shares KV with production, so it must not write videoless daily picks
    const canMakeDaily = Boolean((process.env.YOUTUBE_API_KEY || process.env.YOUTUBE_APIKEY || '').trim());
    if (canMakeDaily) {
      ensureDailyPicks();
      setInterval(ensureDailyPicks, 60 * 60 * 1000); // hourly check covers midnight rollover
    }
    if (!hasFireworksKey()) console.warn('WARNING: FIREWORKS_API_KEY is missing from .env — AI calls will fall back to built-in picks.');
    if (!canMakeDaily) console.warn('WARNING: YOUTUBE_API_KEY is missing from .env — video search is unavailable.');
    console.log(`Discovia running at http://localhost:${PORT}`);
  });
}

// export the Express app as the default (Vercel needs a function/server export), with helpers attached as properties
module.exports = Object.assign(app, { app, buildPackage, readDaily, writeDaily, generateDailyPick, repairDailyEntry, localDateStr, getCachedPackage, setCachedPackage, packageCacheKey, KV_ENABLED, kvGet, kvSet, readCacheLatest, writeCacheFresh, DAILY_PICK_POOL });
