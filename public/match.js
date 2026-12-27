// Cricket-specific views. All teams, staff and match events in this demo are fictional.
export const squads = [
  {
    name: 'Australia',
    bench: [
      ['Hayes', 'Opening batter'],
      ['Walsh', 'Wicketkeeper'],
      ['Taylor', 'All-rounder'],
      ['Gale', 'Fast bowler'],
    ],
    staff: ['Sam Nolan', 'Alex Dunn', 'Jess Wade', 'Kim Bell', 'Lee Marsh'],
  },
  {
    name: 'India',
    bench: [
      ['Ishaan', 'Opening batter'],
      ['Kabir', 'Wicketkeeper'],
      ['Manav', 'All-rounder'],
      ['Tejas', 'Spin bowler'],
    ],
    staff: ['Arun Rao', 'Neha Sen', 'Raj Das', 'Anjali Roy', 'Vinay Shah'],
  },
]
const jobs = [
  'Head coach',
  'Batting coach',
  'Bowling coach',
  'Fielding coach',
  'Physiotherapist',
]
const roles = [
  'Opener · Captain',
  'Opener',
  'Batter',
  'Wicketkeeper',
  'Batter',
  'All-rounder',
  'All-rounder',
  'Leg spin',
  'Off spin',
  'Fast bowler',
  'Fast bowler',
]
export function roster(teams, index, section) {
  const team = squads[index]
  const entries = [
    teams[index].map((n, i) => [n, roles[i]]),
    team.bench,
    team.staff.map((n, i) => [n, jobs[i]]),
  ][section]
  return (
    '<div class="squadList">' +
    entries
      .map(
        ([n, r], i) =>
          '<div><span>' +
          String(i + 1).padStart(2, '0') +
          '</span><strong>' +
          n +
          '</strong><small>' +
          r +
          '</small></div>',
      )
      .join('') +
    '</div>'
  )
}

