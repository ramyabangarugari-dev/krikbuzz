# Krikbuzz Live · 20-minute walkthrough

Open the evaluation site at /?match=demo and a second browser session. Have the files named below ready in your editor. Keep environment variables and tokens out of view. Practise explaining one delivery from start to finish.

## 0–2 minutes · What the fan sees

Show the stadium, current over, commentary and mini-scoreboard. Open chat while watching the score. Explain that the always-running demo is simulated. Show that fan votes are separate from the estimated win probability. Neither affects scoring. Keep one browser at the latest over and scroll back in the other. Jump to Live returns to the newest entry. It should never be required to receive data.

## 2–5 minutes · Where a score comes from

Open engine.js and server.js. Find deliver and createRoom. Trace the next ball from the simulator into the stored event and scoreboard. A sequence number identifies one delivery. An over label counts legal balls. A wide can add a run and a sequence number without advancing that label. At 10.4 overs we have 64 legal balls, four balls into over 11. At 89 runs the current rate is 89 × 6 ÷ 64 = 8.34. A 20-over innings has 56 legal balls left.

Show how the server stores the event before broadcasting it. Explain why saving the event and checkpoint together matters. A restart should resume from the committed score. Each phone displays the same authoritative state.

## 5–8 minutes · Losing the network

Open delivery.js and public/app.js. A cursor is the last sequence the client has applied in order. If it has 104 and the server reaches 107, it reconnects with since=104. It needs 105, 106 and 107 before it can apply 108. Show replay batches and the transition to live messages. Repeated sequences can be ignored. A gap needs recovery before the cursor moves past it.

Disconnect one browser briefly, then reconnect. Compare both scores and the newest delivery. Explain why a cached scorecard must show its offline status. Scrolling through older balls is a different action from disconnecting.

## 8–11 minutes · Permissions and participation

Show server.js. Signup gives the fan role. Passwords are hashed. A bearer token identifies the session. The server checks the role before simulation controls can run. Hiding a button alone cannot protect an endpoint.

Show one free points prediction for a future over. Explain how the server rejects duplicate entries and locks the over on its first delivery, including an extra. After completion, the exact bucket earns 10 points, an adjacent bucket earns 3 and the remaining bucket earns zero. Show the leaderboard.

Open chat in two sessions. Explain the limit of five messages per ten seconds. Moderation runs before publication. A blocked message returns 422, a rate limit returns 429 and a configured moderator outage returns 503. Explain the limitations of local filtering when no model is configured.

## 11–14 minutes · Preventing invented statistics

Open ai.js. Ask for the top scorer and show the scorecard evidence. Show how the system maps a supported question to a known calculation. The model helps identify intent. The server calculates figures from the selected game and innings. With 12 runs in over one and six in over two, “runs in over two” is six and “score after two overs” is 18 before displaying wickets. Unknown players and future results need an unavailable answer.

Trace the separate commentary request. The live score goes out first. Explain the allowed placeholders and fallback text. Show test/provider-flow.test.js, which holds the model response until the ball arrives. This proves ordering against a controlled service. Only claim real provider success after running the provider test with credentials.

## 14–16 minutes · Evidence and bonus

Show OVERVIEW-AUDIT.md. Explain that 50 connected clients receiving six balls gives 300 receipts. A separate client exercised recovery. The maximum measured local delivery delay was 45 ms. It excludes public internet conditions and screen rendering. Demonstrate offline scorecard reload after the first online load. Explain which language descriptions use local rules. A simulated transcript checks the question flow only.

## 16–18 minutes · What breaks at 100,000 fans?

Start with the cost of sending one update to every socket. Slow connections can build queues, and simultaneous reconnects can flood storage. Measure outgoing bandwidth, process memory, event-loop delay, replay backlog and the slowest clients. Use bounded queues and reconnect delays with randomness so retries spread out. Scale socket servers behind a WebSocket-capable load balancer. Keep one writer per match, distribute events through Redis and recover gaps from durable storage. Independent hosts need shared durable data or an origin with failover. The local SQLite test does not prove that architecture at scale.

## 18–20 minutes · Practise without notes

- Why can two deliveries share an over label? Extras need separate sequence numbers.
- Why could the scoreboard be ahead of commentary? Model work runs separately. A stale over summary still needs attention even if the socket is healthy.
- What if the server crashes after saving a ball? Replay from the last applied sequence retrieves the committed event.
- How do you prove a model actually ran? Require a validated provider response and inspect the provider check. A fluent fallback alone proves nothing.
- What remains before submission? Read the still-to-verify column of the audit and show only evidence you actually gathered.
