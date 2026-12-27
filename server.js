import { sendHistory } from './history.js';
import { unpack, compact } from './archive.js';
import { snapshot } from './backup.js';
import { pushKey, validSubscription, notifyWicket } from './push.js';
import { monitorEventLoopDelay } from 'node:perf_hooks';
const delay = monitorEventLoopDelay({
  resolution: 20
});
delay.enable();
let errors = 0,
  lastBackup = null;
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { WebSocketServer } from 'ws';
import { stream, notifications } from './delivery.js';
import { deliver, nextWindow } from './engine.js';
import { answer, assistant, recap, checkChat, comment, commentBatch, enabled, providerStatus } from './ai.js';
const derive = promisify(scrypt),
  random = () => randomBytes(32).toString('hex');
const hash = s => createHash('sha256').update(s).digest('hex');
import { fixtures, names } from './public/fixtures.js';
const cursor = url => Number(url.searchParams.get('since') || 0);
const invalid = n => !Number.isSafeInteger(n) || n < 0;
const rooms = new Map();
const file = process.env.DB_PATH || 'krikbuzz.db';
let accounts;
async function createRoom(id, codes) {
  const db = new DatabaseSync(id === 'demo' || file === ':memory:' ? file : file + '.' + id);
  accounts ??= db;
  db.exec(`
 PRAGMA busy_timeout=3000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS votes(game INTEGER,uid INTEGER,team TEXT CHECK(team IN ('IND','AUS')),PRIMARY KEY(game,uid));
 CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,uid INTEGER,body TEXT);
 CREATE TABLE IF NOT EXISTS summaries(game INTEGER,innings INTEGER,body TEXT,PRIMARY KEY(game,innings));
 CREATE TABLE IF NOT EXISTS attempts(uid INTEGER, at INTEGER);
 CREATE INDEX IF NOT EXISTS chat_limit ON attempts(uid,at);
 CREATE TABLE IF NOT EXISTS results(game INTEGER PRIMARY KEY,seq INTEGER);

 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,salt TEXT,digest TEXT,role TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS balls(seq INTEGER PRIMARY KEY,game INTEGER,body TEXT);
 CREATE INDEX IF NOT EXISTS bygame ON balls(game);
 CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,uid INTEGER,name TEXT,text TEXT,at INTEGER);
 CREATE TABLE IF NOT EXISTS picks(uid INTEGER,game INTEGER,innings INTEGER,over INTEGER,bucket TEXT,points INTEGER,PRIMARY KEY(uid,game,innings,over));`);
  db.exec(`
  CREATE INDEX IF NOT EXISTS hot_records ON balls(game,seq) WHERE typeof(body)='text';
  CREATE INDEX IF NOT EXISTS game_sequence ON balls(game,seq);
  CREATE INDEX IF NOT EXISTS match_points ON picks(game,innings,over,bucket);
  CREATE INDEX IF NOT EXISTS standings_game ON picks(game,uid);
  CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
  INSERT OR IGNORE INTO results SELECT game,max(seq) FROM balls WHERE game>(SELECT coalesce(max(game),0) FROM results) GROUP BY game HAVING json_extract(body,'$.finished')=1;
`);
  if (process.env.BACKUP_DIR) {
    let busy = false;
    const saveCopy = async () => {
      if (busy) return;
      busy = true;
      try {
        await snapshot(db, process.env.BACKUP_DIR + '/' + id);
        lastBackup = Date.now();
      } catch {
        errors++;
        console.error('Snapshot failed');
      } finally {
        busy = false;
      }
    };
    setTimeout(saveCopy, 30000).unref();
    setInterval(saveCopy, 86400000).unref();
  }
  const sql = q => db.prepare(q);
  const read = b => JSON.parse(unpack(b.body));
  let last = sql('SELECT * FROM balls ORDER BY seq DESC LIMIT 1').get();
  last = last ? read(last) : null;
  function history(since) {
    return sql('SELECT body FROM balls WHERE seq>? ORDER BY seq').all(since).map(read);
  }
  const live = () => sql('SELECT body FROM balls WHERE game=? ORDER BY seq').all(last.game).map(read);
  const hub = new WebSocketServer({
    noServer: true,
    maxPayload: 1024
  });
  const {
    connect,
    broadcast
  } = stream(db, hub);
  const head = () => {
    const rec = sql('SELECT body FROM balls ORDER BY seq DESC LIMIT 1').get();
    return rec ? read(rec) : null;
  };
  let chatCursor = sql('SELECT coalesce(max(id),0) n FROM chat').get().n;
  let redis;
  function poll(game) {
    const totals = sql("SELECT count(*) AS total,count(CASE WHEN team='IND' THEN 1 END) AS india FROM votes WHERE game=?").get(game);
    return {
      type: 'poll',
      game,
      total: totals.total,
      IND: totals.india,
      AUS: totals.total - totals.india
    };
  }
  let pollVersion = '';
  function synchronize(signal = '') {
    const incoming = history(last?.seq || 0);
    for (const b of incoming) {
      last = b;
      broadcast(b);
      if (b.overEnd || b.inningsEnd) broadcast({
        type: 'board',
        leaderboard: standings()
      });
    }
    for (const message of sql('SELECT * FROM chat WHERE id>? ORDER BY id').all(chatCursor)) {
      chatCursor = message.id;
      broadcast({
        type: 'chat',
        message
      });
    }
    const version = last.game + '/' + sql('SELECT max(rowid) AS n FROM votes').get().n;
    if (version !== pollVersion) {
      pollVersion = version;
      broadcast(poll(last.game));
    }
    if (signal.startsWith('line:')) {
      const row = sql('SELECT body FROM balls WHERE seq=?').get(Number(signal.slice(5)));
      if (row) {
        const b = read(row);
        broadcast({
          type: 'commentary',
          seq: b.seq,
          line: b.commentary
        });
      }
    }
  }
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function reserveChat(uid) {
    return atomic(() => {
      const now = Date.now();
      sql('DELETE FROM attempts WHERE uid=? AND at<=?').run(uid, now - 10000);
      if (sql('SELECT count(*) n FROM attempts WHERE uid=?').get(uid).n >= 5) return false;
      sql('INSERT INTO attempts VALUES(?,?)').run(uid, now);
      return true;
    });
  }
  const buckets = ['0-5', '6-10', '11+'];
  function standings() {
    const profile = accounts.prepare('SELECT name FROM users WHERE id=?');
    return sql('SELECT uid,COALESCE(SUM(CASE WHEN points>0 THEN points ELSE 0 END),0) AS points FROM picks WHERE game=? GROUP BY uid ORDER BY points DESC,uid').all(last.game).map(row => ({
      ...row,
      name: profile.get(row.uid)?.name || 'Fan'
    }));
  }
  function writeBall(before) {
    const b = deliver(before);
    if (b.innings === 2) b.firstScore = before.firstScore || [before.runs, before.wickets];
    b.matchId = id;
    b.battingTeam = codes[b.innings - 1];
    sql('INSERT INTO balls VALUES(?,?,?)').run(b.seq, b.game, JSON.stringify(b));
    if (b.overEnd || b.inningsEnd) {
      const index = b.overRuns <= 5 ? 0 : b.overRuns <= 10 ? 1 : 2;
      for (let i = 0; i < 3; i++) sql('UPDATE picks SET points=? WHERE game=? AND innings=? AND over=? AND bucket=?').run(index === i ? 10 : Math.abs(index - i) === 1 ? 3 : 0, b.game, b.innings, b.over, buckets[i]);
    }
    if (b.inningsEnd) sql('UPDATE picks SET points=-1 WHERE game=? AND innings=? AND over>? AND points IS NULL').run(b.game, b.innings, b.over);
    if (b.finished) sql('INSERT INTO results VALUES(?,?)').run(b.game, b.seq);
    return b;
  }
  // Competing instances re-check the latest delivery under a single writer lock.
  function tick(force = false) {
    const b = atomic(() => {
      const prior = head();
      if (!force && prior && Date.now() - prior.at < 2500) return null;
      return writeBall(prior);
    });
    synchronize();
    if (!b) return;
    redis?.publish('event:' + JSON.stringify(b));
    if (b.wicket || b.finished) notifyWicket(db, b).catch(() => errors++);
    if (b.inningsEnd) saveRecap(live().filter(x => x.innings === b.innings)).catch(() => errors++);
    if (enabled && providerStatus().primary === 'custom') {
      // Preserve the original single-ball provider contract for legacy custom endpoints and tests.
      comment(b).then(line => {
        if (line === b.commentary) return;
        b.commentary = line;
        sql('UPDATE balls SET body=? WHERE seq=?').run(JSON.stringify(b), b.seq);
        redis?.publish('line:' + b.seq);
        broadcast({ type: 'commentary', seq: b.seq, line });
      }).catch(() => {});
    } else if (enabled) {
      commentaryQueue.push(b);
      if (commentaryQueue.length >= 6 || b.overEnd || b.inningsEnd || b.finished) flushCommentary();
    }
  }
  // Preload a sample chase on a brand new database. Never reseed a restart.
  if (!last) atomic(() => {
    last = head();
    if (last) return;
    do {
      last = writeBall(last);
    } while (!last.finished && (last.innings === 1 || last.legal < 30));
  });
  async function saveRecap(rows) {
    const end = rows.at(-1);
    const summary = await recap(rows);
    sql('INSERT OR IGNORE INTO summaries VALUES(?,?,?)').run(end.game, end.innings, JSON.stringify(summary));
  }
  for (const inn of [1, 2]) {
    const rows = live().filter(b => b.innings === inn);
    if (rows.at(-1)?.inningsEnd && !sql('SELECT 1 FROM summaries WHERE game=? AND innings=?').get(last.game, inn)) saveRecap(rows).catch(() => errors++);
  }
  let failures = 0;
  const commentaryQueue = [];
  let commentaryBusy = false;
  async function flushCommentary() {
    if (commentaryBusy || !commentaryQueue.length) return;
    commentaryBusy = true;
    const batch = commentaryQueue.splice(0, 6);
    try {
      const lines = await commentBatch(batch);
      for (let i = 0; i < batch.length; i++) {
        const ball = batch[i], line = lines[i] || ball.commentary;
        if (line === ball.commentary) continue;
        ball.commentary = line;
        sql('UPDATE balls SET body=? WHERE seq=?').run(JSON.stringify(ball), ball.seq);
        redis?.publish('line:' + ball.seq);
        broadcast({ type: 'commentary', seq: ball.seq, line });
      }
    } catch { errors++; }
    finally { commentaryBusy = false; if (commentaryQueue.length >= 6) flushCommentary(); }
  }
  function watch() {
    try {
      synchronize();
      if (Date.now() - last.at >= 2500) tick();
      failures = 0;
    } catch (e) {
      console.error('Feed retry', e.message);
      if (++failures >= 6) process.exit(1);
    }
  }
  redis = await notifications(signal => {
    try {
      synchronize(signal);
    } catch {
      /* Watchdog retries */
    }
  }, id);
  setInterval(watch, 120);
  setInterval(() => {
    try {
      compact(db, last.game);
    } catch {
      errors++;
    }
  }, 15000).unref();
  setInterval(() => {
    if (Date.now() - last.at > 6000) watch();
  }, 2000);
  const limits = new Map();
  function allowed(key, max, window) {
    const now = Date.now(),
      times = (limits.get(key) || []).filter(t => now - t < window);
    if (times.length >= max) return false;
    times.push(now);
    limits.set(key, times);
    return true;
  }
  setInterval(() => {
    for (const [k, v] of limits) if (Date.now() - v.at(-1) > 60000) limits.delete(k);
    sql('DELETE FROM attempts WHERE at<?').run(Date.now() - 10000);
    sql('DELETE FROM sessions WHERE expires<?').run(Date.now());
  }, 60000);
  const assets = {
    '/engine.js': '../engine.js',
    '/': 'index.html',
    '/fixtures.js': 'fixtures.js',
    '/app.js': 'app.js',
    '/prob-worker.js': 'prob-worker.js',
    '/demo-model.js': 'demo-model.js',
    '/probability.js': 'probability.js',
    '/match.js': 'match.js',
    '/style.css': 'style.css',
    '/ground.webp': 'ground.webp',
    '/brand.webp': 'brand.webp',
    '/sw.js': 'sw.js',
    '/app.webmanifest': 'app.webmanifest',
    '/icon.svg': 'icon.svg'
  };
  const mime = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    webp: 'image/webp',
    webmanifest: 'application/manifest+json',
    svg: 'image/svg+xml'
  };
  function userFor(req) {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return;
    return accounts.prepare('SELECT users.id,email,name,role FROM users JOIN sessions ON users.id=uid WHERE sessions.id=? AND expires>?').get(hash(auth.slice(7)), Date.now());
  }
  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost'),
      p = url.pathname,
      get = req.method === 'GET';
    const reply = (status, body) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify(body));
    };
    const ok = body => reply(200, body),
      fail = (n, error) => reply(n, {
        error
      });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'");
    if (get && Object.hasOwn(assets, p)) {
      const file = assets[p],
        bytes = await readFile(new URL('./public/' + file, import.meta.url));
      res.writeHead(200, {
        'Content-Type': mime[file.split('.').pop()]
      });
      return res.end(bytes);
    }
    if (get && p === '/api/health') return ok({
      status: 'ok'
    });
    synchronize();
    if (get && p === '/api/records') return ok({
      results: [...rooms.values()].flatMap(room => room.results()).sort((a, b) => b.at - a.at)
    });
    if (get && p === '/api/matches') return ok({
      tutorialOnly: process.env.TUTORIAL_ONLY === '1',
      matches: [...rooms.values()].map(room => room.info())
    });
    if (!get && req.method !== 'POST') return fail(405, 'Unsupported method');
    let body = {};
    if (!get) {
      let raw = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        raw += part;
        if (raw.length > 6000) return fail(413, 'Too long');
      }
      try {
        body = JSON.parse(raw || '{}');
        if (!body || typeof body !== 'object') throw Error();
      } catch {
        return fail(400, 'Invalid JSON');
      }
    }
    const ip = req.socket.remoteAddress;
    if (!get && ['/api/auth/signup', '/api/auth/login'].includes(p)) {
      if (!allowed('auth' + ip, 30, 60000)) return fail(429, 'Try again in one minute');
      const email = String(body.email || '').trim().toLowerCase(),
        password = body.password,
        name = String(body.name || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || password.length < 8 || password.length > 128) return fail(400, 'Enter a valid email and 8–128 character password');
      const signup = p.endsWith('signup');
      let u = sql('SELECT * FROM users WHERE email=?').get(email);
      const salt = u?.salt || random(),
        key = await derive(password, salt, 64, {
          N: 32768,
          maxmem: 64 * 1024 * 1024
        });
      if (signup) {
        if (!name || name.length > 40) return fail(400, 'Enter a name up to 40 characters');
        const insert = sql("INSERT OR IGNORE INTO users(email,name,salt,digest,role) VALUES(?,?,?,?,'fan')").run(email, name, salt, key.toString('hex'));
        if (!insert.changes) return fail(409, 'Email already in use');
        u = sql('SELECT * FROM users WHERE id=?').get(insert.lastInsertRowid);
      } else if (!u || !timingSafeEqual(Buffer.from(u.digest, 'hex'), key)) return fail(401, 'Invalid login');
      const token = random();
      sql('INSERT INTO sessions VALUES(?,?,?)').run(hash(token), u.id, Date.now() + 86400000);
      return ok({
        token,
        user: {
          id: u.id,
          email,
          name: u.name,
          role: u.role
        }
      });
    }
    const user = userFor(req);
    if (p === '/api/auth/me' && get) return user ? ok({
      user
    }) : fail(401, 'Sign in again');
    if (p === '/api/auth/logout' && !get && user) {
      sql('DELETE FROM sessions WHERE id=?').run(hash(req.headers.authorization.slice(7)));
      return ok({
        status: 'ok'
      });
    }
    const path = p.match(/^\/api\/matches\/\w+\/(\w+)$/)?.[1];
    if (!path) return fail(404, 'Unknown match or route');
    if (get) {
      if (path === 'vote') {
        const game = last.game;
        const mine = user ? sql('SELECT team FROM votes WHERE game=? AND uid=?').get(game, user.id)?.team : null;
        return ok({
          ...poll(game),
          mine: mine || null
        });
      }
      if (path === 'push') return ok({
        key: pushKey
      });
      if (path === 'summary') {
        const game = Number(url.searchParams.get('game') || last.game);
        const innings = Number(url.searchParams.get('innings') || last.innings);
        const saved = sql('SELECT body FROM summaries WHERE game=? AND innings=?').get(game, innings);
        return ok({
          summary: saved ? read(saved) : null
        });
      }
      if (path === 'monitor') return ok({
        connections: hub.clients.size,
        errors,
        lastBackup,
        eventLoopP99Ms: Math.round(delay.percentile(99) / 1e6),
        seq: last.seq,
        game: last.game,
        ageMs: Date.now() - last.at,
        healthy: Date.now() - last.at < 6000,
        redis: redis?.connected() || false
      });
      if (path === 'history') {
        const game = Number(url.searchParams.get('game'));
        if (game > 0 && Number.isSafeInteger(game)) {
          const rows = sql('SELECT body FROM balls WHERE game=? ORDER BY seq').all(game).map(read);
          return rows.at(-1)?.finished ? ok({
            balls: rows
          }) : fail(404, 'Completed match unavailable');
        }
        const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
        return ok({
          games: sql('SELECT body FROM results JOIN balls USING(seq) WHERE results.game<? ORDER BY results.game DESC LIMIT 25').all(before).map(read)
        });
      }
      if (path === 'balls') {
        const n = cursor(url);
        if (invalid(n)) return fail(400, 'Invalid sequence');
        if (url.searchParams.has('limit')) {
          const count = Number(url.searchParams.get('limit'));
          if (!Number.isSafeInteger(count) || count < 1 || count > 512) return fail(400, 'Invalid page size');
          return ok({
            balls: sql('SELECT body FROM balls WHERE seq>? ORDER BY seq LIMIT ?').all(n, count).map(read)
          });
        }
        if (url.searchParams.has('since')) return sendHistory(res, db, n, last.seq);
        return ok({
          balls: live()
        });
      }
      if (path === 'leaderboard') return ok({
        leaderboard: standings()
      });
      if (path === 'chat') return ok({
        messages: sql('SELECT * FROM chat ORDER BY id DESC LIMIT 50').all().reverse()
      });
      if (path === 'predictions' && user) return ok({
        picks: sql('SELECT * FROM picks WHERE uid=? AND game>=? ORDER BY game DESC,innings DESC,over DESC').all(user.id, last.game - 1)
      });
      return fail(404, 'Unavailable');
    }
    if (path === 'ask') {
      if (!allowed('ask' + ip, 30, 10000)) return fail(429, 'Please slow down');
      if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 300) return fail(400, 'Enter a short question');
      return ok({ answer: await answer(body.question, live()) });
    }
    if (path === 'assistant') {
      if (!allowed('assistant' + ip, 5, 10000)) return fail(429, 'Please slow down');
      if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 300) return fail(400, 'Enter a short question');
      const turns = Array.isArray(body.conversation) ? body.conversation.slice(-4) : [];
      return ok({ answer: await assistant(body.question, live(), turns), provider: providerStatus().lastProvider });
    }
    if (!user) return fail(401, 'Please sign in');
    if (path === 'vote') {
      if (!['IND', 'AUS'].includes(body.team) || !Number.isSafeInteger(body.game)) return fail(400, 'Choose India or Australia for the current game.');
      const error = atomic(() => {
        const b = head();
        if (b.game !== body.game || b.finished) return 'Voting has closed for this game.';
        const r = sql('INSERT OR IGNORE INTO votes VALUES(?,?,?)').run(b.game, user.id, body.team);
        if (!r.changes) return 'You already voted in this game.';
      });
      if (error) return fail(409, error);
      synchronize();
      redis?.publish('poll');
      return ok({
        ...poll(body.game),
        mine: body.team
      });
    }
    if (path === 'push') {
      if (!pushKey) return fail(503, 'Push is not configured on this server.');
      if (!validSubscription(body.subscription)) return fail(400, 'Unsupported notification service.');
      const sub = body.subscription;
      if (body.remove) sql('DELETE FROM subscriptions WHERE uid=? AND endpoint=?').run(user.id, sub.endpoint);else {
        if (!allowed('push' + user.id, 5, 60000)) return fail(429, 'Try again later.');
        sql('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)').run(sub.endpoint, user.id, JSON.stringify({
          endpoint: sub.endpoint,
          keys: sub.keys,
          game: last.game,
          wickets: body.wickets !== false,
          results: body.results !== false
        }));
      }
      return ok({
        enabled: !body.remove
      });
    }
    if (path === 'simulate') {
      if (user.role !== 'admin') return fail(403, 'Admin only');
      tick(true);
      return ok({
        ball: last
      });
    }
    if (path === 'chat') {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > 300) return fail(400, 'Enter 1–300 characters');
      if (!reserveChat(user.id)) return fail(429, 'Limit of 5 messages in 10 seconds');
      const verdict = await checkChat(text);
      if (verdict === null) return fail(503, 'Moderation unavailable. Your message was not sent. Try again soon.');
      if (!verdict) return fail(422, 'Message blocked. Please keep chat respectful.');
      const at = Date.now(),
        id = sql('INSERT INTO chat(uid,name,text,at) VALUES(?,?,?,?)').run(user.id, user.name, text, at).lastInsertRowid;
      const message = {
        id,
        uid: user.id,
        name: user.name,
        text,
        at
      };
      synchronize();
      redis?.publish('chat');
      return ok({
        message
      });
    }
    if (path === 'predictions') {
      const {
        innings,
        over,
        bucket
      } = body;
      if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 1 || over > 20 || !buckets.includes(bucket)) return fail(400, 'Invalid over or selection');
      const code = atomic(() => {
        const last = head();
        const next = nextWindow(last);
        const open = next.over;
        if (next.innings !== innings || over !== open || body.game != null && body.game !== next.game) return 'Over closed or unavailable';
        const entry = sql('INSERT OR IGNORE INTO picks VALUES(?,?,?,?,?,NULL)').run(user.id, next.game, innings, over, bucket);
        return entry.changes ? '' : 'Already submitted';
      });
      return code ? fail(409, code) : ok({
        innings,
        over,
        bucket
      });
    }
    return fail(404, 'Unknown route');
  }
  function results() {
    return sql('SELECT body FROM results JOIN balls USING(seq) ORDER BY results.game DESC LIMIT 100').all().map(read).map(({
      game,
      at,
      runs,
      wickets,
      target,
      firstScore,
      seq
    }) => ({
      matchId: id,
      game,
      at,
      runs,
      wickets,
      target,
      firstScore,
      seq,
      finished: true
    }));
  }
  return {
    handle,
    hub,
    connect,
    results,
    info: () => ({
      id,
      teams: codes.map(c => names[c]),
      featured: process.env.FEATURED_MATCH === id,
      game: last.game,
      latest: last,
      ai: enabled
    })
  };
}
for (const [id, codes] of Object.entries(fixtures)) {
  if (id !== 'demo' && process.env.SINGLE_MATCH === '1') continue;
  rooms.set(id, await createRoom(id, codes));
}
function route(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  const key = path.match(/^\/api\/matches\/([^/]+)/)?.[1] || 'demo';
  const room = rooms.get(key);
  if (!room) {
    res.writeHead(404);
    res.end(JSON.stringify({
      error: 'Unknown match'
    }));
    return Promise.resolve();
  }
  return room.handle(req, res);
}
const server = createServer((req, res) => route(req, res).catch(e => {
  errors++;
  console.error(e.message);
  res.writeHead(500);
  res.end();
}));
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost'),
    n = cursor(url);
  if (url.pathname !== '/ws' || !rooms.has(url.searchParams.get('matchId')) || invalid(n)) {
    socket.destroy();
    return;
  }
  const {
    hub,
    connect
  } = rooms.get(url.searchParams.get("matchId"));
  hub.handleUpgrade(req, socket, head, ws => {
    connect(ws, n);
  });
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log('Krikbuzz listening on ' + server.address().port));
