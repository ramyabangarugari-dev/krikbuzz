# Explain the build in 20 minutes

## Minutes 0–3 · Show the product

Open the scoreboard and the help screen. Switch between Simple and Advanced. Point out the score, the chase, who is on strike, the latest shot and the bowler. The match is simulated. A new database starts partway through a game to make the demo immediately useful.

## Minutes 3–6 · Trace one ball

Read deliver in engine.js. A sequence counts every recorded event. The legal-ball counter advances only on a valid ball. For example a wide changes the score and the sequence but not the legal count. At 17.2 overs there have been 104 legal deliveries. A target of 190 at 164/4 means 26 from 16. Compute 26 × 6 / 16 to get 9.75. The over number in the selector is 18. The on-screen delivery is 17.2.

## Minutes 6–9 · Reconnect

Show the upgrade handler in server.js and connect in public/app.js. The server commits the record before broadcast. Each client remembers the last accepted sequence. If it last got 102, it requests since=102 and expects 103 onwards. In delivery.js each replaying socket has a cursor. The server reads at most 128 rows at a time and skips that socket for direct live broadcasts until it catches the committed head. A ball arriving during replay is read in the next batch. A peer write after the final check arrives through notification or polling. Duplicate sequences are ignored. A gap triggers replay. The client reconnects from its last contiguous sequence.

## Recovery demonstration

The monitor reports the current sequence and age. A timer retries simulation. The supervisor restarts the child if it exits or misses repeated health checks. During startup, saved SQLite records determine where to continue. Both local processes may try to create a delivery. Only one holds the write lock at a time. Inside that lock it checks the latest timestamp again before writing. A forced admin simulation is intentionally an extra delivery.

## Minutes 9–12 · Accounts and persistence

Passwords use scrypt with a different salt for each account. A login returns a random bearer token. The database keeps its hash with a one-day expiry. The server looks up the role for protected calls. Hiding a button alone cannot enforce that rule. The fan points table has a unique key combining user, game, innings and over. The game number prevents two loops of demo from sharing points.

## Minutes 12–15 · Trust and AI

Ask who scored the most runs, then ask about the weather. The app should decline an unsupported question. Read the switch in ai.js. It builds answers from stored deliveries. With a provider configured the model is limited to selecting a category or template. It cannot insert an invented number into those outputs. The local demo uses a small ruleset. Neither the rules nor an LLM guarantee correct intent recognition. Explain that limitation. Chat uses rate limits and can reject an abusive message with HTTP 422.

## Minutes 15–18 · Run tests

Run npm test, then npm run load. Describe the distinction between 298 timely live deliveries and two deliberately delayed replays in a typical run. Actual counts depend on timing. Local results do not guarantee public performance.

## Minutes 18–20 · What happens at 100,000 fans?

Likely pressure points include socket memory, outbound bandwidth and the cost of sending the same ball repeatedly. Reconnect bursts also compete with writes. Measure before claiming which fails first. A larger design uses one elected simulator, a shared durable event store, multiple socket servers, Redis for notification fan-out, bounded queues and paginated replay. Pub/sub alone cannot restore messages a disconnected fan missed. At the handoff, subscribe and buffer live messages before replaying to a recorded high-water mark, then release buffered events in sequence and deduplicate.

## Self-check

Try explaining why 17.2 is not a decimal, which file checks admin status, what happens when the model is slow, and how you would detect a missing sequence. Verify each answer in the code before the evaluation.

## Build 3 code reading guide

| File | Start here | Explain in your own words |
|---|---|---|
| engine.js | deliver and nextWindow | One delivery creates one new score object. Runs, legal balls and sequence are separate counters. The server and browser agree about the next open over. |
| server.js | writeBall, tick, handle | The writer checks the clock and commits once. The API checks identity, roles, duplicate picks and rates. The leaderboard ignores cancelled entries. |
| delivery.js | drain and broadcast | A replaying client reads batches from its own cursor. New live events enter storage while replay runs. |
| edge.js | follow, replay and relay | Each optional replica has one upstream socket. Duplicate Redis and upstream events share a sequence. If the origin drops, clients reconnect from their own cursors. |
| ai.js | answer, comment and recap | Numeric answers come from selected rows. Generated language must keep the player roles and event intact. Three selected events must be valid and distinct. |
| public/app.js | connect, refreshStrip, patchChildren, shotPage | A fan sees updates without losing a draft. A pinned shot holds the over range until the user chooses live tracking. |
| public/sw.js and push.js | fetch and push handlers | The shell can open offline. Notifications are opt-in and require a subscription. |
| backup.js and archive.js | snapshot, compact and unpack | Backups are separate copies. Compression keeps every old sequence available for replay. |

