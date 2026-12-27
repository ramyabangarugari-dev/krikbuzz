# Krikbuzz Live · Build 3.6

Read OVERVIEW-AUDIT.md and REHEARSAL.md first. These supersede earlier build notes.

See WALKTHROUGH.md, Build 3.5 for the new simulated T20 probability graph and its limitations.

Build 3.4 defaults to Light for new browsers. Choose Light, Dark or Device in Settings. The earlier RELEASE-3.3.md covers evaluation mode, server setup and outstanding production checks.

A local full-stack build for the Design 23 review. The simulation uses fictional teams of players and fictional shot coordinates. It is not a real match feed.

## Start on Windows

1. Extract the whole folder and keep the included files together.
2. Use Node.js 24 or later. Double-click Start-Windows.cmd. If the browser opens early, wait for "Krikbuzz listening" and refresh.
3. Keep the terminal open. Stop with Ctrl+C. The local database krikbuzz.db stays in this folder.

The ZIP includes the ws, Web Push and Redis packages and their dependencies. If absent, the launcher runs npm ci. From a terminal inside this folder use npm start and open http://127.0.0.1:3000. No AI key or database installer is required. Do not share the generated database, browser tokens or .env.

## Your first check

- Follow a few balls. Tap Simple to switch to abbreviated labels. The ? button explains the notation. Centre lists the screens.
- Tap the field beside the two batters. Pick an over and delivery. Number badges can move away from a crowded endpoint. A dotted connector marks the exact shot position.
- Open the same address in another window. Use fictional accounts for the demo. Send a chat message. Both windows should see it.
- Close one window for ten seconds and reopen it in the same browser. Use the missed-deliveries button. The server must stay running.
- Try Ask the Match with “Top scorer?” or “Last ball?”. Try an unavailable question too.
- Stop and restart. The sequence should continue from the last saved ball.

### Local administrator

Create a test account through the UI. In a second terminal in the app folder, run the following with your actual local demo email.

    node admin.js operator@example.org

This invalidates the user's previous sessions. Sign in again. Profile now includes Admin and a one-delivery simulation button. Normal signup always creates a fan. The operator command uses the default database unless DB_PATH is set in that shell.

## Automated checks

    npm test
    npm run load
    npm run cluster

The cluster test starts two local processes. Set REDIS_URL in the test shell to test an available Redis service. The default uses database polling. On Linux with pgrep, run `node test/production.js` for a production-mode process crash and archive test. The expected restart message is part of this test.

For a deployed service you control, use `npm run load -- https://your-host.example` with the actual origin. This opens 50 sockets. Synchronize the client and host clocks first. Server timestamps include network time and clock error. The local version below starts a private process.

Tests use temporary or in-memory databases and spawn their own local servers. The load test measures each ball from the server timestamp to client receipt on the same machine. One of 50 clients drops out after two balls and reconnects with its saved sequence. Replayed deliveries are checked for order and excluded from live latency. The test fails on missing messages, duplicates, timeouts or live latency of 1,000 ms or more. This is a short smoke test. It does not measure public internet conditions.

## Where the code lives

- engine.js handles one delivery at a time. Read nextState and deliver first.
- server.js owns the HTTP contract, session checks, SQLite database, simulation timer and WebSockets.
- ai.js holds the question categories, optional provider, chat screening and safe commentary choices.
- public/index.html and public/style.css provide the mobile shell, stadium and presentation.
- public/app.js handles reconnecting, UI state, rendering and user actions. The app imports the shared team lists and scoring helpers from engine.js.
- public/sw.js caches the app shell. The browser stores the most recent game locally. Availability after a first online visit depends on service-worker support and cache retention.
- test/ contains engine, API, persistence and 50-client tests.
- WALKTHROUGH.md covers the spoken review and limitations.

## HTTP and socket contract

Send JSON. Protected calls require Authorization with a Bearer token. Use demo for the match ID.

| Endpoint | Behaviour |
|---|---|
| GET /api/health | status ok |
| POST /api/auth/signup | email, password of at least eight characters, name. Returns token and user |
| POST /api/auth/login | email and password. Returns token and user |
| GET /api/auth/me and POST /api/auth/logout | inspect or invalidate your session |
| GET /api/matches | matches array with current demo snapshot |
| GET /api/matches/demo/balls?since=100 | balls after sequence 100 in ascending order. Omit since for just this game |
| WS /ws?matchId=demo&since=100 | ordered missed balls, ready marker, then live events. Filter on type equal to ball. Other events include chat, board and commentary |
| POST /api/matches/demo/predictions | signed-in fan, innings, over numbered 1 to 20, bucket 0-5, 6-10 or 11+. Free points only |
| GET /api/matches/demo/leaderboard | current game's leaderboard |
| GET or POST /api/matches/demo/chat | recent messages or send text when signed in |
| POST /api/matches/demo/ask | question, returns answer |
| POST /api/matches/demo/simulate | admin only, one extra delivery |

## Optional model

