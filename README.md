# Discovia

**Learn something new every day.**

Most people want to learn new things and never start. Discovia gets you past that: one pick, one plan, then you go and do it.

- **Live app:** https://discovia-ed.vercel.app
- **Slides:** [Discovia presentation](https://docs.google.com/presentation/d/1sphtCppMoP5p1mS1j0gt5AskK-TDaNL7vVeZY70w6fw/edit?usp=sharing)
- **Repo:** https://github.com/neha1877/discovia

## What it is

Discovia is a retro 2000s learning app, styled after Win98, FrontPage and GeoCities. You choose a mode and a time budget. Pip, the AI, suggests something worth learning and builds a full mini lesson around it: a starter activity, a roadmap, a timed plan, videos, a quiz and a takeaway. The aim is simple. Skip the browsing and spend your time actually learning something.

## Features

- **Three modes**
  - **Skill:** hands-on things to learn, like tuning a guitar by ear, juggling or reading Morse code by ear.
  - **Theory:** ideas and phenomena explained properly, like why the sky is blue or how GPS finds you.
  - **Surprise Me:** one hidden gem chosen for you. Pip picks it and you do it, no browsing needed.
- **Five time budgets:** 15 minutes, 30 minutes, 1 hour, Weekend and Ongoing.
- **Hands-free option:** only suggestions that need nothing but you, and maybe the things already around you.
- **Today's Pick:** one curated topic per day, the same for everyone, with videos.
- **Full lesson view:** a Start Here activity, roadmap phases, a day plan, YouTube videos with summaries, a quiz, teach-back, "what you can do now", a recap and related connections.
- **Phone Down:** a focus timer that tells you to put your phone down and do the thing, then brings you back when time is up.
- **Share Cards:** share what you learned, browse other people's cards, and comment or like them.
- **Knowledge Web:** a growing graph of how the things you've learned connect to each other.
- **Journal:** saved sessions, progress and completed lessons.
- **Help & Feedback:** send bugs and suggestions from inside the app.

## Built with Fireworks Nexus

Discovia was built during the Fireworks Ultra-fast Buildathon (Dec 14 to 20, 2026) with Claude Code running through Fireworks Nexus and Nexus Auto handling routing.

| | |
| --- | --- |
| **Coding agent** | Claude Code pointed at Fireworks Nexus |
| **Routing** | Nexus Auto (`FIREWORKS_MODEL=auto`) |
| **Models Nexus chose most** | `deepseek-v4p1-flash-1214-ultrafast`, `glm-5p3-flash` |
| **Other models observed in production** | `kimi-k3p1-pro`, `claude-sonnet-5-5` |
| **Total tokens during build** | 606M+ |
| **Usage and savings** | `docs/nexus-analytics.png`, `docs/nexus-savings.png` |

At runtime the app calls Fireworks with `model: "auto"`, so Nexus routes every call. The "How Discovia built this" panel inside the app shows which model served each step and how long it took.

### Model settings

| Setting | Value |
| --- | --- |
| Model | `FIREWORKS_MODEL`, default `auto` (Nexus routes per call) |
| Temperature | `0.7` default, `0.9` for suggestions and surprise batches, `0.1` for the quality judge, `0` for structured checks |
| Timeouts | 12s for suggestions (14s for surprise), 25s for surprise batches, 8s for the quality judge, 22 to 40s for lesson content, 15s default client timeout |
| Retries | Up to 2 attempts, with automatic fallback to cached pools or built-in fallback lists |

## How it works

1. **Suggestions.** `POST /api/suggestions` asks the AI for ideas for the chosen mode and time. An AI quality gate removes clichés, unsafe ideas, inaccessible ideas and duplicates. The result goes into a shared pool, so a crowd of users shares one generation.
2. **Surprise Me queue.** A shared batch of 20 surprise ideas is served to users one at a time. When the queue runs low, a new batch is generated in the background and prewarmed.
3. **Lesson packages.** `POST /api/package` builds the full lesson (roadmap, plan, videos, quiz) and caches it for 30 days. Identical requests share one build.
4. **Today's Pick.** A curated topic pool rotates by date and is stored in KV. If the day's videos are missing, the entry is repaired.
5. **Per-user state.** A nickname identifies each visitor. Their journal, quota and shown-suggestion history persist across visits.

### Caching

Everything expensive is cached in Upstash Redis (KV) and shared between users, so one AI call serves many visitors.

| Cache | Key | TTL | Behaviour |
| --- | --- | --- | --- |
| Suggestion pools | `qpool:v1:<mode>:<time>:<topic>` plus variant suffixes (hands-free, difficulty, blank skill/theory, surprise) | 12 hours | Served immediately. Each request filters out titles that user has already seen, shuffles, and picks 3 varied ideas. When stale, one instance refreshes it in the background while the old pool is still served (stale-while-revalidate) |
| Surprise Me queue | `surprise:v1:<time>` plus hands-free/difficulty variants | Replaced on refill | 20 ideas per batch, served one at a time with a cursor. At 18 served, a new batch is generated in the background under a lock |
| Lesson packages | `pkg:v3:<mode>:<time>:<difficulty>:<topic>` | 30 days | Identical requests share one build; concurrent builds wait on the in-flight lock instead of calling the AI twice |
| Video search | `topic:v3:<topic>` | 30 days | Protects the YouTube daily quota; also stores transcript summaries |
| Today's Pick | `discovia:daily:<date>` | Per date | Curated topic rotation; repaired if the day's entry has no videos |
| Knowledge graph | KV blob | Cached | Rebuilt when the user's topic set changes |

- **Refresh cooldown:** at most one background suggestion refresh per pool every 2 minutes.
- **Locks:** `kvSetNX` is used as a cheap cross-instance lock (`discovia:qpool-lock:*`, `discovia:pkg-lock:*`, `discovia:surprise-lock:*`, `discovia:cards-lock`) so a crowd of users triggers one AI call, not many.
- **In-flight dedupe:** an in-process map also collapses identical package builds inside one serverless instance.

### API limits

Limits run on two levels: a per-minute limit per IP, and a daily limit per user (identified by a cookie, stored in Supabase). The owner key skips both.

| Endpoint | Per minute (IP) | Per day (user) |
| --- | --- | --- |
| `POST /api/suggestions` | 20 | 80 |
| `POST /api/package` | 10 | 10 |
| `POST /api/reflect` | 15 | 15 |
| `POST /api/quiz` | 10 | 20 |
| `POST /api/teachback` | 10 | 20 |
| `POST /api/ask` | 15 | 40 |
| `POST /api/knowledge-graph` | 10 | 15 |
| `POST /api/connections` | 15 | 30 |
| `POST /api/cards` | 20 | 15 |
| `POST /api/cards/:id/comments` | 20 | 20 |
| `POST /api/feedback` | — | 5 |
| `GET /api/cards` | 120 | — |

The browser also keeps its own daily counter (30 suggestions, 10 packages) so the UI can show "Pip needs a breather" before the server rejects anything.

### YouTube quota

- Video searches are cached for 30 days to keep quota usage low.
- When the YouTube API reports quota exhaustion, a `__quota__` marker is written to the cache and video searches stop cleanly until the quota resets at 08:00 UTC.
- The pregeneration script stops once quota runs out instead of burning retries.
- Today's Pick is checked for videos and repaired if the day's entry was cached without them.

### AI safeguards

- **Retries and timeouts:** every AI call retries up to 2 attempts with a per-step timeout (12 to 40 seconds). Failures fall back to cached pools, built-in fallback lists or simpler prompts, so a slow model never leaves the user with a blank screen.
- **Quality judge:** an AI editor reviews each new suggestion batch and drops clichés, unsafe ideas, inaccessible ideas, duplicates and time mismatches. It never drops everything.
- **Relevance filter:** video results are filtered by an AI relevance check so lessons get real tutorials for the exact topic.
- **Prompt injection defence:** user text is stripped of control characters and injection patterns before reaching a prompt, and the system prompt is never sent to the client.
- **Moderation and validation:** user-written text (comments, reflections, feedback, names, cards) is length capped, sanitised and checked against a banned-content list. Request bodies are capped at 1 MB, and card/comment ids are validated by pattern.
- **Output escaping:** all user and AI text rendered in the UI is HTML escaped before insertion.

### Endpoints

`POST /api/suggestions`, `POST /api/package`, `GET /api/daily-pick`, `POST /api/quiz`, `POST /api/teachback`, `POST /api/ask`, `POST /api/reflect`, `POST /api/connections`, `POST /api/knowledge-graph`, `GET/POST/DELETE /api/cards`, `POST /api/cards/:id/comments`, `POST /api/cards/:id/comments/:cid/like`, `POST/GET /api/feedback`, `POST/GET /api/me/state`, `POST /api/me/name`, `GET /api/owner`, `GET /api/health`.

## Tech stack

| Layer | Choice |
| --- | --- |
| Server | Node.js with Express 5 (`server.js`, CommonJS) |
| Frontend | Vanilla JS, HTML and CSS in `public/`, no framework, hash routing, versioned `app.js?v=NN` |
| AI | Fireworks AI through the OpenAI-compatible SDK, `FIREWORKS_MODEL` or `auto` |
| Cache and KV | Upstash Redis REST |
| Per-user state | Supabase (Postgres REST) |
| Videos | YouTube Data API and transcripts |
| Hosting | Vercel, with `api/index.js` wrapping the Express app, region `bom1`, `maxDuration` 90 |

## Project structure

| Path | What it holds |
| --- | --- |
| `server.js` | Express app: all API routes, the AI pipeline, caching and limits |
| `api/index.js` | Vercel serverless entry point |
| `lib/systemPrompt.js` | Master AI prompt, theory prompt and time guides |
| `public/index.html` | App shell and CSS for the Win98 retro UI |
| `public/app.js` | The whole client app: routing, views, state and API calls |
| `public/fonts/` | Bundled fonts: DejaVu Sans, Comic Neue, Archivo Black, Courier Prime |
| `public/vendor/` | html2canvas for Share Card images |
| `data/topic-bank.json` | Curated topic bank |
| `docs/` | Screenshots and buildathon assets |
| `scripts/pregenerate.js` | Warm suggestion pools, surprise queues and packages |
| `scripts/migrate.js` | One-off data migration |
| `scripts/seed-kv.js` | Seed KV from bundled data |

Runtime data (`data/cache.json`, `data/share-cards.json` and the rest) and `.env*` files are gitignored.

## Running locally

Requires Node 20 or newer.

```bash
npm install
npm start            # http://localhost:3000
```

Create `.env` or `.env.local` with the keys you need. Everything except the Fireworks key has a graceful fallback, so the app still runs without KV, Supabase or YouTube, just with less persistence and no videos.

| Variable | Purpose |
| --- | --- |
| `FIREWORKS_API_KEY` | AI calls (required for suggestions and lessons) |
| `FIREWORKS_MODEL` | Override the model (default `auto`) |
| `YOUTUBE_API_KEY` | Video search (optional) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`) | Shared KV store (optional) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`) | Per-user state (optional) |
| `DISCOVIA_OWNER_KEY` | Personal unlimited mode key (optional) |
| `PORT` | Local port (default 3000) |

Useful scripts:

```bash
npm run pregenerate                            # warm suggestion pools
node scripts/pregenerate.js --surprise         # warm Surprise Me queues
node scripts/pregenerate.js --all-suggestions  # warm all suggestion variants
```

## Deployment

The app is deployed to Vercel at https://discovia-ed.vercel.app.

```bash
vercel deploy --prod --yes
```

## Known limitations

- **AI generated content.** Suggestions, lessons and summaries are AI generated and can contain errors, so every lesson shows a disclaimer at the bottom.
- **YouTube quota (hackathon only).** The free YouTube API quota used for this buildathon can run out late in the day, so videos are hidden until it resets. A production key removes the cap. Videos are also filtered by an AI relevance check before they appear.

## Branches

- `main`: current app (the active code)
