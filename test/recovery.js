// Non-destructive drill, using only newly created databases and a separate target.
import { mkdtemp, copyFile, rm } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { snapshot } from '../backup.js'
const dir=await mkdtemp(join(tmpdir(),'krik-recovery-'))
let child,url,token=''
async function boot(name){
  child=spawn(process.execPath,['server.js'],{env:{...process.env,
    HOST:'127.0.0.1',PORT:'0',DB_PATH:join(dir,name),AI_KEY:'',REDIS_URL:'',
    BACKUP_DIR:'',SINGLE_MATCH:'0'},stdio:['ignore','pipe','inherit']})
  const [line]=await once(child.stdout,'data',{signal:AbortSignal.timeout(15000)})
  url='http://127.0.0.1:'+line.toString().trim().split(' ').at(-1)+'/api/'
}
async function stop(){
  if(!child||child.exitCode!==null||child.killed)return
  const end=once(child,'exit')
  child.kill()
  await end
}
async function api(route,body){
  const res=await fetch(url+route,{method:body?'POST':'GET',body:JSON.stringify(body),
    headers:{Authorization:'Bearer '+token}})
  assert.equal(res.status,200,route)
  return res.json()
}
try{
  await boot('original.db')
  token=(await api('auth/signup',{name:'Recovery',email:'restore@example.org',password:'temporary-demo'})).token
  const {matches}=await api('matches')
  assert.equal(matches.length,3)
  for(const m of matches)await api('matches/'+m.id+'/chat',{text:'Hello '+m.id})
  for(const {id} of matches){
    const suffix=id==='demo'?'':'.'+id
    const db=new DatabaseSync(join(dir,'original.db'+suffix),{readOnly:true})
    const file=await snapshot(db,join(dir,'snapshots',id))
    db.close()
    await copyFile(file,join(dir,'restored.db'+suffix))
  }
  await stop()
  await boot('restored.db')
  assert.equal((await api('auth/me')).user.name,'Recovery')
  for(const m of matches){
    const root='matches/'+m.id+'/'
    const {balls}=await api(root+'balls?since='+(m.latest.seq-1))
    assert.equal(balls[0].at,m.latest.at)
    assert.equal(balls[0].matchId,m.id)
    assert.equal((await api(root+'chat')).messages.at(-1).text,'Hello '+m.id)
  }
  console.log('PASS restored three snapshots to separate paths, session, chat and delivery checkpoints')
}finally{
  await stop()
  await rm(dir,{recursive:true,force:true})
}
