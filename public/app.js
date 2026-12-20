/* Discovia front-end: icons, router, all views. Period-correct vanilla JS. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ icons (unchanged pixel art)
  const colors = { k:'#111', w:'#fff', r:'#d61f1f', o:'#ff9a1f', y:'#ffd500', g:'#2f9e27', l:'#8fe04a', b:'#1f5fd0', c:'#9fd4ff', n:'#8a5a2b', s:'#aab', v:'#1b2a6b', p:'#ff7fc8', m:'#dfe3ea', d:'#4a4a5a' };
  const icons = {
    cards:   ['......kkkkkkkkk.','......kbbbbbbbk.','......kbwbwbwbk.','......kbbbbbbbk.','.kkkkkkkkkbbbbk.','.krwwwwwwkbwbwk.','.kwrrwrrwkwbwbk.','.krrrrrrrkbwbwk.','.krrrrrrrkwbwbk.','.kwrrrrrwkbwbwk.','.kwwrrrwwkbbbbk.','.kwwwwwwwkkkkkk.','.kwwwwwwwk......','.kwwwwwwwk......','.kwwwwwwrk......','.kkkkkkkkk......'],
    plane:   ['................','..............kk','...........kkkk.','.........kkwwk..','......kkkwwwk...','....kkwwwwwkk...','.kkkwwwwwwkk....','.kkwwwwwwkck....','...kkwwwkck.....','.....kwkcck.....','......kcck......','.......kck......','.......kk.......','.......kk.......','................','................'],
    lock:    ['................','........kkkk....','.......kmmmmk...','......km....mk..','......km....mk..','......km........','......km........','.....kkkkkkkkkk.','.....kyyyyyyyyk.','rrrr.kyydkyyyyk.','rrrrdddddkkyyyk.','rrrr.kyyykkyyyk.','...ddddddkyyyyk.','...d.kooooooook.','...d.kkkkkkkkkk.','................'],
    morse:   ['.kkkkkkkkkkkkkk.','kwwwwwwwwwwwwwwk','kwwwwwwwwwwwwwwk','kwrrwkkkkkkwrrwk','kwrrwkkkkkkwrrwk','kwwwwwwwwwwwwwwk','kwwwwwwwwwwwwwwk','kwkkkkkkwrrwrrwk','kwkkkkkkwrrwrrwk','kwwwwwwwwwwwwwwk','kwwwwwwwwwwwwwwk','kwrrwrrwkkkkkkwk','kwrrwrrwkkkkkkwk','kwwwwwwwwwwwwwwk','kwwwwwwwwwwwwwwk','.kkkkkkkkkkkkkk.'],
    whistle: ['............rr..','......bb....r.r.','......b.b...r.r.','......b.b...r...','......b...rrr...','....bbb...rrr...','....bbb.........','.....kkkkkk....k','....kyyyyyyk....','...kywwyyyyyk..k','.kkkywyykkyyk...','kyyyyyyyykkyykk.','kyyyyyyyyyyyyk..','kkkkkkkyyyyyyk..','......kyyyyyk...','.......kkkkk....'],
    pawn:    ['.......kkkk.....','......kmdddk....','.....kmddddk....','.....kmddddk....','......kmddk.....','.......kdk......','......kmddk.....','.....kkmddkk....','......kmddk.....','.....kmdddk.....','....kmddddddk...','...kmdddddddk...','..kkkkkkkkkkkk..','..kmdddddddddk..','..kkkkkkkkkkkk..','................'],
    origami: ['................','.......kk.......','......kwck......','.....kwwcck.....','....kwwwccck....','...kwwwwcccck...','..kwwwwwccccck..','.kwwwwwwcccccck.','kkkkkkkkkkkkkkkk','.kppppppppppppk.','..kppppppppppk..','...kkkkkkkkkk...','................','.bb..bb..bb..bb.','...bb..bb..bb...','................'],
    planet:  ['.kkkkkkkkkkkkkk.','kvvvvvvvvvvvvvvk','kvvvyvvvvvvyvwvk','kvvyvvvvvwyyyvvk','kvyyvvvvvvvyvvvk','kvyyvvvvvvvvvvvk','kvvyyvvvvvwvvwvk','kvvvyyvvvvvvvvvk','kvvvvvvvvvvvvvvk','kvwvvvvvvoooovvk','kvvvvvvvvoooovvk','kvvvvvyyyyyyyyyk','kvvvvvvyyyyyyyvk','kvvvvvwvvoooovvk','kvvvvvvvvvvvvvvk','.kkkkkkkkkkkkkk.'],
    pip:     ['................','..kk.....kk.....','.kllk...kllk....','.klllk.klllk....','..kkllklkkk.....','......kk........','....kkkkkk......','...kooooook.....','..koowkoowkk....','..kookkookkk....','..kooooooook....','..kokrrrrkok....','..koookkoook....','...kooooook.....','....kkkkkk......','....k....k......'],
    balls:  ['.....kk.....','....krrk....','....krrk....','.....kk.....','..........', '.kk......kk.','kbbk....kyyk','kbbk....kyyk','.kk......kk.'],
    knot:   ['............','..nnn..nnn..','.n...nn...n.','.n...nn...n.','..nnnnnnnn..','.....nn.....','....n..n....','...n....n...','..n......n..'],
    pencil: ['.........kk.','........krrk','.......ksrk.','......kyyk..','.....kyyk...','....kyyk....','...kyyk.....','..kwyk......','..kwk.......','..kk........'],
    board:  ['............','............','k..........k','kkkkkkkkkkkk','.kooooooook.','..kkkkkkkk..','..ww....ww..','..kk....kk..'],
    star:   ['.....k......','....kyk.....','....kyk.....','kkkkyyykkkk.','.kyyyyyyyk..','..kyyyyyk...','..kyykyyk...','.kyk...kyk..','.kk.....kk..'],
    bank:   ['.....kk.....','...kkwwkk...','.kkwwwwwwkk.','kkkkkkkkkkkk','.wk.wk.wk.wk','.wk.wk.wk.wk','.wk.wk.wk.wk','kkkkkkkkkkkk','kssssssssssk'],
    crane:  ['............','..........k.','.....k...kwk','....kwk..kk.','....kwwk.k..','k...kwwwkk..','kkkkwwwwk...','.kwwwk......','..kkkkk.....'],
    hammer: ['..kkkkkk....','.ksssssskk..','.ksssssskk..','..kkkkkk....','....knk.....','....knk.....','....knk.....','....knk.....','....kkk.....'],
    book:   ['..kkkkkkkk..','.krrrrrrrrk.','.krwwwwwwrk.','.krrrrrrrrk.','.krrrrrrrrk.','.krrrrrrrrk.','.kkkkkkkkkk.','.kwwwwwwwwk.','..kkkkkkkkk.'],
    die:    ['.kkkkkkkkk..','kwwwwwwwwwk.','kwkkwwwkkwk.','kwkkwwwkkwk.','kwwwwkkwwwk.','kwwwwkkwwwk.','kwkkwwwkkwk.','kwkkwwwkkwk.','kwwwwwwwwwk.','.kkkkkkkkk..'],
    tree:   ['.....kkkk.....','...kkllllkk...','..kllllllllk..','.kllllllllllk.','.kllllllllllk.','..kllllllllk..','...kkknnkkk...','......nn......','......nn......','.....knnk.....','....kknnkk....'],
    note:   ['....kkkkkkkk..','....kbbbbbbk..','....kbbbbbbk..','....kbbbbbbk..','....kbbbbbbk..','....kbkkkkbk..','....kbk..kbk..','..kkkbk..kbk..','.kbbbbk..kbk..','kbbbbbk..kbbbk','kbbbbbk..kbbbk','.kkkkk....kkkk'],
    flask:  ['.....kkkk.....','.....k..k.....','....k....k....','....k....k....','...k......k...','...k......k...','..k........k..','..k..cccc..k..','.k..cccccc..k.','.k.cccccccc.k.','k.cccccccccc.k','k.cccccccccc.k','k.cccccccccc.k','.kkkkkkkkkkkk.'],
    pot:    ['..k........k..','...k......k...','..k........k..','....kkkkkk....','...kwwwwwwk...','..kkkkkkkkkk..','.kssssssssssk.','.kssssssssssk.','.kssssssssssk.','.kssssssssssk.','.kssssssssssk.','..kkkkkkkkkk..','...k......k...'],
    bubble: ['.kkkkkkkkkkkk.','kwwwwwwwwwwwwk','kwwbbwwbbwwwwk','kwwbbwwbbwwwwk','kwwwwwwwwwwwwk','kwwwwwwwwwwwwk','kkkkkkkkkkkkkk','.kwwk.........','..kk..........'],
    paw:    ['..kk....kk....','.kppk..kppk...','.kppk..kppk...','..kk....kk....','...kk..kk.....','..kppkkppk....','.kppppppppk...','.kppppppppk...','..kppppppk....','...kkkkkk.....'],
    hourglass: ['kkkkkkkkkkkkkk','knnnnnnnnnnnnk','.kkkkkkkkkkkk.','..kyyyyyyyyk..','...kyyyyyyk...','....kyyyyk....','.....kyyk.....','....k....k....','...k......k...','..k..yyyy..k..','.kkkkkkkkkkkk.','knnnnnnnnnnnnk','kkkkkkkkkkkkkk'],
    calculator: ['.kkkkkkkkkkkk.','kmmmmmmmmmmmmk','kwwwwwwwwwwwwk','kmmmmmmmmmmmmk','kmmbbkmmbbkmmk','kmmbbkmmbbkmmk','kmmmmmmmmmmmmk','kmmbbkmmbbkmmk','kmmbbkmmbbkmmk','kmmmmmmmmmmmmk','.kkkkkkkkkkkk.'],
    camera: ['......kkkk....','.....kssssk...','.kkkkkkkkkkkk.','kssssssssssssk','kssskkkkkksssk','ksskkwwwwkkssk','ksskwbbbbwkssk','ksskwbbbbwkssk','ksskkwwwwkkssk','kssskkkkkksssk','kssssssssssssk','.kkkkkkkkkkkk.'],
    flower: ['....kkkk......','...kppppk.....','..kppppppk....','..kppyyppk....','..kppppppk....','...kppppk.....','....kggk......','....kggk......','..kkkggk......','.kllllgk......','..kkkggk......','....kggk......','....kggk......','...kkggkk.....','..knnnnnnk....'],
    heart:  ['..kkkk..kkkk..','.krrrrkkrrrrk.','krrrrrrrrrrrrk','krrrrrrrrrrrrk','krrrrrrrrrrrrk','.krrrrrrrrrrk.','..krrrrrrrrk..','...krrrrrrk...','....krrrrk....','.....krrk.....','......kk......'],
    trophy: ['kkkkkkkkkkkkkk','kyyyyyyyyyyyyk','kkkyyyyyyyykkk','kykyyyyyyyykyk','kykyyyyyyyykyk','kyykyyyyyykyyk','kkkkyyyyyykkkk','...kyyyyyyk...','....kyyyyk....','.....kyyk.....','....kkyykk....','...knnnnnnk...','..knnnnnnnnk..','..kkkkkkkkkk..'],
    mushroom: ['.....kkkkkk.....','...kkrrrrrrkk...','..krrwwrrwwrrk..','.krrrwwrrwwrrrk.','.krrrrrrrrrrrrk.','krrwwrrrrrrwwrrk','krrwwrrrrrrwwrrk','krrrrrrrrrrrrrrk','.kkkkkwwwwkkkkk.','.....kwwwwk.....','.....kwwwwk.....','.....kwsswk.....','.....kwsswk.....','....kkwwwwkk....','....kssssssk....','.....kkkkkk.....'],
    dna:    ['..kk........kk..','..kbk......krk..','...kbk....krk...','....kbkkkkrk....','....kbyyyyk.....','....kbk..krk....','...kbk....krk...','..kbkkkkkkkrk...','..kbk......krk..','...kbk....krk...','....kbkkkkrk....','....kbyyyyk.....','....kbk..krk....','...kbk....krk...','..kbk......krk..','..kk........kk..'],
    brain:  ['...kkkkkkkkkk...','..kppppkkppppk..','.kpppppkpkppppk.','.kpppppkpkppppk.','kppppdppkppdpppk','kppdppppkppppdpk','kpppppppkppppppk','kppdppppkppdpppk','kpppppppkppppppk','.kppdpppkppdppk.','.kppppppkpppppk.','..kppppkkppppk..','...kkkkkkkkkk...','.......kk.......','.......kk.......','......kkkk......'],
    computer: ['kkkkkkkkkkkkkk','kmmmmmmmmmmmmk','kmmmmmmmmmmmmk','kmmbbbbbbbbmmk','kmmbcwwwwcbmmk','kmmbcwwwwcbmmk','kmmbcwwwwcbmmk','kmmbbbbbbbbmmk','kmmmmmmmmmmmmk','kkkkkkkkkkkkkk','.....kmmk.....','.....kmmk.....','...kkmmmmkk...','..kmmmmmmmmk..'],
    map:    ['.kkkkkkkkkkkk.','kggggggwcccbck','kggggggwccccbk','kgwggggwcccbbk','kgwwgggwccbbbk','kggggggwcccbck','kggggggwcccbbk','kggwwggwccbbbk','kggggggwcccbck','kwgggggwcccbbk','kwwggggwccbbbk','.kkkkkkkkkkkk.'],
    pill:   ['...kkkkkk...','..kwwwwwwk..','.kwwwwwwwwk.','kwwwwwwrrrrk','kwwwwwrrrrrk','kwwwwrrrrrrk','kwwwrrrrrrrk','.kwrrrrrrrk.','..krrrrrrk..','...kkkkkk...'],
    sign:   ['...k.k.k.k....','..kokokokok...','..kokokokok...','..kokokokok...','.kkkoooooookk.','kooooooooooook','.koooooooooook','..kooooooooook','...kooooooook.','....kkkkkkkk..'],
    thumb:  ['...kk.......','..kook......','..kook......','..kookkkk...','..koooooook.','kkkoooooook.','kbbkoooooook','kbbkoooooook','kbbkoooooook','.kkkooooook.','....kkkkkk..'],
  };
  function renderIcons(root) {
    for (const slot of (root || document).querySelectorAll('[data-icon]')) {
      if (slot.dataset.rendered) continue;
      const rows = icons[slot.dataset.icon], size = slot.dataset.size || 30;
      if (!rows) continue;
      const width = Math.max(...rows.map(r => r.length)), side = Math.max(width, rows.length);
      const rects = rows.flatMap((row, y) => [...row].map((ch, x) => colors[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[ch]}"/>` : '')).join('');
      slot.innerHTML = `<svg class="px" width="${size}" height="${size}" viewBox="${(width-side)/2} ${(rows.length-side)/2} ${side} ${side}" aria-hidden="true">${rects}</svg>`;
      slot.dataset.rendered = '1';
    }
  }

  // ------------------------------------------------------------------ small helpers
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const statusEl = $('#status');
  function setStatus(text) { if (statusEl) statusEl.textContent = text; }

  const TIME_LABEL = { '15m': '15 min', '30m': '30 min', '1h': '1 hour', weekend: 'Weekend', ongoing: 'Ongoing' };
  const TIME_SECONDS = { '15m': 15 * 60, '30m': 30 * 60, '1h': 60 * 60, weekend: 45 * 60, ongoing: 20 * 60 };
  const MODE_LABEL = { skill: 'Skill', theory: 'Theory', surprise: 'Surprise Me!' };

  const SYNC_KEYS = ['discovia_sessions', 'discovia_cards', 'discovia_quota'];
  let syncingRemote = false;
  let pushTimer = null;
  function storeGet(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { return false; }
    if (!syncingRemote && SYNC_KEYS.indexOf(key) >= 0) scheduleStatePush();
    return true;
  }
  // daily usage quotas (reset at local midnight)
  const QUOTA_LIMITS = { suggestions: 30, packages: 10 };
  function quotaDateKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // owner testing mode: opening the site with ?owner=KEY asks the server to verify the key and set an owner cookie;
  // the key itself is never stored in client code
  function isOwner() {
    try { return /(?:^|;\s*)discovia_owner=1(?:;|$)/.test(document.cookie || ''); } catch { return false; }
  }
  (function detectOwner() {
    try {
      const m = /[?&]owner=([^&#]+)/.exec(location.search || '');
      if (m) {
        fetch('/api/owner?key=' + encodeURIComponent(decodeURIComponent(m[1])))
          .then(r => r.ok ? r.json() : null)
          .then(j => {
            if (j && j.owner) {
              try { history.replaceState(null, '', location.pathname + location.hash); } catch { /* ignore */ }
              location.reload();
            }
          })
          .catch(() => {});
      }
    } catch { /* ignore */ }
  })();
  function getQuota() {
    const q = storeGet('discovia_quota', null);
    const today = quotaDateKey();
    if (q && q.date === today) return { date: today, suggestions: Number(q.suggestions) || 0, packages: Number(q.packages) || 0 };
    return { date: today, suggestions: 0, packages: 0 };
  }
  function bumpQuota(key) {
    if (isOwner()) return;
    const q = getQuota();
    q[key] = (q[key] || 0) + 1;
    storeSet('discovia_quota', q);
  }
  function quotaLeft(key) {
    if (isOwner()) return 999999;
    return Math.max(0, (QUOTA_LIMITS[key] || 0) - (getQuota()[key] || 0));
  }
  // Titles shown/learned are remembered across visits so the same idea (e.g. the 1089 trick) never comes back for this user
  function rememberShown(titles) {
    const arr = Array.isArray(titles) ? titles : [titles];
    arr.forEach(t => { if (t) state.shownTitles.push(String(t)); });
    const seen = new Set();
    const out = [];
    for (let i = state.shownTitles.length - 1; i >= 0; i--) {
      const k = String(state.shownTitles[i] || '').toLowerCase().trim();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.unshift(state.shownTitles[i]);
    }
    state.shownTitles = out.slice(-300);
    storeSet('discovia_seen_sug', state.shownTitles);
  }
  function excludeListForSuggestions() {
    const learned = (storeGet('discovia_sessions', []) || []).map(x => x && x.topic).filter(Boolean);
    const seen = new Set();
    const out = [];
    state.shownTitles.concat(learned).forEach(t => {
      const k = String(t || '').toLowerCase().trim();
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(String(t));
    });
    return out.slice(-150);
  }
  function rememberSuggestions(list) {
    if (!Array.isArray(list) || !list.length) return;
    const bank = storeGet('discovia_sug_bank', []);
    const byTitle = new Map();
    (Array.isArray(bank) ? bank : []).forEach(s => { if (s && s.title) byTitle.set(String(s.title).toLowerCase(), s); });
    list.forEach(s => { if (s && s.title) byTitle.set(String(s.title).toLowerCase(), s); });
    storeSet('discovia_sug_bank', Array.from(byTitle.values()).slice(-40));
  }
  function unusedSuggestions() {
    const bank = storeGet('discovia_sug_bank', []);
    const sessions = storeGet('discovia_sessions', []);
    const learned = new Set((Array.isArray(sessions) ? sessions : []).map(s => String((s && s.topic) || '').toLowerCase()));
    const shown = new Set((state.shownTitles || []).map(t => String(t).toLowerCase()));
    return (Array.isArray(bank) ? bank : []).filter(s => s && s.title && !learned.has(s.title.toLowerCase()) && !shown.has(s.title.toLowerCase()));
  }
  function removeSession(session) {
    const sessions = storeGet('discovia_sessions', []);
    const rest = sessions.filter(x => x && x.id !== session.id);
    const ok = storeSet('discovia_sessions', rest);
    if (ok) session.saved = false;
    return ok;
  }
  function getUsername() {
    let name = '';
    try { name = localStorage.getItem('discovia_username') || ''; } catch { name = ''; }
    if (name) return name;
    const adjectives = ['Cosmic', 'Pixel', 'Turbo', 'Neon', 'Cyber', 'Hyper', 'Curious', 'Lucky', 'Sneaky', 'Fuzzy', 'Speedy', 'Mighty', 'Tiny', 'Clever', 'Lazy', 'Brave', 'Chill', 'Zippy', 'Jolly', 'Funky'];
    const nouns = ['Penguin', 'Panda', 'Wizard', 'Llama', 'Raccoon', 'Fox', 'Otter', 'Parrot', 'Gecko', 'Turtle', 'Hamster', 'Falcon', 'Badger', 'Koala', 'Moth', 'Squid', 'Frog', 'Owl', 'Newt', 'Crab'];
    name = adjectives[Math.floor(Math.random() * adjectives.length)] + nouns[Math.floor(Math.random() * nouns.length)];
    try { localStorage.setItem('discovia_username', name); } catch { /* storage full or disabled */ }
    return name;
  }
  let USERNAME = getUsername();
  // ask the server to claim this nickname for this browser; if someone else already has it, we get a fresh one
  async function ensureUniqueUsername() {
    try {
      const res = await fetch('/api/me/name', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: USERNAME }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.username && data.username !== USERNAME) {
        USERNAME = data.username;
        try { localStorage.setItem('discovia_username', USERNAME); } catch { /* ignore */ }
        const el = $('#my-username');
        if (el) el.textContent = USERNAME;
        route(); // refresh views that show the name
      }
    } catch { /* offline: keep the local nickname */ }
  }
  // per-user state sync with Supabase, keyed by the nickname given to the user
  function localStateSnapshot() {
    return {
      sessions: storeGet('discovia_sessions', []),
      cards: storeGet('discovia_cards', []),
      quota: storeGet('discovia_quota', null),
    };
  }
  function mergeById(remote, local) {
    const out = [];
    const seen = new Set();
    const add = (x) => { if (x && x.id && !seen.has(x.id)) { seen.add(x.id); out.push(x); } };
    (Array.isArray(remote) ? remote : []).forEach(add);
    (Array.isArray(local) ? local : []).forEach(add);
    return out;
  }
  function scheduleStatePush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; pushStateToServer(); }, 1200);
  }
  async function pushStateToServer() {
    try {
      await fetch('/api/me/state', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: USERNAME, state: localStateSnapshot() }),
      });
    } catch { /* offline: local storage still has it */ }
  }
  async function pullStateFromServer() {
    try {
      const res = await fetch('/api/me/state?name=' + encodeURIComponent(USERNAME));
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.enabled) return;
      if (!data.state) { pushStateToServer(); return; }
      const remote = data.state;
      const local = localStateSnapshot();
      const mergedSessions = mergeById(remote.sessions, local.sessions);
      const mergedCards = mergeById(remote.cards, local.cards);
      let mergedQuota = local.quota;
      if (remote.quota && local.quota) mergedQuota = remote.quota.date >= local.quota.date ? remote.quota : local.quota;
      else mergedQuota = remote.quota || local.quota;
      syncingRemote = true;
      storeSet('discovia_sessions', mergedSessions);
      storeSet('discovia_cards', mergedCards);
      if (mergedQuota) storeSet('discovia_quota', mergedQuota);
      syncingRemote = false;
      try { updateLearnedCountSafe(); } catch { /* ignore */ }
      pushStateToServer();
    } catch { /* offline */ }
  }
  function updateLearnedCountSafe() {
    if (typeof updateLearnedCount === 'function') updateLearnedCount();
  }
  function upsertSession(session) {
    session.saved = true;
    const sessions = storeGet('discovia_sessions', []);
    const i = sessions.findIndex(x => x.id === session.id);
    if (i >= 0) sessions[i] = session; else sessions.push(session);
    const ok = storeSet('discovia_sessions', sessions);
    if (!ok) session.saved = false;
    return ok;
  }

  // ------------------------------------------------------------------ state
  const state = {
    mode: null, time: null, interests: '',
    suggestions: [], sugMeta: null, difficulty: '', handsFree: false,
    topic: '', activeSession: null, pkg: null,
    shownTitles: (function () { const v = storeGet('discovia_seen_sug', []); return Array.isArray(v) ? v : []; })(), dailyPick: null,
    suggestionsLoading: false, pkgLoading: false,
    reqController: null, reqToken: 0, timerHandle: null,
    loadingTimer: null, dotsTimer: null, askHistory: {}, limitNotice: '',
  };
  function cancelRequests() {
    state.reqToken += 1;
    if (state.timerHandle) { clearInterval(state.timerHandle); state.timerHandle = null; }
    if (state.reqController) { try { state.reqController.abort(); } catch { /* ignore */ } state.reqController = null; }
    stopDots();
    state.suggestionsLoading = false;
    state.pkgLoading = false;
  }
  // programmatic view changes update the URL without firing hashchange;
  // only real link clicks go through the router below
  function setHash(hash) {
    try { history.replaceState(null, '', hash); } catch { location.hash = hash; }
  }

  const viewHome = $('#view-home');
  const viewPage = $('#view-page');
  const overlayRoot = $('#overlay-root');

  function setWide(on) {
    const siteEl = $('#site');
    if (siteEl) siteEl.classList.toggle('wide', Boolean(on));
  }
  function clearInterestField() {
    const input = $('#interests');
    if (input) input.value = '';
    state.interests = '';
  }
  function clearModeSelection() {
    state.mode = null;
    state.time = null;
    $$('.mode').forEach(b => b.setAttribute('aria-pressed', 'false'));
    $$('.time').forEach(b => b.setAttribute('aria-pressed', 'false'));
    syncGo();
  }
  function showHome() {
    clearInterestField(); // coming back home always starts with an empty interest box
    clearModeSelection(); // and no mode/time stays selected from the last run
    updateLearnedCount();
    viewHome.hidden = false;
    viewPage.hidden = true;
    viewPage.innerHTML = '';
    stopDots();
    setWide(false);
    fit();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
  }
  function showPage(html) {
    viewHome.hidden = true;
    viewPage.hidden = false;
    viewPage.innerHTML = html;
    renderIcons(viewPage);
    setWide(true); // every page except home lets the content take the right-column space
    fit();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
  }

  // ------------------------------------------------------------------ loading dots
  function startDots(el, base) {
    stopDots();
    let n = 0;
    state.dotsTimer = setInterval(() => {
      n = (n + 1) % 4;
      el.textContent = base + '.'.repeat(n);
    }, 300);
  }
  function stopDots() {
    if (state.dotsTimer) { clearInterval(state.dotsTimer); state.dotsTimer = null; }
    if (state.loadingTimer) { clearInterval(state.loadingTimer); state.loadingTimer = null; }
  }

  // ------------------------------------------------------------------ categories
  const CATEGORIES = [
    { id: 'arts-crafts', name: 'Arts & Crafts', icon: 'pencil', bg: '#FF99CC', accent: '#993366',
      desc: 'Make things with your hands: paper, paint, string and glue.',
      topics: [
        { name: 'Origami', desc: 'Fold paper into birds, boats and boxes.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Card tricks', desc: 'Simple sleight of hand with a normal deck.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Sketching faces', desc: 'Learn proportions and start drawing people.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Knot tying', desc: 'Useful knots for string, rope and shoelaces.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Colour theory', desc: 'Why some colour combinations just work.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Watercolour basics', desc: 'Washes, wet-on-wet and simple landscapes.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Bookbinding', desc: 'Sew and glue your own small notebook.', mode: 'skill', difficulty: 'Intermediate' },
      ] },
    { id: 'outdoors', name: 'Outdoors', icon: 'tree', bg: '#99CC33', accent: '#336633',
      desc: 'Skills for gardens, trails, campsites and the weather.',
      topics: [
        { name: 'Reading a map and compass', desc: 'Find your way without a phone signal.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Starting a campfire', desc: 'Tinder, kindling and safe fire habits.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Plant identification', desc: 'Spot common trees, leaves and wildflowers.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Basic navigation by stars', desc: 'Use the night sky to find north.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Tying camping knots', desc: 'Hitches and loops that actually hold.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Composting at home', desc: 'Turn kitchen scraps into garden soil.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'music', name: 'Music', icon: 'note', bg: '#FFCC00', accent: '#663399',
      desc: 'Rhythm, melody and the instruments you can learn anywhere.',
      topics: [
        { name: 'Whistling', desc: 'Get a clear, steady whistle with two fingers.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Reading sheet music', desc: 'Notes, clefs and how to follow a score.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Basic guitar chords', desc: 'Four chords that open up hundreds of songs.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Clapping rhythms', desc: 'Feel time signatures by clapping along.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How sound becomes music', desc: 'Pitch, harmonics and why instruments differ.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Singing in tune', desc: 'Simple ear-training exercises to find your pitch.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'The blues scale', desc: 'The five-note scale behind a lot of music.', mode: 'theory', difficulty: 'Intermediate' },
      ] },
    { id: 'science', name: 'Science', icon: 'flask', bg: '#66CCFF', accent: '#006666',
      desc: 'Curious about how the world works? Start with a question.',
      topics: [
        { name: 'Why the sky is blue', desc: 'Light, scattering and the atmosphere.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'The phases of the Moon', desc: 'Why the Moon changes shape every night.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'How magnets work', desc: 'Poles, fields and what magnets really attract.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Paper chromatography', desc: 'Separate ink colours with paper and water.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How electricity flows', desc: 'Circuits, voltage and current in plain words.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Cloud spotting', desc: 'Name the clouds and predict the weather.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'DNA in 10 minutes', desc: 'What genes are and how they get copied.', mode: 'theory', difficulty: 'Intermediate' },
      ] },
    { id: 'sports', name: 'Sports', icon: 'trophy', bg: '#9999FF', accent: '#CC6600',
      desc: 'Move a bit better: technique, rules and simple drills.',
      topics: [
        { name: 'Juggling three balls', desc: 'The classic cascade pattern, step by step.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Chess openings', desc: 'A few solid first moves and why they work.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Balance and footwork', desc: 'Simple drills for steadier movement.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Rules of cricket', desc: 'Overs, wickets and how a match is won.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Skipping rope tricks', desc: 'Basic footwork and a few simple tricks.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Stretching basics', desc: 'A short routine to move better every day.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'cooking', name: 'Cooking', icon: 'pot', bg: '#FF9900', accent: '#990000',
      desc: 'Kitchen skills and the science behind a good meal.',
      topics: [
        { name: 'Knife skills', desc: 'Safe chopping and a steady grip.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Brewing good tea', desc: 'Water temperature, timing and leaf amounts.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Baking bread basics', desc: 'Flour, water, yeast and a warm kitchen.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Why caramel turns brown', desc: 'Maillard reactions and sugar chemistry.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Making an omelette', desc: 'The French technique in five minutes.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Balancing flavours', desc: 'Salt, acid, fat and heat in every dish.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Pickling vegetables', desc: 'Quick fridge pickles with vinegar and salt.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'languages', name: 'Languages', icon: 'bubble', bg: '#66CCCC', accent: '#006699',
      desc: 'Words, sounds and shortcuts for learning a new language.',
      topics: [
        { name: 'Morse code', desc: 'Dots, dashes and the most useful letters.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Spanish greetings', desc: 'Say hello, please and thank you with confidence.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'The Greek alphabet', desc: 'Learn the letters used in maths and science.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Sign language basics', desc: 'A handful of everyday signs to get started.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How languages change', desc: 'Why words shift and borrow from each other.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Japanese hiragana', desc: 'The first 46 characters, one row at a time.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Phonetic alphabet', desc: 'Alpha, Bravo, Charlie. Spelling that is heard.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'tech', name: 'Tech', icon: 'computer', bg: '#CCCCFF', accent: '#333333',
      desc: 'How the machines around you work, and how to make them do things.',
      topics: [
        { name: 'How the internet works', desc: 'Packets, addresses and what a browser asks for.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Binary numbers', desc: 'Count in ones and zeroes, then convert back.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Your first line of code', desc: 'Write and run a tiny program in the browser.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How a computer stores files', desc: 'Bits, bytes and why file sizes are what they are.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Keyboard shortcuts', desc: 'Copy, undo and navigate without the mouse.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Basic electronics', desc: 'Build a simple LED circuit safely.', mode: 'skill', difficulty: 'Intermediate' },
      ] },
    { id: 'animals', name: 'Animals', icon: 'paw', bg: '#99CC33', accent: '#664400',
      desc: 'Creatures great and small, and how they live.', topics: [
        { name: 'Bird calls', desc: 'Recognise five common birds by ear.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How bees make honey', desc: 'From flower to hive to jar.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Dog body language', desc: 'What a wag, a yawn and a lick mean.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Tracking animal prints', desc: 'Read tracks in mud, sand and snow.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'How octopuses think', desc: 'Nine brains and a very strange nervous system.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Keeping a houseplant alive', desc: 'Light, water and the most common mistakes.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'history', name: 'History', icon: 'hourglass', bg: '#FFCC99', accent: '#663300',
      desc: 'Stories from the past that explain the present.', topics: [
        { name: 'Ancient Egypt in 15 minutes', desc: 'Pyramids, pharaohs and daily life on the Nile.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'How writing was invented', desc: 'From tally marks to the first alphabets.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'The history of the bicycle', desc: 'Two wheels and a century of change.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Roman roads', desc: 'How engineers built routes that still exist.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'The Silk Road', desc: 'Goods, ideas and diseases that travelled it.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Medieval castles', desc: 'Why they were built the way they were.', mode: 'theory', difficulty: 'Beginner' },
      ] },
    { id: 'math', name: 'Math', icon: 'calculator', bg: '#CCCCFF', accent: '#003399',
      desc: 'Patterns, puzzles and numbers that click into place.', topics: [
        { name: 'Mental arithmetic tricks', desc: 'Multiply big numbers in your head.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'The Fibonacci sequence', desc: 'A simple rule hiding in nature and art.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Prime numbers', desc: 'What they are and why they matter.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Origami geometry', desc: 'Fold angles and shapes without a ruler.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Probability basics', desc: 'Coins, dice and why streaks fool us.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Graph theory puzzles', desc: 'Draw a route without lifting your pencil.', mode: 'skill', difficulty: 'Intermediate' },
      ] },
    { id: 'photography', name: 'Photography', icon: 'camera', bg: '#99CCFF', accent: '#333366',
      desc: 'Take better pictures with any camera you already own.', topics: [
        { name: 'The rule of thirds', desc: 'Simple framing that makes photos pop.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Understanding exposure', desc: 'Aperture, shutter speed and ISO explained.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Taking photos of the Moon', desc: 'Settings that avoid a blurry white blob.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Light and shadow', desc: 'How direction changes the mood of a photo.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Portrait lighting at home', desc: 'Use a window and a white sheet.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Photo editing basics', desc: 'Crop, straighten and fix brightness.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'gardening', name: 'Gardening', icon: 'flower', bg: '#99CC66', accent: '#336600',
      desc: 'Grow things, from a windowsill herb to a back garden.', topics: [
        { name: 'Growing herbs indoors', desc: 'Basil, mint and parsley on a windowsill.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Seed starting', desc: 'Get seeds going in small pots.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Pruning basics', desc: 'When and where to cut plants.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Soil and compost', desc: 'What healthy soil actually contains.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Watering properly', desc: 'How much, how often and when.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Growing tomatoes', desc: 'From a seedling to a summer harvest.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'diy', name: 'DIY & Home', icon: 'hammer', bg: '#FFCC99', accent: '#663300',
      desc: 'Fix it, hang it, build it with a few simple tools.', topics: [
        { name: 'Lock picking', desc: 'How a pin tumbler lock works and opens.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Using a drill safely', desc: 'Bits, speed and drilling straight.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Hanging a picture level', desc: 'Measure once, hang straight.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How a fuse box works', desc: 'What trips a switch and what to do next.', mode: 'theory', difficulty: 'Intermediate' },
        { name: 'Making a bookshelf', desc: 'Plan, measure and assemble a simple shelf.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Sewing a button', desc: 'A two-minute fix that lasts for years.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Painting a room', desc: 'Prep, tape and two clean coats.', mode: 'skill', difficulty: 'Beginner' },
      ] },
    { id: 'games', name: 'Games', icon: 'die', bg: '#CC99FF', accent: '#660066',
      desc: 'Games, puzzles and the strategy behind them.', topics: [
        { name: 'Chess tactics', desc: 'Forks, pins and discovering checkmate.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'How to play poker', desc: 'The rules and basic odds.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Solving a Rubik\'s Cube', desc: 'The beginner method, step by step.', mode: 'skill', difficulty: 'Intermediate' },
        { name: 'Dice probability', desc: 'Why 7 is the most likely sum.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Card shuffling', desc: 'Overhand, riffle and the bridge.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Go: the basics', desc: 'An ancient board game with three rules.', mode: 'theory', difficulty: 'Beginner' },
      ] },
    { id: 'health', name: 'Health & Body', icon: 'heart', bg: '#99FFCC', accent: '#006644',
      desc: 'Small things you can do for your body and mind.', topics: [
        { name: 'Breathing exercises', desc: 'Slow your breathing and feel calmer.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'Posture at a desk', desc: 'Set up your chair and screen properly.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How sleep works', desc: 'Cycles, light and why you wake up tired.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'Stretching for beginners', desc: 'Five gentle stretches in ten minutes.', mode: 'skill', difficulty: 'Beginner' },
        { name: 'How the heart pumps', desc: 'Chambers, valves and the beat you feel.', mode: 'theory', difficulty: 'Beginner' },
        { name: 'First aid basics', desc: 'Cuts, burns and when to call for help.', mode: 'skill', difficulty: 'Beginner' },
      ] },
  ];
  const PRIMARY_CATEGORIES = CATEGORIES.slice(0, 8);
  function findCategory(id) { return CATEGORIES.find(c => c.id === id); }

  // ------------------------------------------------------------------ router
  function route() {
    cancelRequests();
    closeOverlay();
    const hash = location.hash || '#/discover';
    if (!hash.startsWith('#/discover')) { clearInterestField(); clearModeSelection(); } // navigating away clears any prefilled interest and selected mode/time
    if (hash.startsWith('#/journal')) return renderJournal();
    if (hash.startsWith('#/cards')) return renderCards();
    if (hash.startsWith('#/post/')) {
      let pid = '';
      try { pid = decodeURIComponent(hash.slice('#/post/'.length)); } catch { pid = ''; }
      return renderPost(pid);
    }
    if (hash.startsWith('#/categories')) return renderAllCategories();
    if (hash.startsWith('#/category/')) {
      let catId = '';
      try { catId = decodeURIComponent(hash.slice('#/category/'.length)); } catch { catId = ''; }
      return renderCategory(catId);
    }
    if (hash.startsWith('#/admin/feedback')) return renderAdminFeedback();
    if (hash.startsWith('#/help')) return renderHelp();
    if (hash.startsWith('#/package') && state.activeSession) return renderPackageView(state.activeSession);
    return renderDiscover();
  }
  function renderDiscover() {
    cancelRequests();
    showHome();
    setStatus('Ready.');
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', () => { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; } pushStateToServer(); });

  // ------------------------------------------------------------------ home form
  const goBtn = $('#go');
  const interestsInput = $('#interests');
  function syncGo() {
    const ready = Boolean(state.mode && state.time);
    goBtn.classList.toggle('ready', ready);
    setStatus(ready ? 'Done. Click LET\'S GO!' : 'Now pick ' + (state.mode ? 'a time.' : '1, 2 or 3.'));
  }
  function selectMode(mode) {
    state.mode = mode;
    const errEl = $('#go-error');
    if (errEl) errEl.hidden = true;
    $$('.mode').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false'));
  }
  function selectTime(time) {
    state.time = time;
    $$('.time').forEach(b => b.setAttribute('aria-pressed', b.dataset.time === time ? 'true' : 'false'));
  }
  $$('.mode').forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => { selectMode(button.dataset.mode); syncGo(); });
  });
  $$('.time').forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => { selectTime(button.dataset.time); syncGo(); preloadQuickPicks(); });
  });
  $$('.title').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    selectMode(link.dataset.title);
    syncGo();
  }));
  goBtn.addEventListener('click', () => {
    if (state.suggestionsLoading) return; // debounce double-clicks
    const errEl = $('#go-error');
    if (!state.mode) {
      errEl.textContent = 'Oops! Pick 1, 2 or 3 first.';
      errEl.hidden = false;
      setStatus('Please pick 1, 2 or 3 first.');
      return;
    }
    if (!state.time) { selectTime('30m'); syncGo(); } // no time picked: default to 30 min
    errEl.hidden = true;
    state.interests = interestsInput.value.trim();
    goSuggestions(state.mode, state.time, state.interests);
  });

  // quick picks (sidebar): pools of ~9 ideas are preloaded in the background;
  // clicking a pick chooses 3 from its pool instantly (no "Pip is searching" dialog)
  const QUICK_POOL_TTL = 30 * 60 * 1000;
  state.quizCache = {};
  state.connCache = {};
  state.graphCache = {};
  state.quickPools = {};
  state.quickInflight = {};
  state.quickPreloadGen = 0;
  function quickKey(topic, mode, time) { return 'discovia_qp_v1:' + mode + ':' + time + ':' + topic; }
  function readQuickPool(topic, mode, time) {
    const key = quickKey(topic, mode, time);
    const mem = state.quickPools[key];
    if (mem && Date.now() - mem.ts < QUICK_POOL_TTL && mem.pool && mem.pool.length) return mem.pool;
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && Date.now() - (data.ts || 0) < QUICK_POOL_TTL && Array.isArray(data.pool) && data.pool.length) {
          state.quickPools[key] = data;
          return data.pool;
        }
      }
    } catch { /* ignore */ }
    return null;
  }
  function clearQuickPool(topic, mode, time) {
    const key = quickKey(topic, mode, time);
    delete state.quickPools[key];
    try { sessionStorage.removeItem(key); } catch { /* ignore */ }
  }
  function fetchQuickPool(topic, mode, time) {
    const key = quickKey(topic, mode, time);
    if (state.quickInflight[key]) return state.quickInflight[key];
    const job = fetch('/api/suggestions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode, time, interests: topic, pool: true }),
    }).then(res => res.ok ? res.json() : null).then(data => {
      delete state.quickInflight[key];
      const pool = data && Array.isArray(data.suggestions) ? data.suggestions : [];
      if (pool.length) {
        const entry = { ts: Date.now(), pool };
        state.quickPools[key] = entry;
        try { sessionStorage.setItem(key, JSON.stringify(entry)); } catch { /* ignore */ }
      }
      return pool;
    }).catch(() => { delete state.quickInflight[key]; return null; });
    state.quickInflight[key] = job;
    return job;
  }
  function preloadQuickPicks() {
    const time = state.time || '15m';
    const gen = ++state.quickPreloadGen;
    const items = $$('[data-quick]').map(a => ({ topic: a.dataset.quick, mode: a.dataset.mode === 'theory' ? 'theory' : 'skill' }));
    // fetch pools a few at a time in the background so quick pick clicks are instant
    const queue = items.filter(item => !readQuickPool(item.topic, item.mode, time));
    let active = 0;
    const next = () => {
      if (gen !== state.quickPreloadGen) return; // time changed; a newer preload run took over
      while (active < 3 && queue.length) {
        const item = queue.shift();
        active++;
        fetchQuickPool(item.topic, item.mode, time).catch(() => null).then(() => { active--; next(); });
      }
    };
    next();
  }
  // choose 3 from a preloaded pool, keeping the topic match first and preferring varied category + activity type
  function pickThreeFromPool(pool) {
    const list = Array.isArray(pool) ? pool.slice() : [];
    if (list.length <= 3) return list;
    const first = [list[0]];
    const rest = list.slice(1).map(v => ({ v, k: Math.random() })).sort((a, b) => a.k - b.k).map(x => x.v);
    const out = first.slice();
    const cats = new Set(out.map(s => s.category).filter(Boolean));
    const types = new Set(out.map(s => s.type).filter(Boolean));
    while (out.length < 3 && rest.length) {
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
  async function useQuickPick(topic, mode, time) {
    let pool = readQuickPool(topic, mode, time);
    if (!pool) {
      const inflight = state.quickInflight[quickKey(topic, mode, time)];
      setStatus('Loading suggestions...');
      try { pool = await (inflight || fetchQuickPool(topic, mode, time)); } catch { pool = null; }
    }
    if (!pool || !pool.length) { goSuggestions(mode, time, topic, { force: true }); return; }
    clearQuickPool(topic, mode, time);
    state.mode = mode; state.time = time; state.interests = topic;
    state.suggestions = pickThreeFromPool(pool);
    state.sugMeta = { model: 'preloaded', ms: 0, fallback: false, errorType: null, notice: '' };
    rememberShown(state.suggestions.map(s => s && s.title).filter(Boolean));
    setHash('#/suggestions');
    renderSuggestions();
    fetchQuickPool(topic, mode, time).catch(() => null); // refill this pool for next time
  }
  // quick picks extras: daily NEW! badge + daily sidebar tip
  // Tip of the day: changes every day (never repeats yesterday) and adapts to what the user has done
  function renderDailyTip() {
    const tipEl = $('#side-tip');
    if (!tipEl) return;
    const d = new Date();
    const dateKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const dayNum = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    const sessions = storeGet('discovia_sessions', []);
    const sessionCount = Array.isArray(sessions) ? sessions.length : 0;
    const cards = storeGet('discovia_cards', []);
    const cardCount = Array.isArray(cards) ? cards.length : 0;
    const pool = [];
    if (!sessionCount) {
      pool.push('Tip: Pick 1, 2 or 3, choose a time, then hit LET\'S GO. 15 minutes is enough to learn something real.');
      pool.push('Tip: Type any topic you are curious about, or leave the box blank and let Pip surprise you.');
      pool.push('Tip: Not sure what to pick? Hit Surprise Me and roll the dice.');
      pool.push('Tip: Easy mode, Hard mode and Hands-free steer the picks on the suggestions page.');
    } else {
      pool.push(`Tip: You have ${sessionCount} thing${sessionCount === 1 ? '' : 's'} in your journal. Open My Journal to see your Knowledge Web.`);
      pool.push('Tip: Hit Share Card on any lesson to write a reflection and post it to the feed.');
      pool.push('Tip: On the suggestions page, switch between Easy mode and Hard mode to steer the picks.');
      pool.push('Tip: In theory lessons, try "Teach it back" and "Ask Pip" right under the Recap.');
      if (!cardCount) pool.push('Tip: Finish a session and write a reflection to make a Share Card. Everyone can see it.');
      else pool.push('Tip: Share Cards have comments now. Open one from the Share Cards page and join in.');
    }
    pool.push('Tip: Quick Picks load in the background. Just click one.');
    pool.push('Tip: Tick Save in the black header to keep a lesson in My Journal.');
    pool.push('Tip: Today\'s Pick is the same for everyone. Click the banner and dive in.');
    const pickTopic = state.dailyPick && state.dailyPick.topic ? String(state.dailyPick.topic) : '';
    const pickTip = pickTopic && dayNum % 3 === 0 ? `Tip: Today's pick is "${pickTopic}". Click the banner and dive in.` : '';
    const prev = storeGet('discovia_tip', null);
    if (prev && prev.date === dateKey && prev.text && !(pickTip && prev.text !== pickTip)) {
      tipEl.textContent = prev.text;
      return;
    }
    let tip = pickTip || pool[dayNum % pool.length];
    if (prev && prev.text === tip) tip = pool[(dayNum + 1) % pool.length];
    tipEl.textContent = tip;
    storeSet('discovia_tip', { date: dateKey, text: tip });
  }
  (function quickPickExtras() {
    const now = new Date();
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    const links = $$('.qp-cell a[data-quick]');
    if (links.length) {
      const badge = document.createElement('span');
      badge.className = 'qp-new';
      badge.textContent = 'NEW!';
      links[seed % links.length].appendChild(badge);
    }
    renderDailyTip();
  })();
  $$('[data-quick]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    const topic = link.dataset.quick;
    const mode = link.dataset.mode === 'theory' ? 'theory' : 'skill';
    clearInterestField();
    interestsInput.value = topic;
    const time = state.time || '15m';
    selectMode(mode); selectTime(time); syncGo();
    if (location.hash && location.hash !== '#/discover') setHash('#/discover');
    useQuickPick(topic, mode, time);
  }));

  // category icon bar + & MORE
  $$('.thumb-link').forEach(td => {
    td.setAttribute('tabindex', '0'); td.setAttribute('role', 'button');
    td.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); td.click(); } });
  });
  $$('.thumb-link').forEach(td => td.addEventListener('click', () => {
    const cat = findCategory(td.dataset.category);
    if (cat) { clearInterestField(); setHash('#/category/' + cat.id); renderCategory(cat.id); }
  }));
  $$('[data-nav]').forEach(el => {
    if (el.tagName !== 'A') {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    }
  });
  $$('[data-nav]').forEach(el => el.addEventListener('click', event => {
    if (el.tagName === 'A') return; // anchors navigate by hash themselves
    event.preventDefault();
    const target = el.dataset.nav;
    if (target === 'discover') { setHash('#/discover'); renderDiscover(); }
    else if (target === 'categories') { setHash('#/categories'); renderAllCategories(); }
  }));

  // ------------------------------------------------------------------ dice + suggestions
  function closeOverlay() { overlayRoot.innerHTML = ''; }
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && overlayRoot && overlayRoot.innerHTML) closeOverlay();
  });

  function dicePanelHTML() {
    return '<div class="dialog-center">' +
      '<div class="win98-dialog" id="dice-panel">' +
      '<table class="win98-title"><tr><td>Surprise Me!</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="dice-close" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body">' +
      '<span class="dice-spin"><span data-icon="die" data-size="48"></span></span>' +
      '<div class="dice-caption"><span id="dice-dots">Rolling the dice</span></div>' +
      '<div class="dice-pip-row"><span class="pip-bubble-group">' +
      '<span class="pip-cell"><span data-icon="pip" data-size="44"></span></span>' +
      '<span class="speech-bubble">Come on, come on!</span>' +
      '</span></div>' +
      '<div class="win98-progress"><div class="win98-progress-fill"></div></div>' +
      '</div></div></div>';
  }

  function searchLoadingHTML() {
    return '<div class="dialog-center">' +
      '<div class="win98-dialog" id="search-panel" style="max-width:420px">' +
      '<table class="win98-title"><tr><td>Searching...</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="search-close" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body">' +
      '<div class="dice-pip-row"><span class="pip-cell"><span data-icon="pip" data-size="44"></span></span>' +
      '<span id="loading-text" style="font:bold 11px Verdana, DejaVu Sans Web, Geneva, sans-serif">Pip is searching</span></div>' +
      '<div class="win98-progress"><div class="win98-progress-fill"></div></div>' +
      '</div></div></div>';
  }

  async function goSuggestions(mode, time, interests, opts) {
    opts = opts || {};
    if (state.suggestionsLoading && !opts.force) return;
    if (opts.force) cancelRequests();
    if (quotaLeft('suggestions') <= 0) { showSuggestionsLimit(); return; }
    state.suggestionsLoading = true;
    state.limitNotice = '';
    const token = ++state.reqToken;
    const controller = new AbortController();
    state.reqController = controller;
    state.mode = mode; state.time = time; state.interests = interests || '';
    state.suggestions = []; state.sugMeta = null; state.topicInvalid = null;
    setStatus('Loading suggestions...');

    const doFetch = () => fetch('/api/suggestions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ mode: state.mode, time: state.time, interests: state.interests, difficulty: state.difficulty || undefined, handsFree: state.handsFree || undefined, exclude: excludeListForSuggestions() }),
    }).then(async res => {
      if (!res.ok) {
        let msg = '';
        try { const j = await res.json(); msg = j.error || ''; } catch { /* ignore */ }
        throw new Error(msg || 'bad status');
      }
      return res.json();
    });

    let fetchPromise = null;
    bumpQuota('suggestions');
    setHash('#/suggestions');
    if (mode === 'surprise') {
      // the dialog stays up while the search runs; results replace it when both are ready
      showPage(dicePanelHTML());
      startDots($('#dice-dots'), 'Rolling the dice');
      $('#dice-close').addEventListener('click', () => {
        cancelRequests();
        setHash('#/discover'); renderDiscover();
      });
      fetchPromise = doFetch();
      const minDelay = new Promise(resolve => setTimeout(resolve, 2000 + Math.floor(Math.random() * 1000))); // 2-3 seconds
      try {
        const results = await Promise.all([fetchPromise, minDelay]);
        if (token !== state.reqToken) return;
        const data = results[0];
        state.suggestions = data.suggestions || [];
        state.sugMeta = data.meta || null;
        state.topicInvalid = data.topicInvalid ? { topic: state.interests, guess: data.topicGuess || '' } : null;
        rememberSuggestions(state.suggestions);
        rememberShown(state.suggestions.map(s => s && s.title).filter(Boolean));
      } catch (e) {
        if (token !== state.reqToken || (e && e.name === 'AbortError')) return;
        stopDots();
        state.suggestionsLoading = false;
        if (state.reqController === controller) state.reqController = null;
        const reason = e && e.message && e.message !== 'bad status' ? esc(e.message) : 'Check that the server is running, then try again.';
        showPage('<div class="panel"><b>Pip could not find anything.</b><br>' + reason + '<br><br><span class="back-link" data-action="back">← Back</span></div>');
        bindBack();
        setStatus('Ready.');
        return;
      }
      stopDots();
      state.suggestionsLoading = false;
      if (state.reqController === controller) state.reqController = null;
      renderSuggestions();
      return;
    }
    showPage(searchLoadingHTML());
    startDots($('#loading-text'), 'Pip is searching');
    $('#search-close').addEventListener('click', () => {
      cancelRequests();
      setHash('#/discover'); renderDiscover();
    });
    fetchPromise = doFetch();
    try {
      const data = await fetchPromise;
      if (token !== state.reqToken) return;
      state.suggestions = data.suggestions || [];
      state.sugMeta = data.meta || null;
      state.topicInvalid = data.topicInvalid ? { topic: state.interests, guess: data.topicGuess || '' } : null;
      rememberSuggestions(state.suggestions);
      rememberShown(state.suggestions.map(s => s && s.title).filter(Boolean));
    } catch (e) {
      if (token !== state.reqToken || (e && e.name === 'AbortError')) return;
      stopDots();
      state.suggestionsLoading = false;
      if (state.reqController === controller) state.reqController = null;
      const reason = e && e.message && e.message !== 'bad status' ? esc(e.message) : 'Check that the server is running, then try again.';
      showPage('<div class="panel"><b>Pip could not find anything.</b><br>' + reason + '<br><br><span class="back-link" data-action="back">← Back</span></div>');
      bindBack();
      setStatus('Ready.');
      return;
    }
    stopDots();
    state.suggestionsLoading = false;
    if (state.reqController === controller) state.reqController = null;
    renderSuggestions();
  }
  function bindBack() {
    $$('[data-action="back"]', viewPage).forEach(el => el.addEventListener('click', () => {
      setHash('#/discover'); renderDiscover();
    }));
  }
  function showSuggestionsLimit() {
    const unused = unusedSuggestions();
    if (unused.length) {
      const picks = unused.slice(0, 3);
      state.suggestions = picks;
      state.sugMeta = null;
      state.topicInvalid = null;
      state.limitNotice = "Pip's taking a nap. Here are some picks you haven't tried yet:";
      rememberShown(picks.map(s => s && s.title).filter(Boolean));
      setHash('#/suggestions');
      renderSuggestions();
      return;
    }
    state.limitNotice = '';
    showPage('<div class="sec-bar">Out of ideas for today</div><div class="panel" style="background:#FFFFCC"><b>Pip\'s done for the day.</b> Even mascots need a break. Check back tomorrow!<br><br><span class="back-link" data-action="back">← Back</span></div>');
    bindBack();
    setStatus('Pip is resting until tomorrow.');
  }
  function showPackagesFried() {
    const sessions = storeGet('discovia_sessions', []).slice().reverse();
    let html = '<div class="sec-bar">Pip needs a breather &mdash; back tomorrow</div>';
    html += '<div class="panel" style="background:#FFFFCC"><b>Pip\'s brain is fried.</b> Fresh picks and lesson plans come back tomorrow. Until then, try revisiting something you already learned:</div>';
    if (!sessions.length) {
      html += '<div class="panel">Nothing in your journal yet. Come back tomorrow for a fresh lesson!</div>';
    } else {
      html += '<div class="panel" style="background:#FFFFFF"><ul style="margin:0;padding-left:20px;list-style-type:square;line-height:1.5">';
      sessions.slice(0, 20).forEach(s => {
        html += `<li style="margin-bottom:6px"><a href="#/journal" class="limit-session" data-sid="${esc(s.id)}" style="font-weight:bold">${esc(s.topic || 'Untitled')}</a> <span style="color:#666666;font-size:10px">&middot; ${esc(s.date || '')}</span></li>`;
      });
      html += '</ul></div>';
    }
    html += '<div style="margin-top:8px"><span class="back-link" data-action="back">← Back</span></div>';
    showPage(html);
    bindBack();
    $$('.limit-session', viewPage).forEach(a => a.addEventListener('click', (ev) => {
      ev.preventDefault();
      const s = storeGet('discovia_sessions', []).find(x => x.id === a.dataset.sid);
      if (s) { state.activeSession = s; setHash('#/package'); renderPackageView(s); }
    }));
    setStatus('Pip needs a break until tomorrow.');
  }
  function renderSuggestions() {
    const modeLabel = MODE_LABEL[state.mode] || state.mode;
    const timeLabel = TIME_LABEL[state.time] || state.time;
    const isSurprise = state.mode === 'surprise';
    let html = '<span class="back-link" data-action="back">← Back</span>';
    html += `<h1 style="font-size:16px;color:#003366;margin:0 0 2px 2px">${isSurprise ? 'Pip picked this for you' : "Here's what Pip found"}</h1>`;
    html += '<div class="sug-top-row">' +
      `<div class="sug-info">${esc(modeLabel)} &middot; ${esc(timeLabel)}${isSurprise ? ' &middot; no browsing, just do it' : ''}${state.interests && !state.topicInvalid ? ' &middot; "' + esc(state.interests) + '"' : ''}</div>` +
      '<div class="diff-btns">' +
      `<button class="diff-btn" data-diff="easy" aria-pressed="${state.difficulty === 'easy' ? 'true' : 'false'}">Easy mode</button>` +
      `<button class="diff-btn" data-diff="challenge" aria-pressed="${state.difficulty === 'challenge' ? 'true' : 'false'}">Hard mode</button>` +
      (state.mode !== 'theory' ? `<button class="diff-btn" data-hf="1" title="No stuff needed — do it with just you" aria-pressed="${state.handsFree ? 'true' : 'false'}">Hands-free</button>` : '') +
      '</div></div>';
    html += '<hr>';
    if (state.limitNotice) {
      html += `<div class="panel" style="background:#FFFFCC;margin-bottom:6px"><b>${esc(state.limitNotice)}</b></div>`;
    }
    if (state.topicInvalid) {
      const bad = esc(state.topicInvalid.topic || '');
      const guess = state.topicInvalid.guess ? ` Did you mean <b>${esc(state.topicInvalid.guess)}</b>?` : '';
      html += `<div class="panel" style="background:#FFFFCC;margin-bottom:6px;font:11px Verdana, DejaVu Sans Web, Geneva, sans-serif;line-height:1.45"><b>Pip didn't recognize &ldquo;${bad}&rdquo;.</b> That doesn't look like a real topic.${guess} Check the spelling, or pick one of these varied ideas instead.</div>`;
    }
    if (!state.suggestions.length) {
      html += '<div class="panel">Pip came back empty-handed. Try again with a different pick.</div>';
    }
    state.suggestions.forEach((s, i) => {
      html += `<div class="sug-card${isSurprise ? ' sug-chosen' : ''}">` +
        (isSurprise ? '<div class="pip-pick-badge">PIP\'S PICK FOR YOU</div>' : '') +
        `<span class="sug-title">${esc(s.title)}</span>` +
        `<p class="sug-desc">${esc(s.description)}</p>` +
        `<div class="sug-meta">Difficulty: <b>${esc(s.difficulty)}</b> &nbsp;|&nbsp; ⏱ ${esc(s.timeToFirstResult)} to first result</div>` +
        `<button class="pick-this" data-pick="${i}">${isSurprise ? "LET'S DO THIS" : 'PICK THIS'}</button>` +
        '</div>';
    });
    if (isSurprise && state.suggestions.length) {
      html += '<div style="text-align:center;margin:2px 0 8px"><button class="win98-btn" id="surprise-again" type="button">Something else</button>' +
        '<div style="font:11px Verdana, DejaVu Sans Web, Geneva, sans-serif;color:#666666;margin-top:3px">Pip will make another choice for you.</div></div>';
    }
    if (state.sugMeta && state.sugMeta.notice) {
      html += `<div class="panel" style="background:#FFFFCC;margin-top:4px"><b>${esc(state.sugMeta.notice)}</b></div>`;
    } else if (state.sugMeta && state.sugMeta.fallback) {
      html += '<div style="font-size:10px;color:#666666;margin-top:4px">Pip used the backup list this time.</div>';
    }
    showPage(html);
    bindBack();
    $$('.diff-btn', viewPage).forEach(btn => btn.addEventListener('click', () => {
      const d = btn.dataset.diff;
      state.difficulty = state.difficulty === d ? '' : d; // click again to clear the filter
      goSuggestions(state.mode, state.time, state.interests, { force: true });
    }));
    $$('[data-hf]', viewPage).forEach(btn => btn.addEventListener('click', () => {
      state.handsFree = !state.handsFree;
      goSuggestions(state.mode, state.time, state.interests, { force: true });
    }));
    $$('[data-pick]', viewPage).forEach(btn => {
      // instant tap feedback on phones: the card turns yellow the moment the finger lands
      const lightUp = () => {
        const card = btn.closest('.sug-card');
        if (card) card.classList.add('picked');
        btn.classList.add('picked');
      };
      btn.addEventListener('pointerdown', lightUp);
      btn.addEventListener('touchstart', lightUp, { passive: true });
      btn.addEventListener('click', () => {
        const s = state.suggestions[Number(btn.dataset.pick)];
        if (!s || btn.disabled) return;
        lightUp();
        btn.disabled = true;
        // brief pause so the yellow flash is visible before the loading dialog takes over
        setTimeout(() => startPackage(s.title, s.description), 160);
      });
    });
    const surpriseAgain = $('#surprise-again');
    if (surpriseAgain) surpriseAgain.addEventListener('click', () => {
      goSuggestions('surprise', state.time, '', { force: true });
    });
    // served from the cached pool: refresh the pool in the background so the next search has fresh ideas
    if (state.sugMeta && state.sugMeta.refresh) {
      fetch('/api/suggestions', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: state.mode, time: state.time, interests: state.interests, pool: true, refresh: true, handsFree: state.handsFree || undefined, difficulty: state.difficulty || undefined, exclude: excludeListForSuggestions() }),
      }).catch(() => null);
    }
    setStatus('Ready.');
  }

  // ------------------------------------------------------------------ package
  async function startPackage(topic, description) {
    if (state.pkgLoading) return; // double-click guard
    if (quotaLeft('packages') <= 0) { showPackagesFried(); return; }
    bumpQuota('packages');
    state.pkgLoading = true;
    const token = ++state.reqToken;
    const controller = new AbortController();
    state.reqController = controller;
    state.topic = topic;
    state.pkgDescription = description || '';
    setHash('#/package');

    const bubbleMsgs = ['Hunting down the good stuff...', 'Almost there...', 'Found some gems...', 'Putting it together...'];
    const statusMsgs = ['Building roadmap...', 'Generating starter activity...', 'Planning your session...', 'Finding videos...', 'Summarising videos...', 'Putting it together...'];

    showPage(
      '<div class="dialog-center">' +
      '<div class="win98-dialog pkg-dialog" id="pkg-panel">' +
      '<table class="win98-title"><tr><td>Building your plan...</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="pkg-cancel" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body">' +
      '<div class="dice-pip-row"><span class="pip-cell"><span data-icon="pip" data-size="44"></span></span>' +
      '<span class="speech-bubble" id="pkg-bubble">' + esc(bubbleMsgs[0]) + '</span></div>' +
      '<div class="win98-progress"><div class="win98-progress-fill steady" id="pkg-progress"></div></div>' +
      '<div class="pkg-status" id="pkg-status">' + esc(statusMsgs[0]) + '</div>' +
      '<div style="margin-top:10px"><button class="win98-btn" id="pkg-cancel-btn">← Pick Something Else</button></div>' +
      '</div></div></div>'
    );
    setStatus('Loading suggestions...');

    const bubbleEl = $('#pkg-bubble');
    const statusEl = $('#pkg-status');
    const progEl = $('#pkg-progress');
    let bIdx = 0, sIdx = 0, pct = 8;
    progEl.style.width = pct + '%';
    const timers = [];
    timers.push(setInterval(() => { bIdx = (bIdx + 1) % bubbleMsgs.length; bubbleEl.textContent = bubbleMsgs[bIdx]; }, 2500));
    timers.push(setInterval(() => { sIdx = (sIdx + 1) % statusMsgs.length; statusEl.textContent = statusMsgs[sIdx]; }, 1400));
    timers.push(setInterval(() => {
      pct = Math.min(92, pct + Math.max(1, (92 - pct) * 0.08));
      progEl.style.width = pct.toFixed(1) + '%';
    }, 250));
    const stopTimers = () => timers.forEach(t => clearInterval(t));

    const cancel = () => {
      stopTimers();
      cancelRequests();
      setHash('#/discover'); renderDiscover();
    };
    $('#pkg-cancel').addEventListener('click', cancel);
    $('#pkg-cancel-btn').addEventListener('click', cancel);

    let data = null;
    try {
      const res = await fetch('/api/package', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ topic, mode: state.mode, time: state.time, interests: state.interests }),
      });
      if (!res.ok) {
        let msg = '';
        try { const j = await res.json(); msg = j.error || ''; } catch { /* ignore */ }
        throw new Error(msg || 'bad status');
      }
      data = await res.json();
    } catch (e) {
      if (token !== state.reqToken || (e && e.name === 'AbortError')) return;
      state.pkgError = e && e.message && e.message !== 'bad status' ? e.message : '';
      data = null;
    }
    if (token !== state.reqToken) return;
    stopTimers();
    state.pkgLoading = false;
    if (state.reqController === controller) state.reqController = null;
    if (!data) {
      const reason = state.pkgError ? esc(state.pkgError) : 'Check that the server is running, then try again.';
      showPage('<div class="panel"><b>Pip could not build your plan.</b><br>' + reason + '<br><br><span class="back-link" data-action="back">← Back</span></div>');
      bindBack();
      setStatus('Ready.');
      return;
    }
    progEl.style.width = '100%';

    // build the session in memory; it is only saved to the journal when the user asks
    const sessions = storeGet('discovia_sessions', []);
    const date = new Date().toISOString().slice(0, 10);
    let session = sessions.find(s => s.topic === topic && s.date === date);
    const alreadySaved = Boolean(session);
    if (!session) {
      session = { id: 'sess-' + Date.now() + '-' + Math.floor(Math.random() * 1000), topic, mode: state.mode, time: state.time, date, status: 'started' };
    }
    Object.assign(session, {
      topic, mode: state.mode, time: state.time, date,
      roadmap: data.roadmap, roadmapIntro: data.roadmapIntro || '', tryFirst: data.tryFirst, day1Plan: data.day1Plan,
      plan: data.plan, planTitle: data.planTitle,
      resources: data.resources, whatYouCanDo: data.whatYouCanDo || [], learnMore: data.learnMore || [], recap: data.recap || [],
      meta: data.meta, videosNotice: data.videosNotice || '', status: session.status || 'started',
      saved: alreadySaved,
    });
    state.activeSession = session;
    setStatus('Ready.');
    renderPackageView(session);
  }

  window.videoThumbFallback = function (img) {
    img.onerror = null;
    img.src = 'data:image/svg+xml,' + encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' width='120' height='90'><rect width='120' height='90' fill='#CCCCCC'/><rect x='6' y='6' width='108' height='78' fill='none' stroke='#666666' stroke-width='2'/><rect x='14' y='16' width='92' height='58' fill='#999999'/><polygon points='50,32 50,58 74,45' fill='#FFFFFF'/><text x='60' y='84' font-family='Verdana' font-size='8' fill='#333333' text-anchor='middle'>video unavailable</text></svg>"
    );
  };
  function stepFallback(session, step) {
    return (session.meta || []).some(m => m.step === step && m.fallback);
  }
  const VIDEO_NOTICES = {
    no_key: 'Video search unavailable right now.',
    quota: 'Videos unavailable right now (YouTube daily quota reached). The rest of your plan is below.',
    error: 'Videos unavailable right now. The rest of your plan is below.',
    none: 'No videos found for this one.',
    '': 'No videos found for this one.',
  };

  function TIME_LABEL_SAFE(t) { return TIME_LABEL[t]; }
  function prettyModel(m) {
    if (!m) return '';
    if (m === 'cache') return 'Saved earlier (cache)';
    if (m === 'auto' || m === 'accounts/fireworks/models/auto') return 'Fireworks auto-router';
    return m;
  }
  function showBehindTheScenes(session) {
    const rows = (session.meta || []).map((m, i) =>
      `<tr${i % 2 ? ' class="alt"' : ''}><td>${esc(m.step)}</td><td>${esc(prettyModel(m.model))}</td><td>${esc(m.ms)} ms</td><td>${m.fallback ? 'yes' : 'no'}</td></tr>`).join('');
    overlayRoot.innerHTML =
      '<div class="popup-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="win98-dialog" style="max-width:460px;margin:0 auto">' +
      '<table class="win98-title"><tr><td>How Discovia built this</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="bts-close" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body" style="text-align:left">' +
      '<div style="margin-bottom:8px">Each step below was one AI call or API request. Times are real.</div>' +
      '<table class="bts-table"><tr><th>Step</th><th>Model</th><th>Time</th><th>Fallback</th></tr>' + rows + '</table>' +
      '</div></div></div></div></div>';
    $('#bts-close').addEventListener('click', closeOverlay);
  }
  function setStatusLink(session) {
    if (!statusEl) return;
    statusEl.innerHTML = '';
    const link = document.createElement('span');
    link.className = 'status-link';
    link.id = 'bts-link';
    link.setAttribute('role', 'button');
    link.setAttribute('tabindex', '0');
    link.textContent = '🔧 How Discovia built this';
    link.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showBehindTheScenes(session); } });
    link.addEventListener('click', () => showBehindTheScenes(session));
    statusEl.appendChild(link);
  }

  function renderPackageView(session) {
    state.activeSession = session;
    const pkg = session;
    const timeLabel = TIME_LABEL_SAFE(session.time) || session.time || '';
    let html = '<div class="package-view">';

    // 1. PAGE TITLE HEADER
    html += '<table class="topic-banner"><tr>' +
      `<td width="70"><span data-icon="crane" data-size="56"></span></td>` +
      `<td><b>${esc((session.topic || '').toUpperCase())}</b><br>${esc(timeLabel)} &middot; ${esc(MODE_LABEL[session.mode] || session.mode || '')}</td>` +
      '<td align="right" valign="top" style="white-space:nowrap;text-align:right;vertical-align:top">' +
      '<div class="head-actions">' +
      `<label class="save-toggle${session.saved ? '' : ' save-attn'}" for="save-journal" id="save-toggle">` +
      `<input type="checkbox" id="save-journal" class="chk-input"${session.saved ? ' checked' : ''}>` +
      `<span class="chk-box" aria-hidden="true">✓</span><span id="save-label">${session.saved ? 'Saved' : 'Save'}</span>` +
      '</label>' +
      '<button id="share-card-btn" class="head-btn" type="button">Share Card</button>' +
      '</div></td>' +
      '</tr></table>';

    const isTheoryView = session.mode === 'theory';

    // 2. INTRO (theory hook) / START HERE (skill, the only yellow section)
    html += '<hr class="bevel-hr">';
    if (isTheoryView) {
      html += '<div class="sec-bar">Intro</div>';
      const introText = pkg.roadmapIntro || (pkg.tryFirst && pkg.tryFirst.prompt) || '';
      if (stepFallback(session, 'roadmap')) html += '<div class="panel" style="background:#FFFFCC">Pip got distracted. Showing a backup intro.</div>';
      if (introText) html += `<div class="article-intro">${esc(introText)}</div>`;
    } else {
      html += '<div class="sec-bar">Start Here</div>';
      if (stepFallback(session, 'tryFirst')) html += '<div class="panel" style="background:#FFFFCC">Pip got distracted. Showing a backup starter activity.</div>';
      if (pkg.tryFirst) {
        html += '<div class="tip-box">' +
          '<div class="do-first">DO THIS FIRST</div>' +
          (pkg.tryFirst.prompt ? `<p>${esc(pkg.tryFirst.prompt)}</p>` : '') +
          (Array.isArray(pkg.tryFirst.steps) && pkg.tryFirst.steps.length
            ? '<ol style="margin:0 0 6px; padding-left:18px">' + pkg.tryFirst.steps.map(st => `<li>${esc(st)}</li>`).join('') + '</ol>'
            : '') +
          `<p><b>What you need:</b> ${esc(pkg.tryFirst.materials)}</p>` +
          `<p style="margin-bottom:0"><b>How long it takes:</b> ${esc(pkg.tryFirst.timeNeeded)}</p>` +
          '</div>';
      }
    }

    // 3. THE EXPLANATION (theory article) / YOUR ROADMAP (skill numbered phases)
    html += '<hr class="bevel-hr">';
    html += `<div class="sec-bar">${isTheoryView ? 'The Explanation' : 'Your Roadmap'}</div>`;
    if (stepFallback(session, 'roadmap')) html += '<div class="panel" style="background:#FFFFCC">Pip got distracted. Showing a backup roadmap.</div>';
    (pkg.roadmap || []).forEach((p, i) => {
      if (isTheoryView) {
        html += '<div class="phase article-section">' +
          `<div class="phase-head">${esc(p.title)}</div>` +
          '<div class="phase-body">' +
          (p.intro ? `<p class="phase-intro">${esc(p.intro)}</p>` : '') +
          '<ul>' + (p.milestones || []).map(m => `<li>${esc(m)}</li>`).join('') + '</ul>' +
          (p.tryThis ? `<div class="try-this-box"><div class="try-this-head">TRY THIS</div>${esc(p.tryThis)}</div>` : '') +
          '</div></div>';
      } else {
        html += '<div class="phase">' +
          `<div class="phase-head"><span class="phase-num">${esc(p.phase || i + 1)}.</span> ${esc(p.title)}<span class="phase-eta">⏱ ${esc(p.timeEstimate)}</span></div>` +
          '<div class="phase-body">' +
          (p.intro ? `<p class="phase-intro">${esc(p.intro)}</p>` : '') +
          '<ul>' + (p.milestones || []).map(m => `<li>${esc(m)}</li>`).join('') + '</ul>' +
          '</div></div>';
      }
    });

    // 3b. WHAT YOU CAN DO NOW (theory only)
    if (Array.isArray(pkg.whatYouCanDo) && pkg.whatYouCanDo.length) {
      html += '<hr class="bevel-hr">';
      html += '<div class="sec-bar">What You Can Do Now</div>';
      html += '<div class="panel" style="background:#FFFFFF"><ul style="margin:0;padding-left:20px;list-style-type:square;line-height:1.5">' +
        pkg.whatYouCanDo.map(w => `<li style="margin-bottom:6px">${esc(w)}</li>`).join('') + '</ul></div>';
    }

    // 4. VIDEOS — only shown when there are videos to show; hidden when quota is out or none found
    if (Array.isArray(pkg.resources) && pkg.resources.length) {
      html += '<hr class="bevel-hr">';
      html += '<div class="sec-bar">Videos</div>';
      pkg.resources.forEach(v => {
        html += '<table class="video-card"><tr>' +
          `<td width="132"><img src="https://img.youtube.com/vi/${esc(v.videoId)}/mqdefault.jpg" alt="video thumbnail" onerror="videoThumbFallback(this)"></td>` +
          '<td>' +
          `<a class="video-title" href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a><br>` +
          `<span class="video-channel">${esc(v.channel)}</span>` +
          `<div class="video-summary">${esc(v.summary)}</div>` +
          (v.phase ? `<span class="video-phase">${esc(v.phase)}</span>` : '') +
          '</td></tr></table>';
      });
    }

    // 5. SESSION PLAN — skill: timed task list; theory: magazine-style article headline + narrative
    html += '<hr class="bevel-hr">';
    const planSections = (Array.isArray(pkg.plan) && pkg.plan.length)
      ? pkg.plan
      : [{ title: pkg.planTitle || 'YOUR FIRST SESSION', steps: pkg.day1Plan || [] }];
    if (isTheoryView) {
      const headline = (planSections[0] && planSections[0].title) || 'The Full Story';
      html += `<div class="sec-bar">${esc(headline)}</div>`;
    } else {
      html += '<div class="sec-bar">Session Plan</div>';
    }
    if (stepFallback(session, 'day1Plan')) html += '<div class="panel" style="background:#FFFFCC">Pip got distracted. Showing a backup plan.</div>';
    planSections.forEach(sec => {
      if (!isTheoryView) html += `<div class="sec-bar plan-sub" style="font-size:12px">${esc(sec.title)}</div>`;
      if (isTheoryView) {
        // theory: narrative, no task-list numbering, no time estimates
        html += '<div class="theory-plan">';
        (sec.steps || []).forEach(st => {
          html += '<div class="theory-step">' +
            (st.title ? `<div class="step-title">${esc(st.title)}</div>` : '') +
            `<span class="step-desc">${esc(st.action)}</span>` +
            '</div>';
        });
        html += '</div>';
      } else {
        html += '<ol class="plan-list">';
        (sec.steps || []).forEach(st => {
          html += '<li>' +
            (st.title ? `<div class="step-title">${esc(st.title)}</div>` : '') +
            `<span class="step-desc">${esc(st.action)}</span>` +
            (st.duration ? ` <span class="step-dur">(${esc(st.duration)})</span>` : '') +
            '</li>';
        });
        html += '</ol>';
      }
    });

    // 5b. RECAP (theory only)
    if (isTheoryView && Array.isArray(pkg.recap) && pkg.recap.length) {
      html += '<hr class="bevel-hr">';
      html += '<div class="sec-bar">Recap</div>';
      html += '<div class="panel" style="background:#FFFFFF"><b>You now know that:</b><ul style="margin:6px 0 0;padding-left:20px;list-style-type:square;line-height:1.5">' +
        pkg.recap.map(r => `<li style="margin-bottom:6px">${esc(r)}</li>`).join('') + '</ul></div>';
    }

    // 5b-2. TEST YOURSELF / TEACH IT BACK / ASK PIP
    if (isTheoryView) {
      html += '<div align="center" style="margin:10px 0 2px">' +
        '<button id="test-yourself" class="win98-btn" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 16px; margin-right:8px">Test yourself (3 questions)</button>' +
        '<button id="teach-back" class="win98-btn" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 16px; margin-right:8px">Teach it back</button>' +
        '<button id="ask-pip" class="win98-btn" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 16px">Ask Pip about this</button>' +
        '</div>';
    } else {
      html += '<div align="center" style="margin:10px 0 2px">' +
        '<button id="ask-pip" class="win98-btn" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 16px">Ask Pip about this</button>' +
        '</div>';
    }

    // 5c. GO DEEPER (theory only)
    if (isTheoryView && Array.isArray(pkg.learnMore) && pkg.learnMore.length) {
      html += '<hr class="bevel-hr">';
      html += '<div class="sec-bar">Go Deeper</div>';
      html += '<div class="panel" style="background:#FFFFFF"><b>Want more?</b>' +
        pkg.learnMore.map(l => '<div style="margin-bottom:6px;margin-top:6px">' +
          (l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="font-weight:bold">${esc(l.title)}</a>` : `<b>${esc(l.title)}</b>`) +
          (l.why ? '. ' + esc(l.why) : '') + '</div>').join('') + '</div>';
    }

    // 5d. WHAT TO LEARN NEXT (AI connections, filled in after render)
    html += '<div id="next-connections"></div>';

    // 6. BOTTOM BUTTONS
    html += '<hr class="bevel-hr">';
    html += '<div align="center" style="margin-top:6px">' +
      (session.status === 'completed'
        ? '<button id="mark-done" type="button" disabled style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:5px 14px; margin-right:8px; color:#1A6B14">✓ Completed</button>'
        : '<button id="mark-done" type="button" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:5px 14px; margin-right:8px">Mark as completed</button>') +
      '<button id="pick-else" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:5px 14px">← Pick Something Else</button>' +
      '</div>';
    html += '<div class="ai-note" style="text-align:center;color:#555;margin-top:10px">This content is AI generated and may contain errors.</div>';
    html += '</div>';

    showPage(html);
    setStatusLink(session);

    const saveChk = $('#save-journal');
    const saveLabel = $('#save-label');
    const saveToggle = $('#save-toggle');
    if (saveChk) saveChk.addEventListener('change', () => {
      if (saveChk.checked) {
        const ok = upsertSession(session);
        if (ok) {
          if (saveLabel) saveLabel.textContent = 'Saved';
          if (saveToggle) saveToggle.classList.remove('save-attn');
          setStatus('Saved to your journal.');
          updateLearnedCount();
          warmKnowledgeGraph();
          setStatusLink(session);
        } else {
          saveChk.checked = false;
          setStatus('Could not save. Storage is full or disabled.');
        }
      } else {
        removeSession(session);
        if (saveLabel) saveLabel.textContent = 'Save';
        if (saveToggle) saveToggle.classList.add('save-attn');
        setStatus('Removed from your journal.');
        updateLearnedCount();
        setStatusLink(session);
      }
    });
    if (isTheoryView) {
      prefetchQuiz(session);
      const ty = $('#test-yourself');
      if (ty) ty.addEventListener('click', () => openQuiz(session));
      const tb = $('#teach-back');
      if (tb) tb.addEventListener('click', () => openTeachBack(session));
    }
    const askBtn = $('#ask-pip');
    if (askBtn) askBtn.addEventListener('click', () => openAskPip(session));
    loadConnections(session);
    $('#share-card-btn').addEventListener('click', () => showReflection(session, TIME_LABEL[session.time] || session.time || '15 min'));
    const markDoneBtn = $('#mark-done');
    if (markDoneBtn && session.status !== 'completed') {
      markDoneBtn.addEventListener('click', () => {
        session.status = 'completed';
        session.saved = true;
        const ok = upsertSession(session);
        if (!ok) {
          session.status = 'started';
          session.saved = false;
          setStatus('Could not save. Storage is full or disabled.');
          return;
        }
        markDoneBtn.disabled = true;
        markDoneBtn.textContent = '✓ Completed';
        markDoneBtn.style.color = '#1A6B14';
        if (saveChk) saveChk.checked = true;
        if (saveLabel) saveLabel.textContent = 'Saved';
        if (saveToggle) saveToggle.classList.remove('save-attn');
        setStatus('Marked as completed. Saved to your journal.');
        updateLearnedCount();
        warmKnowledgeGraph();
        setStatusLink(session);
      });
    }
    $('#pick-else').addEventListener('click', () => {
      setHash('#/discover'); renderDiscover();
    });
  }

  // ------------------------------------------------------------------ quiz (theory)
  function quizContentFor(session) {
    const parts = [];
    (session.roadmap || []).forEach(p => parts.push(`${p.title}: ${(p.milestones || []).join(' ')}`));
    (session.plan || []).forEach(sec => sec.steps.forEach(st => parts.push(st.action)));
    if (Array.isArray(session.recap)) parts.push(session.recap.join(' '));
    return parts.join('\n').slice(0, 4000);
  }
  function prefetchQuiz(session) {
    if (!session || session.mode !== 'theory') return;
    const key = session.id || session.topic;
    if (state.quizCache[key]) return;
    const entry = { loading: true, questions: null, error: '' };
    state.quizCache[key] = entry;
    fetch('/api/quiz', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic: session.topic, mode: 'theory', content: quizContentFor(session) }),
    }).then(res => res.ok ? res.json() : res.json().then(j => Promise.reject(new Error((j && j.error) || 'Could not load the quiz.'))))
      .then(data => { entry.loading = false; entry.questions = data.questions || []; })
      .catch(err => { entry.loading = false; entry.error = (err && err.message) || 'Could not load the quiz.'; });
  }
  function openQuiz(session) {
    const key = session.id || session.topic;
    let entry = state.quizCache[key];
    if (!entry || (!entry.loading && !entry.questions && entry.error)) {
      delete state.quizCache[key];
      prefetchQuiz(session);
      entry = state.quizCache[key];
    }
    let qi = 0, score = 0, answered = false, chosen = -1;
    overlayRoot.innerHTML =
      '<div class="timer-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="win98-dialog quiz-dialog">' +
      '<table class="win98-title"><tr><td>Test yourself</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="quiz-close" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body" id="quiz-body"></div>' +
      '</div></div></div></div>';
    const close = () => closeOverlay();
    $('#quiz-close').addEventListener('click', close);
    const body = $('#quiz-body');
    function paint() {
      const e = state.quizCache[key];
      if (!e || e.loading) {
        body.innerHTML = '<div style="text-align:center;padding:12px 0">Pip is writing 3 questions...</div>';
        setTimeout(() => { if (document.body.contains(body)) paint(); }, 250);
        return;
      }
      if (e.error || !e.questions || !e.questions.length) {
        body.innerHTML = `<div>${esc((e && e.error) || 'Could not load the quiz.')}</div>` +
          '<div style="text-align:center;margin-top:10px"><button id="quiz-retry" class="win98-btn">Try again</button> ' +
          '<button id="quiz-close2" class="win98-btn">Close</button></div>';
        const rt = $('#quiz-retry'); if (rt) rt.addEventListener('click', () => { delete state.quizCache[key]; prefetchQuiz(session); paint(); });
        const c2 = $('#quiz-close2'); if (c2) c2.addEventListener('click', close);
        return;
      }
      const qs = e.questions;
      if (qi >= qs.length) {
        const verdict = score === qs.length ? 'Nice. You actually understood it.' : score >= 2 ? 'Solid. Skim the article once more.' : 'Give the article another read, then try again.';
        body.innerHTML = `<div class="quiz-score">You got ${score} out of ${qs.length}</div><div style="margin-bottom:10px">${esc(verdict)}</div>` +
          '<div style="text-align:center"><button id="quiz-again" class="win98-btn" style="margin-right:6px">Try again</button>' +
          '<button id="quiz-close3" class="win98-btn">Close</button></div>';
        const ag = $('#quiz-again'); if (ag) ag.addEventListener('click', () => { qi = 0; score = 0; answered = false; chosen = -1; paint(); });
        const c3 = $('#quiz-close3'); if (c3) c3.addEventListener('click', close);
        return;
      }
      const q = qs[qi];
      let h = `<div class="quiz-progress">Question ${qi + 1} of ${qs.length}</div>` +
        `<div class="quiz-q">${esc(q.q)}</div>`;
      q.options.forEach((opt, i) => {
        let cls = 'quiz-opt';
        if (answered) {
          if (i === q.answer) cls += ' correct';
          else if (i === chosen) cls += ' wrong';
        }
        h += `<label class="${cls}"><input type="radio" name="quiz-opt" value="${i}"${chosen === i ? ' checked' : ''}${answered ? ' disabled' : ''}>${esc(opt)}</label>`;
      });
      if (answered) {
        const ok = chosen === q.answer;
        h += `<div class="quiz-feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Correct!' : 'Not quite.'}</div>` +
          `<div class="quiz-feedback" style="margin-top:-4px">${esc(q.why)}</div>` +
          `<div style="text-align:center;margin-top:8px"><button id="quiz-next" class="win98-btn">${qi + 1 === qs.length ? 'See score' : 'Next question'}</button></div>`;
      } else {
        h += '<div style="text-align:center;margin-top:8px"><button id="quiz-check" class="win98-btn"' + (chosen < 0 ? ' disabled' : '') + '>Check answer</button></div>';
      }
      body.innerHTML = h;
      $$('input[name="quiz-opt"]', body).forEach(inp => inp.addEventListener('change', () => { chosen = Number(inp.value); const cb = $('#quiz-check'); if (cb) cb.disabled = chosen < 0; }));
      const ck = $('#quiz-check');
      if (ck) ck.addEventListener('click', () => {
        if (chosen < 0) return;
        answered = true;
        if (chosen === q.answer) score += 1;
        paint();
      });
      const nx = $('#quiz-next');
      if (nx) nx.addEventListener('click', () => { qi += 1; answered = false; chosen = -1; paint(); });
    }
    paint();
  }

  // ------------------------------------------------------------------ teach it back + ask Pip
  function lessonTextFor(session) {
    const parts = [];
    (session.roadmap || []).forEach(p => parts.push(`${p.title}: ${(p.milestones || []).join(' ')}${p.tryThis ? ' Try this: ' + p.tryThis : ''}`));
    const plan = Array.isArray(session.plan) && session.plan.length ? session.plan : [{ steps: session.day1Plan || [] }];
    plan.forEach(sec => (sec.steps || []).forEach(st => parts.push(st.action || '')));
    if (Array.isArray(session.recap)) parts.push(session.recap.join(' '));
    return parts.join('\n').slice(0, 4000);
  }
  function recordSessionStep(session, step, meta) {
    if (!session || !meta) return;
    if (!Array.isArray(session.meta)) session.meta = [];
    session.meta.push({ step, model: meta.model || '', ms: meta.ms || 0, fallback: false });
    if (session.saved) upsertSession(session);
  }
  function openTeachBack(session) {
    const topic = session.topic || '';
    let lastText = '';
    const close = () => { document.removeEventListener('keydown', onKey); closeOverlay(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const shell = (title, inner) =>
      '<div class="timer-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="win98-dialog quiz-dialog">' +
      `<table class="win98-title"><tr><td>${title}</td>` +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="tb-close" aria-label="Close">X</button></td></tr></table>' +
      `<div class="win98-body" id="tb-body">${inner}</div>` +
      '</div></div></div></div>';
    const bindClose = () => { const x = $('#tb-close'); if (x) x.addEventListener('click', close); };
    const paintForm = (prefill) => {
      overlayRoot.innerHTML = shell('Teach it back',
        `<div class="quiz-q">Explain &ldquo;${esc(topic)}&rdquo; in your own words.</div>` +
        '<div style="margin-bottom:6px">Try 3 sentences. Pretend you&rsquo;re telling a friend.</div>' +
        `<textarea id="tb-input" class="tb-input" rows="4" maxlength="800" placeholder="Type your explanation...">${esc(prefill || '')}</textarea>` +
        '<div style="text-align:center;margin-top:8px">' +
        '<button id="tb-check" class="win98-btn" style="margin-right:6px">Check my explanation</button>' +
        '<button id="tb-close2" class="win98-btn">Close</button>' +
        '</div><div id="tb-error" style="color:#CC0000;font-weight:bold;margin-top:6px" hidden></div>');
      bindClose();
      $('#tb-close2').addEventListener('click', close);
      const input = $('#tb-input');
      const checkBtn = $('#tb-check');
      const errEl = $('#tb-error');
      checkBtn.addEventListener('click', async () => {
        const text = (input.value || '').trim();
        if (text.length < 15) { if (errEl) { errEl.textContent = 'Write a bit more first.'; errEl.hidden = false; } input.focus(); return; }
        lastText = text;
        checkBtn.disabled = true;
        input.disabled = true;
        $('#tb-body').innerHTML = '<div style="text-align:center;padding:16px 0">Pip is reading your explanation...</div>';
        try {
          const res = await fetch('/api/teachback', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ topic, content: lessonTextFor(session), explanation: text }),
          });
          if (!res.ok) {
            let msg = 'Could not check that right now. Try again in a minute.';
            try { const j = await res.json(); msg = j.error || msg; } catch { /* ignore */ }
            paintForm(text);
            const e2 = $('#tb-error'); if (e2) { e2.textContent = msg; e2.hidden = false; }
            return;
          }
          const data = await res.json();
          if (data.meta) recordSessionStep(session, 'teachback', data.meta);
          session.teachBack = { score: data.result.score, verdict: data.result.verdict, date: new Date().toISOString().slice(0, 10) };
          if (session.saved) upsertSession(session);
          paintResult(data.result);
        } catch {
          paintForm(text);
          const e2 = $('#tb-error'); if (e2) { e2.textContent = 'Could not check that. Check your connection.'; e2.hidden = false; }
        }
      });
    };
    const paintResult = (result) => {
      const heading = result.verdict === 'got it' ? 'Got it!' : result.verdict === 'almost' ? 'Halfway there' : 'Good start';
      let h = `<div class="quiz-score">${esc(heading)}</div><div style="margin-bottom:8px">You've got <b>${esc(result.score)} of 3</b> key ideas.</div>`;
      if (result.right && result.right.length) {
        h += '<div style="margin-bottom:6px"><b>You got right:</b><ul style="margin:4px 0 0;padding-left:20px;list-style-type:square">' + result.right.map(r => `<li>${esc(r)}</li>`).join('') + '</ul></div>';
      }
      if (result.missing && result.missing.length) {
        h += '<div style="margin-bottom:6px"><b>Fix this:</b><ul style="margin:4px 0 0;padding-left:20px;list-style-type:square">' + result.missing.map(r => `<li>${esc(r)}</li>`).join('') + '</ul></div>';
      }
      if (result.correction) {
        h += `<div class="try-this-box"><div class="try-this-head">PIP SAYS</div>${esc(result.correction)}</div>`;
      }
      h += '<div style="text-align:center;margin-top:10px">' +
        '<button id="tb-again" class="win98-btn" style="margin-right:6px">Try again</button>' +
        '<button id="tb-close3" class="win98-btn">Close</button></div>';
      $('#tb-body').innerHTML = h;
      $('#tb-close3').addEventListener('click', close);
      $('#tb-again').addEventListener('click', () => paintForm(lastText));
    };
    paintForm('');
  }
  function openAskPip(session) {
    const topic = session.topic || '';
    const mode = session.mode || 'skill';
    const key = session.id || topic;
    const hist = state.askHistory[key] || (state.askHistory[key] = []);
    let pending = false;
    let lastError = '';
    const close = () => { document.removeEventListener('keydown', onKey); closeOverlay(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlayRoot.innerHTML =
      '<div class="timer-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="win98-dialog quiz-dialog">' +
      '<table class="win98-title"><tr><td>Ask Pip</td>' +
      '<td width="22" align="right" style="padding:2px 3px"><button class="win98-x" id="ask-close" aria-label="Close">X</button></td></tr></table>' +
      '<div class="win98-body">' +
      `<div style="margin-bottom:6px">Ask anything about <b>${esc(topic)}</b>.</div>` +
      '<div id="ask-log" class="ask-log" aria-live="polite"></div>' +
      '<div class="ask-chips">' +
      '<button class="ask-chip" type="button" data-q="Why does this work?">Why does this work?</button>' +
      '<button class="ask-chip" type="button" data-q="Give me a real example">Give me a real example</button>' +
      '<button class="ask-chip" type="button" data-q="What should I try first?">What should I try first?</button>' +
      '</div>' +
      '<div class="ask-form">' +
      '<input type="text" id="ask-input" class="comment-input" maxlength="300" placeholder="Type a question...">' +
      '<button id="ask-send" class="win98-btn" type="button">Send</button>' +
      '</div>' +
      '</div></div></div></div></div>';
    $('#ask-close').addEventListener('click', close);
    const log = $('#ask-log');
    const input = $('#ask-input');
    const sendBtn = $('#ask-send');
    let slowTimer = null;
    let slow = false;
    const paintLog = () => {
      let h = '';
      hist.forEach(m => {
        if (m.role === 'user') h += `<div class="ask-user">${esc(m.content)}</div>`;
        else h += `<div class="ask-pip">${esc(m.content)}</div>`;
      });
      if (pending) h += `<div class="ask-pip">${slow ? 'Pip is taking longer than usual...' : 'Pip is thinking...'}</div>`;
      if (lastError) h += `<div class="ask-error">${esc(lastError)}</div>`;
      log.innerHTML = h || '<div class="ask-empty">Ask Pip a question about this lesson.</div>';
      log.scrollTop = log.scrollHeight;
      $$('.ask-chip', overlayRoot).forEach(ch => { ch.disabled = pending; });
    };
    const send = async (raw) => {
      const q = String(raw != null ? raw : input.value || '').trim();
      if (!q || pending) return;
      pending = true;
      slow = false;
      lastError = '';
      sendBtn.disabled = true;
      input.value = '';
      hist.push({ role: 'user', content: q });
      paintLog();
      clearTimeout(slowTimer);
      slowTimer = setTimeout(() => { if (pending) { slow = true; paintLog(); } }, 8000);
      const abortCtrl = new AbortController();
      const hardTimer = setTimeout(() => abortCtrl.abort(), 25000);
      try {
        const res = await fetch('/api/ask', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          signal: abortCtrl.signal,
          body: JSON.stringify({
            topic, mode, content: lessonTextFor(session), question: q,
            history: hist.slice(0, -1).slice(-6).map(m => ({ role: m.role, content: m.content })),
          }),
        });
        clearTimeout(hardTimer);
        if (!res.ok) {
          let msg = 'Could not answer that. Try again in a minute.';
          try { const j = await res.json(); msg = j.error || msg; } catch { /* ignore */ }
          hist.pop();
          lastError = msg;
          input.value = q;
          pending = false;
          sendBtn.disabled = false;
          paintLog();
          return;
        }
        const data = await res.json();
        hist.push({ role: 'assistant', content: data.answer });
        if (hist.length > 10) hist.splice(0, hist.length - 10);
        if (data.meta) recordSessionStep(session, 'ask', data.meta);
        pending = false;
        sendBtn.disabled = false;
        paintLog();
        input.focus();
      } catch (err) {
        clearTimeout(hardTimer);
        hist.pop();
        lastError = (err && err.name === 'AbortError') ? 'Pip took too long to answer. Try again.' : 'Could not answer that. Check your connection.';
        input.value = q;
        pending = false;
        slow = false;
        sendBtn.disabled = false;
        paintLog();
      } finally {
        clearTimeout(slowTimer);
        slow = false;
      }
    };
    sendBtn.addEventListener('click', () => send());
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    $$('.ask-chip', overlayRoot).forEach(ch => ch.addEventListener('click', () => send(ch.dataset.q)));
    paintLog();
  }

  // ------------------------------------------------------------------ what to learn next (AI connections)
  function loadConnections(session) {
    const holder = $('#next-connections');
    if (!holder) return;
    const topic = session.topic || '';
    if (!topic) return;
    const key = topic.toLowerCase();
    const mode = session.mode === 'theory' ? 'theory' : 'skill';
    const paint = (data) => {
      if (!data || !Array.isArray(data.connections) || !data.connections.length) return;
      const target = $('#next-connections');
      if (!target) return;
      let h = '<hr class="bevel-hr"><div class="sec-bar">What to Learn Next</div><div class="panel" style="background:#FFFFFF">';
      data.connections.forEach(c => {
        h += `<div style="margin-bottom:6px"><a href="#/discover" class="conn-link" data-conn="${esc(c.topic)}" style="font-weight:bold">${esc(c.topic)}</a>. ${esc(c.why)}</div>`;
      });
      h += '</div>';
      target.innerHTML = h;
      $$('.conn-link', target).forEach(a => a.addEventListener('click', (ev) => {
        ev.preventDefault();
        const t = a.dataset.conn;
        clearInterestField();
        interestsInput.value = t;
        const time = session.time || '15m';
        selectMode(mode); selectTime(time); syncGo();
        goSuggestions(mode, time, t, { force: true });
      }));
    };
    if (state.connCache[key]) { paint(state.connCache[key]); return; }
    fetch('/api/connections', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic }),
    }).then(res => res.ok ? res.json() : null)
      .then(data => { if (data) { state.connCache[key] = data; paint(data); } })
      .catch(() => null);
  }

  // ------------------------------------------------------------------ knowledge web (journal)
  function savedTopics() {
    const sessions = storeGet('discovia_sessions', []).filter(x => x && x.topic);
    const seen = new Set();
    const out = [];
    for (let i = sessions.length - 1; i >= 0; i--) {
      const t = String(sessions[i].topic).trim();
      const k = t.toLowerCase();
      if (!t || seen.has(k)) continue;
      seen.add(k);
      out.push(t);
    }
    return out; // most recent first
  }
  function warmKnowledgeGraph() {
    const topics = savedTopics().slice(0, 8);
    if (topics.length < 2) return;
    try {
      fetch('/api/knowledge-graph', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ topics }),
      }).catch(() => null);
    } catch { /* ignore */ }
  }
  function wrapNodeLabel(label) {
    const words = String(label || '').split(/\s+/).filter(Boolean);
    const maxChars = 19;
    const lines = [];
    let cur = '';
    for (const w of words) {
      if (!cur) { cur = w; continue; }
      if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= 2) return lines;
    return [lines[0], lines.slice(1).join(' ')];
  }
  function graphHash(str) {
    let h = 2166136261;
    const t = String(str || '');
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // MS Paint style aliased line: 1px horizontal runs stepped across rows
  function pixelLine(x1, y1, x2, y2) {
    const xa = Math.round(x1), ya = Math.round(y1), xb = Math.round(x2), yb = Math.round(y2);
    const dx = xb - xa, dy = yb - ya;
    if (dx === 0) return `<div class="kg-px" style="left:${xa}px;top:${Math.min(ya, yb)}px;width:1px;height:${Math.abs(dy) + 1}px"></div>`;
    let out = '';
    if (Math.abs(dx) >= Math.abs(dy)) {
      const n = Math.abs(dx), step = dx > 0 ? 1 : -1;
      let runStart = xa, runY = ya;
      for (let i = 1; i <= n; i++) {
        const x = xa + step * i;
        const y = Math.round(ya + dy * (i / n));
        if (y !== runY) {
          const l = Math.min(runStart, x - step), w = Math.abs((x - step) - runStart) + 1;
          out += `<div class="kg-px" style="left:${l}px;top:${runY}px;width:${w}px"></div>`;
          runStart = x; runY = y;
        }
      }
      const l = Math.min(runStart, xb), w = Math.abs(xb - runStart) + 1;
      out += `<div class="kg-px" style="left:${l}px;top:${runY}px;width:${w}px"></div>`;
    } else {
      const n = Math.abs(dy), step = dy > 0 ? 1 : -1;
      for (let i = 0; i <= n; i++) {
        const y = ya + step * i;
        const x = Math.round(xa + dx * (i / n));
        out += `<div class="kg-px" style="left:${x}px;top:${y}px;width:1px"></div>`;
      }
    }
    return out;
  }
  function knowledgeWebHTML(data, totalTopics) {
    const nodes = (data.nodes || []).slice(0, 8);
    const edges = (data.edges || []).filter(e => e && e.from !== e.to);
    // fit the board to the panel so nothing gets clipped on narrow windows
    const panelEl = document.getElementById('kg-panel');
    const availW = panelEl && panelEl.clientWidth ? panelEl.clientWidth - 4 : 700;
    const W = Math.max(340, Math.min(700, availW));
    const H = W < 520 ? 470 : 400;
    const topY = 30, botY = H - 52;
    const geom = {};
    nodes.forEach(n => {
      const lines = wrapNodeLabel(n.label);
      const maxLen = Math.max(...lines.map(l => l.length));
      const w = Math.min(180, Math.max(70, maxLen * 7.2 + 26));
      const h = lines.length > 1 ? 46 : 30;
      geom[n.id] = { lines, w, h };
    });
    // force layout: repel boxes, pull connected ones together, keep everything on the board
    const pos = {};
    const N = nodes.length || 1;
    nodes.forEach((n, i) => {
      const h = graphHash('p:' + n.label);
      const a = (i / N) * Math.PI * 2 + ((h % 50) / 50 - 0.25);
      pos[n.id] = { x: W / 2 + Math.cos(a) * 200, y: (topY + botY) / 2 + Math.sin(a) * 110 };
    });
    const K = 190;
    let temp = 46;
    for (let iter = 0; iter < 240; iter++) {
      const disp = {};
      nodes.forEach(n => { disp[n.id] = { x: 0, y: 0 }; });
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = nodes[i], b = nodes[j];
          let dx = pos[a.id].x - pos[b.id].x, dy = pos[a.id].y - pos[b.id].y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d < 0.05) { dx = 1; dy = 0; }
          const minD = (geom[a.id].w + geom[b.id].w) / 2 + 42;
          const push = (K * K) / d * (d < minD ? 3.4 : 1);
          const ux = dx / d, uy = dy / d;
          disp[a.id].x += ux * push; disp[a.id].y += uy * push;
          disp[b.id].x -= ux * push; disp[b.id].y -= uy * push;
        }
      }
      edges.forEach(e => {
        const a = pos[e.from], b = pos[e.to];
        if (!a || !b) return;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const pull = (d * d) / K * 0.5;
        const ux = dx / d, uy = dy / d;
        disp[e.from].x += ux * pull; disp[e.from].y += uy * pull;
        disp[e.to].x -= ux * pull; disp[e.to].y -= uy * pull;
      });
      nodes.forEach(n => {
        const p = pos[n.id], g = geom[n.id];
        disp[n.id].x += (W / 2 - p.x) * 0.05;
        disp[n.id].y += ((topY + botY) / 2 - p.y) * 0.08;
        const d = Math.hypot(disp[n.id].x, disp[n.id].y) || 0.01;
        const step = Math.min(d, temp);
        p.x += disp[n.id].x / d * step;
        p.y += disp[n.id].y / d * step;
        p.x = Math.max(g.w / 2 + 10, Math.min(W - g.w / 2 - 10, p.x));
        p.y = Math.max(topY + g.h / 2, Math.min(botY - g.h / 2, p.y));
      });
      temp *= 0.982;
    }
    // hard overlap cleanup so boxes never sit on top of each other
    for (let pass = 0; pass < 60; pass++) {
      let moved = false;
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = nodes[i], b = nodes[j];
          const ovX = (geom[a.id].w + geom[b.id].w) / 2 + 16 - Math.abs(pos[a.id].x - pos[b.id].x);
          const ovY = (geom[a.id].h + geom[b.id].h) / 2 + 16 - Math.abs(pos[a.id].y - pos[b.id].y);
          if (ovX > 0 && ovY > 0) {
            moved = true;
            if (ovX < ovY) {
              const sgn = pos[a.id].x < pos[b.id].x ? -1 : 1;
              pos[a.id].x += sgn * ovX / 2; pos[b.id].x -= sgn * ovX / 2;
            } else {
              const sgn = pos[a.id].y < pos[b.id].y ? -1 : 1;
              pos[a.id].y += sgn * ovY / 2; pos[b.id].y -= sgn * ovY / 2;
            }
          }
        }
      }
      nodes.forEach(n => {
        const g = geom[n.id];
        pos[n.id].x = Math.max(g.w / 2 + 10, Math.min(W - g.w / 2 - 10, pos[n.id].x));
        pos[n.id].y = Math.max(topY + g.h / 2, Math.min(botY - g.h / 2, pos[n.id].y));
      });
      if (!moved) break;
    }
    // tiny hand-placed nudge (stable per label)
    nodes.forEach(n => {
      const h = graphHash('j:' + n.label);
      const g = geom[n.id];
      pos[n.id].x = Math.max(g.w / 2 + 8, Math.min(W - g.w / 2 - 8, pos[n.id].x + ((h % 13) - 6)));
      pos[n.id].y = Math.max(topY + g.h / 2, Math.min(botY - g.h / 2, pos[n.id].y + (((h >> 8) % 11) - 5)));
    });
    const edgePoint = (from, to, w, h) => {
      const dx = to.x - from.x, dy = to.y - from.y;
      if (!dx && !dy) return { x: from.x, y: from.y };
      const tx = dx ? (w / 2 + 2) / Math.abs(dx) : Infinity;
      const ty = dy ? (h / 2 + 2) / Math.abs(dy) : Infinity;
      const t = Math.min(tx, ty, 1);
      return { x: from.x + dx * t, y: from.y + dy * t };
    };
    const overlapArea = (a, b) => {
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      return w > 0 && h > 0 ? w * h : 0;
    };
    const segHitsRect = (p1, p2, r) => {
      for (let i = 0; i <= 24; i++) {
        const x = p1.x + (p2.x - p1.x) * i / 24, y = p1.y + (p2.y - p1.y) * i / 24;
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
      }
      return false;
    };
    let html = `<div class="kg-board" style="width:${W}px;height:${H}px" role="img" aria-label="Knowledge web">`;
    // plain 1px solid stepped lines
    const segs = [];
    edges.forEach(e => {
      const a = pos[e.from], b = pos[e.to];
      if (!a || !b) return;
      const p1 = edgePoint(a, b, geom[e.from].w, geom[e.from].h);
      const p2 = edgePoint(b, a, geom[e.to].w, geom[e.to].h);
      segs.push({ e, p1, p2 });
      html += pixelLine(p1.x, p1.y, p2.x, p2.y);
    });
    // nodes: plain beveled boxes
    nodes.forEach(n => {
      const p = pos[n.id];
      const g = geom[n.id];
      const x = p.x - g.w / 2, y = p.y - g.h / 2;
      html += `<div class="kg-node" data-label="${esc(n.label)}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${g.w.toFixed(1)}px;min-height:${g.h}px">${g.lines.map(l => esc(l)).join('<br>')}</div>`;
    });
    // edge labels: raw text, each placed where it collides least with boxes and other labels
    const placed = nodes.map(n => ({
      x: pos[n.id].x - geom[n.id].w / 2 - 4, y: pos[n.id].y - geom[n.id].h / 2 - 4,
      w: geom[n.id].w + 8, h: geom[n.id].h + 8,
    }));
    segs.forEach(({ e, p1, p2 }) => {
      const label = String(e.label || '').trim();
      if (!label) return;
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const dl = Math.hypot(dx, dy) || 1;
      let nx = -dy / dl, ny = dx / dl;
      if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
      const maxLabelW = W < 520 ? 118 : 140;
      const charsPerLine = Math.floor(maxLabelW / 6.7);
      const estLines = Math.max(1, Math.ceil(label.length / charsPerLine));
      const lw = Math.min(maxLabelW, label.length * 6.7 + 6);
      const lh = estLines * 13.5 + 2;
      const base = 12 + estLines * 5;
      const offs = [base, -base, base + 10, -(base + 10), base + 22, -(base + 22), base + 36, -(base + 36)];
      const ts = [0.5, 0.44, 0.56, 0.36, 0.64, 0.28, 0.72, 0.2, 0.8, 0.12, 0.88];
      let best = null, bestScore = Infinity;
      for (const t of ts) {
        const bx = p1.x + dx * t, by = p1.y + dy * t;
        for (const o of offs) {
          const cx = bx + nx * o, cy = by + ny * o;
          const rect = { x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh };
          if (rect.x < 4 || rect.y < 4 || rect.x + lw > W - 4 || rect.y + lh > H - 26) continue;
          let score = Math.abs(t - 0.5) * 30 + Math.abs(o) * 0.15;
          for (let pi = 0; pi < placed.length; pi++) score += overlapArea(rect, placed[pi]) * (pi < nodes.length ? 200 : 40);
          for (const sg of segs) if (segHitsRect(sg.p1, sg.p2, rect)) score += 400;
          if (score < bestScore) { bestScore = score; best = { cx, cy, rect }; }
        }
      }
      if (!best) {
        const mx = (p1.x + p2.x) / 2 + nx * (13 + estLines * 5);
        const my = (p1.y + p2.y) / 2 + ny * (13 + estLines * 5);
        best = { cx: mx, cy: my, rect: { x: mx - lw / 2, y: my - lh / 2, w: lw, h: lh } };
      }
      placed.push(best.rect);
      html += `<div class="kg-edge-label" style="left:${best.cx.toFixed(1)}px;top:${best.cy.toFixed(1)}px;width:${maxLabelW}px;transform:translate(-50%,-50%)">${esc(label)}</div>`;
    });
    html += '</div>';
    const theme = String(data.clusterTheme || '').trim();
    const left = typeof data.leftOut === 'number' ? data.leftOut : Math.max(0, totalTopics - nodes.length);
    const subtitle = theme
      ? `<div class="kg-theme">Cluster: ${esc(theme)}${left > 0 ? ` (${left} more topic${left === 1 ? '' : 's'} not shown)` : ''}</div>`
      : (left > 0 ? `<div class="kg-theme">${left} more saved topic${left === 1 ? '' : 's'} not shown</div>` : '');
    const note = `Generated by Pip from your ${totalTopics} saved topic${totalTopics === 1 ? '' : 's'}.` + (edges.length ? '' : ' No real links between these yet.');
    return subtitle + html + `<div class="kg-note">${esc(note)}</div>`;
  }
  function bindKnowledgeNodes() {
    const panel = $('#kg-panel');
    if (!panel) return;
    $$('.kg-node', panel).forEach(g => {
      g.addEventListener('click', () => {
        const label = g.dataset.label || '';
        const sessions = storeGet('discovia_sessions', []);
        const match = sessions.slice().reverse().find(s => s && String(s.topic || '').toLowerCase() === label.toLowerCase())
          || sessions.slice().reverse().find(s => s && String(s.topic || '').toLowerCase().startsWith(label.toLowerCase().slice(0, 8)));
        if (match) { state.activeSession = match; setHash('#/package'); renderPackageView(match); }
      });
    });
  }
  function loadKnowledgeWeb() {
    const panel = $('#kg-panel');
    if (!panel) return;
    const all = savedTopics();
    if (all.length < 2) {
      panel.innerHTML = '<div style="border:1px dotted #999999;padding:10px;text-align:center;color:#666666;font:11px Verdana, DejaVu Sans Web, Geneva, sans-serif">Learn a few more things and Pip will map your knowledge here.</div>';
      return;
    }
    const topics = all.slice(0, 20);
    const key = topics.map(t => t.toLowerCase()).sort().join('|');
    if (state.graphCache[key]) {
      panel.innerHTML = knowledgeWebHTML(state.graphCache[key], all.length);
      bindKnowledgeNodes();
      return;
    }
    panel.textContent = 'Pip is connecting the dots...';
    fetch('/api/knowledge-graph', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topics }),
    }).then(res => res.ok ? res.json() : res.json().then(j => Promise.reject(new Error((j && j.error) || 'Could not map your topics right now.'))))
      .then(data => {
        state.graphCache[key] = data;
        const el = $('#kg-panel');
        if (el) { el.innerHTML = knowledgeWebHTML(data, all.length); bindKnowledgeNodes(); }
      })
      .catch(err => {
        const el = $('#kg-panel');
        if (!el) return;
        el.innerHTML = `<span>${esc((err && err.message) || 'Could not map your topics right now.')}</span> <button id="kg-retry" class="win98-btn">Try again</button>`;
        const b = $('#kg-retry');
        if (b) b.addEventListener('click', loadKnowledgeWeb);
      });
  }

  // ------------------------------------------------------------------ timer + reflection + share card
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function weekdayOf(dateStr) {
    const d = new Date((dateStr || '') + 'T12:00:00');
    return isNaN(d.getTime()) ? '' : WEEKDAYS[d.getDay()];
  }
  // Weekend = one sitting per day; Ongoing = one daily session. Tag each card with its session/day number.
  function nextSessionTag(session) {
    if (session.time !== 'weekend' && session.time !== 'ongoing') return '';
    const cards = storeGet('discovia_cards', []);
    const same = cards.filter(c => c && c.topic === session.topic && (c.time === session.time || (session.time === 'weekend' && /^Weekend/.test(c.sessionTag || '')) || (session.time === 'ongoing' && /^Ongoing/.test(c.sessionTag || ''))));
    const n = same.length + 1;
    if (session.time === 'weekend') return `Weekend · Session ${n}`;
    return `Ongoing · Day ${n}`;
  }
  function pickPipLine(card) {
    const weekday = weekdayOf(card.date);
    const lines = [
      'You actually did it!',
      `${card.timeSpent || '15 min'} well spent.`,
      'Tell someone about this.',
      "That's one more thing you know.",
      weekday ? `Not bad for a ${weekday}.` : 'Not bad at all.',
      'Pip is proud.',
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  function publishCard(card) {
    try {
      fetch('/api/cards', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(card),
      }).catch(() => null);
    } catch { /* offline: card stays local */ }
  }
  function updateStoredCard(card) {
    const cards = storeGet('discovia_cards', []);
    const i = cards.findIndex(c => c && c.id === card.id);
    if (i >= 0) cards[i] = card; else cards.push(card);
    const ok = storeSet('discovia_cards', cards);
    if (ok) publishCard(card); // share cards are public: everyone sees them on the Share Cards page
    return ok;
  }
  // Resize + compress an uploaded photo so several cards fit in localStorage.
  function processPhotoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file chosen.'));
      if (!/^image\//i.test(file.type || '')) return reject(new Error('That file is not an image. Pick a photo.'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('That photo is too big (max 12 MB).'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Could not read that image.'));
        img.onload = () => {
          const maxSide = 800;
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function fmtTime(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function startTimer(session) {
    const total = TIME_SECONDS[session.time] || 15 * 60;
    let remaining = total;
    const sessionTag = nextSessionTag(session);
    session.sessionTag = sessionTag;
    const note = session.time === 'weekend'
      ? 'Phone down. Do today\'s part. Come back when the clock says so.'
      : session.time === 'ongoing'
        ? `Phone down. Do today's ${Math.round(total / 60)} minutes. Come back tomorrow for the next day.`
        : 'Phone down. Go do the thing. Come back when the clock says so.';
    const pipLines = ['Go go go!', 'Pip will wait here.', 'You\'ve got this. Go!', 'Pip is not going anywhere.'];
    const pipLine = pipLines[Math.floor(Math.random() * pipLines.length)];
    overlayRoot.innerHTML =
      '<div class="timer-page-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="win98-dialog timer-dialog">' +
      '<table class="win98-title"><tr><td>Phone Down</td></tr></table>' +
      '<div class="win98-body">' +
      `<div class="timer-topic">${esc(session.topic)}</div>` +
      (sessionTag ? `<div class="timer-note" style="font-weight:bold;color:#800080">${esc(sessionTag)}</div>` : '') +
      `<div class="timer-digits" id="timer-digits">${fmtTime(remaining)}</div>` +
      `<div class="timer-note">${esc(note)}</div>` +
      '<button id="im-back" class="win98-btn">I\'m back</button>' +
      `<div class="timer-pip-row"><span data-icon="pip" data-size="44" style="display:inline-block;line-height:0"></span><div class="timer-bubble">${esc(pipLine)}</div></div>` +
      '</div></div>' +
      '</div></div></div>';
    renderIcons(overlayRoot);
    setStatus('Phone down. Timer running.');
    const digits = $('#timer-digits');
    const stopTick = () => {
      if (state.timerHandle) { clearInterval(state.timerHandle); state.timerHandle = null; }
    };
    state.timerHandle = setInterval(() => {
      if (!document.body.contains(digits)) { stopTick(); return; } // overlay was closed / navigated away
      remaining -= 1;
      if (remaining <= 0) {
        stopTick();
        digits.textContent = '00:00';
        showReflection(session, Math.max(1, Math.round(total / 60)) + ' min');
      } else {
        digits.textContent = fmtTime(remaining);
      }
    }, 1000);
    $('#im-back').addEventListener('click', () => {
      stopTick();
      const elapsed = total - remaining;
      const mins = Math.max(1, Math.round(elapsed / 60));
      showReflection(session, mins + ' min');
    });
  }

  function showReflection(session, timeSpent) {
    overlayRoot.innerHTML =
      '<div class="timer-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="reflect-panel">' +
      `<div class="timer-topic" style="margin-bottom:6px">${esc(session.topic)} &middot; ${esc(timeSpent)}</div>` +
      (session.sessionTag ? `<div style="margin-bottom:6px;font-weight:bold;color:#800080">${esc(session.sessionTag)}</div>` : '') +
      '<div style="margin-bottom:6px"><b>How did it go? What did you figure out?</b></div>' +
      '<textarea id="reflect-text" maxlength="500" placeholder="Write a few words about what you tried and learned..."></textarea>' +
      '<div id="reflect-error" style="color:#CC0000;font-weight:bold;margin-top:6px" hidden>Write a few words first. Even one sentence counts!</div>' +
      '<div style="margin-top:8px;text-align:right"><button id="reflect-done" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 16px" disabled>Done</button></div>' +
      '</div></div></div></div>';
    setStatus('Writing your takeaway...');
    const reflectText = $('#reflect-text');
    const reflectBtn = $('#reflect-done');
    reflectText.addEventListener('input', () => {
      const has = reflectText.value.trim().length > 0;
      reflectBtn.disabled = !has;
      if (has) $('#reflect-error').hidden = true;
    });
    reflectBtn.addEventListener('click', async () => {
      const text = reflectText.value.trim();
      if (!text) { $('#reflect-error').hidden = false; return; }
      const btn = reflectBtn;
      const token = state.reqToken;
      btn.disabled = true; btn.textContent = 'Pip is thinking...';
      let data = null;
      let serverError = '';
      try {
        const res = await fetch('/api/reflect', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ topic: session.topic, timeSpent, text }),
        });
        if (res.ok) data = await res.json();
        else {
          try { const j = await res.json(); serverError = j.error || ''; } catch { serverError = ''; }
        }
      } catch { data = null; }
      if (token !== state.reqToken) return; // user navigated away while Pip was thinking
      if (!data && serverError) {
        // e.g. 429 "Whoa slow down! Try again in a minute." — let them retry instead of faking a card
        const errEl = $('#reflect-error');
        if (errEl) { errEl.textContent = serverError; errEl.hidden = false; }
        btn.disabled = false; btn.textContent = 'Done';
        return;
      }
      if (!data) {
        data = { takeaway: 'You gave it a real go today. That is how learning sticks.', card: { topic: session.topic, timeSpent, date: new Date().toISOString().slice(0, 10), takeaway: 'You gave it a real go today. That is how learning sticks.' } };
      }
      const card = Object.assign({
        id: 'card-' + Date.now(),
        userText: text,
        mode: session.mode || '',
        time: session.time || '',
        sessionTag: session.sessionTag || '',
        username: USERNAME,
        content: {
          roadmap: session.roadmap || session.roadmap || [],
          plan: session.plan || [],
          recap: session.recap || [],
          whatYouCanDo: session.whatYouCanDo || [],
          resources: session.resources || [],
        },
      }, data.card);
      card.pipLine = pickPipLine(card);
      updateStoredCard(card);
      // mark session completed and make sure it is saved in the journal
      session.status = 'completed';
      upsertSession(session);
      warmKnowledgeGraph();
      setStatus('Ready.');
      showShareCard(card, true);
    });
  }

  function truncate(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1).replace(/\s+$/, '') + '…' : s;
  }
  function cardHTML(card) {
    const modeLabel = card.mode === 'theory' ? 'Theory' : card.mode === 'skill' ? 'Skill' : card.mode === 'surprise' ? 'Surprise Me!' : '';
    const modeClass = card.mode === 'theory' ? 'sc-badge-theory' : 'sc-badge-skill';
    const comments = Array.isArray(card.comments) ? card.comments : [];
    const commentCount = typeof card.commentCount === 'number' ? card.commentCount : comments.length;
    const postedBy = card.username || 'Anonymous';
    return '<div class="share-card">' +
      `<div class="sc-topic">${esc(truncate(card.topic, 44))}</div>` +
      '<div class="sc-badges">' +
        (modeLabel ? `<span class="sc-badge ${modeClass}">${esc(modeLabel)}</span>` : '') +
        `<span class="sc-badge sc-badge-time">${esc(card.timeSpent || '')}</span>` +
        (card.sessionTag ? `<span class="sc-badge sc-badge-tag">${esc(card.sessionTag)}</span>` : '') +
      '</div>' +
      (card.photo ? `<div class="sc-photo"><img src="${esc(card.photo)}" alt="Photo from this session"></div>` : '') +
      `<div class="sc-user">${card.userText ? '"' + esc(truncate(card.userText, 200)) + '"' : '&ldquo;I gave it a go.&rdquo;'}</div>` +
      `<div class="sc-ai">Pip says: ${esc(truncate(card.takeaway || '', 140))}</div>` +
      '<div class="sc-pip-row"><span class="sc-pip" data-icon="pip" data-size="42"></span>' +
      `<div class="sc-bubble">${esc(card.pipLine || 'Pip is proud.')}</div></div>` +
      `<div class="sc-post-meta">Posted by <b>${esc(postedBy)}</b> · ${esc(card.date || '')}</div>` +
      `<div class="sc-post-actions">${commentCount} comment${commentCount === 1 ? '' : 's'} · <span class="sc-view-post">View post</span></div>` +
      `<div class="sc-foot">Made with Discovia · ${esc(card.date || '')}</div>` +
      '</div>';
  }

  function shortCardDate(raw) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw || ''));
    if (!m) return String(raw || '');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mi = Number(m[2]) - 1;
    return mi >= 0 && mi < 12 ? months[mi] + ' ' + Number(m[3]) : String(raw || '');
  }
  // compact single-column row used on the Share Cards feed
  function cardRowHTML(card) {
    const modeLabel = card.mode === 'theory' ? 'Theory' : card.mode === 'skill' ? 'Skill' : card.mode === 'surprise' ? 'Surprise Me!' : '';
    const comments = Array.isArray(card.comments) ? card.comments : [];
    const commentCount = typeof card.commentCount === 'number' ? card.commentCount : comments.length;
    const postedBy = card.username || 'Anonymous';
    const metaParts = [modeLabel, card.timeSpent, 'Posted by ' + postedBy, shortCardDate(card.date)].filter(Boolean).map(esc);
    const reflection = card.userText ? '"' + esc(card.userText) + '"' : '&ldquo;I gave it a go.&rdquo;';
    return '<div class="card-row">' +
      `<div class="cr-topic">${esc(card.topic || '')}</div>` +
      `<div class="cr-meta">${metaParts.join(' &middot; ')}</div>` +
      `<div class="cr-text"><span class="cr-user">${reflection}</span></div>` +
      `<div class="cr-actions">${commentCount} comment${commentCount === 1 ? '' : 's'} &middot; <span class="sc-view-post">View post</span></div>` +
      '</div>';
  }

  function saveCardFailed() {
    state.savingCard = false;
    const el = $('#save-error');
    if (el) {
      el.textContent = 'Could not save automatically. Take a screenshot of this card instead.';
      el.hidden = false;
    }
    setStatus('Ready.');
  }
  function saveCardImage(cardEl, card) {
    const errEl = $('#save-error');
    if (errEl) errEl.hidden = true;
    if (state.savingCard) return;
    if (typeof html2canvas !== 'function') {
      // lazy-load the image library only when the user actually saves a card
      const sc = document.createElement('script');
      sc.src = '/vendor/html2canvas.min.js';
      sc.onload = () => saveCardImage(cardEl, card);
      sc.onerror = () => saveCardFailed();
      document.head.appendChild(sc);
      return;
    }
    state.savingCard = true;
    setStatus('Saving image...');
    const done = () => { state.savingCard = false; };
    try {
      html2canvas(cardEl, { backgroundColor: '#FFFFCC', scale: 2 }).then(canvas => {
        const a = document.createElement('a');
        const slug = String(card.topic || 'card').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        a.download = 'discovia-' + (slug || 'card') + '.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
        done();
        setStatus('Ready.');
      }).catch(() => { done(); saveCardFailed(); });
    } catch { done(); saveCardFailed(); }
  }

  function showShareCard(card, fromReflection, notice) {
    const canEdit = Boolean(fromReflection) || storeGet('discovia_cards', []).some(x => x && x.id === card.id);
    overlayRoot.innerHTML =
      '<div class="timer-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="timer-panel" style="min-width:0;max-width:96vw">' +
      `<div style="margin-bottom:8px;font-weight:bold">${fromReflection ? 'Your Share Card' : 'Share Card'}</div>` +
      '<div id="card-holder">' + cardHTML(card) + '</div>' +
      '<div style="margin-top:10px">' +
      ((card.mode === 'theory' || (state.activeSession && state.activeSession.mode === 'theory')) ? '<button id="card-quiz" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 14px; margin-right:6px">Test yourself</button>' : '') +
      (canEdit ? `<button id="card-photo-btn" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 14px; margin-right:6px">${card.photo ? '📸 Replace photo' : '📸 Add a photo'}</button>` : '') +
      (canEdit && card.photo ? '<button id="card-photo-remove" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 14px; margin-right:6px">Remove photo</button>' : '') +
      '<button id="save-card" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 14px; margin-right:6px">Save as Image</button>' +
      `<button id="card-close" style="font:bold 13px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:4px 14px">${fromReflection ? 'Back to Discover' : 'Close'}</button>` +
      '</div><div id="card-msg" style="font-weight:bold;margin-top:6px" hidden></div>' +
      '<div id="save-error" style="color:#CC0000;font-weight:bold;margin-top:6px" hidden></div>' +
      '<input type="file" id="card-photo-input" accept="image/*" style="display:none">' +
      '</div></div></div></div></div>';
    renderIcons(overlayRoot);
    const msgEl = $('#card-msg');
    const showMsg = (text, isError) => {
      if (!msgEl) return;
      msgEl.textContent = text || '';
      msgEl.style.color = isError ? '#CC0000' : '#006600';
      msgEl.hidden = !text;
    };
    if (notice) showMsg(notice, false);
    if (canEdit) {
      const photoInput = $('#card-photo-input');
      $('#card-photo-btn').addEventListener('click', () => photoInput.click());
      photoInput.addEventListener('change', async () => {
        const file = photoInput.files && photoInput.files[0];
        if (!file) return;
        showMsg('Resizing photo...', false);
        try {
          const dataUrl = await processPhotoFile(file);
          const prev = card.photo;
          card.photo = dataUrl;
          if (!updateStoredCard(card)) {
            card.photo = prev;
            showMsg('Photo is too big to save on this device. Card kept without it.', true);
            return;
          }
          showShareCard(card, fromReflection, 'Photo added to your card.');
        } catch (err) {
          showMsg((err && err.message) || 'Could not use that photo.', true);
        }
      });
      const rmBtn = $('#card-photo-remove');
      if (rmBtn) rmBtn.addEventListener('click', () => {
        const prev = card.photo;
        delete card.photo;
        if (!updateStoredCard(card)) { card.photo = prev; showMsg('Could not update the card.', true); return; }
        showShareCard(card, fromReflection, 'Photo removed.');
      });
    }
    const cardQuizBtn = $('#card-quiz');
    if (cardQuizBtn) cardQuizBtn.addEventListener('click', () => {
      const qs = (fromReflection && state.activeSession && state.activeSession.mode === 'theory')
        ? state.activeSession
        : { id: card.id, topic: card.topic, mode: 'theory', roadmap: [], plan: [], recap: [] };
      openQuiz(qs);
    });
    $('#save-card').addEventListener('click', () => saveCardImage($('.share-card', overlayRoot), card));
    $('#card-close').addEventListener('click', () => {
      closeOverlay();
      if (fromReflection) { setHash('#/discover'); renderDiscover(); }
      else if (location.hash === '#/cards') renderCards();
    });
  }

  // ------------------------------------------------------------------ journal
  function renderJournal() {
    const sessions = storeGet('discovia_sessions', []);
    let html = '<div class="sec-bar">My Journal</div>';
    if (!sessions.length) {
      html += '<div class="panel"><b>Nothing here yet!</b><br>Go discover something.<br><br><a href="#/discover">← Back to Discover</a></div>';
    } else {
      const recent = sessions.slice(-20).reverse();
      if (sessions.length > 20) {
        html += `<div class="panel" style="background:#FFFFCC">Showing your most recent 20 of ${sessions.length} entries.</div>`;
      }
      html += '<table class="jtable"><tr><th>Topic</th><th>Mode</th><th>Time</th><th>Date</th><th>Status</th></tr>';
      recent.forEach((s, i) => {
        const done = s.status === 'completed';
        html += `<tr class="clickable${i % 2 ? ' alt' : ''}" data-session="${esc(s.id)}">` +
          `<td><u>${esc(s.topic)}</u></td>` +
          `<td>${esc(MODE_LABEL[s.mode] || s.mode || '')}</td>` +
          `<td>${esc(TIME_LABEL[s.time] || s.time || '')}</td>` +
          `<td>${esc(s.date)}</td>` +
          `<td>${done ? '✓ Completed' : 'Started'}</td></tr>`;
      });
      html += '</table>';
    }
    html += '<hr class="bevel-hr"><div class="sec-bar">Your Knowledge Web</div>';
    html += '<div class="panel" id="kg-panel" style="background:#FFFFFF">Pip is connecting the dots...</div>';
    showPage(html);
    loadKnowledgeWeb();
    $$('tr[data-session]', viewPage).forEach(tr => {
      tr.setAttribute('tabindex', '0');
      tr.setAttribute('role', 'button');
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tr.click(); } });
    });
    $$('tr[data-session]', viewPage).forEach(tr => tr.addEventListener('click', () => {
      const s = storeGet('discovia_sessions', []).find(x => x.id === tr.dataset.session);
      if (s) { state.activeSession = s; setHash('#/package'); renderPackageView(s); }
    }));
    setStatus('Ready.');
  }

  // ------------------------------------------------------------------ share cards page
  function cardStamp(c, i) {
    const m = /^card-(\d+)$/.exec(c.id || '');
    if (m) return Number(m[1]);
    const t = Date.parse((c.date || '') + 'T00:00:00');
    return isNaN(t) ? i : t;
  }
  async function renderCards() {
    const local = storeGet('discovia_cards', []).filter(c => c && c.id);
    const localIds = new Set(local.map(c => c.id));
    let server = [];
    try {
      const res = await fetch('/api/cards');
      if (res.ok) {
        const data = await res.json();
        server = Array.isArray(data.cards) ? data.cards : [];
      }
    } catch { /* offline: show local cards only */ }
    const serverIds = new Set(server.map(c => c.id));
    // existing local cards become public too (once)
    for (const c of local) if (!serverIds.has(c.id)) publishCard(c);
    const byId = new Map();
    for (const c of server) byId.set(c.id, Object.assign({}, c, { mine: localIds.has(c.id) }));
    for (const c of local) if (!byId.has(c.id)) byId.set(c.id, Object.assign({}, c, { mine: true }));
    // newest first
    const cards = Array.from(byId.values()).sort((a, b) => cardStamp(b) - cardStamp(a));
    const allById = new Map(cards.map(c => [c.id, c]));
    let html = '<div class="sec-bar">Share Cards</div>';
    if (!cards.length) {
      html += '<div class="panel cards-empty">' +
        '<span data-icon="pip" data-size="56" style="display:inline-block;line-height:0"></span>' +
        '<div><b>Nothing here yet!</b><br>Go learn something and come back.<br><br><a href="#/discover">← Back to Discover</a></div>' +
        '</div>';
    } else {
      html += '<div style="font-size:11px;color:#333333;margin:0 0 6px 2px">Cards from everyone using Discovia. ' +
        'Finish a session and do the reflection to add yours.</div>';
      const shown = cards.slice(0, 30);
      if (cards.length > shown.length) {
        html += `<div class="panel" style="background:#FFFFCC">Showing the 30 most recent of ${cards.length} cards.</div>`;
      }
      html += '<div class="cards-list">';
      for (const c of shown) {
        html += `<div class="card-row-wrap" data-card="${esc(c.id)}" role="button" tabindex="0" aria-label="Open post: ${esc(c.topic || '')}">${cardRowHTML(c)}</div>`;
      }
      html += '</div>';
    }
    showPage(html);
    $$('[data-card]', viewPage).forEach(el => {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      el.addEventListener('click', () => {
        const c = allById.get(el.dataset.card);
        if (c) { setHash('#/post/' + encodeURIComponent(c.id)); renderPost(c.id); }
      });
    });
    setStatus('Ready.');
  }

  // ------------------------------------------------------------------ full post view (share card + lesson + comments)
  async function renderPost(id) {
    const local = storeGet('discovia_cards', []).filter(c => c && c.id);
    let card = local.find(c => c.id === id) || null;
    try {
      const res = await fetch('/api/cards');
      if (res.ok) {
        const data = await res.json();
        const server = Array.isArray(data.cards) ? data.cards : [];
        const found = server.find(c => c.id === id);
        if (found) card = Object.assign({}, found, { mine: local.some(c => c.id === id) });
      }
    } catch { /* offline: use local card */ }
    if (!card) {
      showPage('<div class="sec-bar">Post not found</div><div class="panel">That post is gone. <a href="#/cards">Back to Share Cards</a></div>');
      return;
    }
    const modeLabel = card.mode === 'theory' ? 'Theory' : card.mode === 'skill' ? 'Skill' : card.mode === 'surprise' ? 'Surprise Me!' : '';
    const modeClass = card.mode === 'theory' ? 'sc-badge-theory' : 'sc-badge-skill';
    const content = card.content || null;
    const comments = Array.isArray(card.comments) ? card.comments : [];
    let html = '<div class="post-view">';
    html += '<span class="back-link" data-action="back">← Back to Share Cards</span>';
    html += '<div class="share-card post-card">' +
      `<div class="sc-topic">${esc(card.topic || '')}</div>` +
      '<div class="sc-badges">' +
      (modeLabel ? `<span class="sc-badge ${modeClass}">${esc(modeLabel)}</span>` : '') +
      `<span class="sc-badge sc-badge-time">${esc(card.timeSpent || '')}</span>` +
      `<span class="sc-badge">${esc(card.date || '')}</span>` +
      '</div>' +
      `<div class="sc-post-meta">Posted by <b>${esc(card.username || 'Anonymous')}</b></div>` +
      `<div class="sc-user">${card.userText ? '"' + esc(card.userText) + '"' : '&ldquo;I gave it a go.&rdquo;'}</div>` +
      `<div class="sc-ai">Pip says: ${esc(card.takeaway || '')}</div>` +
      (card.photo ? `<div class="sc-photo"><img src="${esc(card.photo)}" alt="Photo from this session"></div>` : '') +
      '<div class="post-learn-row"><button id="view-learned" class="win98-btn post-learn-btn" aria-expanded="false" aria-controls="post-content">View what they learned</button></div>' +
      '</div>';
    html += '<div class="sec-bar" style="margin-top:10px">Comments</div>';
    html += '<div class="post-comments">';
    if (!comments.length) {
      html += '<div class="comment-empty">No comments yet. Be the first!</div>';
    } else {
      comments.forEach(c => {
        const likes = Array.isArray(c.likes) ? c.likes : [];
        const liked = likes.indexOf(USERNAME) >= 0;
        html += '<div class="comment"><div class="comment-head"><b>' + esc(c.username || 'Anonymous') + '</b> <span class="comment-date">· ' + esc(c.date || '') + '</span></div>' +
          '<div class="comment-text">' + esc(c.text || '') + '</div>' +
          (c.id ? `<div class="comment-actions"><button class="comment-like${liked ? ' liked' : ''}" type="button" data-cid="${esc(c.id)}" aria-pressed="${liked ? 'true' : 'false'}"><span data-icon="thumb" data-size="14"></span><span class="cl-label">${liked ? 'Liked' : 'Like'}</span> <span class="cl-count">(${likes.length})</span></button></div>` : '') +
          '</div>';
      });
    }
    html += '<div class="comment-form">' +
      '<input type="text" id="comment-input" class="comment-input" maxlength="300" placeholder="Write a comment...">' +
      '<button id="comment-post" class="win98-btn" style="font:bold 11px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:3px 10px">Post</button>' +
      '</div>' +
      `<div class="comment-as">Posting as: <b>${esc(USERNAME)}</b></div>` +
      '<div id="comment-error" style="color:#CC0000;font-weight:bold;margin-top:4px" hidden></div>' +
      '</div>';
    html += '<div id="post-content" class="post-content" hidden>';
    html += '<div class="sec-bar" style="margin-top:10px">What They Learned</div>';
    if (!content) {
      html += '<div class="panel" style="background:#FFFFFF">Pip did not save the full lesson with this post.</div>';
    } else {
      if (Array.isArray(content.roadmap) && content.roadmap.length) {
        content.roadmap.forEach((p, i) => {
          html += '<div class="phase article-section">' +
            `<div class="phase-head">${card.mode === 'theory' ? esc(p.title || '') : esc((i + 1) + '. ' + (p.title || ''))}</div>` +
            '<div class="phase-body">' +
            (p.intro ? `<p class="phase-intro">${esc(p.intro)}</p>` : '') +
            '<ul>' + (p.milestones || []).map(m => `<li>${esc(m)}</li>`).join('') + '</ul>' +
            (p.tryThis ? `<div class="try-this-box"><div class="try-this-head">TRY THIS</div>${esc(p.tryThis)}</div>` : '') +
            '</div></div>';
        });
      }
      if (Array.isArray(content.plan) && content.plan.length) {
        content.plan.forEach(sec => {
          html += `<div class="sec-bar plan-sub" style="font-size:12px">${esc(sec.title || 'Session plan')}</div>`;
          html += '<div class="theory-plan">';
          (sec.steps || []).forEach(st => {
            html += '<div class="theory-step">' +
              (st.title ? `<div class="step-title">${esc(st.title)}</div>` : '') +
              `<span class="step-desc">${esc(st.action || '')}</span></div>`;
          });
          html += '</div>';
        });
      }
      if (Array.isArray(content.resources) && content.resources.length) {
        html += '<div class="sec-bar plan-sub" style="font-size:12px">Videos</div>';
        content.resources.forEach(v => {
          html += '<div class="panel" style="background:#FFFFFF">' +
            `<a class="video-title" href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a>` +
            (v.channel ? ` <span class="video-channel">${esc(v.channel)}</span>` : '') +
            (v.summary ? `<div class="video-summary">${esc(v.summary)}</div>` : '') + '</div>';
        });
      }
      if (Array.isArray(content.recap) && content.recap.length) {
        html += '<div class="sec-bar plan-sub" style="font-size:12px">Recap</div>';
        html += '<div class="panel" style="background:#FFFFFF"><b>You now know that:</b><ul style="margin:6px 0 0;padding-left:20px;list-style-type:square;line-height:1.5">' +
          content.recap.map(r => `<li style="margin-bottom:6px">${esc(r)}</li>`).join('') + '</ul></div>';
      }
      if (Array.isArray(content.whatYouCanDo) && content.whatYouCanDo.length) {
        html += '<div class="sec-bar plan-sub" style="font-size:12px">What You Can Do Now</div>';
        html += '<div class="panel" style="background:#FFFFFF"><ul style="margin:0;padding-left:20px;list-style-type:square;line-height:1.5">' +
          content.whatYouCanDo.map(w => `<li style="margin-bottom:6px">${esc(w)}</li>`).join('') + '</ul></div>';
      }
    }
    html += '</div>'; // #post-content
    html += '</div>';
    showPage(html);
    bindBackToCards();
    $$('.comment-like', viewPage).forEach(btn => btn.addEventListener('click', async () => {
      const cid = btn.dataset.cid;
      if (!cid || btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await fetch('/api/cards/' + encodeURIComponent(card.id) + '/comments/' + encodeURIComponent(cid) + '/like', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: USERNAME }),
        });
        if (res.ok) {
          const data = await res.json();
          btn.classList.toggle('liked', Boolean(data.liked));
          btn.setAttribute('aria-pressed', data.liked ? 'true' : 'false');
          const lbl = btn.querySelector('.cl-label');
          const cnt = btn.querySelector('.cl-count');
          if (lbl) lbl.textContent = data.liked ? 'Liked' : 'Like';
          if (cnt) cnt.textContent = '(' + data.likes + ')';
        }
      } catch { /* offline: ignore */ }
      btn.disabled = false;
    }));
    const learnBtn = $('#view-learned');
    const contentEl = $('#post-content');
    if (learnBtn && contentEl) {
      learnBtn.addEventListener('click', () => {
        const open = contentEl.hidden;
        contentEl.hidden = !open;
        learnBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        learnBtn.textContent = open ? 'Hide what they learned' : 'View what they learned';
      });
    }
    const input = $('#comment-input');
    const postBtn = $('#comment-post');
    const errEl = $('#comment-error');
    const submit = async () => {
      const text = (input.value || '').trim();
      if (!text) { if (errEl) { errEl.textContent = 'Write a comment first.'; errEl.hidden = false; } return; }
      postBtn.disabled = true;
      const cardId = card && card.id;
      console.log('[comment] posting to card id:', cardId);
      if (!cardId) {
        if (errEl) { errEl.textContent = 'Could not find this card. Reload the page.'; errEl.hidden = false; }
        postBtn.disabled = false;
        return;
      }
      try {
        const res = await fetch('/api/cards/' + encodeURIComponent(cardId) + '/comments', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text, username: USERNAME }),
        });
        if (!res.ok) {
          let msg = 'Could not post that comment.';
          try { const j = await res.json(); msg = j.error || msg; } catch { /* ignore */ }
          if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
          postBtn.disabled = false;
          return;
        }
        renderPost(card.id);
      } catch {
        if (errEl) { errEl.textContent = 'Could not post that comment. Check your connection.'; errEl.hidden = false; }
        postBtn.disabled = false;
      }
    };
    postBtn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    setStatus('Ready.');
  }
  function bindBackToCards() {
    $$('[data-action="back"]', viewPage).forEach(el => el.addEventListener('click', () => {
      setHash('#/cards'); renderCards();
    }));
  }

  // ------------------------------------------------------------------ help + feedback
  function formatFeedbackDate(raw) {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw || '');
    try {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch { return String(raw || ''); }
  }
  function renderHelp() {
    showPage(
      '<div class="help-view"><div class="win98-dialog help-dialog">' +
      '<table class="win98-title"><tr><td>HELP &amp; FEEDBACK</td></tr></table>' +
      '<div class="win98-body">' +
      '<p class="help-lead">Found a bug? Have a suggestion? Let us know.</p>' +
      '<label class="help-label" for="fb-name">Your name (optional):</label>' +
      '<input type="text" id="fb-name" class="help-input" maxlength="50" placeholder="Your name">' +
      '<label class="help-label" for="fb-message">What\'s up?</label>' +
      '<textarea id="fb-message" class="help-input help-textarea" maxlength="500" rows="5" placeholder="Tell us what happened or what you would like to see..."></textarea>' +
      '<div class="help-actions">' +
      '<button id="fb-send" class="win98-btn help-send">Send</button>' +
      '<a href="#/discover" class="help-home">Back to Home</a>' +
      '</div>' +
      '<div id="fb-status" class="help-status" hidden></div>' +
      `<div class="help-as">Posting as: <b>${esc(USERNAME)}</b></div>` +
      '</div></div></div>'
    );
    const nameEl = $('#fb-name');
    const msgEl = $('#fb-message');
    const sendBtn = $('#fb-send');
    const statusEl = $('#fb-status');
    const setMsg = (text, cls) => {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.className = 'help-status ' + (cls || '');
      statusEl.hidden = !text;
    };
    const send = async () => {
      const message = (msgEl.value || '').trim();
      if (!message) { setMsg('Write a message first.', 'err'); msgEl.focus(); return; }
      sendBtn.disabled = true;
      setMsg('Sending...', '');
      try {
        const res = await fetch('/api/feedback', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: USERNAME, name: (nameEl.value || '').trim(), message }),
        });
        if (!res.ok) {
          let errMsg = 'Could not send that. Try again in a minute.';
          try { const j = await res.json(); errMsg = j.error || errMsg; } catch { /* ignore */ }
          setMsg(errMsg, 'err');
          sendBtn.disabled = false;
          return;
        }
        setMsg('Sent! Thanks for the feedback.', 'ok');
        nameEl.value = '';
        msgEl.value = '';
        sendBtn.disabled = false;
        setStatus('Feedback sent.');
      } catch {
        setMsg('Could not send that. Check your connection.', 'err');
        sendBtn.disabled = false;
      }
    };
    sendBtn.addEventListener('click', send);
    setStatus('Ready.');
  }
  function renderAdminFeedback() {
    showPage(
      '<a class="back-link" href="#/discover">← Back to Home</a>' +
      '<div class="sec-bar" id="fb-admin-bar">FEEDBACK</div>' +
      '<div class="admin-feedback" id="fb-admin-list"><div class="fb-empty">Loading...</div></div>'
    );
    setStatus('Loading feedback...');
    fetch('/api/feedback').then(res => res.ok ? res.json() : Promise.reject(new Error('Could not load feedback.')))
      .then(data => {
        const list = Array.isArray(data.feedback) ? data.feedback : [];
        const bar = $('#fb-admin-bar');
        if (bar) bar.textContent = `FEEDBACK (${list.length} ${list.length === 1 ? 'entry' : 'entries'})`;
        const box = $('#fb-admin-list');
        if (!box) return;
        if (!list.length) { box.innerHTML = '<div class="fb-empty">No feedback yet.</div>'; }
        else {
          box.innerHTML = list.map(f =>
            '<div class="fb-entry">' +
            `<div class="fb-head">${esc(f.username || 'Anonymous')} <span class="fb-date">· ${esc(formatFeedbackDate(f.date))}</span></div>` +
            `<div class="fb-name">Name: ${f.name ? esc(f.name) : '—'}</div>` +
            `<div class="fb-msg">&ldquo;${esc(f.message || '')}&rdquo;</div>` +
            '</div>'
          ).join('');
        }
        setStatus('Ready.');
      })
      .catch(err => {
        const box = $('#fb-admin-list');
        if (box) box.innerHTML = `<div class="fb-empty">${esc((err && err.message) || 'Could not load feedback.')}</div>`;
        setStatus('Could not load feedback.');
      });
  }

  // ------------------------------------------------------------------ category pages
  function categoryHeader(cat) {
    return `<div class="sec-bar" style="background:${cat.accent};border-color:${cat.accent}">${esc(cat.name)}</div>`;
  }
  function topicCardHTML(t) {
    return '<div class="cat-card" data-topic="' + esc(t.name) + '" data-mode="' + esc(t.mode) + '">' +
      `<span class="cat-name">${esc(t.name)}</span>` +
      `<div class="cat-desc">${esc(t.desc)}</div>` +
      `<span class="cat-tag">${t.mode === 'skill' ? 'Skill' : 'Theory'}</span>` +
      `<span style="font-size:10px;color:#333333">${esc(t.difficulty)}</span>` +
      '</div>';
  }
  function bindTopicCards() {
    $$('[data-topic]', viewPage).forEach(card => {
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); } });
    });
    $$('[data-topic]', viewPage).forEach(card => card.addEventListener('click', () => {
      const topic = card.dataset.topic;
      const mode = card.dataset.mode === 'theory' ? 'theory' : 'skill';
      const time = state.time || '30m';
      clearInterestField();
      interestsInput.value = topic;
      selectMode(mode); selectTime(time); syncGo();
      useQuickPick(topic, mode, time); // uses the pre-warmed suggestion pool when available (instant)
    }));
  }
  function renderCategory(id) {
    const cat = findCategory(id);
    if (!cat) { setHash('#/discover'); return renderDiscover(); }
    let html = categoryHeader(cat);
    html += `<p style="margin:0 0 8px">${esc(cat.desc)}</p>`;
    html += '<div class="cat-grid">';
    for (const t of cat.topics) html += topicCardHTML(t);
    html += '</div>';
    showPage(html);
    bindTopicCards();
    setStatus('Ready.');
  }
  function renderAllCategories() {
    let html = '<div class="sec-bar">All Categories</div>';
    html += '<div class="cat-grid">';
    for (const c of CATEGORIES) {
      html += `<div class="cat-card" data-cat="${esc(c.id)}">` +
        `<span class="cat-name"><span data-icon="${esc(c.icon)}" data-size="28" style="display:inline-block;line-height:0"></span><span>${esc(c.name)}</span></span>` +
        `<div class="cat-desc">${esc(c.desc)}</div>` +
        `<span style="font-size:10px;color:#333333">${c.topics.length} topics</span>` +
        '</div>';
    }
    html += '</div>';
    showPage(html);
    $$('[data-cat]', viewPage).forEach(el => {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      el.addEventListener('click', () => {
        setHash('#/category/' + el.dataset.cat);
        renderCategory(el.dataset.cat);
      });
    });
    setStatus('Ready.');
  }

  // ------------------------------------------------------------------ WHAT CAN I LEARN? popup
  const FUN_TOPICS = [
    // science / math / history
    { topic: 'Why the sky is blue', desc: 'Light, tiny air molecules and the colour that reaches your eyes.' },
    { topic: 'Why planes stay up', desc: 'Lift, thrust, drag and weight in plain words, no equations.' },
    { topic: 'How GPS knows where you are', desc: 'Clocks in orbit and the tiny timing fix that makes maps work.' },
    { topic: 'Why the Moon changes shape', desc: 'It never changes. Our view of its lit half does.' },
    { topic: 'The Fibonacci sequence in nature', desc: 'A simple number pattern hiding in pinecones and sunflowers.' },
    { topic: 'Why 0.999... equals 1', desc: 'A tiny proof that breaks a lot of brains.' },
    { topic: 'How a magnet works', desc: 'Poles, fields and why cutting one in half gives two magnets.' },
    { topic: 'Why we dream', desc: 'What the science says about the strange theatre in your head.' },
    { topic: 'The story of the Antikythera mechanism', desc: 'A 2,000-year-old bronze computer pulled out of a shipwreck.' },
    { topic: 'How Roman roads were built', desc: 'Layers, drainage and surveying tricks that lasted 2,000 years.' },
    { topic: 'Why ice is slippery', desc: 'Pressure melting is mostly a myth. The real reason is weirder.' },
    { topic: 'Why your voice sounds weird on recordings', desc: 'Your skull hears you differently from everyone else.' },
    { topic: 'How octopuses taste with their arms', desc: 'Suckers with minds of their own, and what they can sense.' },
    // skills
    { topic: 'How to tie a bowline knot', desc: 'The one loop that never slips. Useful on any rope.' },
    { topic: 'How to fold a paper crane', desc: 'One square of paper, a few careful folds, one bird.' },
    { topic: 'How to whistle with two fingers', desc: 'The loud, carry-across-a-field whistle, broken down step by step.' },
    { topic: 'How to shuffle cards like a pro', desc: 'Overhand, riffle and a clean bridge, one step at a time.' },
    { topic: 'How to juggle three balls', desc: 'Start with one soft throw and build the rhythm.' },
    { topic: 'How to snap your fingers loudly', desc: 'The trick is the pocket of air, not the force.' },
    // party tricks
    { topic: 'How to do the French drop coin vanish', desc: 'The oldest sleight of hand in the book.' },
    { topic: 'How to force a playing card', desc: 'Make them pick the card you want without knowing it.' },
    { topic: 'How to balance a fork on a glass', desc: 'Centre of gravity does the work, not magic.' },
    // a couple of odd ones
    { topic: 'Why cats purr', desc: 'It is not only for happiness. Find out what the science says.' },
    { topic: 'How Morse code works', desc: 'Dots and dashes, rhythm and the most useful letters.' },
    { topic: 'How a lock opens', desc: 'Pins, springs and a shear line: the secret of pin tumbler locks.' },
  ];
  // shuffle bag: every topic comes up once before any repeats, so nothing dominates
  let funBag = [];
  let lastFun = null;
  function nextFunTopic() {
    if (!funBag.length) {
      funBag = FUN_TOPICS.map((_, i) => i);
      for (let i = funBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [funBag[i], funBag[j]] = [funBag[j], funBag[i]];
      }
      if (funBag.length > 1 && FUN_TOPICS[funBag[0]] === lastFun) {
        const t = funBag[0];
        funBag[0] = funBag[funBag.length - 1];
        funBag[funBag.length - 1] = t;
      }
    }
    lastFun = FUN_TOPICS[funBag.pop()];
    return lastFun;
  }
  $('#what-learn').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#what-learn').click(); } });
  $('#what-learn').addEventListener('click', () => {
    const pick = nextFunTopic();
    overlayRoot.innerHTML =
      '<div class="popup-overlay"><div style="display:table;width:100%;height:100%"><div class="timer-cell">' +
      '<div class="popup-panel">' +
      '<div class="popup-title">WHAT CAN I LEARN?</div>' +
      '<div class="popup-body">' +
      `<div style="font:bold 14px 'Arial Black', Archivo Black Web, Gadget, sans-serif; color:#800080; margin-bottom:4px">${esc(pick.topic)}</div>` +
      `<div style="margin-bottom:10px">${esc(pick.desc)}</div>` +
      '<div align="center">' +
      '<button id="popup-go" style="font:bold 12px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:3px 12px; margin-right:6px">Learn this!</button>' +
      '<button id="popup-close" style="font:bold 12px Verdana, DejaVu Sans Web, Geneva, sans-serif; padding:3px 12px">Close</button>' +
      '</div></div></div></div></div></div>';
    $('#popup-close').addEventListener('click', closeOverlay);
    $('#popup-go').addEventListener('click', () => {
      closeOverlay();
      const time = state.time || '15m';
      clearInterestField();
      interestsInput.value = pick.topic;
      selectMode('skill'); selectTime(time); syncGo();
      goSuggestions('skill', time, pick.topic, { force: true });
    });
  });

  // ------------------------------------------------------------------ misc shell wiring
  $('#logo').style.cursor = 'pointer';
  $('#logo').addEventListener('click', () => { setHash('#/discover'); renderDiscover(); });
  const helpLink = $('#help-link');
  if (helpLink) helpLink.addEventListener('click', event => {
    event.preventDefault();
    setHash('#/help'); renderHelp();
  });

  // site stats: real data from the saved journal sessions
  function updateLearnedCount() {
    const el = $('#visitor');
    if (!el) return;
    const raw = storeGet('discovia_sessions', []);
    const sessions = Array.isArray(raw) ? raw.filter(s => s && typeof s === 'object') : [];
    const n = sessions.length;
    if (!n) { el.textContent = 'Nothing yet. Go learn something!'; return; }
    const sorted = sessions.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const cardsRaw = storeGet('discovia_cards', []);
    const cardCount = Array.isArray(cardsRaw) ? cardsRaw.length : 0;
    const fmtDate = (d) => {
      const dt = new Date((d || '') + 'T12:00:00');
      return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };
    el.innerHTML =
      `You've learned ${n} thing${n === 1 ? '' : 's'} so far<br>` +
      `Journal: ${n} entr${n === 1 ? 'y' : 'ies'}<br>` +
      `Share cards: ${cardCount}<br>` +
      `Last learned: ${esc(last.topic || '—')}<br>` +
      `Visiting since: ${esc(fmtDate(first.date))}`;
  }
  updateLearnedCount();

  // ------------------------------------------------------------------ today's pick banner
  function paintDailyBanner() {
    const pick = state.dailyPick;
    if (!pick) return;
    const topicEl = $('#daily-topic');
    if (topicEl) topicEl.textContent = String(pick.topic || '').toUpperCase();
    renderDailyTip();
  }
  function openDailyPick() {
    const pick = state.dailyPick;
    if (!pick || !pick.package) return;
    const p = pick.package;
    const date = pick.date || new Date().toISOString().slice(0, 10);
    const id = 'daily-' + date;
    // if this pick is already in the journal, keep its status and saved flag
    const stored = storeGet('discovia_sessions', []).find(x => x.id === id);
    const session = {
      id, topic: pick.topic, mode: pick.mode, time: '15m', date,
      status: (stored && stored.status) || 'started',
      saved: Boolean(stored),
      roadmap: p.roadmap, roadmapIntro: p.roadmapIntro || '', tryFirst: p.tryFirst, day1Plan: p.day1Plan,
      plan: p.plan, planTitle: p.planTitle,
      resources: p.resources, whatYouCanDo: p.whatYouCanDo || [], learnMore: p.learnMore || [], recap: p.recap || [],
      meta: p.meta, videosNotice: p.videosNotice || '',
    };
    state.mode = pick.mode; state.time = '15m'; state.interests = pick.topic;
    state.activeSession = session;
    setHash('#/package');
    renderPackageView(session);
  }
  function loadDailyPick() {
    if (state.dailyPick) return Promise.resolve(state.dailyPick);
    if (state.dailyPickPromise) return state.dailyPickPromise;
    const ld = new Date();
    const localDate = ld.getFullYear() + '-' + String(ld.getMonth() + 1).padStart(2, '0') + '-' + String(ld.getDate()).padStart(2, '0');
    state.dailyPickPromise = fetch('/api/daily-pick?date=' + encodeURIComponent(localDate)).then(r => r.ok ? r.json() : null).then(pick => {
      state.dailyPickPromise = null;
      if (!pick) {
        state.dailyPick = null;
        const topicEl = $('#daily-topic');
        if (topicEl) topicEl.textContent = 'NO PICK READY YET';
        const subEl = $('#daily-sub');
        if (subEl) subEl.textContent = 'Check back in a bit';
        return null;
      }
      state.dailyPick = pick;
      paintDailyBanner();
      return pick;
    }).catch(() => { state.dailyPickPromise = null; return null; });
    return state.dailyPickPromise;
  }
  const dailyBanner = $('#daily-banner');
  if (dailyBanner) dailyBanner.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dailyBanner.click(); } });
  if (dailyBanner) dailyBanner.addEventListener('click', () => {
    if (state.dailyPick) { openDailyPick(); return; }
    setStatus('Loading today\'s pick...');
    loadDailyPick().then(pick => { if (pick) openDailyPick(); else setStatus('Today\'s pick is not ready yet.'); });
  });

  // ------------------------------------------------------------------ boot
  const meEl = $('#my-username');
  if (meEl) meEl.textContent = USERNAME;
  renderIcons(document);
  route();
  ensureUniqueUsername().then(() => pullStateFromServer()); // claim the nickname, then load this user's journal/cards from Supabase
  loadDailyPick();
  // warm quick pick pools in the background shortly after the page has painted (doesn't block load)
  setTimeout(() => { try { preloadQuickPicks(); } catch { /* ignore */ } }, 900);
  // direct link to the dice-roll moment: /?dice=1
  if (new URLSearchParams(location.search).has('dice')) {
    selectMode('surprise'); selectTime('15m'); syncGo();
    try { history.replaceState(null, '', location.pathname + '#/discover'); } catch { /* ignore */ }
    goSuggestions('surprise', '15m', '');
  }

  // the table stays pinned to the bottom of the window
  function fit() {
    const siteEl = $('#site');
    if (!siteEl) return;
    siteEl.style.zoom = 1;
    siteEl.style.height = '';
    if (innerWidth < 800) { siteEl.classList.add('ready'); return; }
    // take half the extra enlargement, so the page grows gently instead of filling the whole window
    const fitZoom = Math.max(1, Math.min((innerHeight - 2) / siteEl.offsetHeight, innerWidth / 800));
    const zoom = 1 + (fitZoom - 1) * 0.5;
    siteEl.style.zoom = zoom;
    siteEl.style.height = (innerHeight - 2) / zoom + 'px';
    siteEl.classList.add('ready');
  }
  addEventListener('resize', fit);
  fit();
})();
