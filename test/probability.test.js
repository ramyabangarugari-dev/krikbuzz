import test from 'node:test'
import assert from 'node:assert/strict'
import {predict} from '../public/probability.js'
import {deliver} from '../engine.js'
const chase={innings:2,runs:126,target:171,legal:90,wickets:5}
test('Conditional distributions respond to each game state',()=>{
 const win=patch=>predict({...chase,...patch})[0]
 assert.ok(win({runs:130})>win({}))
 assert.ok(win({legal:91})<win({}))
 assert.ok(win({wickets:9})<win({}))
 assert.ok(win({freeHit:true})>win({}))
 const start=predict({innings:1,legal:0,wickets:0,runs:0})
 assert.ok(Math.abs(start[0]-start[2])<1e-10)
 assert.deepEqual(predict({...chase,finished:true,runs:170}),[0,1,0])
 assert.deepEqual(predict({...chase,finished:true,runs:171}),[1,0,0])
 assert.deepEqual(predict({...chase,wickets:10}),[0,0,1])
 for(const flag of [{format:'Test'},{format:'ODI'},{superOver:true},{dls:true},{interrupted:true},{target:null}]){
   assert.equal(predict({...chase,...flag}),null)
 }
})
test('Separate simulated games preserve probability mass and terminal result',()=>{
 let seed=934721
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 for(let i=0;i<100;i++){
  let b
  do{
   b=deliver(b,undefined,random)
   if(b.legal%20===0||b.finished){
    const p=predict(b)
    assert.ok(p.every(x=>x>=0&&x<=1+1e-10))
    assert.ok(Math.abs(p[0]+p[1]+p[2]-1)<1e-9)
    if(b.finished)assert.equal(p[b.runs>=b.target?0:b.runs===b.target-1?1:2],1)
   }
  }while(!b.finished)
 }
})
