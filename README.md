# Krikbuzz Live · Build 3.6

**Live application:** https://krikbuzz-7c73.onrender.com  
**Source code:** https://github.com/ramyabangarugari-dev/krikbuzz  
**Default demo match:** https://krikbuzz-7c73.onrender.com/?match=demo

Krikbuzz Live is a mobile-first, simulated cricket match centre. It provides a live scoreboard, ball-by-ball feed, user accounts, free-points predictions, leaderboard, fan chat, Ask the Match and AI-assisted features.

> **Demo-data notice:** Match teams, players and deliveries are simulated and fictional. This is not a real-world cricket data feed.

## Feature status

| Feature | Implementation / current evidence | Status |
|---|---|---|
| User signup and login | SQLite-backed accounts, hashed passwords and bearer sessions | Implemented; manually tested on the deployed app |
| Fan/admin permissions | Signup creates fan accounts; server checks admin permission for simulation | Implemented; local automated tests |
| Live match simulator | New delivery approximately every 2.5 seconds | Implemented; deployed demo observed updating |
| Scoreboard and ball feed | Delivery sequence, score, wickets, legal overs and replay history | Implemented; deployed manually tested |
| WebSocket updates | Live broadcast and replay from a sequence cursor | Implemented; local tests; public load test still required |
| Predictions | One prediction per user/game/innings/over; free points scoring | Implemented; deployed manually tested |
| Leaderboard | Points calculated from prediction results | Implemented; deployed manually tested |
| Fan chat | Rate limiting and moderation before storage/broadcast | Implemented; normal chat manually tested; live moderation-provider check remains |
| Ask the Match | Match statistics are calculated from stored match data | Implemented; deployed manually tested |
| Ask Krikbuzz AI | Separate conversational assistant route | Implemented; live provider verification required |
| AI commentary and innings highlights | Optional provider-backed generation with deterministic fallback | Implemented; live provider and quota behaviour must be verified |
| Redis synchronization | Optional Redis Pub/Sub support | Implemented; production multi-instance deployment not verified |
| PWA/offline support | Service worker caches the app shell and recent scorecard data | Implemented; physical-device verification remains |

The status above distinguishes code implementation and local evidence from public deployment checks. It is not a claim that every competition requirement has passed independent evaluation.

## Test accounts

There are **no fixed, pre-seeded public test credentials** in this release.

- Create a fan account through the application's **Sign Up** screen.
- Sign in with the email and password you registered.
- Do not use a personal password for a public demonstration account.
- Normal signup creates a fan account. Admin access must be provisioned by the operator using the local `admin.js` command; do not publish administrator credentials.

For a local administrator account, first create a normal account, stop the server, then run this command from the project folder using the email registered locally:

```powershell
node admin.js operator@example.org
```

Replace the example email with the local account email. This changes that account's role and invalidates its previous sessions; sign in again. Do not run this against a public production database unless you are the authorized operator.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS and browser JavaScript |
| Backend | Node.js native HTTP server |
| Real-time communication | WebSocket (`ws`) |
| Database | SQLite (`node:sqlite`) |
| AI providers | Groq primary, Gemini fallback; optional OpenAI-compatible provider |
| Optional messaging | Redis Pub/Sub |
| Offline support | Service Worker |
| Tests | Node.js built-in test runner |

Node.js 24 or later is required.

## Run locally on Windows

1. Extract the ZIP file.
2. Install Node.js 24 or later.
3. Open PowerShell in the extracted project folder.
4. Install dependencies:

```powershell
npm ci
```

5. Start the application:

```powershell
npm start
```

6. Open http://127.0.0.1:3000.

Keep the terminal open while using the application. Stop the server with `Ctrl+C`. The local database is stored in the project folder unless `DB_PATH` is configured differently.

You can also use `Start-Windows.cmd`.

## Automated tests

Run:

```powershell
npm test
npm run load
npm run cluster
```

- `npm test` runs the automated test suite using local test fixtures and mock providers; it does not prove that a live external AI provider is available.
- `npm run load` starts a local 50-client WebSocket smoke test. It checks ordered delivery, reconnect replay and a sub-1,000 ms measured local delivery delay.
- `npm run load -- https://your-host.example` runs the load test against a deployment you control. Synchronize client and server clocks first.
- `npm run cluster` checks local multi-process behaviour. Redis-specific behaviour requires a working `REDIS_URL`.

Local tests do not establish public internet latency, production uptime or capacity under a large real audience.

## API and WebSocket contract

Use `demo` as the match ID. Send JSON request bodies. Protected endpoints require:

