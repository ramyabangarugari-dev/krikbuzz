import {predict} from './probability.js'
self.onmessage=({data})=>{
  const points=data.balls.map(b=>({seq:b.seq,p:predict(b)}))
  self.postMessage({game:data.game,points})
}
