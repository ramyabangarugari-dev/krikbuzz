# Krikbuzz Live – AI provider setup

Build 3.6 now supports this server-side provider order:

1. Groq (primary, OpenAI-compatible Chat Completions)
2. Google Gemini (fallback, native `generateContent` REST API)
3. Optional legacy OpenAI-compatible provider (`AI_URL`, `AI_MODEL`, `AI_KEY`)

## Environment variables

```env
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_URL=https://api.groq.com/openai/v1/chat/completions
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.6-flash
AI_MAX_TOKENS=180

# Optional legacy compatible provider
AI_URL=
AI_MODEL=
AI_KEY=
```

Keep all credentials in the server's `.env` file or deployment secret manager. Never place keys in `public/`, frontend JavaScript, screenshots, source control, or chat messages. `.env` is ignored by Git; commit only `.env.example`.

## AI behavior

- Fan chat moderation calls the configured model and fails closed when both providers are unavailable (HTTP 503); clearly disallowed content returns HTTP 422.
- Ball commentary is generated asynchronously in small batches to reduce free-tier request volume. Each AI line must preserve the batter, bowler, and exact recorded event; invalid output falls back to the original deterministic call. Delivery persistence and WebSocket score updates do not wait for the AI request.
- Ask the Match keeps deterministic match-stat calculations. The model may classify supported question types but cannot supply score values.
- Ask Krikbuzz AI is a separate conversational assistant endpoint (`POST /api/matches/:id/assistant`). It can explain cricket rules and discuss the supplied recent match snapshot; it must refuse unsupported live facts and predictions.
- Innings summaries rank three highlights from recorded delivery candidates; local deterministic ordering is retained if the model response is invalid.

## Tests

```powershell
npm test
npm run provider
```

`npm test` uses local mock providers and does not require external API credentials. `npm run provider` is an opt-in live smoke test and requires at least one working provider configuration.

Free-tier limits, model availability, and account eligibility vary. Check the provider console's own current quota page. The app's batching reduces commentary requests, but a public match with many simultaneous fans can still exceed free quotas. Fallback is best-effort and is not a guaranteed uptime service.