### Practice questions

1. **Why does a wide lock an over?** The over has started even though the legal-ball count has not advanced. The delivery has a sequence, and the next open window changes.
2. **How would you prove a question uses the right over?** In test/review.test.js the first over has two sixes, the second none, then a single opens the third. “Last over” must return zero. “Over 1” must return two.
3. **What if the model returns 999 runs?** The server rejects free-form statistics. Names and scores come from storage. The model may still misunderstand intent, so show the refusal and regression tests.
4. **Why can the match continue if the AI provider is down?** Delivery persistence and broadcast happen before the optional call. A factual line is always available. A configured moderator that cannot return a valid decision blocks sending temporarily.
5. **Why keep a database if Redis is fast?** Redis notifications can be missed. The durable sequence allows recovery after disconnection. An edge can retrieve pages directly from the origin.
6. **What breaks first at 100,000 fans?** Measure open sockets, per-client memory, outbound bandwidth, lag and reconnect traffic. A 1 KB event sent to 100,000 fans is about 100 MB before protocol overhead. At one event every 2.5 seconds this averages roughly 40 MB/s with larger bursts. The origin and database also need load and failover tests.
7. **What has actually been proven?** Show local test output separately from any live-link measurement. A passing local test cannot certify public internet latency.

## Build 3.1 questions to rehearse

- **Why did “after over 2” return 6 before?** Both questions previously selected only over 2. Now “in” adds that over's deliveries, while “after” uses the stored cumulative score at the last legal ball of the completed over. An incomplete over cannot supply an end score.
- **How do you prevent invented player stats?** Resolve names within the selected innings before aggregation. Decline unknown player wording. Count wickets credited to bowlers separately from team wickets, excluding run-outs. The provider can classify an intent, but code calculates the answer.
- **What if the link drops twice?** The browser validates its latest accepted delivery against the API, reconnects using its sequence and keeps pending catch-up records until ready. A mismatched checkpoint triggers a fresh snapshot. A full browser reload starts from the last saved state.
- **Why stream history?** history.js freezes the upper sequence when the request starts. It reads bounded pages and respects HTTP backpressure. The original JSON response shape stays intact, and concurrent live deliveries cannot extend the response forever.
- **What did you actually test?** In test/mobile.cjs a browser disconnects during replay. In test/corrections.test.js a mock endpoint returns HTTP 429. Neither test proves physical phone or live provider performance.

## Build 3.2 · Explain the new screens

- The simulator samples the choices array in engine.js. In public/match.js, forecast uses the same frequencies to finish 2,000 imaginary games from the current score. Each trial stops at ten wickets, 120 legal balls or a successful chase. During the first innings it also simulates the reply. A fixed seed makes the same state reproducible. The real simulator uses its own random stream. The client reuses an estimate until the delivery changes.
- Fan votes live in SQLite. GET /api/matches/demo/vote returns totals and the signed-in fan's selection. POST to the same route requires a bearer token and a JSON body such as {"game":7,"team":"IND"}. Use the current game number. The server checks that the game is open inside the transaction. The combined game and user key prevents repeat votes. A poll event sends public totals without voter identities. Votes never affect the match or the points leaderboard.
- The graph uses legal balls horizontally and cumulative runs vertically. Wides and no-balls change the score at the same horizontal position. Sequence numbers identify individual deliveries, so use the slider or chips to distinguish extras. Comparison figures use the other team's score immediately after its corresponding legal delivery.
- Commentary reads the stored result, direction, distance and dismissal. No current player data is substituted when replaying an earlier ball. The running batter figures are accumulated through each delivery.

## Build 3.3 · Multiple matches

