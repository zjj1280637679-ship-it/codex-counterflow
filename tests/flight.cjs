// Exercise the installed choreography with synthetic playback samples at 60 Hz.
// Only the repository's own fixed pack is loaded. No user input or conversation data.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const pack=path.resolve(__dirname,'../plugins/gpt-counterflow/packs/white-dragon')
const config=require(path.join(pack,'config.json'))
const textures=require(path.join(pack,'assets.json'))
const source=fs.readFileSync(path.join(pack,'choreography.js'),'utf8')
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const paint={mix:(a,b,t)=>a+(b-a)*t,clamp,smooth,ramp:(a,b,t)=>smooth((t-a)/(b-a))}
const create=new Function('ctx','performance',source+`
 let q,view
 return function(sample,viewport,now,reset){
   q=sample;view=viewport
   interpret(q,now)
   const body=travel(q,view,now,reset)
   const [stage,pose]=poseAt(q,now,view.reduced,body)
   if(!view.reduced)accent(body,now,stage)
   const star=emitter(body,now,q.phase==='active'&&q.point==='caret'&&!view.reduced)
   return {...body,...star,pose,stage}
 }`)
function rehearse(reduced=false){
 const view={w:440,h:760,reduced}
 const tick=create({config,parts:{flight:true},paint},{now:()=>0})
 const frames=[]
 let ms=0
 const rest=Object.freeze({filled:true,phase:'rest',mode:'idle',row:0,group:0})
 tick({...rest,filled:false},view,ms,true)
 function push(cue){
   ms+=1000/60
   const result=tick(Object.freeze(cue),view,ms,false)
   assert.ok(Object.hasOwn(textures,result.pose),'unregistered pose')
   for(const k of ['x','y','ox','oy','roll','scale','opacity'])assert.ok(Number.isFinite(result[k]),k)
   frames.push(result)
 }
 // Preserve the timing of the fixed-target sequence in the comparison.
 const targets=[[0,183],[153,304],[270,78],[390,713],[516,574]]
 for(let n=1;n<=648;n++){
   const i=targets.findLastIndex(([start])=>n>=start)
   const [start,y]=targets[i],age=n-start
   const mode=i===targets.length-1?'add':'read'
   push(age>=82?rest:{filled:true,phase:age<14?'aim':'active',row:i+1,group:i+1,
     x:218,y,mode,point:mode==='add'?'caret':'scan',t:(age-14)/68})
 }
 const last=frames.at(-1)
 // A header and a moving read preview must not cause a round trip to the bottom edge.
 for(let i=0;i<80;i++){
   push({filled:true,phase:i<15?'observe':'aim',mode:i<15?'file':'read',
     x:60,y:750-i*8,row:90,group:90,point:'row',t:0})
   assert.equal(frames.at(-1).kind,'hold')
   assert.equal(frames.at(-1).y,last.y)
 }
 return frames
}
const frames=rehearse()
const jump=frames.slice(269,389).filter(f=>f.kind==='jump')
assert.deepEqual([...new Set(jump.map(f=>f.beat))],['gather','flight','settle'])
assert.ok(frames[279].oy<frames[268].oy&&frames[279].y===frames[268].y,'star first')
assert.ok(Math.max(...jump.map(f=>f.y))>jump[0].y,'anticipation')
assert.ok(Math.min(...jump.map(f=>f.y))<jump.at(-1).y,'overshoot')
assert.ok(Math.min(...jump.map(f=>f.x))<jump[0].x,'arc')
const poses=new Set(jump.map(f=>f.pose))
assert.ok(poses.size>1,'wings must move')
assert.ok(frames.some(f=>f.kind==='drift'))
assert.ok(frames.some(f=>f.kind==='warp'&&f.opacity<1))
assert.ok(rehearse(true).every(f=>f.kind==='hold'&&f.roll===0))
console.log('OK flight, fixed-target jump:',jump.length,'samples,',poses.size,'poses')
