# Krikbuzz Live 3.3

## Start and review

Extract the complete ZIP into a new folder. With Node 24 or later installed, open Start-Windows.cmd or run npm start. Visit http://127.0.0.1:3000/?match=demo for the compulsory match. The launcher includes runtime dependencies. Keep existing databases and secrets outside the ZIP.

1. **Check the fan experience.** Complete the short tour or skip it. Use Help to repeat it. Try the top selector, Matches, favourites, Follow, Overs, Stats, commentary, and the score while chatting. Switch to another match and back. Follow alerts apply to one game. The selector refreshes separately from the main WebSocket feed.
2. **Check results.** Wait for a game to finish. Open Records for the current pair or choose All teams and Any opponent. Try search, sorting, and a replay. Matches offers results for all teams and a season table. The history API retains the original paging facility. Records summarizes up to the last 100 results per fixture. Demo seasons are groups of ten game numbers per fixture, two points per win and one per tie. Player rosters are illustrative and reused across simulations. No real fixtures, venues, official standings or upcoming dates are asserted.
3. **Check the original contract.** Run npm test and npm run load. With Playwright and Chromium available, run npm run mobile, npm run views and node test/switch.cjs. Set CHROMIUM_PATH if using a custom browser. For deployment use the origin server and persistent storage. Run npm run verify-live -- https://your-host and npm run load -- https://your-host on an authorized deployment. A local pass alone does not earn live marks.

## Overview.docx checklist

| Requirement | Where to review |
|---|---|
| M1 | server.js handles bearer sessions and fan/admin checks. Public signup creates fans. |
| M2 | engine.js calculates legal balls, strike, runs, wickets and rate. server.js commits before broadcasting. |
| M3 | delivery.js queues ordered replay before live broadcasts. The demo clock checks every 120 ms and aims for a ball every 2.5 seconds. |
| M4 | server.js enforces the over window, one entry and points. The fan opinion poll is separate. |
| M5 | server.js and ai.js check chat before saving and broadcasting. Five attempts per ten seconds per room, HTTP 422 for blocked content. |
| M6 | ai.js constrains commentary and looks up stored statistics. Configure a real provider on the server and run npm run provider. Local templates alone do not demonstrate mandatory LLM use. |
| M7 | public/app.js, index.html and style.css implement the mobile views, tour, live status and controls. Check physical Android and screen readers before submission. |

## Operational limits

- Keep TUTORIAL_ONLY=0 for marking. TUTORIAL_ONLY=1 hides normal demo browsing after the introductory guide and shows an empty live state with Help. It does not connect a licensed live feed. SINGLE_MATCH=1 limits the server to demo. FEATURED_MATCH accepts a fixture ID.
- The other development rooms are cape and oval. Local SQLite files append .cape and .oval to DB_PATH. Back up all three. Shared authentication uses the main database. Production backup folders are separated by room. Redis and the optional edge.js deployment were designed for demo only. Use the origin for multiple fixtures. Two independent production hosts with remote storage remain unverified.
- Follow preferences and favourites are local to the browser. In-app alerts need an open connected page. Device push needs a signed-in user, HTTPS, VAPID keys and permission. Turn on push under Settings for the current game and followed games. Test on a phone. Other event types and translated voice commentary are not included. English device voices depend on browser support.
- Before submission verify external AI commentary, moderation, Q&A and innings summaries, physical offline use, push, voice, and the public 50-client replay test. No credentials or hosted link are included.
