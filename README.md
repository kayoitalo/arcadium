# Arcadium

> **Um amigo obcecado por música lendo o seu histórico.**
>
> A personal listening companion. It reads your Last.fm history, finds the patterns you missed — comebacks, loops, unlikely transitions, eras — and talks about them like a friend who keeps sending you voice notes about music. It also digs up new artists that make sense for you specifically.

The interpretive texts are the heart of the product. Charts, rankings and numbers exist to back them up.

## ✦ Take the tour

Arcadium is a one-owner app, but the owner can hand out a **visit link**. A visitor lands on a short welcome, enters through **the Classic of the day** and can read everything the friend wrote about the owner's listening — without seeing what is playing right now, without spending the owner's AI or provider quota, and without changing anything. Links are named, expire (a day, a week, a month, or until revoked) and can be revoked from settings, which ends open visits at once. How it works, and the plan for friends and a public version: [outside access](docs/acesso-externo.md).

**The Classic** is the part made for people other than the owner: one canonical album a day, meant to be heard from the first track to the last, reported as a newspaper. The front page tracks the day's progress track by track (heard, skipped, in one sitting), the listening room opens the original edition's sleeve, and the shelf keeps every album that came out, with collections to complete. Each album has a written story in the repository, so the Classic never needs the AI to speak.

```
 visitor ──link──▶ /v/[token] ──POST──▶ visitor session (24 h, bound to the invite)
                                             │
                     every API route ──▶ authorizeApi ──▶ visitor policy (closed by default)
                                             │                 └─ per-visit rate limit (PostgreSQL)
                                             ▼
          owner's data, read-only: Classic · conversation · portrait · year · history (minus the last 12 h)
```

## ✦ Interface

Six screens, one narrator. The home screen is **the conversation**: the readings the friend already wrote, each one with the proof it cites, pulled from the database and always on screen at rest. A reading whose numbers do not match the data (`N vezes`, `N%`, a "comeback" across a gap in the history) never reaches the screen.

- **One narrator, one protagonist.** Every line is the friend talking, or mute data. His pen is the only moving thing: it highlights the part of the sentence the proof backs, rules the cited bar, measures the jump between two covers. With music playing, the pen becomes a string that vibrates with the real signal.
- **The magic pen is the character.** Its travel, highlights and circles bring the friend to each screen. No literal face or mascot replaces it; gestures respond to content and respect reduced motion. See [the artist poster and photo limits](docs/magic-pen-artist-poster.md).
- **One colour.** A dry track-lane yellow belongs to the pen alone; everything else is ink on paper. Covers bring the rest. The cover of the subject at hand lights the paper around it with its own colour, measured in the browser; album spines borrow it too. See [the light of the covers](docs/luz-das-capas-e-caneta.md).
- **Copy is the friend, never the spec.** Coverage limits, provider scopes and data caveats live in `docs/`; on screen they become one short line in his voice, or silence. One header per screen, no side boxes repeating it, no links duplicating the navigation. See [the interface pass](docs/interface-voz-do-amigo.md).
- **Screens:** conversa (home; any subject can become a 4:5 card to send) · o que mudou (genre share shift, month or year, and the six-month race) · teu retrato (the artist poster) · descobrir (four ways in, one track at a time; albums as a shelf of spines, saved tracks and past paths in tabs) · tudo que tocou (history by day, with the listening hours and the month in covers) · ajustes. At the end of the conversation, **teu ano** tells the year in chapters.

---

## ✦ Principles

