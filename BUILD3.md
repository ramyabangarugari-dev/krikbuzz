# Krikbuzz Live · Build 3 review

**Local release candidate.** The public evaluation is still pending. Use Node 24 and the included Start-Windows.cmd or run `npm start`. Open http://127.0.0.1:3000. Extract to a separate folder. Keep your original installation as a backup.

## Three checks for the final review

1. **Follow a match on mobile.** Scroll until the stadium leaves the screen. Tap the mini-score to return. Open Analysis, select a shot and compare the three overs. Press Last 3 overs to resume tracking. Check a historical over, open replay and use Back. Try the compact view, light theme and larger type.
2. **Check the match logic.** Ask “How many wickets remaining?”, “How many sixes in the last over?” and “First innings top scorer?”. Open a linked source delivery. Open Centre → Summary → AUS for three highlights. Follow an innings change. The next opener is offered during over 20 or at an early finish. A wide counts as a delivery for locking. An over that never starts is cancelled. Try chat in two windows and go offline for 10 seconds.
3. **Check the deployed build.** Verify the public HTTPS and WSS endpoints, provider, roles, fan chat, persistence and the 50-client test. Check Android keyboard, speech, notification permissions, offline refresh and network handoff. Walk through WALKTHROUGH.md.

## Review of items 51–90

| Items | Build 3 behaviour | Evidence or remaining check |
|---|---|---|
| 51–53 | The home strip floats after the stadium scrolls away. Short phones get one row of fan actions and tighter spacing. | Chromium at 390 × 740 showed both batters and the bowler above the footer. Larger text can still require scrolling. |
| 54–56 | Larger selectable targets and numbered buttons, pinned three-over selection, combined live strip. | Tested selection with the same 13 markers retained. Explicit filters still isolate one over. |
| 57–60 | Simple labels, shared headings and spacing, contextual questions, active over and team labels. | Verify on a physical phone. |
| 61–62 | The shared nextWindow function supports the next innings or game. Server locking checks the newest delivery. Unplayed entries are marked cancelled and add zero points. | Window transition tests passed. The early-finish break can be as short as one delivery interval. |
| 63–65 | Dismissal details, both active batters even at zero balls and a previous result link. | Matches keeps the completed games. |
| 66–68 | Three line patterns and colours, bowled, LBW, caught and striker run-out, explanations for extras and free hits. | Simplified simulation. No DLS, byes or full run-out rules. |
| 69–70 | Fan IDs in standings and an expandable archive scorecard with replay. | Database restart test recovered the completed game. |
| 71–73 | Questions select the game, innings, completed or numbered over and batter before aggregation. | Regression tests cover the two incorrect answers, unavailable overs and the previous innings. |
| 74–76 | The provider can compose constrained commentary, screen messages, classify questions and select three highlight indices. Results and names come from match data. | Mock provider tested. Real credentials are required for live verification. |
| 77–78 | Singular and plural units, scorecard link and reference delivery. | A source link shows the last delivery in the calculation window. |
| 79–80 | Two WebP graphics total about 539 KiB. Live home updates keep unchanged DOM nodes. | Secondary views still use full rendering in places. |
| 81–82 | Cold deliveries are compressed in batches and can be replayed. Optional HTTP limit and socket pages bound individual reads. | Storage still grows. The original unpaginated HTTP endpoint remains available. |
| 83–84 | Independent WebSocket processes query a single authoritative origin, with optional Redis. | Two replicas, one origin and Redis ran on one computer. The origin remains a single point of failure. No separate-host, managed database or failover claim. |
| 85–86 | One optional commentary call per new simulated delivery, shared across all connected fans. | External provider costs and public latency remain unknown. |
| 87 | Scheduled SQLite snapshots with integrity checks and seven-copy rotation. | Snapshot readback tested. Configure a separate protected volume and perform restore drills. |
| 88 | Browser viewport and offline handling. | Physical Android and Windows verification pending. |
| 89 | Monitor reports connections, sequence age, event-loop delay, server errors and last automatic backup. | External alerting and production latency dashboards remain open. |
| 90 | README and walkthrough include implementation details, commands and practice questions. | Rehearse against your hosted app. |

## What was measured

- 11 automated tests passed. A local test sent six deliveries to each of 50 clients, 298 live and two replayed. All 300 were ordered. The maximum live latency was 531 ms.
- Two Redis-backed WebSocket replicas each received 168 consecutive events. A separate shared-file test checked five accepted messages, one blocked attempt and continued simulation after one process stopped.
- A forced process crash preserved the sequence, admin session and archive. Chromium tested pinned scores, analysis, question references, the saved scorecard at 320 px and recorded highlights.
- The scorecard works after an online visit with browser caching enabled. Voice input depends on browser support. Device push needs HTTPS, VAPID setup and explicit user permission.

## Evaluation boundary

This package contains no live URL or credentials. It does not establish the public one-second target, real provider moderation quality, device push delivery or capacity for 100,000 fans. Only use the public load command against a service you control. Keep the demo points free of purchases, prizes or monetary value.
