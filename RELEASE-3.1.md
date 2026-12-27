# Krikbuzz Live 3.1

The public evaluation is still pending. The original API paths and free-points rules are unchanged.

## Try it on Windows

1. Keep your old project as a backup. Extract the whole ZIP separately.
2. With Node 24 installed, open Krikbuzz and double-click Start-Windows.cmd. Keep the terminal open.
3. In Analysis choose over 2, tap a delivery, then refresh. The selected over and delivery should return within that game.
4. In Ask the Match compare “Runs in over 2?” with “Score after over 2?”. Try “What's the score?”, “Virat Kohli runs?” and “Who took the most wickets?”. The player list is fictional.

## Changes and evidence

| Items | Outcome |
|---|---|
| 91–94 | On a repeatable fixture, Australia scored 12 then 6. The second over returns 6. The score after two returns 18 for 0. Unknown players receive a refusal. Bowling leaders exclude run-outs and include ties. The parser is deliberately conservative and can decline unfamiliar wording. |
| 95 | A mock endpoint exercised model output restrictions and rate limiting. Real provider checks remain open. |
| 96–102 | Compact spacing, corrected logo crop, larger shortcut labels, highlighted selected line, saved filters and wrapping names. At 320 × 660 in Chromium the bowler row ended around 562 px and navigation began around 596 px. Different fonts, large text and longer extras may require scrolling. |
| 103–104 | The browser checks its saved delivery against the server. An interrupted replay retains its pending deliveries through another connection attempt. The browser test restored over 2 and its shot, recorded five missed deliveries during a forced interruption and replaced a deliberately stale checkpoint. |
| 105–106 | Cold storage stays compressed. The unpaginated history response streams 128 records at a time up to a fixed end sequence. Disk usage and a client reading the entire JSON response can still grow. Deleting old deliveries would break the original replay guarantee. |
| 107–108 | A supervised restart is covered locally. A single origin remains a failure point. HTTP 429 from the AI endpoint starts a bounded cooldown. Scoring continues and configured moderation refuses unscreened messages until the endpoint recovers. |
| 109–110 | Local crash recovery passed. An external restore drill, physical Android checks and public load measurements are outstanding. |

## Test results

- All 16 automated tests passed with Node 24. The separate Playwright mobile test passed with touch emulation.
- The local verification command checked health, simulator progress, ordered HTTP history and 50 sockets. All 300 events arrived in order, including two replayed events. Maximum live latency on that run was 21 ms. This is a local result.
- The Linux supervisor test killed the worker, then confirmed the prior admin session, archived game and sequence survived.

## Build 3.2 submission checklist

1. Use the included Dockerfile on a persistent Node-compatible server. Mount writable storage at /data, keep one origin running continuously, terminate HTTPS and forward WebSocket upgrades at /ws. Avoid a static-only host. Keep credentials outside the project and its Git history.
2. Set AI_URL, AI_MODEL and AI_KEY as server secrets. Run npm run provider in a trusted environment with the same settings. The command uses fictional examples and can consume provider quota. An AI-enabled flag alone does not prove a successful model response.
3. Run npm run verify-live -- https://your-host.example with the actual origin of your own deployment. Use synchronized client and host clocks. Save the output. This reads public endpoints and opens 50 sockets. Separately verify account roles, moderation and persistent storage on the hosted system.
4. On a physical Android phone check the keyboard, offline reload, Wi-Fi to mobile data handoff, speech input and opt-in wicket push. Follow README.md for the VAPID configuration.
5. Rehearse WALKTHROUGH.md. Explain the unsupported cases as well as the successful tests. The project includes Git history in history.bundle.
