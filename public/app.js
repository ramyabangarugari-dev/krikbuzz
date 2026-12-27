import { fixtures, names, rankMatches, venue } from './fixtures.js';
const params = new URLSearchParams(location.search);
const room = Object.hasOwn(fixtures, params.get('match')) ? params.get('match') : 'demo';
const [firstCode, secondCode] = fixtures[room];
const firstTeam = names[firstCode],
  secondTeam = names[secondCode];
const storageKey = k => k === 'balls' && room !== 'demo' ? room + ':balls' : k;
import { squads, roster, percentages, graph, overGroups, callText } from './match.js';
import { nextWindow, teams, overs, rate } from './engine.js';
squads[0].name = firstTeam;
squads[1].name = secondTeam;
const $ = id => document.getElementById(id);
const get = (k, d) => JSON.parse(localStorage.getItem(storageKey(k)) || 'null') ?? d;
const save = (k, v) => {
  try {
    localStorage.setItem(storageKey(k), JSON.stringify(v));
  } catch {
    notice('Browser storage is full. Offline changes may not persist.');
  }
};
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const prefs = get('prefs', {
  simple: true,
  plain: false,
  large: false,
  audio: false,
  alerts: true
});
let pinnedThrough = 0;
let page = 'Live',
  balls = get('balls', []),
  session = get('session', null),
  status = 'Connecting',
  recovered = [],
  unread = 0;
let socket,
  timer,
  connectionTimer,
  ready = false,
  previous = 0,
  attempt = 0,
  recovering = [],
  chosenOver = 0,
  selected = 0,
  filter = 'All',
  replayTimer,
  speed = 1;
let messages = [],
  board = [],
  picks = [],
  convo = [],
  assistantConvo = [],
  player = '',
  inningsFilter = 0,
  ai = false;
const latest = () => balls.at(-1);
const innings = (n = latest()?.innings) => balls.filter(b => b.innings === n);
const base = '/api/matches/' + room + '/';
async function api(path, body) {
  const response = await fetch(path.startsWith('/') ? path : base + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(12000),
    headers: {
      'Content-Type': 'application/json',
      ...(session ? {
        Authorization: 'Bearer ' + session.token
      } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && session) {
      poll = null;
      session = null;
      save('session', null);
      picks = [];
      render();
    }
    throw Error(result.error || 'Request failed');
  }
  return result;
}
function notice(t) {
  $('feedback').textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => $('feedback').textContent = '', 3700);
}
const row = (a, b) => '<div class=row><span>' + a + '</span><b>' + b + '</b></div>';
const btn = (name, action, value = '', cl = '') => `<button class="${cl}" data-action="${action}" data-value="${esc(value)}">${name}</button>`;
const link = (k, t = k) => '<button data-page="' + k + '" class="' + (page === k ? 'active' : '') + '">' + t + '</button>';
const menu = names => names.split('|').map(n => link(n)).join('');
const card = (s, p = false) => '<div class="' + (p ? 'paper' : 'card') + '">' + s + '</div>';
const wrap = s => '<div class=wrap>' + s + '</div>';
const table = (heads, rows) => '<table><tr>' + heads.map(t => '<th>' + t + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(t => '<td>' + t + '</td>').join('') + '</tr>').join('') + '</table>';
const chip = b => '<span class="chip ' + (b.wicket ? 'out' : !b.legalBall ? 'extra' : b.batRuns >= 4 ? 'bound' : '') + '">' + b.result + '</span>';
const number = b => b.label + (b.legalBall ? '' : ' ' + b.result + ' #' + b.seq);
const teamScore = b => b.runs + '/' + b.wickets;
const total = list => list.reduce((n, b) => n + b.added, 0);
const batTotal = list => list.reduce((n, b) => n + b.batRuns, 0);
function say(t) {
  if (window.speechSynthesis) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = (prefs.language||'en')+'-IN';
    u.rate = prefs.voiceRate || 1;
    const voice = speechSynthesis.getVoices().find(v => v.voiceURI === prefs.voice && v.lang.startsWith(prefs.language||'en'));
    if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }
}
// A separate live region avoids remounting the chat composer on each ball.
// Saved per tab. Authentication fields are deliberately excluded.
let paused = false,
  waiting = 0,
  chatCutoff = 0,
  readingAt = 0,
  shotName = '',
  archive = [],
  recentGames = [],
  loadedOnce = balls.length > 0,
  retry = 0,
  lastPacket = Date.now();
