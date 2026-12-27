// Local provider contract. No real credentials or quota required.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

test('Slow model never holds up a ball and moderation fails closed',async t=>{
  let release
  const held=new Promise(resolve=>{release=resolve})
  const provider=createServer(async(req,res)=>{
    let body=''
    for await(const part of req)body+=part
    const [system,user]=JSON.parse(body).messages
    let content='2,0,1'
    if(system.content.includes('one-line')){
      await held
      content='{batter} faces {bowler} — {event}!'
    }else if(system.content.includes('allow or block')){
      content=user.content.includes('unkind')?'block':'allow'
    }else if(system.content.includes('Classify'))content='top'
    res.end(JSON.stringify({choices:[{message:{content}}]}))
  })
  provider.listen(0,'127.0.0.1')
  await once(provider,'listening')
  const proc=spawn(process.execPath,['server.js'],{env:{...process.env,
    DB_PATH:':memory:',PORT:'0',HOST:'127.0.0.1',REDIS_URL:'',SINGLE_MATCH:'1',
    AI_URL:'http://127.0.0.1:'+provider.address().port,AI_MODEL:'fixture',AI_KEY:'test-only'}})
  t.after(()=>{release();proc.kill();provider.close();provider.closeAllConnections()})
  const [line]=await once(proc.stdout,'data',{signal:AbortSignal.timeout(10000)})
  const url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)
  const root='/api/matches/demo/'
  const info=await (await fetch(url+'/api/matches')).json()
  const seq=info.matches[0].latest.seq
  const sock=new WebSocket(url.replace('http','ws')+'/ws?matchId=demo&since='+seq)
  t.after(()=>sock.close())
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Missing ball or validated commentary')),10000)
    let first
    sock.onmessage=e=>{
      const event=JSON.parse(e.data)
      if(event.type==='ball'&&!first){first=event;release()}
      if(event.type==='commentary'&&first&&event.seq===first.seq&&event.line.includes(' faces ')){
        clearTimeout(timer);resolve()
      }
    }
  })
  let token=''
  async function post(path,body,status=200){
    const res=await fetch(url+path,{method:'POST',body:JSON.stringify(body),headers:{Authorization:'Bearer '+token}})
    assert.equal(res.status,status,path)
    return res.json()
  }
  token=(await post('/api/auth/signup',{name:'Test',email:'model@example.org',password:'temporary-pass'})).token
  await post(root+'chat',{text:'unkind message'},422)
  await post(root+'chat',{text:'nice shot'})
  const chat=await (await fetch(url+root+'chat')).json()
  assert.deepEqual(chat.messages.map(m=>m.text),['nice shot'])
  const answer=await post(root+'ask',{question:'Who is leading the batting chart?'})
  assert.match(answer.answer,/highest/)
  const {summary}=await (await fetch(url+root+'summary?innings=1&game=1')).json()
  assert.ok(summary.ranked)
  assert.equal(summary.highlights.length,3)
  provider.close();provider.closeAllConnections()
  await post(root+'chat',{text:'unavailable'},503)
})
