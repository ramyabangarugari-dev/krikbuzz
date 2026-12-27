import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const origin = process.argv[2] ? new URL(process.argv[2]).origin : null
const server = origin
  ? null
  : spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '0', DB_PATH: ':memory:', AI_KEY: '' },
    })
const sockets = []
try {
  let url = origin
  if (!url) {
    const [line] = await once(server.stdout, 'data')
    url = 'http://127.0.0.1:' + line.toString().trim().split(' ').at(-1)
  }
  const {matches}=await (await fetch(url+'/api/matches')).json()
  const last=matches.find(m=>m.id==='demo').latest.seq
  const times=[], seen=new Map()
  let readyCount=0, measuring=false, replayed=0, resumed=false
  // Start a fresh six-ball observation window only after all sockets are ready.
  await Promise.all(Array.from({length:51},(_,i)=>new Promise((resolve,reject)=>{
    let cursor=last, received=0, reconnect=false
    const timer=setTimeout(()=>reject(Error('Client timeout '+i)),40000)
    function connect(){
      const ws=new WebSocket(url.replace(/^http/,'ws')+'/ws?matchId=demo&since='+cursor)
      sockets.push(ws)
      let live=false
      ws.onerror=()=>reject(Error('Socket error '+i))
      ws.onmessage=e=>{
        const b=JSON.parse(e.data)
        if(b.type==='ready'){
          live=true
          if(reconnect)resumed=true
          else if(++readyCount===51)measuring=true
          return
        }
        if(b.type!=='ball')return
        if(b.seq!==cursor+1)return reject(Error('Sequence gap or duplicate '+i))
        cursor=b.seq
        if(!measuring)return
        if(i===50){
          if(!live)replayed++
          if(!reconnect){
            reconnect=true
            ws.close()
            setTimeout(connect,5600)
            return
          }
          if(!live)return
        }else{
          if(!live)return reject(Error('Unexpected replay during measurement'))
          times.push(Date.now()-b.at)
          seen.set(b.seq,(seen.get(b.seq)||0)+1)
          if(++received<6)return
        }
        clearTimeout(timer)
        ws.close()
        resolve()
      }
    }
    connect()
  })))
  console.log({continuousClients:50,live:times.length,reconnectClients:1,replayed,
    resumed,origin:url,maxLiveMs:Math.max(...times)})
  assert.ok(resumed&&replayed>0,'Reconnect did not recover a missing ball')
  assert.equal(seen.size,6)
  for(const count of seen.values())assert.equal(count,50)
  assert.ok(Math.min(...times)>=0&&Math.max(...times)<1000,'Check clock sync and latency')
} finally {
  for (const s of sockets) s.close()
  server?.kill()
}