Read public/fixtures.js first. A match ID selects an independent feed. A game number identifies one completed contest within that looping feed. A sequence number identifies one delivery even if a wide repeats a ball number. The browser checks the last opened game before considering favourites, India and the featured fixture. Explicit match links win. Refreshing the selector never forces a mid-session switch.

In server.js, createRoom builds one database handle, simulator and WebSocket hub per fixture. The main database owns account identity. A bearer token identifies the same person across rooms. The router sends each request or socket to one room. On a switch the browser reloads the selected match with its own local checkpoint and draft keys. The selector uses a slower HTTP refresh to avoid full replay of every other match. At 100,000 fans this polling and repeated result queries need caching, coalesced score updates and distributed fan-out. SQLite files constrain independent hosts. Explain these limits honestly.

For a 20-minute walkthrough spend four minutes on the data model and scoring, five on durable replay and reconnect, four on authorisation and chat, four on AI grounding, then three on tests and scale.

## Build 3.4 · Presentation and data

The live screen uses the same ground and shortcut functions. homeView renders the batting pair, partnership since the last wicket and the latest three overs from the active innings. The score arrives over the existing WebSocket before commentary. The commentary view filters the deliveries already received. Selecting a ball still opens its original replay.

Home and Matches → Season call standingsCard. It reads completed games when the fixture list changes, independent of the live score stream. A fresh database displays zero points until the first result. The simulated season awards two points for a win and one per team for a tie. Equal points are ordered by wins, then team code. This is a demo table without official net run rate.

The chart in Stats counts runs contributed by each shot value separately from delivery counts. The example of four singles and one four gives two equal halves of the ring and five deliveries in the table.

Run node test/design.cjs with Playwright and Chromium for the additional browser checks. Use CHROMIUM_PATH if the browser binary lives outside Playwright's default directory.

## Build 3.4.1 · Live commentary

Previously the page stopped rendering deliveries after a 90 pixel scroll. Even the headers could use up this distance. New deliveries now update the summary and commentary immediately. The reading marker only controls the shortcut when the newest commentary entry has scrolled out of view. The visible delivery is anchored by sequence number as new entries arrive above it. Run node test/fresh.cjs with Playwright and Chromium to verify seven updates while scrolled. The latency sample includes browser polling time and uses the local server clock.

## Build 3.5 · Simulated T20 win chances

This replaces the old per-ball Monte Carlo display described in Build 3.2. The earlier forecast helper remains for comparison in tests. The Fan Vote tab still uses the original account-based vote counts.

1. Run `node train-demo.js` to reproduce the bundled model. A seeded generator plays 2,000 complete simulated games with engine.js. The trainer counts how often each outcome follows a normal delivery or a free hit. Normalising those counts gives a categorical probability model. These are synthetic observations, not historical professional matches.
2. public/probability.js computes a distribution of remaining runs for each combination of legal balls left, wickets left and free-hit status. A single shifts the distribution by one run and consumes one ball. A wicket removes one available wicket. An extra shifts it by one without consuming a legal ball. The distribution truncates at six runs per legal ball plus 48 extras. Tests check the retained mass.
3. In a chase, add up cases where the remaining runs beat, equal or fall short of the first total. In the first innings combine each possible final total with the distribution for a fresh second innings. The code uses the score and legal balls directly. CRR and RRR are derived for display. There are no player or venue weights because the simulator uses identical outcome rules for everyone.
4. public/prob-worker.js runs these calculations away from rendering. The main page queues new sequence numbers and rebuilds the chart on reconnect from stored deliveries. The dashed line shows the innings break. Tap the graph or drag the slider for earlier deliveries. Follow live returns the inspection marker to the latest ball. The top bar continues updating. Equal rounded percentages on successive balls are possible.
5. The bar shows each team's chance given a decisive result. Divide each win probability by the sum of both win probabilities. Report the tie chance separately. At a final tie show the result instead. Missing data, flagged DLS games, interruptions, super overs, abandoned games, ODI and Test contexts have no estimate. The current feed supplies standard simulated T20 only.
6. Run `npm test` and `npm run views` with Playwright plus Chromium available for the latter. The 100 held-out simulations check arithmetic and final outcomes, not predictive calibration. A verified historical dataset, a real feed, format-specific training and external validation would be needed for a real-world product.