1. **The backend calculates facts.** Counts, rankings, shares, comparisons (7d, 30d, 1y, all time) and recommendation scores come from deterministic SQL and TypeScript.
2. **AI interprets, it never calculates.** Gemini writes the readings from evidence the app has already measured. It does not invent counts, IDs or candidate tracks, and every screen still speaks from measured data when the model is unavailable.
3. **PostgreSQL is the source of truth.** Providers supply input or enrichment; every screen reads from the local database.
4. **Reuse the agreed providers.** Features stay within the existing API scope; missing coverage does not authorize adding another provider.
5. **Providers stay replaceable.** HTTP and payload details live behind small interfaces in each module's `infrastructure/` folder.
6. **Privacy by design.** The model only receives aggregates and signals — never tokens, e-mail or usernames. Provider tokens are encrypted at rest.
7. **No overengineering.** A modular monolith in one Next.js repo: no microservices, queues or vector stores until a real need shows up.

---

## 🔌 Providers

| Provider | Role |
|---|---|
| **Last.fm** | Listening history (`user.getRecentTracks`, which since Dec 1, 2026 requires Pro on the API key's account), similar artists for discovery, short artist/album facts for the readings, and short on-demand album/track context |
| **ListenBrainz** | Listening history when `LISTENBRAINZ_USERNAME` is set (fed by Spotify inside ListenBrainz), plus fresh releases from the artists you play |
| **MusicBrainz** + **Cover Art Archive** | Artist metadata, tags and album covers (1 req/s) |
| **iTunes Search API** | Covers, 30 s previews, exact track durations, release year and genre — no key needed |
| **Gemini** | Reading packs: several readings per period plus a comment for each record |
| **Spotify** *(optional)* | Artist photos in the portrait using existing app credentials; export of approved discoveries to a private playlist using OAuth, with `.m3u` fallback. Spotify data is never used for profiling or prompts |

---

## 🛠 Stack

Next.js 16 (Turbopack) · React 19 · TypeScript 7 · Tailwind CSS v4 · Prisma 7 with `@prisma/adapter-pg` on PostgreSQL (Neon) · Zod 4 · framer-motion · Vitest 4 · oxlint · knip

---

## ⚡ API

Every handler goes through `authorizeApi` (session, or `CRON_SECRET` where noted below) and answers through the helpers in `src/lib/http/api.ts`: private, uncached JSON, and `{ error }` messages that never leak internals. Request bodies are validated with Zod.

| Area | Routes |
|---|---|
| Listening | `/api/sync` · `/api/history` · `/api/overview` · `/api/month-covers` · `/api/year` · `/api/genre-movers` · `/api/listening-cues` · `/api/now-playing` |
| Conversation and readings | `/api/conversation` · `/api/editorial` · `/api/ai/lines` · `/api/ai/refresh` · `/api/portrait` · `/api/portrait/trilha` · `/api/artist-portrait` |
| O Clássico | `/api/classics` (the day, a month, a day, the shelf; choose, shuffle, 2nd edition, review, favourite track) · `/api/classics/spotify` · `/api/portas` (what a loved record opens: samples, covers, same producer; keep, preview) |
| Discovery | `/api/recommendations` · `/api/recommendations/[sessionId]` · `…/feedback` · `…/media` · `/api/recommendations/experiment` (off unless `ARCADIUM_LISTENBRAINZ_EXPERIMENT`) · `/api/album-journeys` · `/api/weekly-journey` · `/api/discovery-context` · `/api/discovery-data` · `/api/discovery-events` · `/api/discovery-health` · `/api/discovery-memory` · `/api/discovery-territories` · `/api/collection` · `/api/fresh-releases` · `/api/preview/[trackId]` |
| Enrichment and media | `/api/enrichment` · `/api/cover` |
| Hourly routine (scheduler only) | `/api/rotina/escuta` · `/api/rotina/acervo` |
| Spotify | `/api/spotify/connect` · `/api/spotify/callback` · `/api/spotify/export` |
| Account | `/api/auth/login` · `/api/auth/logout` · `/api/user/data` (JSON export, full purge) · `/api/user/preferences` |
| Visits | `/api/visitor-invites` (list, create — the full link is shown once —, revoke) · `/api/auth/visit` (enters a visit from an invite link) |

---

## 🚀 Local development

Requires Node.js 20+ and pnpm 11+.

```bash
pnpm install
cp .env.example .env   # fill in DATABASE_URL, LASTFM_API_KEY and GEMINI_API_KEY
pnpm db:deploy         # apply the Prisma migrations
pnpm check            # typecheck, lint (oxlint), dead code (knip) and tests
node scripts/setup-auth.mjs # generate the personal login
pnpm dev               # http://127.0.0.1:3000
```

### Configure personal access

Before starting the app, apply migrations and configure the owner account:

```bash
pnpm db:deploy
node scripts/setup-auth.mjs
```

The setup command binds access to the existing account when there is exactly one
user, preserving its listening history. With multiple users, set `AUTH_USER_ID`
explicitly first. For an empty database, it creates the owner account. It generates
a random password, prints it once for your password manager, and stores only its
scrypt hash in `.env`. No public registration is available.

Open `http://127.0.0.1:3000/login`. To rotate the password and invalidate all existing
sessions, run `node scripts/setup-auth.mjs --reset`, then restart the application.

To choose your own password, run `node scripts/setup-auth.mjs --custom-password`
in an interactive terminal (or add `--reset` to replace an existing password).
Enter and confirm 12–256 characters; input is hidden and only the salted hash is
saved. Never pass the password as a command-line argument. After changing it,
update `AUTH_PASSWORD_HASH` in the hosting environment and redeploy.

For production, configure `AUTH_USER_ID`, `AUTH_PASSWORD_HASH` and `APP_ORIGIN`
in the hosting environment before deployment. `APP_ORIGIN` must be the exact HTTPS
origin, for example `https://your-app.vercel.app`; configure each preview separately.
Use the same database account ID as the history you want to access. Apply the new
database migration before running the new server. Never publish `.env` or the password.


---

## 🔒 Security & scheduling

Private pages require a session, and each API handler checks authorization before
reading data or calling providers. Browser mutations also require a matching
`Origin`. Sessions expire after seven days, use HttpOnly / SameSite=Lax cookies
(Secure in production), and store only token digests in PostgreSQL. Logout revokes
the session server-side. Missing authentication configuration fails closed.

Only `POST /api/rotina/escuta` and `POST /api/rotina/acervo` accept scheduler
credentials via `CRON_SECRET`; they use the explicitly configured `AUTH_USER_ID`. The "buscar agora"
button requires a signed-in session. There is no development or missing-secret
bypass. Spotify OAuth is an optional provider connection, separate from app login.

Visit links open a read-only session on the owner's data. A visitor passes the same
`authorizeApi` gate, which only lets through the routes listed in
`src/lib/security/visitor-policy.ts` (closed by default; a test makes every route
declare its decision), counts each call against a per-visit limit, and never exposes
live listening, exports, settings, discovery or anything that writes or spends quota.
Revoking or expiring the invite, or rotating the owner's password, ends the visit.
See [outside access](docs/acesso-externo.md).

Login is limited to ten attempts per fixed fifteen-minute window in PostgreSQL,
shared across server instances. This deliberately conservative personal-account
limit can temporarily block legitimate login during an attack; it does not block
existing sessions. Public multi-user registration and password recovery are deferred.

Background work runs hourly through [Vercel Schedules](https://vercel.com/docs/schedules) (`schedules` in `vercel.json`, production only), which send `CRON_SECRET` from the project's environment variables. `/api/rotina/escuta` syncs the history and then refreshes the readings; half an hour later, `/api/rotina/acervo` advances enrichment in small batches (artists, covers, Apple catalog) and fills in Classic days that came out without tracks. One failing batch does not take the others down, and the run still answers with an error, so it shows up as failed in Observability > Schedules. As a fallback, `.github/workflows/rotina-manual.yml` triggers both by hand, using the `APP_URL` and `CRON_SECRET` repository secrets.

---

## 📜 License

MIT License.
