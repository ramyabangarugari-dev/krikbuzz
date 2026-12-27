# Historical Build 2 checklist · See BUILD3.md for the current review

# Krikbuzz Live · Build 2 review

This is a local build. The table maps each concern to a change or a check. It does not represent 50 independent passing tests. The original API routes remain available. Predictions award free points only.

## Three checks for your review

1. **Follow an over.** Open Live, then Fan chat, Predictions and Ask the Match. Type a draft. Let two deliveries arrive. Go back and check the draft and score. In Commentary scroll down, wait for the new-ball count, then jump to live.
2. **Check cricket and recovery.** Tap a numbered shot, change the over, replay the ball and go back. Switch off the phone connection for ten seconds while the server stays online. Reconnect and check the missed deliveries. After a result, open Matches to replay the completed game.
3. **Check the release.** Run the tests in README.md. Verify a real model, the public HTTPS link and the 50-client test there before submission. Test on Android with the keyboard open and switch between mobile data and Wi-Fi.

## User experience

| # | Behaviour to check |
|---|---|
| 1 | Secondary views keep a live strip. Tap it for the full score. |
| 2 | Scrolling down in Commentary freezes the reading position. Jump to live counts newer deliveries. |
| 3 | Incoming balls update the strip independently of the chat and question forms. |
| 4 | Browser history restores tab, filters and scroll position on Back. |
| 5 | Home keeps the main fan actions. Centre groups secondary screens. |
| 6 | Back and Forward follow page changes. At the first entry Back can leave the site. |
| 7 | Analysis retains over, batter and delivery as balls arrive within the game. |
| 8 | Replay has its own game and innings label. The live strip marks offline scores. |
| 9 | Sign-in and registration use a dialog with the score and keep the current screen. |
| 10 | The keyboard layout uses the visual viewport. Physical phone verification is pending. |

## Cricket

| # | Behaviour to check |
|---|---|
| 11 | First innings shows runs, wickets and remaining balls. A target appears after the innings. |
| 12 | A star marks the striker. |
| 13 | Extra deliveries expand the over without consuming legal balls. |
| 14 | Shot markers move apart with dotted connectors to the original simulated endpoints. Delivery buttons offer a second way to select. |
| 15 | Every delivery has a sequence. Wide and no-ball labels include the sequence. |
| 16 | The latest bowler is shown. The app makes no guess about the next bowler. |
| 17 | Wicket notices work inside the open app when alerts are enabled. |
| 18 | Results stay under Matches. The continuous simulation starts the next game on schedule. |
| 19 | Catch up groups recovered runs, boundaries and wickets by game and batting team. |
| 20 | Open a delivery through commentary, scorecard details or the shot report. |

## Network and performance

| # | Behaviour to check |
|---|---|
| 21 | The server persists each authoritative score before broadcast. |
| 22 | The client drops already accepted sequences. |
| 23 | A gap closes the socket and triggers ordered recovery from the last contiguous sequence. |
| 24 | Connection and last delivery time appear above the match. |
| 25 | Connection changes trigger retry and replay. Tested with simulated offline events. |
| 26 | Browser storage retains the current game and appearance. Offline launch needs a successful prior cache. |
| 27 | The score is sent before the optional model response. |
| 28 | Retry delays include randomness. Socket replay yields after batches of 128. Mass reconnection remains untested. |
| 29 | Settings include compact, text-only and reduced-motion modes. |
| 30 | Two same-host processes share a SQLite writer lock and check the due time inside it. Redis can signal peer processes. Separate database copies cannot coordinate. |

## AI and chat

| # | Behaviour to check |
|---|---|
| 31 | Stored delivery data supplies statistics. The model can select an intent only. |
| 32 | Common future questions and unknown intents receive a refusal. Natural-language classification is imperfect. |
| 33 | Model commentary selects from templates populated with recorded facts. Shot data is simulated. |
| 34 | Unavailable or invalid model output leaves factual commentary in place. Configured chat moderation fails closed. |
| 35 | Answers use a snapshot of the current game and innings. Late answers from a previous innings are discarded. |
| 36 | New live speech cancels queued speech. Hidden screens and replay suppress live narration. Device voice support varies. |
| 37 | Answers show game, team, overs and sequence with access to the scorecard. |
| 38 | Pause holds chat while new messages arrive. Resume shows recent messages, up to 50. |
| 39 | Chat and question drafts use tab storage. Passwords are excluded. |
| 40 | Five chat attempts in ten seconds per account across both processes. |
| 41 | Moderation precedes storage and broadcast. Without a model, only basic local filtering is active. |
| 42 | Blocked text returns 422, throttling 429 and an unavailable configured moderator 503. |
| 43 | Chat shows initials and a distinct fan ID even for equal names. |

## Engineering

| # | Behaviour to check |
|---|---|
| 44 | Server-side role checks guard simulation. Signup creates fans. |
| 45 | SQLite persists sessions, deliveries, chat, picks and results. A forced crash test verified recovery. |
| 46 | The original HTTP and WebSocket routes remain. History and monitor are additive. |
| 47 | Local production-mode restart test passed. Public deployment and live-link evaluation remain open. |
| 48 | Indexed sequence, game, picks, sessions and chat limits. Long-term database growth still needs capacity planning. |
| 49 | Provider credentials stay in server environment variables. The package excludes private environment files. |
| 50 | The feed retries transient errors. The supervisor checks progress and restarts a failing child. Repeated startup failures require operator attention. |

## Evidence and limits

Six automated tests passed, including a mock provider. A 50-client local run delivered 300 ordered events, including two replays. Chromium checked sign-in, draft and cursor preservation, narrow fan screens, Jump to live, navigation, replay and simulated recovery. The two-process test checked shared chat throttling and continued scoring after stopping one process. These checks do not establish public latency, real AI quality, physical keyboard behaviour or capacity at 100,000 fans.