// Use the simulator's outcome frequencies, including extras and free hits.
// A fixed seed keeps the same snapshot reproducible across phones.
export function forecast(b, choices) {
  let seed = 37378
  const draw = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return choices[Math.floor((seed / 4294967296) * choices.length)]
  }
  function finish(runs, legal, wickets, freeHit, target) {
    while (legal < 120 && wickets < 10 && runs < target) {
      const r = draw()
      if (r === 'Wd' || r === 'Nb') {
        runs++
        freeHit = freeHit || r === 'Nb'
        continue
      }
      legal++
      if (r === 'W') {
        if (!freeHit) wickets++
      } else runs += r
      freeHit = false
    }
    return runs
  }
  const count = b.finished ? 1 : 2000
  let IND = 0,
    AUS = 0,
    tie = 0
  for (let i = 0; i < count; i++) {
    const australia =
      b.innings === 1
        ? finish(b.runs, b.legal, b.wickets, b.freeHit, Infinity)
        : b.target - 1
    const india =
      b.innings === 1
        ? finish(0, 0, 0, false, australia + 1)
        : finish(b.runs, b.legal, b.wickets, b.freeHit, b.target)
    if (india > australia) IND++
    else if (india < australia) AUS++
    else tie++
  }
  return { IND, AUS, tie, total: count }
}
export function percentages(counts) {
  if (!counts?.total) return [0, 0, 0]
  const raw = [counts.IND, counts.tie || 0, counts.AUS].map(
    (n) => (100 * n) / counts.total,
  )
  const rounded = raw.map(Math.floor)
  const order = [0, 1, 2].sort(
    (i, j) => raw[j] - rounded[j] - (raw[i] - rounded[i]),
  )
  const remaining = 100 - rounded[0] - rounded[1] - rounded[2]
  for (let i = 0; i < remaining; i++) rounded[order[i]]++
  return rounded
}
export function callText(b) {
  const field = b.zone?.toLowerCase()
  if (b.wicket) {
    const why =
      b.dismissal === 'Bowled'
        ? 'Bowled! ' + b.bowler + ' gets through ' + b.batter + '’s defence.'
        : b.dismissal === 'LBW'
          ? 'LBW! ' + b.batter + ' is given out to ' + b.bowler + '.'
          : b.dismissal === 'Run out'
            ? 'Run out! ' + b.fielder + ' catches ' + b.batter + ' short.'
            : b.fielder +
              ' takes the catch at ' +
              field +
              '! ' +
              b.batter +
              ' departs.'
    return why
  }
  if (!b.legalBall)
    return b.result === 'Wd'
      ? 'Wide. An extra run and the ball must be bowled again.'
      : 'No-ball. One extra.' + (b.inningsEnd ? '' : ' Free hit coming up.')
  if(b.shot && b.line){
    const intro=b.length+' '+b.line+'. '
    const play=b.batter+' plays a '+b.shot+' towards '+field
    if(b.batRuns===6)return 'SIX! '+intro+play+' and clears the rope. A '+b.distance+' m hit.'
    if(b.batRuns===4)return 'FOUR! '+intro+play+' and finds the boundary.'
    if(!b.batRuns)return intro+play+'. '+b.fielder+' stops it. No run.'
    return intro+play+' for '+(b.batRuns===2?'two runs.':'a single.')
  }
  if (b.batRuns === 6)
    return (
      'SIX! ' +
      b.batter +
      ' clears ' +
      field +
      ' with a ' +
      b.distance +
      ' m hit.'
    )
  if (b.batRuns === 4)
    return 'FOUR! ' + b.batter + ' finds the boundary at ' + field + '.'
  if (b.batRuns === 0) return b.fielder + ' stops it at ' + field + '. No run.'
  if (b.batRuns === 2)
    return (
      'Two runs. ' +
      b.batter +
      ' sends it towards ' +
      field +
      ' and the pair get back for a second.'
    )
  return b.batter + ' works it to ' + field + ' for a single.'
}
export function overGroups(rows) {
  const groups = new Map()
  for (const b of rows) {
    if (!groups.has(b.over)) groups.set(b.over, [])
    groups.get(b.over).push(b)
  }
  return [...groups.values()].reverse()
}
export function graph(ballList, point) {
  const top = Math.max(
    50,
    Math.ceil(Math.max(...ballList.map((b) => b.runs)) / 50) * 50,
  )
  const x = (b) => 34 + (276 * b.legal) / 120
  const y = (b) => 158 - (144 * b.runs) / top
  const marks = []
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((top * i) / 4),
      yy = 158 - (144 * v) / top
    marks.push(
      '<path d="M34 ' +
        yy +
        'H310"/><text x="27" y="' +
        (yy + 4) +
        '" text-anchor="end">' +
        v +
        '</text>',
    )
    const xx = 34 + 69 * i
    marks.push(
      '<path d="M' +
        xx +
        ' 14V158"/><text x="' +
        xx +
        '" y="177" text-anchor="middle">' +
        5 * i +
        '</text>',
    )
  }
  const traces = [1, 2]
    .map((inn) => {
      const rows = ballList.filter((b) => b.innings === inn)
      if (!rows.length) return ''
      const ink = inn === 1 ? 'var(--aus)' : 'var(--ind)'
      return (
        '<polyline stroke="' +
        ink +
        '" stroke-width="2.7" stroke-linejoin="round" fill="none" points="34,158 ' +
        rows.map((b) => x(b) + ',' + y(b)).join(' ') +
        '"/>' +
        rows
          .filter((b) => b.wicket)
          .map(
            (b) =>
              '<circle cx="' +
              x(b) +
              '" cy="' +
              y(b) +
              '" r="4" stroke="var(--out)" stroke-width="2" fill="var(--plot)"/>',
          )
          .join('')
      )
    })
    .join('')
  const px = x(point),
    py = y(point)
  return (
    '<svg class="worm" viewBox="0 0 326 187" role="img" aria-label="Total runs by legal ball for each innings. Use delivery controls below."><g class="guides">' +
    marks.join('') +
    '</g>' +
    traces +
    '<path fill="none" stroke="currentColor" stroke-dasharray="3 3" d="M34 ' +
    py +
    'H' +
    px +
    'V158"/><circle cx="' +
    px +
    '" cy="' +
    py +
    '" r="6" stroke="currentColor" stroke-width="2" fill="var(--plot)"/></svg>'
  )
}
