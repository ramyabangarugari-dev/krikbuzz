// Every simulated player bats right-handed. Angles are clockwise from straight.
export const teams = [
  [
    'Reed',
    'Cooper',
    'Finch',
    'Hart',
    'Wood',
    'Blake',
    'Smith',
    'King',
    'Lang',
    'Miller',
    'Park',
  ],
  [
    'Aarav',
    'Dev',
    'Ravi',
    'Kiran',
    'Sahil',
    'Nikhil',
    'Arjun',
    'Surya',
    'Hari',
    'Varun',
    'Vijay',
  ],
]
const zones = [
  'Straight',
  'Long off',
  'Cover',
  'Point',
  'Third man',
  'Fine leg',
  'Square leg',
  'Midwicket',
  'Long on',
]
export const overs = (n) => Math.floor(n / 6) + '.' + (n % 6)
export const rate = (runs, n) => (n ? ((runs * 6) / n).toFixed(2) : '0.00')
function start(game, innings, target = null) {
  return {
    game,
    innings,
    target,
    legal: 0,
    runs: 0,
    wickets: 0,
    extras: 0,
    striker: 0,
    partner: 1,
    overRuns: 0,
    freeHit: false,
  }
}
export function nextState(last) {
  if (!last) return start(1, 1)
  if (last.finished) return start(last.game + 1, 1)
  if (last.inningsEnd) return start(last.game, 2, last.runs + 1)
  const {
    game,
    innings,
    target,
    legal,
    runs,
    wickets,
    extras,
    striker,
    partner,
    overRuns,
    freeHit,
  } = last
  return {
    game,
    innings,
    target,
    legal,
    runs,
    wickets,
    extras,
    striker,
    partner,
    overRuns: last.overEnd ? 0 : overRuns,
    freeHit,
  }
}
export const choices = [
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  1,
  1,
  2,
  2,
  4,
  4,
  4,
  6,
  'W',
  'Wd',
  'Nb',
  0,
  1,
  2,
  1,
  1,
  0,
  1,
]

export function deliver(last, outcome, random = Math.random) {
  const s = nextState(last)
  const batting = teams[s.innings - 1],
    fielding = teams[2 - s.innings]
  const over = Math.floor(s.legal / 6) + 1,
    number = (s.legal % 6) + 1
  const batter = batting[s.striker],
    bowler = fielding[10 - ((over - 1) % 5)]
  let result = outcome ?? choices[Math.floor(random() * choices.length)]
  if (result === 'W' && s.freeHit) result = 0
  const legalBall = result !== 'Wd' && result !== 'Nb'
  const wicket = result === 'W',
    batRuns = typeof result === 'number' ? result : 0
  const added = legalBall ? batRuns : 1
  const wasFreeHit = s.freeHit
  if (legalBall) {
    s.legal++
    s.freeHit = false
  } else {
    s.extras++
    if (result === 'Nb') s.freeHit = true
  }
  s.runs += added
  s.overRuns += added
  const dismissal = wicket
    ? ['Caught', 'Bowled', 'LBW', 'Run out'][Math.floor(random() * 4)]
    : null
  const zoneIndex = Math.floor(random() * zones.length)
  const zone =
    legalBall && !['Bowled', 'LBW'].includes(dismissal)
      ? zones[zoneIndex]
      : null
  const angle = zone ? zoneIndex * 40 + random() * 26 - 13 : null
  const distance = !zone
    ? null
    : batRuns === 6
      ? 74 + Math.floor(random() * 20)
      : batRuns === 4
        ? 70
        : Math.floor((batRuns === 0 && !wicket ? 8 : 32) + random() * 30)
  const fielder =
    zone && batRuns < 4 ? fielding[Math.floor(random() * 6)] : null
  if (wicket) {
    s.wickets++
    s.striker = s.wickets + 1
  }
  if (batRuns % 2) [s.striker, s.partner] = [s.partner, s.striker]
  const overEnd = legalBall && number === 6
  if (overEnd) [s.striker, s.partner] = [s.partner, s.striker]
  const inningsEnd =
    s.legal === 120 ||
    s.wickets === 10 ||
    (s.target !== null && s.runs >= s.target)
  const finished = inningsEnd && s.innings === 2
  const spin = [7, 8].includes(fielding.indexOf(bowler))
  const speed = Math.floor((spin ? 78 : 125) + random() * 19)
  const length = ['Full length', 'Good length', 'Short of a length'][
    Math.floor(random() * 3)
  ]
  const line = ['outside off','on middle stump','on leg stump'][Math.floor(random()*3)]
  const shot = !zone || wicket ? null : ['drive','lofted drive','cover drive','cut','late cut','glance','sweep','pull','on-drive'][zoneIndex]
  const summary = wicket
    ? dismissal === 'Caught'
      ? 'Caught by ' + fielder + ' at ' + zone
      : dismissal === 'Run out'
        ? 'Run out by ' + fielder
        : dismissal + ' · ' + bowler
    : result === 'Wd'
      ? 'Wide, one extra'
      : result === 'Nb'
        ? 'No-ball, one extra. Free hit next'
        : (batRuns === 0
            ? 'No run'
            : batRuns === 1
              ? 'Single'
              : batRuns === 2
                ? 'Two runs'
                : batRuns === 4
                  ? 'FOUR'
                  : 'SIX') +
          ' · ' +
          zone
  return {
    ...s,
    seq: (last?.seq || 0) + 1,
    type: 'ball',
    matchId: 'demo',
    at: Date.now(),
    over,
    number,
    label: over - 1 + '.' + number,
    battingTeam: s.innings === 1 ? 'AUS' : 'IND',
    batter,
    bowler,
    legalBall,
    result,
    added,
    batRuns,
    wicket,
    dismissal,
    wasFreeHit,
    line,
    shot,
    speed,
    length,
    zone,
    angle,
    distance,
    fielder,
    overEnd,
    inningsEnd,
    finished,
    overs: overs(s.legal),
    runRate: rate(s.runs, s.legal),
    commentary: bowler + ' to ' + batter + ' · ' + summary,
  }
}

// Shared with the UI. The API rechecks this under a database write lock.
export function nextWindow(b) {
  if (b.inningsEnd || b.over === 20) {
    return {
      game: b.game + Number(b.innings === 2),
      innings: b.innings === 1 ? 2 : 1,
      over: 1,
    }
  }
  return { game: b.game, innings: b.innings, over: b.over + 1 }
}
