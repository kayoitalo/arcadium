# Arcadium

> **Um amigo obcecado por música lendo o seu histórico.**
>
> A personal listening companion. It reads your Last.fm history, finds the patterns you missed — comebacks, loops, unlikely transitions, eras — and talks about them like a friend who keeps sending you voice notes about music. It also digs up new artists that make sense for you specifically.

The interpretive texts are the heart of the product. Charts, rankings and numbers exist to back them up.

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

Next.js 16 (Turbopack) · React 19 · TypeScript 7 · Tailwind CSS v4 · Prisma 7 with `@prisma/adapter-pg` on PostgreSQL (Neon) · Zod 4 · framer-motion · Vitest 4

---

## ⚡ API

| Route | Methods | What it does |
|---|---|---|
| `/api/sync` | `GET` `POST` | Sync status; resumable incremental scrobble ingestion with deduplication |
| `/api/conversation` | `GET` | The home conversation: stored readings with verified proof |
| `/api/overview` | `GET` | Period metrics and taste shift (in share points) |
| `/api/history` | `GET` | Paginated listening history, optionally cut to one local day |
| `/api/month-covers` | `GET` | The current month day by day: plays and the record of each day |
| `/api/genre-race` | `GET` | Each genre's position month by month over the last six months |
| `/api/year` | `GET` | The current year in chapters, each with its measured proof |
| `/api/enrichment` | `GET` `POST` | Enrichment coverage; rate-limited metadata and catalog enrichment |
| `/api/recommendations` | `GET` `POST` | Discovery sessions |
| `/api/recommendations/[sessionId]/feedback` | `POST` | Feedback on a suggestion |
| `/api/ai/lines` | `GET` | Short lines for the secondary screens |
| `/api/ai/refresh` | `POST` | Regenerates packs within the AI budget |
| `/api/cover` | `GET` | Cover image proxy |
| `/api/spotify/connect` · `/callback` · `/export` | various | Spotify OAuth and playlist export |
| `/api/user/data` | `GET` `DELETE` | JSON export of all data; full purge |
| `/api/user/preferences` | `GET` `PUT` | How the readings address you |

---

## 🚀 Local development

Requires Node.js 20+ and pnpm 11+.

```bash
pnpm install
cp .env.example .env   # fill in DATABASE_URL, LASTFM_API_KEY and GEMINI_API_KEY
pnpm db:deploy         # apply the Prisma migrations
pnpm test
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

Only `POST /api/sync`, `POST /api/enrichment` and `POST /api/ai/refresh` accept scheduler
credentials via `CRON_SECRET`; they use the explicitly configured `AUTH_USER_ID`. The "buscar agora"
button requires a signed-in session. There is no development or missing-secret
bypass. Spotify OAuth is an optional provider connection, separate from app login.

Login is limited to ten attempts per fixed fifteen-minute window in PostgreSQL,
shared across server instances. This deliberately conservative personal-account
limit can temporarily block legitimate login during an attack; it does not block
existing sessions. Public multi-user registration and password recovery are deferred.

Background sync runs hourly via GitHub Actions (`.github/workflows/scheduled-sync.yml`), using the `APP_URL`, `CRON_SECRET` and `LASTFM_USERNAME` repository secrets. Each run then advances enrichment in small batches (artists, covers, Apple catalog) and finally refreshes the readings; an enrichment failure does not block the refresh.

---

## 📜 License

MIT License.