```text
Authorization: Bearer <token>
```

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health response: `{ "status": "ok" }` |
| POST | `/api/auth/signup` | Register with `email`, `password` and `name` |
| POST | `/api/auth/login` | Sign in with `email` and `password` |
| GET | `/api/auth/me` | Return the current authenticated user |
| POST | `/api/auth/logout` | Invalidate the current session |
| GET | `/api/matches` | List available matches and current snapshots |
| GET | `/api/matches/:id/balls?since=100` | Retrieve later deliveries in sequence order |
| GET | `/api/matches/:id/leaderboard` | Retrieve match leaderboard |
| GET | `/api/matches/:id/chat` | Retrieve recent chat messages |
| POST | `/api/matches/:id/chat` | Send a chat message |
| POST | `/api/matches/:id/predictions` | Submit a free-points prediction |
| GET | `/api/matches/:id/predictions` | Retrieve the authenticated user's predictions |
| POST | `/api/matches/:id/ask` | Ask a question about recorded match statistics |
| POST | `/api/matches/:id/assistant` | Use the conversational match assistant |
| POST | `/api/matches/:id/simulate` | Admin-only simulated delivery |

WebSocket endpoint:

```text
/ws?matchId=demo&since=100
```

The `since` cursor allows a client to resume from its last applied delivery. The server replays missed deliveries before sending live events. Other event types can include chat, leaderboard and commentary updates.

Prediction buckets are `0-5`, `6-10` and `11+`. Exact predictions earn 10 points, adjacent predictions earn 3 points, and other predictions earn 0. Predictions are for free points only; there are no cash prizes or wagering features.

## AI usage log

Krikbuzz has server-side integrations for the following AI-assisted tasks:

| Provider / component | Use in the application |
|---|---|
| Groq API | Primary provider for chat moderation, commentary, question-intent classification, conversational assistance and highlight selection |
| Google Gemini API | Configured fallback provider when the primary provider is unavailable |
| Deterministic application logic | Calculates authoritative match statistics and supplies fallback commentary/answers where supported; the model does not replace stored scores |

AI provider calls are optional and require server-side credentials. The application must not expose provider keys in frontend files, screenshots, GitHub or chat. Provider responses are validated, and deterministic fallback behaviour is used for supported features when appropriate. Configured chat moderation fails closed when the providers are unavailable.

**Live-provider verification:** A successful local mock-provider test is not proof of a successful production provider call. Run `npm run provider` in an environment with a valid provider key and inspect the result and server logs before claiming live AI verification.

AI provider quotas, model availability and response times depend on the provider account and can change. Do not promise unlimited AI usage.

## Environment configuration

Copy `.env.example` to `.env` for local development, then add only the credentials you are authorized to use. On a hosting platform, configure secrets in its private environment-variable settings instead of committing `.env`.

Common variables:

```env
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_URL=https://api.groq.com/openai/v1/chat/completions
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.6-flash
AI_MAX_TOKENS=180
REDIS_URL=
DB_PATH=
BACKUP_DIR=
```

Optional legacy OpenAI-compatible provider variables are `AI_URL`, `AI_MODEL` and `AI_KEY`. See [AI-PROVIDERS.md](AI-PROVIDERS.md) for details.

## Deployment notes

The current public deployment is:

https://krikbuzz-7c73.onrender.com

The service uses a Node.js process and requires a host that supports WebSocket upgrades. For a reliable public deployment:

- Disable inactivity-based sleeping by using an always-on hosting tier.
- Set `HOST=0.0.0.0` and let the host supply `PORT`.
- Configure `NODE_ENV=production`.
- Configure AI keys using private host environment variables.
- Set `DB_PATH` to a writable persistent volume path.
- Keep the SQLite database and its related WAL/SHM files together.
- Back up the database to protected storage and test restoration.
- Verify `/api/health`, `/api/matches` and `/api/matches/demo/balls?since=0`.
- Check that the demo sequence continues to advance and that WebSocket clients reconnect correctly.

**Persistence limitation:** SQLite data stored on an ephemeral hosting filesystem can be lost after a restart, redeploy or instance replacement. A persistent volume must be mounted and `DB_PATH` must point inside it. A startup-created test account is not a substitute for persistent storage. The current Render free deployment should not be described as durable storage unless persistent storage has been configured and verified.

**Availability limitation:** An always-on instance avoids inactivity cold starts, but no hosting plan guarantees 100% uptime. Public latency, provider availability, resource limits and WebSocket stability need monitoring.

## Security and known limitations

- Never commit `.env`, API keys, database files, session tokens or private backups.
- Passwords are hashed and protected endpoints use bearer sessions.
- Normal signup creates fan accounts; admin operations are server-side role checked.
- There is no email verification or password-reset workflow in this build.
- The simulated cricket rules are simplified and are not a complete professional scoring engine.
- The demo uses fictional teams and players.
- SQLite is suitable for this single-origin build when stored on durable local storage. Independent multi-host deployments need a shared transactional database and additional coordination.
- Provider quotas and availability can affect AI-assisted features.
- Public load, physical Android accessibility, keyboard behaviour, backup restoration and disaster recovery require separate verification.

## Project structure

```text
krikbuzz/
├── public/
├── test/
├── server.js
├── engine.js
├── delivery.js
├── ai.js
├── admin.js
├── supervisor.js
├── package.json
├── package-lock.json
├── .env.example
├── README.md
└── ARCHITECTURE.md
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the system design, [AI-PROVIDERS.md](AI-PROVIDERS.md) for provider configuration and [REHEARSAL.md](REHEARSAL.md) for the presentation walkthrough.