const listenPages = ['Live', 'Commentary'];
const clock = b => new Date(b.at).toLocaleTimeString([], {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});
const draftKey = id => 'krikbuzz:' + room + ':' + id + ':' + (session?.user.id || 'guest');
// The reading marker only controls the shortcut. It never gates the feed.
function readingHistory() {
  if (page !== 'Commentary' || filter !== 'All') return false;
  if (inningsFilter && inningsFilter !== latest()?.innings) return false;
  const first = document.querySelector('.calls .call');
  return !!first && first.getBoundingClientRect().bottom <= $('liveStrip').getBoundingClientRect().bottom;
}
function visibleDelivery() {
  if (!readingAt || page !== 'Commentary') return;
  const top = $('liveStrip').getBoundingClientRect().bottom;
  const item = [...document.querySelectorAll('.calls .call')].find(node => node.getBoundingClientRect().bottom > top);
  if (item) return { seq: item.dataset.value, y: item.getBoundingClientRect().top };
}
function jumpCount() {
  const n = page === 'Commentary' && readingAt ? Math.max(0, (latest()?.seq || 0) - readingAt) : 0;
  $('jump').hidden = !n;
  if (n) $('jump').textContent = 'Jump to live · ' + n + ' new ' + (n === 1 ? 'ball' : 'balls');
}
function jumpNow() {
  readingAt = 0;
  inningsFilter = 0;
  scrollTo(0, 0);
  render();
}
$('jump').onclick = jumpNow;
function pauseChat() {
  if (!paused) chatCutoff = messages.at(-1)?.id || 0;
  paused = !paused;
  if (!paused) waiting = 0;
  updateMessages();
}
function remember() {
  if (!history.state || history.state.page !== page) return;
  history.replaceState({
    ...history.state,
    y: scrollY,
    seq: latest()?.seq,
    savedGame: latest()?.game,
    graphSeq,
    squadIndex,
    section,
    chosenOver,
    pinnedThrough,
    filter,
    inningsFilter,
    player,
    selected,
    shotName,
    readingAt,
    game: page === 'Replay' ? archive.at(-1)?.game : undefined
  }, '');
}
history.scrollRestoration = 'manual';
let scrollTick;
addEventListener('scroll', () => {
  if (page === 'Commentary') {
    readingAt = readingHistory() ? (readingAt || latest()?.seq || 0) : 0;
    jumpCount();
  }
  if (page === 'Fan chat' && scrollY > 120 && !paused) pauseChat();
  clearTimeout(scrollTick);
  scrollTick = setTimeout(remember, 80);
}, {
  passive: true
});
function restoreLocation(state) {
  stop();
  window.speechSynthesis?.cancel();
  page = state?.page || 'Live';
  if (page === 'Shots' && state?.savedGame && latest() && state.savedGame !== latest().game) state = {
    page
  };
  graphSeq = state?.graphSeq || 0;
  squadIndex = state?.squadIndex ?? 1;
  section = state?.section || 0;
  pinnedThrough = state?.pinnedThrough || 0;
  chosenOver = state?.chosenOver || 0;
  filter = state?.filter || 'All';
  inningsFilter = state?.inningsFilter || 0;
  selected = state?.selected || 0;
  player = state?.player || '';
  shotName = state?.shotName || '';
  readingAt = 0;
  if (page === 'Replay' && !state?.game) archive = [];
  if (page === 'Replay' && state?.game && archive.at(-1)?.game !== state.game) {
    archive = [];
    syncStatus();
    $('content').textContent = 'Loading saved match…';
    loadArchive(state.game, false);
    return;
  }
  if (page === 'Matches') loadGames();
  render();
  window.scrollTo(0, state?.y || 0);
}
addEventListener('popstate', event => {
  if ($('login').open) $('login').close();
  restoreLocation(event.state);
});
$('login').onclose = () => {
  $('login').replaceChildren();
};
function login(signup = false) {
  const modal = $('login');
  modal.innerHTML = '<div class=row><h2>' + (signup ? 'Create account' : 'Sign in') + '</h2>' + btn('Close', 'dismiss') + '</div><p id=authScore></p><form id=authBox>' + (signup ? '<label>Name<input required name=name autocomplete=name maxlength=40></label>' : '') + '<label>Email<input required type=email name=email autocomplete=email></label><label>Password<input type=password minlength=8 maxlength=128 required name=password autocomplete="' + (signup ? 'new-password' : 'current-password') + '"></label><p id=authError role=alert></p><button class=primary>' + (signup ? 'Create account' : 'Sign in') + '</button></form>' + wrap(btn(signup ? 'Already have an account?' : 'Create an account', signup ? 'signin' : 'register'));
  modal.dataset.mode = signup ? 'signup' : 'login';
  if (!modal.open) modal.showModal();
  updateLoginScore();
}
function updateLoginScore() {
  if ($('login').open && latest()) $('authScore').textContent = (ready ? 'LIVE' : 'OFFLINE') + ' · ' + latest().battingTeam + ' ' + teamScore(latest()) + ' · ' + latest().overs + ' ov';
}
document.addEventListener('input', e => {
  const id = e.target.form?.id;
  if (['chat', 'ask'].includes(id)) sessionStorage.setItem(draftKey(id), e.target.value);
});
function restoreDrafts() {
  for (const id of ['chat', 'ask']) {
    const input = document.querySelector('#' + id + ' input');
    if (input) input.value = sessionStorage.getItem(draftKey(id)) || '';
  }
}
function layoutKeyboard() {
  const v = window.visualViewport;
  const raised = v && innerHeight - v.height > 110 && document.activeElement?.matches('#chat input,#ask input');
  document.body.classList.toggle('typing', !!raised);
  document.documentElement.style.setProperty('--keyboard-top', raised ? v.offsetTop + 'px' : '0px');
}
window.visualViewport?.addEventListener('resize', layoutKeyboard);
window.visualViewport?.addEventListener('scroll', layoutKeyboard);
document.addEventListener('focusin', layoutKeyboard);
document.addEventListener('focusout', () => setTimeout(layoutKeyboard, 10));
const replaySet = () => archive.length ? archive : balls;
async function loadGames(before = '') {
  try {
    const response = await api('history' + (before ? '?before=' + before : ''));
    recentGames = before ? [...recentGames, ...response.games] : response.games;
    if (page === 'Matches') render();
    if ($('previousResult')) $('previousResult').innerHTML = previousResult();
  } catch {
    if (page === 'Matches') notice('History needs a connection.');
  }
}
async function loadArchive(game, navigate = true, seq = 0) {
  try {
    const response = await api('history?game=' + game);
    if (!navigate && page !== 'Replay') return;
    archive = response.balls;
    if (navigate) go('Replay', seq || archive.at(-1).seq);else render();
  } catch {
    if (!navigate && page === 'Replay') $('content').textContent = 'Reconnect to load this saved match.';
    notice('This replay is unavailable offline.');
  }
}
function archiveList() {
  return '<h2>Completed matches</h2>' + (recentGames.length ? recentGames.map(b => btn('<span>Game ' + b.game + ' · ' + situation(b) + '</span>', 'archive', b.game, 'line')).join('') + (recentGames.length % 25 === 0 ? btn('Older results', 'older', recentGames.at(-1).game) : '') : '<p>Results appear as matches finish.</p>');
}
function catchSummary() {
  const byInnings = Map.groupBy(recovered, b => b.game + ' · ' + b.battingTeam);
  return Array.from(byInnings, ([key, list]) => card('<small>Game ' + key + '</small><h3>' + list.length + ' missed · ' + total(list) + (total(list) === 1 ? ' run' : ' runs') + '</h3>' + row('Wickets', list.filter(b => b.wicket).length) + row('Boundaries', list.filter(b => b.batRuns >= 4).length) + row('Score after recovery', teamScore(list.at(-1))))).join('');
}
function chatControls() {
  return '<div class="row"><small>Newest first</small>' + btn(paused ? 'Resume' : 'Pause', 'pauseChat', '', 'pauseChat') + '</div>';
}
function group(title, items) {
  return '<h2>' + title + '</h2><div class=stack>' + menu(items) + '</div>';
}
function readStatus() {
  const b = latest();
  if (!b) return '';
  const prefix = ready ? 'Live' : 'Offline';
  return '<span class="' + (ready ? 'dot' : 'amber') + '">● ' + prefix + ' · Demo T20<br><small>' + (ready ? 'Synced' : 'Saved') + ' · ' + clock(b) + '</small></span>';
}
function updateHomeStrip() {
  const ground = document.querySelector('.ground');
  const show = page === 'Live' && ground && ground.getBoundingClientRect().bottom <= 0;
  $('liveStrip').classList.toggle('home-pin', !!show);
  if (page === 'Live') $('liveStrip').hidden = !show;
}
addEventListener('scroll', updateHomeStrip, {
  passive: true
});
addEventListener('resize', updateHomeStrip);
function previousResult() {
  const result = recentGames.find(g => g.game < latest().game);
  return result ? btn('Game ' + result.game + ' · ' + situation(result) + ' ›', 'archive', result.game, 'lastResult') : '';
}
function dismissal(b) {
  if (!b) return 'Not out';
  if (b.dismissal === 'Run out') return 'Run out · ' + b.fielder;
  if (b.dismissal === 'Bowled' || b.dismissal === 'LBW') return b.dismissal + ' · ' + b.bowler;
  return 'c ' + b.fielder + ' b ' + b.bowler;
}
function oldCard(track) {
  return '<h2>Game ' + track.at(-1).game + ' · ' + situation(track.at(-1)) + '</h2>' + [1, 2].map(inn => {
    const rows = track.filter(b => b.innings === inn);
    const last = rows.at(-1);
    return '<details><summary>' + last.battingTeam + ' ' + teamScore(last) + ' · ' + last.overs + ' overs</summary>' + batting(rows, true) + bowling(rows) + '</details>';
  }).join('');
}
async function fillSummary() {
  const target = $('inningsReport');
  if (!target) return;
  const {
    game,
    innings
  } = target.dataset;
  try {
    const result = await api('summary?game=' + game + '&innings=' + innings);
    if (!target.isConnected || !result.summary) return;
    const s = result.summary;
    target.innerHTML = '<h3>' + esc(s.headline) + '</h3><small>' + (s.ranked ? 'AI-selected' : 'Recorded') + ' highlights</small>' + s.highlights.map(h => btn(esc(h.label + ' · ' + h.line), 'ball', h.seq, 'highlight')).join('');
  } catch {
    /* Factual highlights remain usable offline. */
  }
}
function summaryBox(rows) {
  const b = rows.at(-1);
  if (!b.inningsEnd) return '';
  const highlights = [...rows].sort((a, b) => Number(b.wicket) - Number(a.wicket) || b.added - a.added).slice(0, 3);
  return '<section class=card id=inningsReport data-game="' + b.game + '" data-innings="' + b.innings + '"><h3>Three highlights</h3>' + lines(highlights) + '</section>';
}
async function syncFollowPush(key) {
  if (!session || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const pref = follows[key];
  await api('/api/matches/' + key.split('-')[0] + '/push', {
    subscription,
    remove: !pref,
    wickets: pref?.Wickets,
    results: pref?.Results
  });
}
async function pushToggle() {
  if (!session) return login();
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) return notice('Notifications require a supported browser on HTTPS.');
  const registration = await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  if (current) {
    try {
      await Promise.all(catalogue.map(m => api('/api/matches/' + m.id + '/push', {
        remove: true,
        subscription: current
      })));
    } finally {
      await current.unsubscribe();
    }
    return notice('Device notifications turned off.');
  }
  const {
    key
  } = await api('push');
  if (!key) return notice('Device push needs server configuration. In-app alerts are available.');
  const sub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key
  });
  try {
    const key = keyFor(latest());
    follows[key] ??= {
      Wickets: true,
      Results: true,
      seq: latest().seq
    };
    save('follows', follows);
    for (const m of catalogue) if (follows[keyFor(m.latest)]) await syncFollowPush(keyFor(m.latest));
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
  notice('Device wicket notifications enabled.');
}
function refreshStrip() {
  updateLoginScore();
  jumpCount();
  const strip = $('liveStrip');
  const b = latest();
  strip.hidden = !b;
  updateHomeStrip();
  if (!b) return;
  const result = b.wicket ? 'Wicket' : b.result === 'Wd' ? 'Wide' : b.result === 'Nb' ? 'No-ball' : b.batRuns === 0 ? 'Dot ball' : b.batRuns === 1 ? '1 run' : b.batRuns + ' runs';
  const state = ready ? '● LIVE' : '● OFFLINE';
  const summary = b.battingTeam + ' ' + teamScore(b);
  const context = !ready ? 'Saved at ' + clock(b) + ' · Reconnecting…' : b.target || b.inningsEnd ? situation(b) : 120 - b.legal + ' balls left · Run rate ' + b.runRate;
  const key = b.seq + '/' + ready;
  if (strip.dataset.key === key) return;
  strip.dataset.key = key;
  if (!strip.firstElementChild) {
    strip.innerHTML = '<button data-page="Live" title="Open full scoreboard"><span class="scoreTop"><strong></strong><span class="ovs"></span><span class="recent"></span><span class="sync"></span></span><span class="context"></span></button>';
  }
  strip.querySelector('strong').textContent = summary;
  strip.querySelector('.ovs').textContent = b.overs + ' ov';
  strip.querySelector('.recent').textContent = result;
  strip.querySelector('.sync').textContent = state;
  strip.querySelector('.sync').classList.toggle('saved', !ready);
  strip.querySelector('.context').textContent = context;
}
function chatMessages() {
  const shown = messages.filter(m => !paused || m.id <= chatCutoff);
  if (!shown.length) return '<p>' + (paused ? 'Chat paused.' : 'Start the discussion.') + '</p>';
  return shown.reverse().map(m => '<div class=bubble><small><b>' + esc(Array.from(m.name)[0] || '?') + '</b>' + esc(m.name) + ' · Fan #' + m.uid + (m.uid === session?.user.id ? ' · You' : '') + '</small><p>' + esc(m.text) + '</p></div>').join('');
}
function updateMessages() {
  if (page !== 'Fan chat' || !$('room')) return;
  const button = document.querySelector('.pauseChat');
  if (button) button.textContent = paused ? 'Resume · ' + waiting + ' new' : 'Pause';
  if (!paused) $('room').innerHTML = chatMessages();
}
function syncStatus() {
  refreshStrip();
  $('status').hidden = page !== 'Live' && !unread;
  const markup = (page === 'Live' ? readStatus() || '<span>Connecting · Demo T20</span>' : '<span>Catch up</span>') + (unread ? link('Catch up', unread + ' missed') : btn(prefs.simple ? 'Simple' : 'Advanced', 'mode'));
  if ($('status').dataset.markup !== markup) {
    $('status').innerHTML = markup;
    $('status').dataset.markup = markup;
  }
}
async function refreshChat() {
  const list = (await api('chat')).messages;
  messages = [...new Map([...list, ...messages].map(m => [m.id, m])).values()].sort((a, b) => a.id - b.id).slice(-50);
  updateMessages();
}
async function fanData() {
  board = (await api('leaderboard')).leaderboard;
  if (session) picks = (await api('predictions')).picks;
  if (['Predictions', 'Leaderboard', 'Activity'].includes(page)) render();
}
// Verify the last saved delivery before resuming. A restored database may reuse a sequence.
async function connect() {
  clearTimeout(connectionTimer);
  const id = ++attempt;
  const anchor = latest();
  if (anchor) {
    try {
      const data = await api('balls?since=' + (anchor.seq - 1) + '&limit=1');
      if (id !== attempt) return;
      const actual = data.balls[0];
      if (!actual || ['seq', 'at', 'game', 'innings', 'runs', 'wickets', 'batter', 'result'].some(k => actual[k] !== anchor[k])) {
        const current = await api('balls');
        if (id !== attempt) return;
        probabilityGame=null;
        balls = current.balls;
        save('balls', balls);
        recovering = [];
        recovered = [];
        unread = 0;
        archive = [];
        recentGames = [];
        board = [];
        picks = [];
        messages = [];
        convo = [];
        selected = chosenOver = pinnedThrough = inningsFilter = readingAt = 0;
        shotName = '';
        player = '';
        paused = false;
        waiting = 0;
        stop();
        page = 'Live';
        history.replaceState({
          page
        }, '', location.pathname + location.search);
        render();
        loadGames();
        notice('Match data refreshed from the server.');
      }
    } catch {
      if (id !== attempt) return;
      ready = false;
      syncStatus();
      clearTimeout(connectionTimer);
      connectionTimer = setTimeout(connect, Math.min(12000, 600 * 2 ** Math.min(retry++, 5)) * (0.6 + Math.random() * 0.4));
      return;
    }
  }
  if (id !== attempt) return;
  clearTimeout(connectionTimer);
  previous = latest()?.seq || 0;
  lastPacket = Date.now();
  ready = false;
  status = previous ? 'Reconnecting' : 'Connecting';
  syncStatus();
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws?matchId=' + room + '&since=' + previous);
  socket = ws;
  ws.onmessage = e => {
    if (ws !== socket || id !== attempt || ws.readyState !== 1) return;
    lastPacket = Date.now();
    const m = JSON.parse(e.data);
    if (m.type === 'ready') {
      if (m.seq < (latest()?.seq || 0)) {
        poll = null;
        graphSeq = 0;
        balls = [];
        recovering = [];
        save('balls', []);
        ws.close();
        return;
      }
      if (loadedOnce && previous && recovering.length) {
        recovered = recovering;
        unread = recovering.length;
      }
      recovering = [];
      loadedOnce = true;
      retry = 0;
      ready = true;
      queueEstimates();
      status = 'Synced';
      save('balls', balls);
      if (page === 'Fan chat' && $('room') || $('ask')) syncStatus();else render();
      loadVotes();
      refreshChat().catch(() => {});
      fanData().catch(() => {});
      return;
    }
    if (m.type === 'chat') {
      if (!messages.some(x => x.id === m.message.id)) {
        messages.push(m.message);
        if (paused) waiting++;
      }
      messages = messages.slice(-50);
      updateMessages();
      return;
    }
    if (m.type === 'poll') {
      voteUpdate(m);
      return;
    }
    if (m.type === 'board') {
      board = m.leaderboard;
      if (page === 'Leaderboard') render();
      return;
    }
    if (m.type === 'commentary') {
      const hit = balls.find(b => b.seq === m.seq);
      if (hit) {
        hit.commentary = m.line;
        if (['Live', 'Commentary'].includes(page)) render(true);
      }
      return;
    }
    if (m.type !== 'ball' || m.seq <= (latest()?.seq || 0)) return;
    if (m.seq !== (latest()?.seq || 0) + 1) {
      ws.close();
      return;
    }
    if (latest()?.game !== m.game) {
      graphSeq = 0;
      poll = null;
      pollMode = false;
      if (ready) loadVotes();
      if (latest()?.finished) {
        const end = latest();
        recentGames = [end, ...recentGames.filter(g => g.game !== end.game)].slice(0, 25);
        if (ready) notice(situation(end) + ' · Saved in Matches');
        if (page === 'Replay' && !archive.length) {
          stop();
          archive = balls;
        }
      }
      if (!archive.length || page !== 'Replay') selected = 0;
      pinnedThrough = 0;
      convo = [];
      assistantConvo = [];
      shotName = '';
      readingAt = 0;
      window.speechSynthesis?.cancel();
      balls = [];
      chosenOver = 0;
      inningsFilter = 0;
      board = [];
      picks = [];
      player = '';
    }
    if (m.innings !== latest()?.innings) {
      readingAt = 0;
      convo = [];
      assistantConvo = [];
      if (page === 'Ask the Match') $('answers')?.replaceChildren();
      window.speechSynthesis?.cancel();
    }
    balls.push(m);
    if(ready)queueEstimates();
    if (!ready) {
      if (loadedOnce) recovering.push(m);
      return;
    }
    save('balls', balls);
    syncStatus();
    if (m.finished) {
      loadGames();
      if (['Records', 'Matches'].includes(page)) fetchRecords();
    }
    if (m.wicket && prefs.alerts && !follows[keyFor(m)]) notice('Wicket · ' + m.batter + ' · ' + dismissal(m));
    if (prefs.audio && listenPages.includes(page) && !document.hidden && Date.now() - m.at < 4500) if (!prefs.eventsOnly || m.wicket || m.batRuns >= 4 || m.inningsEnd) say(narrate(m));
    if (m.overEnd || m.inningsEnd || m.over === 1 && m.number === 1) fanData().catch(() => {});
    if (['Live', 'Scorecard', 'Commentary', 'Stats', 'Shots', 'Highlights', 'Centre', 'Overs', 'Predictions', 'Player', 'Partnerships', 'Summary'].includes(page) && !(page === 'Stats' && (document.activeElement?.id === 'delivery' || document.activeElement?.id === 'graphOver')) && !(page === 'Shots' && document.activeElement?.tagName === 'SELECT')) render(true);
    refreshStrip();
    showEvent(m);
  };
  ws.onclose = () => {
    if (ws !== socket || id !== attempt) return;
    ready = false;
    status = 'Offline · saved score';
    syncStatus();
    window.speechSynthesis?.cancel();
    connectionTimer = setTimeout(connect, Math.min(12000, 500 * 2 ** Math.min(retry++, 5)) * (0.55 + Math.random() * 0.45));
  };
}
async function start() {
  render();
  try {
    await refreshList(true);
    ai = catalogue[0]?.ai || false;
    loadGames();
    if (!balls.length) {
      balls = (await api('balls')).balls;
      save('balls', balls);
    }
    if (session) await api('/api/auth/me');
  } catch {
    status = 'Offline';
  }
  render();
  connect();
}
setInterval(() => {
  if (socket && Date.now() - lastPacket > 9000 && socket.readyState < 2) socket.close();
}, 2000);
window.addEventListener('offline', () => {
  socket?.close();
  ready = false;
  status = 'Reconnecting';
  syncStatus();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.speechSynthesis?.cancel();
});
window.addEventListener('online', () => {
  if (!ready) {
    socket?.close();
    connect();
  }
});
let poll = null,
  pollMode = false,
  graphSeq = 0,
  squadIndex = 1,
  section = 0;