With the default configuration, chat uses a basic English blocklist, answers use rule matching and commentary uses templates. For optional model support copy .env.example to .env, fill in all three values and restart. Only use a provider you have permission to use. Enabling it sends chat text, questions or delivery details to that provider and may incur charges. The optional call is not verified against a live provider. Moderation fails closed when configured and unreachable. Scores never wait for the model. The model can compose a short line using approved placeholders, classify a question or rank three real events. Unexpected content falls back to the recorded result. The database provides the numbers. A wrong category is still possible.

## Remaining work

The app uses browser JavaScript, Node HTTP, ws and SQLite. Start with one supervised process. Two processes on one machine may share the exact same local database file and optional REDIS_URL. SQLite coordinates the scheduled write. Redis speeds notifications and peers also poll. Do not use separate copies or a network filesystem. Multiple physical hosts need a shared transactional datastore and coordination. Database history grows continuously. HTTP since requests return all remaining rows. Socket replay is batched.

## Hosting checklist

Use a persistent Node 24 host with WebSocket support. The supplied Dockerfile is a deployment option that has not been run here. Mount a writable persistent volume at /data. Without Docker, set HOST=0.0.0.0, PORT, NODE_ENV=production and DB_PATH to a writable persistent file, then run npm start. Keep provider keys in the host secret settings. Terminate HTTPS and WSS at the host and forward /ws upgrades. Disable idle sleeping. Configure a restart policy for the supervisor and back up the database. Verify GET /api/health and GET /api/matches/demo/monitor, then check the game sequence advances. GET /api/matches/demo/history lists completed games and ?game=1 retrieves the first finished game.

Public launch still needs external tests, more security and accessibility review, backups and monitoring. Login tokens are stored in browser storage. There is no email verification or password reset. No public link is included.

## Build 3 operations

- **AI** — Supply AI_URL, AI_MODEL and AI_KEY in the server environment or .env. Use a complete OpenAI-compatible chat completions endpoint. Run `npm run provider` only after setup. It sends fictional examples and may use paid quota. A failure means the real provider still needs attention. A useful no-key test is `npm test`. The default chat blocklist has limited coverage.
- **Notifications** — Run `npm run push-keys` locally once. Store the two values as VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, plus a VAPID_CONTACT value such as a mailto address you control. Restart and sign in to opt in through Settings over HTTPS. Keep the private key secret. This build accepts Google, Mozilla, Apple and Windows push endpoints. The server sends simulated wicket and result notifications. Disable via the same control. Browser support varies.
- **Backups** — Set BACKUP_DIR on one origin for an automatic snapshot after 30 seconds and every day thereafter. Use `npm run backup` for an immediate copy. Each existing room gets its own subdirectory under backups by default. These files contain private app records and should stay outside the web root. To restore, stop all writers, keep the old database and its WAL files together, copy a verified snapshot to a fresh path, point DB_PATH at it, restart and verify the sequence and history. Keep a separate off-host backup.
- **History** — archive.js compresses older rows while preserving their sequence. Keep the current and previous games uncompressed. Back up before upgrading. Use Build 3 to read databases after compression. Clients can request `/api/matches/demo/balls?since=100&limit=128` to page through records. GET summary accepts game and innings parameters.
- **Optional replicas** — Start one origin with npm start. For each optional WebSocket replica set MATCH_ORIGIN to the origin HTTP(S) root, a dedicated PORT and the same private REDIS_URL and KRIK_CHANNEL as the origin. Run `node edge.js`. Route /ws upgrades to the replicas and other requests to the origin. Replicas have no local match database. They read committed replay pages over HTTP and use a single upstream socket each alongside Redis. Their HTTP readiness returns 503 while reconnecting. Run `npm run edges` with REDIS_URL exported in the shell to test two replicas locally. The origin still needs durable storage and full multi-host verification.
- **Limitations** — The demo has simplified cricket dismissals. Voice and push support need device testing. No real AI account, public host or Windows machine was used in the local checks.

## Earlier releases

## Build 1.1 interface changes

This version keeps the original server, database schema, API contract, scoring and tests. The sliders beside the help button open Settings. Compact stadium is the default. Full restores the previous stadium height. Text only removes the stadium background. Choose Dark, Light or Device and enable larger text as needed. Settings are remembered in the current browser. The three-step first-visit guide can be skipped and replayed from Settings. Boundary, wicket and over-end badges only animate on new live events. Device reduced motion, the Reduce motion switch and text-only mode suppress them.

If upgrading an existing local installation, stop the old server first. Extract the new folder separately. To keep an existing database, copy the old krikbuzz.db file and any matching -wal and -shm files together while both servers are stopped. Keep the original folder as a backup. Use the same host and port for saved browser preferences. Close older app tabs and reopen the page after updating.

## Build 1.2

Fan chat, Predictions, Leaderboard and Ask the Match share a sticky live score. Tap it to open Live. During reconnection it labels the displayed score as saved. Chat updates replace the message list without remounting the input. The public API and database are unchanged.

## Build 3.1 regression checks

Use npm test for the self-contained checks. The optional npm run mobile needs Playwright and Chromium. In a development copy, run npm install --no-save --package-lock=false playwright and npx playwright install chromium, or set CHROMIUM_PATH to an existing Chromium executable. The mobile test creates a temporary in-memory match. Use npm run verify-live -- https://your-host.example only for a service you control. No provider key or public host is included.
