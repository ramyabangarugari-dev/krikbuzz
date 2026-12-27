# Krikbuzz Live 3.2 · Mobile review

Extract the folder. With Node.js 24 or newer installed, open Start-Windows.cmd or run `npm start`. Go to http://127.0.0.1:3000. Keep an older build and database separate while reviewing. A fresh folder starts its own demo.

## Three things to try

1. On Live, scroll past the batters to Win probability. Switch to Fan vote and sign in. Choose a team once. A second browser can see the count change. Switching back shows the estimate, which uses no votes.
2. Tap Overs. The small figure on the left is the team score after the last shown ball in that over. The right column gives the over total. The thin bar compares that total with the highest over so far. Tap a ball for replay. Commentary shows the matchup, outcome, batter figures and match situation. Speed and length are simulated and appear only when recorded.
3. Tap Runs graph. Select a batting team, tap a point or slide through deliveries. Red circles mark wickets. Pick an over and tap a ball for the exact cumulative score. Follow live returns to the latest ball. Open Squads to switch teams and see the XI, bench and support staff.

## Limits and checks

The demo uses fictional rosters. Its win estimate describes only the simulator. Real player ratings, weather and pitch conditions are outside this model. The commentary works from stored events without a key. Connecting and checking an external language model is separate.

Run `npm test` for unit and API checks and `npm run load` for local delivery and replay. Browser checks require Playwright and Chromium in the testing environment. Run `npm run views` for the new screens and `npm run mobile` for recovery and shot filters. Set CHROMIUM_PATH if using a separate browser binary. Browser emulation cannot verify a physical phone or public network latency.
