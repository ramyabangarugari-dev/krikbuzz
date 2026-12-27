import model from './demo-model.js'

// A categorical transition model fitted separately for normal and free-hit balls.
const rates = model.counts.map(group => {
  const total = Object.values(group).reduce((sum,n)=>sum+n,0)
  return Object.fromEntries(Object.entries(group).map(([k,n])=>[k,n/total]))
})
const cache = new Map()
const terminal = Float64Array.of(1)

// Distribution of additional runs before all out or the end of the innings.
// One extra run for a wide or no-ball, without consuming a legal ball.
// A wide preserves a free hit. A legal ball ends it.
function remaining(balls,wickets,free=false){
  if(!balls||!wickets)return terminal
  const key=balls*32+wickets*2+Number(free)
  if(cache.has(key))return cache.get(key)
  const p=rates[Number(free)]
  const next=remaining(balls-1,wickets)
  const out=remaining(balls-1,wickets-1)
  // The extra 48 runs above all sixes cover the tiny tail of repeated extras.
  const dist=new Float64Array(6*balls+49)
  const nb=free?dist:remaining(balls,wickets,true)
  for(let r=0;r<dist.length;r++){
    let mass=(p.W||0)*(out[r]||0)
    for(const n of [0,1,2,4,6])mass+=p[n]*(next[r-n]||0)
    if(r)mass+=p.Wd*dist[r-1]+p.Nb*nb[r-1]
    dist[r]=mass
  }
  cache.set(key,dist)
  return dist
}
function chase(dist,need){
  if(need<=0)return [1,0,0]
  let loss=0
  for(let i=0;i<Math.min(need-1,dist.length);i++)loss+=dist[i]
  const tie=dist[need-1]||0
  return [Math.max(0,1-loss-tie),tie,loss]
}
export function predict(b){
  if(!b||!['runs','wickets','legal'].every(k=>Number.isInteger(b[k])&&b[k]>=0)||
     b.wickets>10||b.legal>120||![1,2].includes(b.innings)||
     (b.innings===2&&(!Number.isInteger(b.target)||b.target<1))||
     (b.format && b.format!=='T20')||b.interrupted||b.dls||b.superOver||b.abandoned)return null
  if(b.finished && b.innings!==2)return null
  const dist=b.finished?terminal:remaining(120-b.legal,10-b.wickets,!!b.freeHit)
  // Output order is chasing win, tie, defending win.
  if(b.innings===2)return chase(dist,b.target-b.runs)
  const reply=remaining(120,10)
  const result=[0,0,0]
  for(let i=0;i<dist.length;i++){
    if(!dist[i])continue
    const outcomes=chase(reply,b.runs+i+1)
    for(let j=0;j<3;j++)result[j]+=dist[i]*outcomes[j]
  }
  return result
}