function voteUpdate(event) {
  if (event.game !== latest()?.game) return;
  if (!poll || poll.game !== event.game || poll.total <= event.total) poll = {
    ...event,
    mine: event.mine ?? (poll?.game === event.game ? poll.mine : null)
  };
  if (event.mine) poll.mine = event.mine;
  if ($('chance') && pollMode) $('chance').innerHTML = probability(latest());
}
async function loadVotes() {
  const user = session?.user.id;
  try {
    const result = await api('vote');
    if (user === session?.user.id) voteUpdate(result);
  } catch {
    if (pollMode) notice('Could not refresh votes. Check your connection.');
  }
}
const probabilities=new Map()
let probabilityGame,requested=0,inspectSeq=0,workerFailed=false
let worker
try{worker=new Worker('/prob-worker.js',{type:'module'})}catch{workerFailed=true}
function refreshEstimate(){
  if(!pollMode && $('chance') && latest())patchChildren($('chance'),probability(latest()))
}
if(worker)worker.onerror=()=>{workerFailed=true;refreshEstimate()}
if(worker)worker.onmessage=({data})=>{
  if(data.game!==latest()?.game)return
  for(const point of data.points)probabilities.set(point.seq,point.p)
  refreshEstimate()
}
function queueEstimates(){
  const b=latest()
  if(!b||workerFailed)return
  if(b.game!==probabilityGame||requested>b.seq){
    probabilities.clear()
    requested=inspectSeq=0
    probabilityGame=b.game
  }
  if(requested===b.seq)return
  const rows=balls.filter(x=>x.game===b.game&&x.seq>requested)
  requested=b.seq
  worker.postMessage({game:b.game,balls:rows})
}
function trend(b){
  if(workerFailed)return '<p>Estimate unavailable on this device.</p>'
  if(!probabilities.has(b.seq))return '<p>Calculating match estimate…</p>'
  const p=probabilities.get(b.seq)
  if(!p)return '<p>No estimate for this match situation.</p>'
  const [chasing,tie,defending]=p
  const win=chasing+defending
  const share=win?chasing/win:0
  const pct=Math.round(share*100)
  const label=n=>!b.finished && n===100?'&gt;99%':!b.finished && n===0?'&lt;1%':n+'%'
  const bar=win?'<div class="percent"><strong>'+secondCode+' '+label(pct)+'</strong><strong>'+label(100-pct)+' '+firstCode+'</strong></div>'+
    '<div class="balance"><i style="width:'+100*share+'%"></i><i style="flex:1"></i></div>':''
  if(!win)return '<strong>'+situation(b)+'</strong><p>Final scores level.</p>'
  const rows=balls.filter(x=>x.game===b.game&&probabilities.get(x.seq))
  const index=rows.findIndex(x=>x.seq===inspectSeq)
  const pick=index<0?rows.length-1:index
  const point=rows[pick]
  const x=i=>12+276*i/Math.max(1,rows.length-1)
  const y=(i,k)=>{
    const v=probabilities.get(rows[i].seq)
    return 108-100*v[k]/(v[0]+v[2])
  }
  const line=(k,ink)=>'<polyline fill="none" stroke="var(--'+ink+')" stroke-width="2.6" points="'+rows.map((_,i)=>x(i)+','+y(i,k)).join(' ')+'"/>'
  const split=rows.findIndex(r=>r.innings===2)
  const marker=split<1?'':'<path d="M'+x(split)+' 8v100" stroke="currentColor" opacity=".4" stroke-dasharray="3 3"/>'
  const graph='<svg class="trend" role="img" aria-label="Win chances by delivery, conditional on a decisive result" viewBox="0 0 300 118">'+
    '<text x="15" y="19" fill="currentColor" font-size="10">100%</text><text x="15" y="104" fill="currentColor" font-size="10">0%</text><path d="M12 8H288M12 58H288M12 108H288" stroke="currentColor" opacity=".16"/>'+marker+
    line(0,'ind')+line(2,'aus')+'<path stroke="currentColor" d="M'+x(pick)+' 8v100"/>'+
    '<circle cx="'+x(pick)+'" cy="'+y(pick,0)+'" r="4" fill="var(--ind)"/></svg>'
  const [a,t,c]=probabilities.get(point.seq)
  const fmt=n=>n>0&&n<0.001?'&lt;0.1%':(100*n).toFixed(1)+'%'
  const pickPct=Math.round(100*a/(a+c))
  const info='<div class="probRead"><b>'+point.battingTeam+' '+teamScore(point)+' · '+point.overs+' ov</b> · '+btn('Ball #'+point.seq,'ball',point.seq)+
    '<div>'+secondCode+' '+label(pickPct)+' · '+firstCode+' '+label(100-pickPct)+' · Tie '+fmt(t)+'</div></div>'
  const bowled=innings().filter(r=>r.bowler===b.bowler)
  const details='<details class="method"><summary>How is this calculated?</summary>'+
    '<p>Trained on 2,000 simulated T20 games. The model uses runs, legal balls, wickets, target and free hits. It considers possible first innings totals and the reply.</p>'+
    '<p>The simulator gives all players and grounds equal chances. These figures are context only.</p>'+
    (b.inningsEnd?'':[b.striker,b.partner].map(i=>{
      const name=teams[b.innings-1][i]
      const list=innings().filter(r=>r.batter===name)
      return row(name,batTotal(list)+' ('+list.filter(r=>r.result!=='Wd').length+')')
    }).join(''))+
    row(b.bowler+' · runs / wickets',total(bowled)+' / '+bowled.filter(r=>r.wicket&&r.dismissal!=='Run out').length)+row('Demo ground',venue[room])+'</details>'
  const summary=b.finished?situation(b):'If the game has a winner · Tie chance '+fmt(tie)
  const need=b.innings===2&&!b.finished?' · RRR '+rate(b.target-b.runs,120-b.legal):''
  return bar+'<small>'+summary+'</small><div class="trendHead"><b>Win chance by ball</b>'+
    btn(index<0?'Latest':'Follow live','probLive')+'</div>'+graph+
    '<input id="probBall" type="range" aria-label="Inspect win chance by delivery" min="0" max="'+(rows.length-1)+'" value="'+pick+'">'+info+
    '<small>'+(ready?'Updated':'Saved')+' · '+b.overs+' ov · CRR '+b.runRate+need+' · '+(10-b.wickets)+' wickets left</small>'+
    '<small>Demo estimate · Tie chance shown separately</small>'+details
}
document.addEventListener('click',e=>{
  const chart=e.target.closest('.trend')
  if(!chart)return
  const box=chart.getBoundingClientRect()
  const ratio=((e.clientX-box.left)*300/box.width-12)/276
  const slider=$('probBall')
  slider.value=Math.round(Number(slider.max)*ratio)
  slider.dispatchEvent(new Event('input',{bubbles:true}))
})
document.addEventListener('input',e=>{
  if(e.target.id!=='probBall')return
  inspectSeq=balls.filter(x=>x.game===probabilityGame&&probabilities.get(x.seq))[Number(e.target.value)]?.seq||0
  refreshEstimate()
})
function probability(b) {
  queueEstimates()
  const tally=poll
  const [ind, tie, aus] = percentages(tally);
  const perc = n => pollMode || b.finished ? n + '%' : n === 100 ? '&gt;99%' : n === 0 ? '&lt;1%' : n + '%';
  const heading = '<div class="switcher">' + btn('Win probability', 'prob', 'model', !pollMode ? 'active' : '') + btn('Fan vote', 'prob', 'fans', pollMode ? 'active' : '') + '</div>';
  if(!pollMode)return heading+trend(b)
  const bar = tally?.total ? '<div class="percent"><strong>' + secondCode + ' ' + perc(ind) + '</strong><span>' + (pollMode ? tally.total + ' vote' + (tally.total === 1 ? '' : 's') : 'Tie ' + perc(tie)) + '</span><strong>' + perc(aus) + ' ' + firstCode + '</strong></div><div class="balance"><i style="width:' + ind + '%"></i><i style="width:' + tie + '%"></i><i style="width:' + aus + '%"></i></div>' : '<p>' + (tally ? 'No votes yet.' : 'Waiting for votes…') + '</p>';
  const vote = b.finished ? 'Voting closed.' : poll?.mine ? 'Your vote · ' + (poll.mine === 'IND' ? secondCode : firstCode) : !ready ? 'Reconnect to vote.' : !session ? link('Profile', 'Sign in to vote') : !poll ? 'Loading votes…' : '<div class="voteBtns">' + btn(secondTeam, 'vote', b.game + ',IND') + btn(firstTeam, 'vote', b.game + ',AUS') + '</div>';
  return heading + bar + '<div class="voteBox"><b>Who will win?</b>'+vote+'</div><small>One vote per fan per game. Fan opinion only.</small>'
}
function eventClass(b) {
  return b.wicket ? 'red' : !b.legalBall ? 'extraBall' : b.batRuns === 4 ? 'four' : b.batRuns === 6 ? 'six' : '';
}
function ballButtons(rows, action, active) {
  return '<div class="results">' + rows.map(b => '<button type="button" class="' + eventClass(b) + (b.seq === active ? ' chosen' : '') + '" data-action="' + action + '" data-value="' + b.seq + '" aria-label="' + number(b) + ' · ' + (b.wicket ? 'Wicket' : b.result === 0 ? 'Dot ball' : b.result) + '">' + (b.result === 0 ? '•' : b.result) + '</button>').join('') + '</div>';
}
function overView(set) {
  const groups = overGroups(set);
  const highest = Math.max(1, ...groups.map(group => total(group)));
  return '<div class="overTable"><div class="oh"><span>Over</span><span>Deliveries</span><span>Runs</span></div>' + groups.map(list => {
    const b = list.at(-1);
    const live = b.seq === latest()?.seq && !b.overEnd && !b.inningsEnd;
    return '<section data-seq="'+b.seq+'" class="'+(live?'currentOver':'')+'"><div><b>' + b.over + '</b>' + (live ? '<small class="nowOver">LIVE</small>' : '') + '<small>' + teamScore(b) + '</small></div><div><span>' + b.bowler + ' to ' + [...new Set(list.map(x => x.batter))].join(' &amp; ') + '</span>' + ballButtons(list, 'ball') + '<div class="overBar" aria-hidden="true" style="width:' + 100 * total(list) / highest + '%"></div>' + '</div><strong>' + total(list) + '</strong></section>';
  }).join('') + '</div>';
}
function languagePicker(){
  const options=[['en','English'],['te','తెలుగు'],['hi','हिन्दी']]
  return '<label>Commentary language <select id="language">'+options.map(([id,name])=>
    '<option value="'+id+'" '+((prefs.language||'en')===id?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'
}
// Render only facts stored on the delivery. Names are preserved for scorecard lookup.
function localCall(b){
  if(!['hi','te'].includes(prefs.language))return ''
  const te=prefs.language==='te'
  const calls=te?
    {Wd:'వైడ్. అదనంగా ఒక పరుగు.',Nb:'నో బాల్. అదనంగా ఒక పరుగు.',0:'పరుగు లేదు.',1:'ఒక పరుగు.',2:'రెండు పరుగులు.',4:'ఫోర్! నాలుగు పరుగులు.',6:'సిక్స్! ఆరు పరుగులు.'}:
    {Wd:'वाइड। एक अतिरिक्त रन।',Nb:'नो बॉल। एक अतिरिक्त रन।',0:'कोई रन नहीं।',1:'एक रन।',2:'दो रन।',4:'चौका! चार रन।',6:'छक्का! छह रन।'}
  const dismissals=te?{'Bowled':'బౌల్డ్','Caught':'క్యాచ్','Run out':'రనౌట్',LBW:'ఎల్బీడబ్ల్యూ'}:
    {'Bowled':'बोल्ड','Caught':'कैच','Run out':'रन आउट',LBW:'एलबीडब्ल्यू'}
  const event=b.wicket?(te?'వికెట్! ':'विकेट! ')+dismissals[b.dismissal]+(b.fielder?' · '+b.fielder:''):calls[b.result]
  return b.batter+' · '+event+(b.freeHit&&!b.inningsEnd?(te?' తదుపరి బంతి ఫ్రీ హిట్.':' अगली गेंद फ्री हिट।'):'')
}
function narrate(b) {
  if(localCall(b))return b.bowler+'. '+localCall(b)
  const opener = b.bowler + ' to ' + b.batter;
  return b.commentary.startsWith(opener + ' · ') ? opener + '. ' + callText(b) : b.commentary;
}
function detailed(list) {
  const stats = new Map(),
    totals = new Map();
  for (const b of balls) {
    const key = b.innings + '/' + b.batter;
    const [runs, faced] = totals.get(key) || [0, 0];
    const pair = [runs + b.batRuns, faced + Number(b.result !== 'Wd')];
    totals.set(key, pair);
    stats.set(b.seq, pair);
  }
  const shownOvers=new Set()
  return '<div class="calls">' + list.map(b => {
    const [runs, faced] = stats.get(b.seq);
    const opener = b.bowler + ' to ' + b.batter;
    const commentary = localCall(b) || (b.commentary.startsWith(opener + ' · ') ? callText(b) : b.commentary);
    const detail = b.speed ? b.speed + ' km/h' + (b.shot ? '' : ' · ' + b.length) : '';
    const context = b.inningsEnd ? situation(b) : b.overEnd ? 'End of over ' + b.over + ' · ' + b.overRuns + ' runs' : b.target ? b.target - b.runs + ' needed off ' + (120 - b.legal) : b.overRuns + ' this over';
    const firstShown = !shownOvers.has(b.over);shownOvers.add(b.over);
    const overEnd=firstShown?(balls.findLast(x=>x.innings===b.innings&&x.over===b.over)||b):b;
    return (firstShown && page === 'Commentary' ? '<div class="overTitle">Over ' + b.over + ' · ' + overEnd.overRuns + ' runs · ' + teamScore(overEnd) + '</div>' : '') + btn('<span class="stamp">' + b.label + '<em class="' + eventClass(b) + '">' + b.result + '</em></span><span class="words"><small>' + opener + '</small><span>' + (b.wicket || b.batRuns >= 4 ? '<strong>' + esc(commentary) + '</strong>' : esc(commentary)) + '</span>' + (detail ? '<small>' + detail + '</small>' : '') + '<b>' + b.batter + ' ' + runs + ' (' + faced + ') · ' + teamScore(b) + '</b><small>' + context + '</small></span>', 'ball', b.seq, 'call');
  }).join('') + '</div>';
}
function squadView() {
  const team = squads[squadIndex];
  return '<div class="switcher">' + squads.map((s, i) => btn(s.name, 'squad', i, squadIndex === i ? 'active' : '')).join('') + '</div><div class="squadTabs">' + ['Playing XI', 'Bench · 4', 'Staff · 5'].map((t, i) => btn(t, 'section', i, i === section ? 'active' : '')).join('') + '</div><h3>' + team.name + ' · ' + ['Playing XI', 'Bench players', 'Support staff'][section] + '</h3>' + roster(teams, squadIndex, section) + '<p class=muted>Fictional squads for the simulated T20.</p>';
}
function runGraph(set) {
  const b = set.find(x => x.seq === graphSeq) || set.at(-1);
  const rows = set.filter(x => x.over === b.over);
  const other = balls.find(x => x.innings !== b.innings && x.legalBall && x.legal === b.legal);
  const comparison = other ? '<small>' + other.battingTeam + ' after ' + b.legal + ' legal balls · ' + teamScore(other) + '</small>' : '';
  const opts = overGroups(set).reverse().map(a => '<option value="' + a.at(-1).seq + '" ' + (a[0].over === b.over ? 'selected' : '') + '>Over ' + a[0].over + '</option>').join('');
  return '<div class="runGraph"><div class="row"><strong>Runs by ball</strong>' + btn(graphSeq ? 'Follow live' : 'Latest ball', 'tail', '', 'tail') + '</div><div class="keys"><b>' + secondCode + '</b><b>' + firstCode + '</b><span>◯ Wicket</span></div>' + graph(balls, b) + '<small>Overs · Tap the chart or slide to a delivery</small><input id="delivery" aria-label="Delivery" type="range" min="0" max="' + (set.length - 1) + '" value="' + set.indexOf(b) + '"><div class="inspect"><div class="row"><strong>' + b.battingTeam + ' ' + teamScore(b) + '</strong><span>' + b.overs + ' ov</span><span>RR ' + b.runRate + '</span></div>' + comparison + '<b>' + number(b) + ' · ' + b.bowler + ' to ' + b.batter + '</b><p>' + esc(callText(b)) + '</p><div class="row"><select id="graphOver" aria-label="Select over">' + opts + '</select><span>' + b.overRuns + ' runs so far in over</span></div>' + ballButtons(rows, 'point', b.seq) + btn('Replay delivery #' + b.seq, 'ball', b.seq, 'openReplay') + '</div></div>';
}
function inspectDelivery(seq) {
  const hit = balls.find(x => x.seq === seq);
  if (!hit) return;
  inningsFilter = hit.innings;
  graphSeq = seq;
  const fresh = document.createElement('div');
  fresh.innerHTML = runGraph(innings(inningsFilter));
  const graphNode = document.querySelector('.runGraph');
  graphNode.querySelector('.tail').textContent = 'Follow live';
  graphNode.querySelector('svg').replaceWith(fresh.querySelector('svg'));
  graphNode.querySelector('.inspect').replaceWith(fresh.querySelector('.inspect'));
  $('delivery').value = innings(inningsFilter).indexOf(hit);
  remember();
}
document.addEventListener('input', e => {
  if (e.target.id === 'delivery') {
    const set = innings(inningsFilter || latest().innings);
    inspectDelivery(set[Number(e.target.value)].seq);
  }
});
document.addEventListener('click', e => {
  const svg = e.target.closest('.worm');
  if (!svg) return;
  const bounds = svg.getBoundingClientRect();
  const n = Math.round(((e.clientX - bounds.left) / bounds.width * 326 - 34) * 120 / 276);
  const rows = innings(inningsFilter || latest().innings);
  inspectDelivery(rows.reduce((a, b) => Math.abs(n - b.legal) <= Math.abs(n - a.legal) ? b : a).seq);
});
function lines(list) {
  return list.map(b => btn('<b>' + number(b) + '</b>' + chip(b) + '<span>' + esc(b.commentary) + '</span>', 'ball', b.seq, 'line')).join('');
}
function situation(b) {
  if (b.finished) return b.runs >= b.target ? secondTeam + ' won by ' + (10 - b.wickets) + ' wickets' : b.runs === b.target - 1 ? 'Match tied' : firstTeam + ' won by ' + (b.target - 1 - b.runs) + ' runs';
  if (b.inningsEnd) return 'Innings break · ' + secondTeam + ' need ' + (b.runs + 1) + ' to win';
  if (b.target) return secondTeam + ' need ' + (b.target - b.runs) + ' runs from ' + (120 - b.legal) + ' balls.';
  return firstTeam + ' have lost ' + b.wickets + ' wickets with ' + (120 - b.legal) + ' balls left.';
}
function ground(b) {
  const aus = innings(1).at(-1),
    ind = innings(2).at(-1);
  const tile = (k, d) => '<div>' + k + ' <b>' + (d ? teamScore(d) : '—') + '</b><br><span>' + (d ? d.overs + ' overs' : 'Yet to bat') + '</span></div>';
  const dial = b.inningsEnd ? '<em>' + situation(b) + '</em>' : b.target ? '<strong>' + (b.target - b.runs) + '</strong><span>NEEDED</span><em>' + (120 - b.legal) + ' BALLS</em>' : '<strong>' + b.runs + '</strong><span>RUNS</span><em>' + (120 - b.legal) + ' BALLS LEFT</em>';
  return '<div class=ground><div class=led>' + tile(secondCode, ind) + tile(firstCode, aus) + '</div><div class=chase>' + dial + '</div><div class=rates><span>' + (prefs.simple ? 'Run rate' : 'CRR') + '<b>' + b.runRate + '</b></span><span>' + (b.target ? prefs.simple ? 'Required' : 'RRR' : 'Wickets left') + '<b>' + (b.target ? b.finished ? '—' : rate(b.target - b.runs, 120 - b.legal) : 10 - b.wickets) + '</b></span></div></div>';
}
const icons = ['M19 10a8 8 0 1 1-5-5M15 11a4 4 0 1 1-3-3M11 13L21 3M16 3v5h5', 'M6 3h12v7a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 16v5M7 21h10', 'M4 17L2 21V8q0-5 6-5h5q6 0 6 5v3q0 6-6 6ZM10 17q2 4 9 3l3 2V12', 'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0ZM5 10a7 7 0 1 0 14 0M12 17v5M8 22h8'];
function shortcuts() {
  return '<div class=actions>' + ['Predictions', 'Leaderboard', 'Fan chat', 'Ask the Match'].map((k, i) => link(k, '<svg viewBox="0 0 24 24"><path d="' + icons[i] + '"/></svg>' + k)).join('') + '</div>';
}
const colors = ['#ffb148', '#70caff', '#f7abff'];
function wheel(set, mini = false, current = latest().over) {
  const shots = set.filter(b => b.zone).sort((a, b) => (a.seq === selected) - (b.seq === selected));
  const placed = [];
  const svg = shots.map(b => {
    const a = b.angle * Math.PI / 180,
      r = b.distance * 1.48,
      x = 155 + Math.sin(a) * r,
      y = 155 - Math.cos(a) * r,
      c = colors[(current - b.over) % 3];
    // Leave the line endpoint in its true location. Move only overlapping number badges.
    let tx = x,
      ty = y;
    for (let i = 1; i <= 225; i++) {
      if (Math.hypot(tx - 155, ty - 155) < 141 && placed.every(([px, py]) => Math.hypot(px - tx, py - ty) > 28)) break;
      tx = x + 5 * Math.sqrt(i) * Math.cos(i * 2.4);
      ty = y + 5 * Math.sqrt(i) * Math.sin(i * 2.4);
    }
    placed.push([tx, ty]);
    return `<g data-shot="${b.seq}" style="cursor:pointer;opacity:${!mini && selected && shots.some(x => x.seq === selected) && b.seq !== selected ? 0.44 : 1}"><path d="M155 155L${x} ${y}" stroke="${c}" stroke-dasharray="${['none', '8 4', '2 4'][(current - b.over) % 3]}" stroke-width="${b.seq === selected ? 7 : 2.5}"/><path d="M155 155L${x} ${y}" stroke="transparent" stroke-width="20"/><circle cx="${x}" cy="${y}" r="3" fill="${c}"/><path d="M${x} ${y}L${tx} ${ty}" stroke="${c}" stroke-dasharray="2 2"/><circle cx="${tx}" cy="${ty}" r="13" fill="${c}" stroke="${b.seq === selected ? 'white' : '#15352d'}" stroke-width="2"/><text x="${tx}" y="${ty + 5}" font-weight="bold" font-size="14" text-anchor="middle">${b.number}</text></g>`;
  }).join('');
  return '<svg class=wheel viewBox="0 0 310 310" aria-label="Wagon wheel, numbered by ball"><circle cx="155" cy="155" r="152" fill="#003a29" stroke="#cda34f"/><circle cx="155" cy="155" r="104" fill="#397630" stroke="#ccedad"/><circle cx="155" cy="155" r="54" fill="none" stroke="#ffffff66" stroke-dasharray="5 4"/><rect x="148" y="118" width="14" height="45" fill="#fada95"/>' + svg + '</svg>';
}
function figures(b, set) {
  const batter = i => {
    const name = teams[b.innings - 1][i],
      faced = set.filter(s => s.batter === name);
    return name ? row(i === b.striker && !b.inningsEnd ? '<span class=striker>' + name + '*</span>' : name, batTotal(faced) + ' (' + faced.filter(x => x.result !== 'Wd').length + ')') : '';
  };
  const field = set.filter(s => s.bowler === b.bowler);
  return '<div class="paper split"><button class=mini data-page="Shots" aria-label="Explore shots">' + wheel(set.filter(s => s.over >= b.over - 2), true) + '</button><div class=figures><small>' + (b.inningsEnd ? 'Innings closed' : 'Batters · Runs (balls)') + '</small>' + batter(b.striker) + batter(b.partner) + '<span class=shot>' + b.batter + ' · ' + (b.wicket ? 'OUT' : b.zone ? b.added + ' · ' + b.zone : b.result) + '</span><small>' + (b.overEnd || b.inningsEnd ? 'Last bowler' : 'Current bowler') + '</small>' + row(b.bowler, field.filter(s => s.wicket && s.dismissal !== 'Run out').length + '/' + total(field) + ' · ' + overs(field.filter(s => s.legalBall).length)) + '</div></div>';
}
function report(b) {
  if (!b) return 'Waiting for a ball.';
  return card('<small>' + b.battingTeam + ' · Over ' + b.over + ' · Delivery ' + number(b) + (b.legalBall ? ' · #' + b.seq : '') + '</small><h2>' + b.bowler + ' to ' + b.batter + '</h2>' + row(chip(b) + ' ' + (b.zone || 'Extra'), teamScore(b)) + (b.distance ? row('Distance', b.distance + ' m') : '') + (b.fielder ? row(b.dismissal === 'Run out' ? 'Run out by' : b.wicket ? 'Caught by' : 'Fielded by', b.fielder) : '') + '<p>' + esc(b.commentary) + '</p>', true);
}
function shotPage(set, b) {
  if (chosenOver > b.over) chosenOver = 0;
  const through = selected && pinnedThrough ? pinnedThrough : b.over;
  const pool = set.filter(s => chosenOver ? s.over === chosenOver : s.over >= through - 2 && s.over <= through);
  const list = pool.filter(s => !shotName || s.batter === shotName);
  const active = list.find(s => s.seq === selected) || list.at(-1);
  return '<small>' + b.battingTeam + ' · ' + (chosenOver ? 'Over ' + chosenOver : selected ? 'Pinned through over ' + through + ' · Tap Last 3 overs to follow live' : 'Following through over ' + through) + '</small>' + wrap('<select id="shotBatter" aria-label="Batter"><option value="">All batters</option>' + [...new Set(set.map(s => s.batter))].map(n => '<option ' + (shotName === n ? 'selected' : '') + '>' + n + '</option>').join('') + '</select>' + btn('Last 3 overs', 'over', 0, !chosenOver && !selected ? 'active' : '') + btn('Current', 'over', b.over, chosenOver === b.over ? 'active' : '') + '<select id=over aria-label="Choose over"><option value="0">Pick over</option>' + Array.from({
    length: b.over
  }, (_, i) => '<option value="' + (i + 1) + '" ' + (chosenOver === i + 1 ? 'selected' : '') + '>Over ' + (i + 1) + '</option>').join('') + '</select>') + '<div class=row>' + [...new Set(list.map(s => s.over))].reverse().map(n => '<span style="color:' + (document.body.classList.contains('light') ? ['#934505', '#0a5396', '#84247f'] : colors)[(through - n) % 3] + '">' + ['━', '┄', '···'][(through - n) % 3] + ' Over ' + n + '</span>').join('') + '</div>' + wheel(list, false, through) + '<p class=muted>Numbers show balls, not runs. Tap a line or choose a delivery below. Extras have no shot line. Distances are simulated.</p>' + (active ? report(active) + btn('Replay this delivery', 'ball', active.seq) : card('No deliveries for that batter in this over. Choose another over or All batters.')) + wrap(list.map(s => btn(number(s), 'shot', s.seq, s === active ? 'active' : '')).join(''));
}
function batting(set, historical = false) {
  const end = set.at(-1);
  const team = teams[end.innings - 1];
  const names = [...new Set([...set.map(b => b.batter), team[end.partner], team[end.striker]].filter(Boolean))];
  return card('<h3>Batting</h3>' + table(['Player', 'Runs', 'Balls', '4s', '6s', 'SR'], names.map(n => {
    const a = set.filter(b => b.batter === n),
      r = batTotal(a),
      f = a.filter(b => b.result !== 'Wd').length;
    return [(historical ? n : btn(n, 'player', n)) + '<small class=outcome>' + dismissal(a.find(b => b.wicket)) + '</small>', r, f, ...[4, 6].map(k => a.filter(b => b.result === k).length), f ? (100 * r / f).toFixed(1) : '—'];
  })) + row('Extras', set.at(-1).extras) + row('Total', teamScore(set.at(-1))), true);
}
function bowling(set) {
  return card('<h3>Bowling</h3>' + table(['Player', 'Overs', 'Runs', 'Wkts', 'Econ'], [...new Set(set.map(b => b.bowler))].map(n => {
    const a = set.filter(b => b.bowler === n),
      l = a.filter(b => b.legalBall).length;
    return [n, overs(l), total(a), a.filter(b => b.wicket && b.dismissal !== 'Run out').length, rate(total(a), l)];
  })), true);
}
function setting(key, title) {
  return '<label class=row>' + title + '<input type=checkbox data-pref="' + key + '" ' + (prefs[key] ? 'checked' : '') + '></label>';
}
let catalogue = [],
  results = [],
  recordMode = 'Live',
  teamA = firstCode,
  teamB = secondCode,
  oldest = false,
  query = '',
  season = 'all';
const favourites = get('favouriteTeams', []);
const follows = get('follows', {});
const fixtureLabel = id => fixtures[id].join(' v ');
const keyFor = b => b.matchId + '-' + b.game;
const scorePair = b => fixtures[b.matchId][0] + ' ' + (b.firstScore?.join('/') || b.target - 1) + ' · ' + fixtures[b.matchId][1] + ' ' + teamScore(b);
function outcome(b) {
  const [a, c] = fixtures[b.matchId];
  return b.runs >= b.target ? c + ' won by ' + (10 - b.wickets) + ' wkts' : b.runs === b.target - 1 ? 'Tie' : a + ' won by ' + (b.target - 1 - b.runs) + ' runs';
}
function tileList(full = false) {
  return catalogue.map(({
    id,
    latest: b
  }) => {
    const key = keyFor(b),
      pref = follows[key];
    return '<div class="fixture ' + (id === room ? 'current' : '') + '">' + btn(fixtureLabel(id) + ' <small>' + (b.finished ? 'FT' : b.battingTeam + ' ' + teamScore(b) + ' (' + b.overs + ')') + '</small>', 'switch', id) + (full ? '<small>' + venue[id] + ' · Demo ' + b.game + '</small>' + (b.finished ? outcome(b) : btn(pref ? 'Following ✓' : 'Follow', 'follow', key) + (pref ? ['Wickets', 'Results'].map(k => btn(k + (pref[k] ? ' ✓' : ' off'), 'alertPref', key + ',' + k)).join('') : '')) : '') + '</div>';
  }).join('');
}
function updateSelector() {
  const holder = $('selector');
  const x = holder.scrollLeft;
  patchChildren(holder, tileList());
  holder.scrollLeft = x;
}
let busyList = false;
async function refreshList(initial = false) {
  if (busyList) return;
  busyList = true;
  try {
    const response = await api('/api/matches');
    const list = response.matches;
    if (response.tutorialOnly && !params.has('tutorial')) {
      document.querySelector('main').hidden = true;
      $('tour').close();
      if (!get('tourSeen', false)) {
        location.replace('/?tutorial=1');
        return;
      }
      if (!$('emptyLive')) {
        const box = document.createElement('section');
        box.id = 'emptyLive';
        box.className = 'card';
        box.innerHTML = '<h1>Krikbuzz Live</h1><p>No live matches or confirmed fixtures right now.</p><a href="/?tutorial=1">Help · Explore the demo</a>';
        document.body.append(box);
      }
      return;
    }
    catalogue = rankMatches(list, get('recentMatch', null), favourites);
    if (initial && !params.has('tutorial') && !params.has('match') && !history.state?.savedGame && catalogue[0].id !== room) {
      location.replace('/?match=' + catalogue[0].id);
      return;
    }
    const mine = list.find(x => x.id === room);
    if (mine && !mine.latest.finished) save('recentMatch', {
      id: room,
      game: mine.game
    });
    updateSelector();
    const resultKey=list.map(m=>m.id+'-'+m.game+'-'+m.latest.finished).join('/')
    if(resultKey!==lastResultKey){lastResultKey=resultKey;fetchRecords()}
    if (page === 'Matches' && recordMode === 'Live' && $('liveCards')) patchChildren($('liveCards'), tileList(true));
    for (const m of list) {
      const k = Object.keys(follows).find(key => key.startsWith(m.id + '-') && !follows[key].done);
      if (!k) continue;
      const pref = follows[k];
      if (pref.seq >= m.latest.seq) continue;
      const data = await api('/api/matches/' + m.id + '/balls?since=' + pref.seq + '&limit=256');
      for (const b of data.balls) {
        if (keyFor(b) !== k) {
          pref.done = true;
          break;
        }
        pref.seq = b.seq;
        if (b.finished) {
          pref.done = true;
          if (pref.Results) notice(outcome(b) + ' · ' + scorePair(b));
        } else if (b.wicket && pref.Wickets) notice('Wicket · ' + fixtureLabel(m.id) + ' · ' + b.batter + ' · ' + teamScore(b));
      }
      save('follows', follows);
    }
  } catch {
    if (initial) $('selector').textContent = 'Match list unavailable';
  } finally {
    busyList = false;
  }
}
let recordsError=false, lastResultKey;
async function fetchRecords() {
  try {
    results = (await api('/api/records')).results;
    recordsError=false;
    if($('homeTable'))patchChildren($('homeTable'),standingsCard(true))
    if (['Records', 'Matches'].includes(page)) render();
  } catch {
    recordsError=true;lastResultKey=null;if(page!=='Live')notice('Reconnect to load completed matches.');
  }
}
function matchHub() {
  const tabs = ['Live', 'Upcoming', 'Results', 'Season'];
  const head = page === 'Matches' ? wrap(tabs.map(k => btn(k, 'matchMode', k, recordMode === k ? 'active' : '')).join('')) : '';
  if (page === 'Matches' && recordMode === 'Live') return head + '<h3>All matches · Demo T20</h3><div id="liveCards">' + tileList(true) + '</div><h3>Favourite teams</h3>' + wrap(Object.keys(names).map(t => btn((favourites.includes(t) ? '★ ' : '☆ ') + names[t], 'fav', t)).join('')) + archiveList();
  if (page === 'Matches' && recordMode === 'Upcoming') return head + card('No confirmed fixtures. Demo games restart automatically.');
  const seasons = [...new Set(results.map(b => Math.ceil(b.game / 10)))].sort((a, b) => b - a);
  const current = Math.max(1, ...catalogue.map(m => Math.ceil(m.game / 10)));
  const pick = (id, val, caption, entries) => '<select aria-label="' + caption + '" id="' + id + '"><option value="all">' + caption + '</option>' + entries.map(([k, v]) => '<option value="' + k + '" ' + (String(k) === val ? 'selected' : '') + '>' + v + '</option>').join('') + '</select>';
  const scoped = page === 'Matches' && recordMode === 'Season';
  const subset = results.filter(b => scoped ? Math.ceil(b.game / 10) === current : season === 'all' || Math.ceil(b.game / 10) === +season);
  const filtered = subset.filter(b => [teamA, teamB].every(t => t === 'all' || fixtures[b.matchId].includes(t)) && [...fixtures[b.matchId], ...fixtures[b.matchId].map(t => names[t]), venue[b.matchId], 'Game ' + b.game].join(' ').toLowerCase().includes(query.toLowerCase()));
  const form = teamA === 'all' ? [] : filtered.slice(0, 5).map(b => outcome(b) === 'Tie' ? 'T' : outcome(b).startsWith(teamA + ' ') ? 'W' : 'L');
  const scores = filtered.flatMap(b => [b.runs, b.target - 1]);
  const options = Object.entries(names);
  return head + (scoped ? standingsCard() : '') + '<div class="filters">' + pick('teamA', teamA, 'All teams', options) + pick('teamB', teamB, 'Any opponent', options.filter(([k]) => k !== teamA)) + (scoped ? '' : pick('season', season, 'All seasons', seasons.map(k => [k, 'Season ' + k]))) + btn(oldest ? 'Oldest first' : 'Newest first', 'order') + '</div><form id="findGames"><input aria-label="Search results" placeholder="Team, venue or game" value="' + esc(query) + '"><button>Search</button></form>' + (filtered.length ? card('<b>' + filtered.length + ' games</b> · High ' + Math.max(...scores) + ' · Low ' + Math.min(...scores) + (form.length ? '<p>' + teamA + ' · Latest first · ' + form.join(' · ') + '</p>' : '') + ['runs', 'wkts'].map(unit => filtered.filter(b => outcome(b).endsWith(unit)).sort((a, b) => parseInt(outcome(b).split(' ')[3]) - parseInt(outcome(a).split(' ')[3])).slice(0, 1).map(b => '<p>Biggest margin · ' + outcome(b) + '</p>').join('')).join('')) : '<p>No completed matches for these filters yet.</p>') + (oldest ? filtered.reverse() : filtered).map(b => card('<small>' + venue[b.matchId] + ' · Game ' + b.game + ' · ' + new Date(b.at).toLocaleDateString() + '</small><h3>' + scorePair(b) + '</h3>' + outcome(b) + ' ' + btn('Replay', 'record', keyFor(b)))).join('') + '<small>Simulated T20 · latest 100 completed games per fixture</small>';
}
document.addEventListener('change', e => {
  const {
    id,
    value
  } = e.target;
  if(id==='language'){prefs.language=value;save('prefs',prefs);window.speechSynthesis?.cancel();render();return}
  if (id === 'voice' || id === 'voiceRate') {
    prefs[id] = id === 'voice' ? value : Number(value);
    save('prefs', prefs);
    return;
  }
  if (id === 'teamA') {
    teamA = value;
    if (teamB === value) teamB = 'all';
  } else if (id === 'teamB') teamB = value;else if (id === 'season') season = value;else return;
  render();
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'findGames') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  query = e.target.querySelector('input').value.trim();
  render();
}, true);
function distribution(set) {
  const end=set.at(-1)
  const categories=['Singles','Twos','Fours','Sixes','Extras']
  const colours=['#14765a','#ffad24','#216bda','#8741c7','#de375d']
  const values=[1,2,4,6].map(r=>r*set.filter(b=>b.batRuns===r).length)
  values.push(end.extras)
  let pos=0
  const segments=values.map((value,i)=>{
    const start=pos
    pos+=value*100/Math.max(1,end.runs)
    return colours[i]+' '+start+'% '+pos+'%'
  })
  const fill=end.runs?'conic-gradient('+segments.join(',')+')':'var(--border)'
  const legend=values.map((value,i)=>row('<i style="background:'+colours[i]+'"></i>'+categories[i],value)).join('')
  return '<div class="distribution"><div class="donut" style="background:'+fill+'"><b>'+end.runs+'<small>Runs</small></b></div><div>'+legend+'</div></div>'
}
function breakdown(set) {
  const groups = overGroups(set).reverse();
  const high = Math.max(...groups.map(g => total(g)), 1);
  const counts = [0, 1, 2, 4, 6].map(n => [n === 0 ? 'Dots' : n + 's', set.filter(b => b.legalBall && !b.wicket && b.batRuns === n).length]);
  const bars = groups.map(g => btn('<span>' + g[0].over + '</span><span class="overBar" style="width:' + 100 * total(g) / high + '%"></span><b>' + total(g) + '</b>', 'ball', g.at(-1).seq, 'line')).join('');
  return card('<h3>Run distribution</h3>' + distribution(set) + '<small>Delivery counts</small>' + table(counts.map(x => x[0]), [counts.map(x => x[1])]) + '<p>Extras · ' + set.at(-1).extras + '</p>') + card('<h3>Runs per over</h3>' + bars) + bowling(set);
}
function moments(set) {
  const events = [];
  for (const b of set) {
    const label = b.wicket ? 'Wicket · ' + b.batter : b.legalBall && b.legal === 36 ? 'Powerplay' : Math.floor(b.runs / 50) > Math.floor((b.runs - b.added) / 50) ? Math.floor(b.runs / 50) * 50 + ' up' : null;
    if (label) events.push(btn(b.label + ' · ' + label + ' · ' + teamScore(b), 'ball', b.seq, 'line'));
  }
  return '<section class="journey"><h3>Match timeline</h3><div>'+(events.reverse().join('')||'Milestones will appear here.')+'</div></section>';
}
function homeView(b,set,lastOver){
  const recent = overGroups(set).slice(0,3).map(group =>
    '<div class="overRow"><b>Ov '+group[0].over+'</b>'+ballButtons(group,'ball')+
    '<strong>'+total(group)+'</strong></div>').join('')
  const pair = set.slice(set.findLastIndex(x=>x.wicket)+1)
  const partnership = b.inningsEnd ? 'Innings complete' :
    'Partnership · '+total(pair)+' off '+pair.filter(x=>x.legalBall).length
  const last = b.wicket?'Wicket':b.freeHit?'Free hit next':b.result==='Wd'?'Wide':b.result==='Nb'?'No-ball':b.added+' run'+(b.added===1?'':'s')
  const status = 'Over '+b.over+' · '+total(lastOver)+' runs'
  const performance = '<section class="pitchPanel">'+
    '<div class="pitchHead"><strong>At the crease</strong>'+link('Scorecard','Scorecard ›')+'</div>'+
    figures(b,set)+'<div class="stand">'+link('Partnerships',partnership)+link('Shots','Shot map ›')+'</div></section>'
  const deliveries = card('<div class="row"><h3>Recent overs</h3>'+link('Overs','All overs ›')+'</div>'+recent)
  const calls = card('<div class="row"><h3>Live commentary</h3>'+btn(prefs.audio?'Mute':'Listen','audio')+'</div>'+
    '<div class="overTitle">'+status+' · Last ball '+last+'</div>'+detailed(set.slice(-3).reverse())+link('Commentary','All commentary →'))
  const info=card('<h3>Match information</h3>'+row('Ground',venue[room])+row('Format','Simulated T20')+
    row('Batting first',firstTeam)+link('Info','Playing XI, bench and staff'))
  return '<div class="homegrid"><div class="score-zone">'+ground(b)+
    (prefs.simple?'<p class="situation">'+situation(b)+'</p>':'')+shortcuts()+'</div>'+
    '<div class="data-zone">'+performance+
    '<div class="quick">'+link('Stats','Runs graph')+menu('Replay|Highlights')+'</div>'+deliveries+'</div>'+
    '<div class="feed-zone"><section id="chance" class="chance">'+probability(b)+'</section>'+
    '<div id="homeTable">'+standingsCard(true)+'</div>'+calls+moments(set)+
    '<div id="previousResult">'+previousResult()+'</div>'+info+'</div></div>'
}
function seasonNumber(){
  return Math.max(1,...catalogue.map(m=>Math.ceil(m.game/10)))
}
function standingsCard(preview=false){
  const current=seasonNumber()
  const games=results.filter(b=>Math.ceil(b.game/10)===current)
  const teamsInSeason=[...new Set(catalogue.flatMap(m=>fixtures[m.id]))]
  const rows=teamsInSeason.map(code=>{
    const played=games.filter(b=>fixtures[b.matchId].includes(code))
    const wins=played.filter(b=>outcome(b).startsWith(code+' ')).length
    const ties=played.filter(b=>outcome(b)==='Tie').length
    return [code,played.length,wins,played.length-wins-ties,ties,2*wins+ties]
  }).sort((a,b)=>b[5]-a[5]||b[2]-a[2]||a[0].localeCompare(b[0]))
  const body=rows.map(([code,...stats])=>'<tr><th scope="row"><i class="teamDot '+code+'"></i>'+code+'</th>'+
      stats.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')
  return '<section class="league"><div class="row"><h3>Points table</h3>'+
    (preview?btn('Season ›','seasonHome'):'')+'</div><small>Demo T20 · Season '+current+'</small>'+
    '<table aria-label="Season points"><thead><tr><th>Team</th><th>P</th><th>W</th><th>L</th><th>T</th><th>Pts</th></tr></thead><tbody>'+
    body+'</tbody></table><small>'+(recordsError?'Standings unavailable offline.':games.length?'Win 2 pts · Tie 1 pt · Loss 0 pts':'Waiting for the first result this season.')+'</small></section>'
}
function commentaryPanel(tabs,available){
  const rows=available
  const filters=['All','Over summary','Key moments','Wickets','Boundaries']
  const controls=page==='Commentary'?'<div class="callTabs">'+filters.map(k=>
    btn(k==='All'?'Ball by ball':k,'filter',k,filter===k?'active':'')).join('')+
    btn(prefs.audio?'Mute':'Listen','audio')+'</div>':link('Summary')
  if(filter==='Over summary')return tabs+controls+overView(rows)
  if(filter==='Key moments')return tabs+controls+moments(rows)
  const shown=rows.filter(b=>page==='Highlights'?b.wicket||b.added>=4:
    filter==='All'||(filter==='Boundaries'?b.batRuns>=4:b.wicket))
  return tabs+controls+(shown.length?detailed(shown.reverse()):card('No matching deliveries yet.'))
}

function panel(b) {
  const set = innings(),
    lastOver = set.filter(s => s.over === b.over);
  const score = '<div class=summary>' + b.battingTeam + ' ' + teamScore(b) + ' · ' + b.overs + ' overs</div>';
  const available = inningsFilter && innings(inningsFilter).length ? innings(inningsFilter) : set;
  const tabs = wrap(btn(firstCode, 'innings', 1, available[0].innings === 1 ? 'active' : '') + (b.innings === 2 ? btn(secondCode, 'innings', 2, available[0].innings === 2 ? 'active' : '') : ''));
  if(page==='Live')return homeView(b,set,lastOver)
  switch (page) {
    case 'Scorecard':
      return tabs + batting(available) + bowling(available) + '<details><summary>All deliveries · select to replay</summary>' + lines(available.slice().reverse()) + '</details>' + card('<h3>Fall of wickets</h3>' + available.filter(s => s.wicket).map(s => btn(s.batter + ' · ' + s.label + ' · ' + teamScore(s), 'ball', s.seq, 'line')).join(''));
    case 'Shots':
      return tabs + shotPage(available, available.at(-1));
    case 'Player':
      return tabs + card('<h2>' + player + '</h2>' + row('Runs', batTotal(available.filter(s => s.batter === player))) + '<p>Tap any delivery to replay it.</p>') + lines(available.filter(s => s.batter === player).reverse());
    case 'Commentary':
    case 'Highlights': return commentaryPanel(tabs,available)
    case 'Replay':
      {
        const track = replaySet();
        const i = Math.max(0, track.findIndex(s => s.seq === selected)),
          s = track[i];
        return '<div class=archive-label>REPLAY · GAME ' + s.game + ' · INNINGS ' + s.innings + '</div>' + (archive.length ? oldCard(track) : '') + report(s) + '<input type=range aria-label="Replay position" min=0 max="' + (track.length - 1) + '" value="' + i + '" id=scrub>' + wrap(btn('Previous', 'move', -1) + btn(replayTimer ? 'Pause' : 'Play', 'play') + btn('Next', 'move', 1)) + wrap([1, 2, 4].map(n => btn(n + '×', 'speed', n, n === speed ? 'active' : '')).join('') + link('Live', 'Jump to live')) + (archive.length ? summaryBox(track.filter(x => x.innings === s.innings)) : '');
      }
    case 'Stats':
      return tabs + runGraph(available) + breakdown(available);
    case 'Overs':
      return tabs + wrap(menu('Stats|Commentary')) + overView(available);
    case 'Partnerships':
      return tabs + [...new Set(available.map(s => s.wickets - Number(s.wicket)))].reverse().map(n => {
        const q = available.filter(s => s.wickets - Number(s.wicket) === n);
        return card('<small>Stand ' + (n + 1) + '</small><h3>' + [...new Set(q.map(s => s.batter))].join(' & ') + '</h3>' + row(total(q) + ' runs', q.filter(s => s.legalBall).length + ' balls'));
      }).join('');
    case 'Summary':
      return tabs + summaryBox(available) + card('<h2>' + available[0].battingTeam + ' · ' + teamScore(available.at(-1)) + '</h2>' + row('First 6 overs', teamScore(available.filter(s => s.over <= 6).at(-1))) + row('Boundaries', available.filter(s => s.added >= 4).length) + row('Last 12 deliveries', total(available.slice(-12)) + ' runs'), true) + link('Highlights');
    case 'Matches':
    case 'Records':
      return matchHub();
    case 'Info':
      return squadView() + card('T20 · ' + firstTeam + ' bat first. Each team gets up to 120 legal deliveries. The demo restarts automatically.') + link('Help');
    case 'Catch up':
      return catchSummary() + link('Live', 'Back to live') + lines(recovered);
    case 'Centre':
      return group('Follow', 'Live|Scorecard|Commentary|Info') + group('Explore', 'Shots|Stats|Overs|Partnerships|Replay|Highlights|Summary|Matches') + group('Fans', 'Fan chat|Ask the Match|Predictions|Leaderboard|Activity') + group('Your app', 'Settings|Help|Profile') + (recovered.length ? link('Catch up') : '');
    case 'Help':
      return btn('Replay welcome tour', 'tour') + card('<h3>Follow your first match</h3><p>The first number is runs. The second is wickets lost. At 10 wickets the innings ends.</p><p>17.2 means 17 complete overs and 2 legal deliveries. Each over has 6 legal deliveries. Wides and no-balls add a run without using a ball.</p><p>The star marks the batter due to face the next delivery. 60 (39) means 60 runs from 39 balls.</p><p>Bowling 1/33 means one wicket for 33 runs.</p>', true) + card('<p>CRR is runs scored per over. RRR is runs needed per remaining over to win. Strike rate (SR) is runs per 100 balls. Economy is runs conceded per over.</p>') + link('Shots', 'Try the shot map');
    case 'Settings':
      return card('<h2>Appearance</h2><div class="wrap">' + ['Dark', 'Light', 'Device'].map(t => btn(t, 'theme', t, (prefs.theme || 'Light') === t ? 'primary' : '')).join('') + '</div><label>Stadium size<select id="density">' + ['Compact', 'Full', 'Text only'].map(t => '<option ' + (t === (prefs.plain ? 'Text only' : prefs.density || 'Compact') ? 'selected' : '') + '>' + t + '</option>').join('') + '</select></label>' + setting('still', 'Reduce motion') + '<small>Device motion preferences always take priority.</small>') + card('<h2>Match preferences</h2>' + languagePicker() + setting('simple', 'Simple mode · expanded labels') + setting('large', 'Larger text') + setting('audio', 'Read commentary aloud') + setting('eventsOnly', 'Speak boundaries, wickets and innings endings only') + '<label>Speech speed <select id="voiceRate">' + [0.75, 1, 1.25, 1.5].map(n => '<option ' + ((prefs.voiceRate || 1) === n ? 'selected' : '') + ' value="' + n + '">' + n + '×</option>').join('') + '</select></label>' + '<label>English voice <select id="voice"><option value="">Device default</option>' + (window.speechSynthesis?.getVoices() || []).filter(v => v.lang.startsWith('en')).map(v => '<option value="' + esc(v.voiceURI) + '" ' + (prefs.voice === v.voiceURI ? 'selected' : '') + '>' + esc(v.name) + '</option>').join('') + '</select></label>' + setting('alerts', 'Wicket alerts while open') + btn('Turn device push on / off', 'push')) + wrap(btn('Replay tour', 'tour') + link('Help', 'Cricket guide'));
    case 'Profile':
    case 'Sign up':
      return (session ? card('<h2>' + esc(session.user.name) + '</h2>' + esc(session.user.email) + ' · ' + session.user.role + wrap(btn('Sign out', 'logout') + link('Activity') + (session.user.role === 'admin' ? link('Admin') : ''))) : card('<form id=auth>' + (page === 'Sign up' ? '<label>Name<input name=name required maxlength=40></label>' : '') + '<label>Email<input type=email name=email required></label><label>Password<input type=password name=password required minlength=8 maxlength=128 placeholder="8 or more characters"></label><button class=primary>' + (page === 'Sign up' ? 'Create account' : 'Sign in') + '</button></form>' + wrap(page === 'Sign up' ? link('Profile', 'Already registered?') : link('Sign up', 'Create account')))) + wrap(menu('Settings|Help|Live'));
    case 'Admin':
      return session?.user.role === 'admin' ? card(btn('Simulate one delivery', 'simulate')) : 'Admins only';
    case 'Fan chat':
      return card('<p>Demo room · 5 messages per 10 seconds</p><small>' + (ai ? 'AI moderation configured' : 'Local word filter only') + '</small>') + (session ? '<form id=chat><input aria-label="Message" name=text maxlength=300 required placeholder="Write a message"><button class=primary>Send</button></form>' : link('Profile', 'Sign in to chat')) + chatControls() + '<div id="room">' + chatMessages() + '</div>';
    case 'Ask the Match':
      return card('Ask about either innings or a specific over. ' + (ai ? 'AI classification configured.' : 'Local score answers remain available.')) + wrap(['Top scorer?', 'Runs needed?', 'Current bowler?', 'Last ball?', 'Total sixes?', 'Wickets remaining?', 'Who took the most wickets?', ...(b.over > 1 ? ['Sixes in the last over?'] : []), ...(b.innings === 2 ? ['First innings top scorer?'] : []), b.batter + ' runs?'].map(q => btn(q, 'ask', q)).join('')) + '<form id=ask><input name=question aria-label="Question" placeholder="Quick match-stat question" required maxlength=300><button class=primary>Ask stats</button></form>' + '<div id=answers>' + convo.map(c => card('<small>' + esc(c.q) + '</small><p>' + esc(c.a) + '</p>' + link('Scorecard', 'View scorecard') + (c.seq ? btn('View ball #' + c.seq, 'ball', c.seq) : ''), true)).join('') + '</div>' + card('<h3>Ask Krikbuzz AI</h3><p>Chat with the match assistant about the game or cricket rules. Live statistics are answered from recorded match data.</p><div id=assistantAnswers>' + assistantConvo.map(c => '<div class=paper><small>You</small><p>' + esc(c.q) + '</p><small>Krikbuzz AI</small><p>' + esc(c.a) + '</p></div>').join('') + '</div><form id=assistant><input name=question aria-label="Message Krikbuzz AI" placeholder="Ask Krikbuzz AI anything about this match…" required maxlength=300><button class=primary>Send to AI</button></form>');
    case 'Leaderboard':
      return card('Free fan points · Game ' + b.game) + link('Predictions') + card(board.length ? board.map((v, i) => row(i + 1 + '. ' + esc(v.name) + ' · #' + v.uid, v.points + ' pts')).join('') : 'No entries yet.', true);
    case 'Activity':
      return (picks.length ? picks.map(p => card(row('Game ' + p.game + ' · Innings ' + p.innings + ' · Over ' + p.over, p.bucket) + row('Points', p.points === -1 ? 'Cancelled · over not played' : p.points ?? 'Pending'))).join('') : 'No entries yet.') + link('Predictions');
    case 'Predictions':
      {
        const next = nextWindow(b),
          n = next.over,
          entry = picks.find(p => p.game === next.game && p.over === n && p.innings === next.innings);
        return card('<small>FREE POINTS ONLY</small><h2>Over ' + b.over + ' locked</h2>' + '<p>Game ' + next.game + ' · ' + (next.innings === 1 ? firstTeam : secondTeam) + ' batting · Over ' + n + '</p>' + (!session ? link('Profile', 'Sign in to participate') : entry ? 'Over ' + n + ' · ' + entry.bucket + ' saved.' : 'Select total runs for over ' + n + wrap(['0-5', '6-10', '11+'].map(k => btn(k, 'pick', [next.game, next.innings, n, k].join(','))).join(''))) + '<p class=muted>One selection per over. 10 points for the correct range, 3 for a neighbouring range. No prizes or purchases.</p>') + wrap(menu('Leaderboard|Activity'));
      }
  }
}
// Keep unchanged home controls, charts and form elements mounted.
function patchChildren(parent, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  function patch(old, next) {
    if(old.nodeName==='DETAILS'&&old.open)next.setAttribute('open','')
    if (old.isEqualNode(next)) return;
    if (old.nodeName !== next.nodeName || old.nodeType !== 1 || ['svg', 'SELECT', 'BUTTON'].includes(old.nodeName)) {
      old.replaceWith(next);
      return;
    }
    for (const name of old.getAttributeNames()) if (!next.hasAttribute(name)) old.removeAttribute(name);
    for (const {
      name,
      value
    } of next.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
    patchList(old, next);
  }
  function patchList(old, next) {
    const nodes = [...next.childNodes];
    nodes.forEach((node, i) => old.childNodes[i] ? patch(old.childNodes[i], node) : old.append(node));
    while (old.childNodes.length > nodes.length) old.lastChild.remove();
  }
  patchList(parent, template.content);
  if($('probBall'))$('probBall').value=$('probBall').getAttribute('value');
}
function render(incremental = false) {
  syncStatus();
  $('account').textContent = session ? 'Profile' : 'Sign in';
  document.body.classList.toggle('big', prefs.large);
  document.body.classList.toggle('plain', prefs.plain);
  document.body.classList.toggle('full', prefs.density === 'Full');
  document.body.classList.toggle('light', !prefs.theme || prefs.theme === 'Light' || prefs.theme === 'Device' && deviceTheme.matches);
  document.body.classList.toggle('still', !!prefs.still);
  const tabs = menu('Live|Scorecard|Commentary|Overs|Stats|Records|Info');
  if ($('tabs').dataset.current !== page) {
    $('tabs').innerHTML = tabs;
    $('tabs').dataset.current = page;
  }
  document.querySelectorAll('footer button').forEach(node => node.classList.toggle('active', page === node.dataset.page));
  const b = latest();
  const expanded = page === 'Scorecard' && document.querySelector('#content details[open]');
  const focused = document.activeElement;
  const draft = focused?.tagName === 'INPUT' ? focused.value : null;
  const focusIndex = [...$('content').querySelectorAll('button,select,input')].indexOf(focused);
  const html = !b ? '<div class=pad><h2>Waiting for the first delivery</h2>Check the connection. We’ll retry automatically.</div>' : page === 'Live' ? panel(b) : '<div class="pad secondary"><div class="row title">' + link('Live', '‹ Live') + '<h1>' + page + '</h1></div>' + (['Stats', 'Shots', 'Partnerships', 'Summary'].includes(page) ? wrap(link('Stats', 'Runs graph') + menu('Shots|Partnerships|Summary')) : '') + panel(b) + '</div>';
  const anchor = visibleDelivery();
  if (incremental && ['Live','Commentary','Overs'].includes(page)) patchChildren($('content'), html);
  else $('content').innerHTML = html;
  if (anchor) {
    const item = document.querySelector('.calls .call[data-value="' + anchor.seq + '"]');
    if (item) scrollBy(0, item.getBoundingClientRect().top - anchor.y);
  }
  updateHomeStrip();
  if (['Shots', 'Stats'].includes(page) && !incremental) remember();
  if ($('inningsReport')) fillSummary();
  document.querySelectorAll('nav button,footer button').forEach(node => {
    if (node.dataset.page === page) node.setAttribute('aria-current', 'page');else node.removeAttribute('aria-current');
  });
  restoreDrafts();
  updateMessages();
  if (expanded) document.querySelector('#content details')?.setAttribute('open', '');
  if (focusIndex >= 0 && !focused.closest('#login')) {
    const target = $('content').querySelectorAll('button,select,input')[focusIndex];
    if (target?.tagName === focused.tagName) {
      if (draft !== null && focused.form?.id === target.form?.id && focused.name === target.name && target.type !== 'checkbox') target.value = draft;
      target.focus({
        preventScroll: true
      });
    }
  }
}
function stop() {
  clearInterval(replayTimer);
  replayTimer = null;
}
function go(name, seq = 0, person = '') {
  if (name === 'Profile' && !session || name === 'Sign up') {
    login(name === 'Sign up');
    return;
  }
  remember();
  if (page !== name) history.pushState({
    page: name
  }, '', '#' + encodeURIComponent(name));
  window.speechSynthesis?.cancel();
  readingAt = 0;
  if (name === 'Stats') graphSeq = 0;
  if (name === 'Matches' || name === 'Records') {
    recordMode = name === 'Matches' ? 'Live' : 'Records';
    teamA = name === 'Matches' ? 'all' : firstCode;
    teamB = name === 'Matches' ? 'all' : secondCode;
    query = '';
    season = 'all';
    oldest = false;
    loadGames();
    fetchRecords();
  }
  if (name === 'Player') {
    player = person;
    inningsFilter = balls.find(b => b.batter === person)?.innings || 0;
  }
  if (name === 'Replay') {
    if (!seq || balls.some(b => b.seq === seq)) archive = [];
    selected = seq || latest()?.seq;
  }
  stop();
  page = name;
  filter = 'All';
  if (name !== 'Player') inningsFilter = 0;
  if (name === 'Catch up') unread = 0;
  if (name === 'Replay' && !selected) selected = latest()?.seq;
  if (name === 'Shots') {
    chosenOver = 0;
    shotName = '';
    selected = 0;
    pinnedThrough = 0;
  }
  if (['Leaderboard', 'Activity', 'Predictions'].includes(page)) fanData().catch(e => notice(e.message));
  render();
  window.scrollTo(0, 0);
  remember();
}
function move(n) {
  const track = replaySet();
  const pos = track.findIndex(s => s.seq === selected);
  selected = track[Math.max(0, Math.min(track.length - 1, pos + n))].seq;
  if (selected === track.at(-1).seq) stop();
  render();
}
function play() {
  if (selected === replaySet().at(-1).seq) selected = replaySet()[0].seq;
  replayTimer = setInterval(() => move(1), 1600 / speed);
  render();
}
async function ask(q) {
  const before = latest();
  const r = await api('ask', {
    question: q
  });
  if (before.game !== latest().game || before.innings !== latest().innings) return notice('Innings changed. Please ask again.');
  convo.unshift({
    q,
    a: r.answer,
    seq: Number(r.answer.match(/#(\d+)/)?.[1])
  });
  if (page === 'Ask the Match') render();
}
async function askAssistant(q) {
  const r = await api('assistant', { question: q, conversation: assistantConvo.slice(-4).map(c => ({ question: c.q, answer: c.a })) });
  assistantConvo.push({ q, a: r.answer });
  assistantConvo = assistantConvo.slice(-8);
  if (page === 'Ask the Match') render();
}
document.addEventListener('click', async e => {
  const target = e.target.closest('button,[data-shot]');
  if (!target) return;
  const {
    action,
    value,
    page: name,
    shot
  } = target.dataset;
  if (name) {
    go(name);
    return;
  }
  if (shot) {
    if (page !== 'Shots') go('Shots');
    selected = +shot;
    pinShot();
    render();
    return;
  }
  if (!action) return;
  e.preventDefault();
  try {
    switch (action) {
      case 'switch':
        if (value === room) go('Live');else location.assign('/?match=' + value);
        return;
      case 'record':
        {
          const [which, game] = value.split('-');
          if (which === room) await loadArchive(+game);else location.assign('/?match=' + which + '&replay=' + game);
          return;
        }
      case 'fav':
        {
          const i = favourites.indexOf(value);
          if (i < 0) favourites.push(value);else favourites.splice(i, 1);
          save('favouriteTeams', favourites);
          refreshList();
          render();
          return;
        }
      case 'follow':
        {
          if (follows[value]) delete follows[value];else follows[value] = {
            Wickets: true,
            Results: true,
            seq: catalogue.find(m => keyFor(m.latest) === value).latest.seq
          };
          save('follows', follows);
          render();
          await syncFollowPush(value.split(',')[0]);
          return;
        }
      case 'alertPref':
        {
          const [key, type] = value.split(',');
          follows[key][type] = !follows[key][type];
          save('follows', follows);
          render();
          await syncFollowPush(value.split(',')[0]);
          return;
        }
      case 'seasonHome':
        go('Matches');recordMode='Season';render();return;
      case 'matchMode':
        recordMode = value;
        render();
        return;
      case 'order':
        oldest = !oldest;
        render();
        return;
      case 'probLive':inspectSeq=0;refreshEstimate();return;
      case 'prob':
        pollMode = value === 'fans';
        if (pollMode) loadVotes();
        render(true);
        return;
      case 'vote':
        {
          const [game, team] = value.split(',');
          const result = await api('vote', {
            game: Number(game),
            team
          });
          voteUpdate(result);
          notice('Vote counted · ' + (team === 'IND' ? secondCode : firstCode));
          return;
        }
      case 'point':
        inspectDelivery(+value);
        return;
      case 'tail':
        graphSeq = 0;
        inningsFilter = 0;
        render();
        remember();
        return;
      case 'squad':
        squadIndex = +value;
        render();
        remember();
        return;
      case 'section':
        section = +value;
        render();
        remember();
        return;
      case 'push':
        await pushToggle();
        return;
      case 'dismiss':
        $('login').close();
        return;
      case 'signin':
        login(false);
        return;
      case 'register':
        login(true);
        return;
      case 'pauseChat':
        pauseChat();
        return;
      case 'archive':
        await loadArchive(+value);
        return;
      case 'older':
        await loadGames(+value);
        return;
      case 'tour':
        openTour();
        return;
      case 'theme':
        prefs.theme = value;
        save('prefs', prefs);
        break;
      case 'mode':
        prefs.simple = !prefs.simple;
        save('prefs', prefs);
        notice(prefs.simple ? 'Simple mode · full labels' : 'Advanced mode · shorter labels');
        break;
      case 'audio':
        prefs.audio = !prefs.audio;
        save('prefs', prefs);
        if (prefs.audio) say(narrate(latest()));else window.speechSynthesis?.cancel();
        break;
      case 'ball':
        if (page === 'Replay' && archive.some(b => b.seq === +value)) {
          selected = +value;
          stop();
          render();
          return;
        }
        const old = recovered.find(s => s.seq === +value);
        if (old && old.game !== latest().game) await loadArchive(old.game, true, +value);else go('Replay', +value);
        return;
      case 'move':
        move(+value);
        return;
      case 'speed':
        speed = +value;
        if (replayTimer) {
          stop();
          play();
        }
        break;
      case 'play':
        if (replayTimer) stop();else play();
        break;
      case 'over':
        chosenOver = +value;
        if (chosenOver) inningsFilter = inningsFilter || latest().innings;
        selected = 0;
        pinnedThrough = 0;
        break;
      case 'shot':
        selected = +value;
        pinShot();
        break;
      case 'innings':
        graphSeq = 0;
        inningsFilter = +value;
        chosenOver = 0;
        selected = 0;
        pinnedThrough = 0;
        shotName = '';
        readingAt = 0;
        break;
      case 'filter':
        readingAt = 0;
        filter = value;
        break;
      case 'player':
        go('Player', 0, value);
        return;
      case 'logout':
        await api('/api/auth/logout', {});
        poll = null;
        pollMode = false;
        session = null;
        save('session', null);
        picks = [];
        go('Live');
        return;
      case 'simulate':
        await api('simulate', {});
        break;
      case 'pick':
        {
          const [game, innings, over, bucket] = value.split(',');
          await api('predictions', {
            game: +game,
            innings: +innings,
            over: +over,
            bucket
          });
          await fanData();
          break;
        }
      case 'ask':
        await ask(value);
        return;
      case 'voice':
        {
          const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!Voice) {
            notice('Voice input unavailable. Type a question instead.');
            return;
          }
          const rec = new Voice();
          rec.lang = 'en-IN';
          rec.onresult = r => ask(r.results[0][0].transcript).catch(e => notice(e.message));
          rec.onerror = e => {
            const reason = {
              'not-allowed':'Allow microphone access in browser settings and retry on HTTPS.',
              'service-not-allowed':'Speech recognition is disabled by this browser.',
              'no-speech':'No speech detected. Tap Speak and say your question again.',
              'audio-capture':'Microphone unavailable. Close other recording apps and retry.',
              network:'Speech service unavailable. Check your connection or type the question.',
              'language-not-supported':'English voice recognition is unavailable on this device.'
            }
            notice(reason[e.error] || 'Voice input interrupted. Type your question or retry.')
          };
          rec.start();
          notice('Listening…');
          return;
        }
    }
    render();
  } catch (err) {
    notice(err.message);
  }
});
document.addEventListener('change', e => {
  const node = e.target;
  if (node.id === 'graphOver') {
    inspectDelivery(Number(node.value));
    return;
  }
  if (node.id === 'density') {
    prefs.plain = node.value === 'Text only';
    prefs.density = prefs.plain ? 'Compact' : node.value;
    save('prefs', prefs);
    render();
  }
  if (node.dataset.pref) {
    prefs[node.dataset.pref] = node.checked;
    save('prefs', prefs);
    render();
  }
  if (node.id === 'shotBatter') {
    shotName = node.value;
    selected = 0;
    pinnedThrough = 0;
    inningsFilter = inningsFilter || latest().innings;
    render();
  }
  if (node.id === 'over') {
    inningsFilter = inningsFilter || latest().innings;
    chosenOver = +node.value;
    selected = 0;
    pinnedThrough = 0;
    render();
  }
  if (node.id === 'scrub') {
    selected = replaySet()[+node.value].seq;
    render();
  }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target,
    body = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'authBox') {
      const result = await api('/api/auth/' + $('login').dataset.mode, body);
      session = result;
      loadVotes();
      save('session', session);
      $('login').close();
      render();
      fanData().catch(() => {});
      notice('Signed in · ' + session.user.name);
      return;
    }
    if (form.id === 'auth') {
      session = await api('/api/auth/' + (page === 'Sign up' ? 'signup' : 'login'), body);
      save('session', session);
      go('Profile');
      notice('Signed in · ' + session.user.name);
    }
    if (form.id === 'ask') {
      await ask(body.question);
      if (sessionStorage.getItem(draftKey('ask')) === body.question) {
        sessionStorage.removeItem(draftKey('ask'));
        if ($('ask')) $('ask').reset();
      }
    }
    if (form.id === 'assistant') {
      await askAssistant(body.question);
      if ($('assistant')) $('assistant').reset();
    }
    if (form.id === 'chat') {
      await api('chat', body);
      const input = document.querySelector('#chat input');
      if (sessionStorage.getItem(draftKey('chat')) === body.text) {
        sessionStorage.removeItem(draftKey('chat'));
        if (input && input.value === body.text) input.value = '';
      }
    }
  } catch (err) {
    if (form.id === 'authBox') $('authError').textContent = err.message;else notice(err.message);
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const deviceTheme = matchMedia('(prefers-color-scheme: light)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
deviceTheme.addEventListener('change', () => {
  if (prefs.theme === 'Device') render();
});
// Only new live events get motion. Replayed deliveries never trigger a celebration.
function showEvent(ball) {
  if (page !== 'Live' || $('tour').open) return;
  const label = ball.finished ? 'Full time' : ball.inningsEnd ? 'Innings break' : ball.wicket ? 'Wicket' : ball.batRuns === 6 ? 'Six' : ball.batRuns === 4 ? 'Four' : ball.overEnd ? 'Over complete' : '';
  if (!label) return;
  $('announce').textContent = label + ' · ' + ball.battingTeam + ' ' + teamScore(ball);
  if (prefs.still || reduced.matches || prefs.plain) return;
  const field = document.querySelector('.ground');
  if (!field) return;
  const badge = document.createElement('span');
  badge.className = 'event' + (ball.wicket ? ' wicket' : '');
  badge.textContent = label;
  badge.setAttribute('aria-hidden', 'true');
  field.append(badge);
  setTimeout(() => badge.remove(), 1500);
}
const lessons = [['#selector', 'Choose your match', 'Swipe the demo scores. Tap a match to switch. Follow several games from Matches.'], ['.ground', 'Read the score', '166/1 means 166 runs and one wicket lost. The centre shows the chase or first innings total.'], ['.actions', 'Join in', 'Chat with fans, ask about recorded stats, or predict the next over for points.'], ['.figures', 'Explore each ball', 'The star marks the striker. Tap the field for shot directions and delivery details.'], ['#tabs', 'Explore more features?', 'Finish here or continue to discover the graphs, records and alerts.'], ['#chance', 'Two views', 'Compare the simulated estimate with fan opinion. Each account can vote once per game.'], ['#tabs', 'Commentary and Overs', 'Read a delivery, listen to the call, or select an over to replay it.'], ['#tabs', 'Stats and Records', 'Slide along the runs graph. Use Records to filter results by team or season.'], ['footer', 'Follow a match', 'In Matches choose Follow and customise wickets and results. Replay this guide anytime under Help.']];
let lesson = 0;
function drawLesson() {
  const [selector, title, body] = lessons[lesson];
  document.querySelectorAll('.tourFocus').forEach(el => el.classList.remove('tourFocus'));
  const el = document.querySelector(selector);
  el?.classList.add('tourFocus');
  el?.scrollIntoView({
    block: 'center'
  });
  $('progress').textContent = 'Demo guide · ' + (lesson + 1) + ' / ' + lessons.length;
  $('lesson').innerHTML = '<h2 id="tour-title">' + title + '</h2><p>' + body + '</p>';
  $('previous').hidden = !lesson;
  $('skip').textContent = lesson === 4 ? 'End here' : 'Skip all';
  $('forward').textContent = lesson === 4 ? 'More' : lesson === lessons.length - 1 ? 'Finish' : 'Next';
}
function openTour() {
  if (page !== 'Live') go('Live');
  lesson = 0;
  drawLesson();
  $('tour').showModal();
  $('forward').focus({
    preventScroll: true
  });
}
$('forward').onclick = () => {
  if (lesson === lessons.length - 1) $('tour').close();else {
    lesson++;
    drawLesson();
  }
};
$('previous').onclick = () => {
  if (lesson) {
    lesson--;
    drawLesson();
  }
};
$('skip').onclick = () => $('tour').close();
$('tour').onclose = () => {
  save('tourSeen', true);
  if (params.has('tutorial')) location.replace('/');
  document.querySelectorAll('.tourFocus').forEach(el => el.classList.remove('tourFocus'));
  scrollTo(0, 0);
};
function pinShot() {
  const shot = balls.find(x => x.seq === selected);
  if (shot) {
    if (!chosenOver && !pinnedThrough) pinnedThrough = innings(shot.innings).at(-1).over;
    inningsFilter = shot.innings;
  }
}
if (!history.state?.page) history.replaceState({
  page: 'Live'
}, '', location.href);
const initial = history.state;
setInterval(() => refreshList(), 3000);
start().then(() => {
  if (params.get('replay') && !initial.savedGame) loadArchive(+params.get('replay'));
  if (['Matches', 'Records'].includes(initial.page)) fetchRecords();
  if (initial.page !== 'Live' && history.state?.page === initial.page) restoreLocation(initial);
});
if (!get('tourSeen', false) || params.has('tutorial')) openTour();
