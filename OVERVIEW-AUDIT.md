# Krikbuzz Live 3.6 · Submission checklist

Overview.docx is the grading reference. Only mandatory functionality observed on the public link earns credit. No public URL is bundled. A real cricket feed and multilingual commentary are optional. Keep the compulsory simulated match available at /?match=demo.

| Area | Local evidence | Still to verify |
|---|---|---|
| M1 · 10 | Signup forces fan, hashed passwords, bearer sessions, logout, admin permission tests | Repeat on hosted origin with private admin provisioning |
| M2 · 12 | Sequences, legal overs, extras, strike, innings switch, scoring and archived replay | Hosted persistence and independent restore |
| M3 · 20 | Six balls delivered to 50 continuous clients, 300 receipts, 45 ms maximum on loopback. One separate client resumed after replaying two balls | Repeat from outside the hosting network with synchronised clocks |
| M4 · 15 | Server locks, duplicate rejection, outcome scoring, leaderboard tests | Observe a full over and an innings transition on the public link |
| M5 · 10 | Shared limit, broadcasts, blocked messages and unavailable moderator tested with a controlled provider | Live provider and HTTP 422 on public deployment |
| M6 · 18 | Model output validation, slow asynchronous commentary and grounded answer tests | Live LLM classification, per-ball responses and quotas |
| M7 and engineering · 15 | Mobile browser tests, recovery tests, source history and walkthrough | Physical Android, keyboard, TalkBack and hosted error paths |
| G1 | Two local origin processes and two local edge processes tested separately without Redis | Run with real Redis and separate hosts. Edge script supports demo only |
| G2 | Three ordered highlights through a mock model, recorded fallback | Verify actual model ranking and end-of-innings display |
| Bonus +30 | Offline scorecard reload in Chromium. Synthetic voice transcript reached Q&A. Push code present | Confirm at least one working bonus live. Test microphone and push on a physical phone |

## Production order

1. Use Node 24 with a long-running process, HTTPS and WebSocket upgrade support. The Dockerfile starts npm start and binds to PORT. Mount persistent writable storage at /data for the node user. Do not publish a static copy. Keep TUTORIAL_ONLY=0. Set SINGLE_MATCH=1 for an isolated demo if model quota is constrained. Otherwise the three simulated rooms share provider quota. The public health URL is /api/health. Check /api/matches/demo/monitor for advancing sequence numbers, errors and age.
2. Set AI_URL to a complete compatible chat completions endpoint, AI_MODEL and AI_KEY through server secrets. Run npm run provider in the same environment. It sends fictional examples and may use quota. This check rejects invalid commentary even when a fallback is available. Verify successful moderation, intent classification and three highlights. Configuration alone does not prove the model is working. When unconfigured, local templates and word filters do not satisfy all AI requirements. The initial demo chase is seeded from recorded simulator events with template descriptions. New live balls trigger model requests.
3. Configure VAPID keys and contact only on the server. Enable push with a signed-in account on HTTPS. Verify a wicket and final result, then turn it off. Settings offers English and short, rule-based Telugu and Hindi delivery descriptions. Q&A voice recognition remains English. Device voices vary.
4. Run npm run verify-live -- https://YOUR-HOST from an independent client on your own deployment. It runs the load test and rejects missing model configuration. It cannot check real provider quality. Open two browser sessions, sign up, compare scores, verify chat, reload, confirm replay and check a locked over. Avoid placing secrets in screenshots or source control.
5. On Android Chrome, wait for the scorecard, switch to airplane mode and reload. Check cached names, totals and offline status. Reconnect and verify all skipped deliveries. Test Speak with permission granted and denied. With TalkBack on, check focus, over labels and form errors. Repeat in portrait and landscape.
6. Configure BACKUP_DIR outside the public root. npm run backup snapshots every existing room. Copy snapshots to protected off-host storage. Restore into a new isolated deployment using fresh DB_PATH for demo and the same path with .cape and .oval suffixes for the extra rooms. Keep the original files and WAL untouched. Verify account, chat, history, latest checkpoint and continued delivery before cutover. A local restore alone does not establish disaster recovery.
7. Set REDIS_URL for the two-instance check. Run npm run cluster and require redis true. Local shared-file SQLite cannot provide independent cloud database replication. For the optional edge topology route only the demo WebSocket to edge.js. Other matches require the origin. Do not deploy multiple independent simulators behind one load balancer.

## Reproduce local checks

Run npm test, npm run load, npm run cluster, npm run edges, node test/recovery.js and on Linux node test/production.js. Browser tests require Playwright with Chromium. Set CHROMIUM_PATH for an external Chromium binary. Run node test/bonus.cjs and node test/fresh.cjs. Use the included Git bundle to review the commit history.
