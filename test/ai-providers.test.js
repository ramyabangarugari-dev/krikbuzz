import test from 'node:test'
import assert from 'node:assert/strict'

// Provider adapter contract: Groq is primary and Gemini is attempted when Groq is throttled.
test('Groq primary falls back to Gemini and assistant preserves conversational text', async t => {
  Object.assign(process.env, {
    GROQ_API_KEY: 'test-groq-key',
    GROQ_MODEL: 'openai/gpt-oss-20b',
    GROQ_URL: 'https://groq.invalid/chat/completions',
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_MODEL: 'gemini-test',
    AI_URL: '', AI_MODEL: '', AI_KEY: '',
  })
  const originalFetch = globalThis.fetch
  let groqCalls = 0, geminiCalls = 0
  globalThis.fetch = async (url, options) => {
    if (String(url).includes('groq.invalid')) {
      groqCalls++
      return new Response('rate limited', { status: 429, headers: { 'retry-after': '1' } })
    }
    if (String(url).includes('generativelanguage.googleapis.com')) {
      geminiCalls++
      const body = JSON.parse(options.body)
      assert.equal(body.systemInstruction.parts[0].text.length > 0, true)
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'A no-ball gives the batting side an extra run and an additional delivery.' }] } }] }), { status: 200 })
    }
    throw new Error('Unexpected provider URL')
  }
  t.after(() => { globalThis.fetch = originalFetch })
  const ai = await import('../ai.js?provider-fallback-test')
  assert.equal(ai.enabled, true)
  const reply = await ai.assistant('Explain a no-ball rule', [{ game: 1, innings: 1, seq: 1, runs: 0, wickets: 0, legal: 0, battingTeam: 'IND', overs: '0.0' }])
  assert.match(reply, /A no-ball gives/)
  assert.equal(groqCalls, 1)
  assert.equal(geminiCalls, 1)
  assert.equal(ai.providerStatus().lastProvider, 'gemini')
})

test('commentary batching generates one validated line per recorded delivery', async t => {
  Object.assign(process.env, {
    GROQ_API_KEY: 'test-groq-key', GROQ_URL: 'https://groq.invalid/chat/completions',
    GROQ_MODEL: 'openai/gpt-oss-20b', GEMINI_API_KEY: '', GEMINI_MODEL: '',
    AI_URL: '', AI_MODEL: '', AI_KEY: '',
  })
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(['{batter} faces {bowler} — {event}!', '{bowler} bowls to {batter} — {event}!']) } }] }), { status: 200 })
  t.after(() => { globalThis.fetch = originalFetch })
  const ai = await import('../ai.js?comment-batch-test')
  const rows = [
    { seq: 1, batter: 'Aarav', bowler: 'Park', commentary: 'Aarav · Four', battingTeam: 'IND', runs: 4, wickets: 0 },
    { seq: 2, batter: 'Aarav', bowler: 'Park', commentary: 'Aarav · Dot ball', battingTeam: 'IND', runs: 4, wickets: 0 },
  ]
  const lines = await ai.commentBatch(rows)
  assert.equal(lines.length, 2)
  assert.equal(lines[0], 'Aarav faces Park — Four!')
  assert.equal(lines[1], 'Park bowls to Aarav — Dot ball!')
})
