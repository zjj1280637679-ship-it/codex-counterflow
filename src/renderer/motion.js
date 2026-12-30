 // Two clocks share stable row objects. Transport owns y and height. The
 // performance queue owns glyphs, scan highlights and picture transitions.
 let stack=[],queue=[],recent=[],incoming=null,shows=[],focus=0,previous=0
 let last=0,frame=0,speed=0,distance=0,breath=0,cadence=0,dirty=false
 // Extra rows below the viewport belong to the same tape. They never
 // replace an unfinished line, including on a mid-edit viewport resize.
 let deferred=0
 const shaping=new Map()
 const span=d=>Math.max(breaks(d.before??'').length,breaks(d.after??'').length)
 const busy=()=>!!(queue.length||incoming||shows.length||shaping.size||breath>0||deferred)
 function trim(){
   let total=sum(stack)
   while(stack.length>1&&total-stack[0].h>slots+deferred+180){
     const r=stack.shift();total-=r.h;shaping.delete(r);detach(r)
   }
 }
 function choose(id){
   if(focus!==id){previous=focus;focus=id;dirty=true}
   main.setAttribute('data-occupied','')
 }
 // Select by laid-out height as well as line count. One minified line can take
 // up the entire viewport on a narrow pane. Always keep the result of a command.
 const excerptMaxRows=atLeast('excerptMaxRows',tapePrefs.excerptMaxRows,tapePrefs.excerptMinRows)
 const excerptTailRows=atMost('excerptTailRows',tapePrefs.excerptTailRows,tapePrefs.excerptMinRows-2)
 const excerptLeadRows=atMost('excerptLeadRows',tapePrefs.excerptLeadRows,tapePrefs.excerptMinRows-excerptTailRows-1)
 function focusExcerpt(e){
   if(e.edit.length||e.create||e.picture||!tapePrefs.excerptByHeight)return
   const budget=clamp(slots+tapePrefs.excerptExtraRows,tapePrefs.excerptMinRows,excerptMaxRows)
   if(sum(e.rows)<=budget)return
   const heading=e.rows[0]?.kind==='file',tail=heading?[]:e.rows.slice(-excerptTailRows)
   const kept=[]
   let remaining=Math.max(excerptLeadRows,budget-sum(tail)-(heading?0:1))
   for(const r of e.rows.slice(0,e.rows.length-tail.length)){
     if(r.h>remaining){
       if(remaining>=2){
         r.s=r.s.slice(0,Math.max(0,breaks(r.s)[remaining-1]-2))+'…'
         sizeRow(r);kept.push(r)
       }
       break
     }
     kept.push(r);remaining-=r.h
   }
   if(heading)kept[0].status='选段'
   else kept.push(row('wait','输出选段','·',e.id))
   e.scan=e.scan.filter(r=>kept.includes(r))
   e.rows=[...kept,...tail]
 }
 // Dock very tall edits in two steps. The remaining rows wait just below
 // the aperture and enter in order as their predecessors finish.
 const goal=()=>Math.max(0,slots-sum(stack),incoming?
   Math.min(sum(incoming.rows),incoming.changed?Math.max(1,slots-1):Infinity):0)
 function startY(){
   const overflow=Math.max(0,sum(stack)+distance-slots)
   deferred=Math.min(deferred,overflow)
   const e=shows[0],r=e?.changed&&head(e)
   if(r){
     let prefix=0
     for(const row of stack){if(row===r)break;prefix+=row.h}
     const bottom=Math.max(0,slots-r.h)
     const rail=clamp(Math.min(r.y??0,slots*.11,2,bottom),0,prefix)
     // Project the whole strip into a legal interval. Never pin a single
     // DOM node on top of neighbouring lines.
     deferred=Math.max(deferred,overflow-prefix+rail)
     if(e.playing===r)deferred=Math.min(deferred,Math.max(0,overflow-prefix+bottom))
   }
   if(deferred<.00001)deferred=0
   return deferred-overflow
 }
 // The contact equation is continuous even as an insertion opens or a deletion closes.
 function placeTape(){
   let y=startY()
   for(const r of stack){place(r,y);y+=r.h}
   if(incoming){
     let z=slots-distance+deferred
     for(const r of incoming.rows){
       place(r,z);z+=r.h
       if(r.letters&&r.el?.isConnected){
         const n=clamp((slots-r.y)/Math.max(.7,r.h*.85),0,1)
         ink(r,r.letters.slice(0,Math.ceil(n*r.letters.length)).join(''),n<.997)
       }
     }
   }
   dirty=false
 }
 function reshape(r,h){
   if(Math.abs(r.h-h)<.00001){r.h=h;shaping.delete(r)}
   else shaping.set(r,h)
 }
 function resizeRows(dt,limit){
   if(!shaping.size)return 0
   let span=0
   for(const [r,to] of shaping)span+=Math.abs(to-r.h)
   const step=Math.min(span,limit,(reduce.matches?tapePrefs.reducedResizeRowsPerSec:tapePrefs.resizeRowsPerSec)*dt*.001)
   if(!step)return 0
   const done=span-step<.00001
   let remove=false
   for(const [r,to] of shaping){
     r.h=done?to:r.h+(to-r.h)*step/span
     if(done){
       shaping.delete(r)
       if(!to){remove=true;detach(r)}
     }
   }
   if(remove)stack=stack.filter(r=>r.h>0)
   dirty=true
   return step
 }
 // Only actual dependencies impose a barrier. A second edit of the same line
 // must see the completed first version, even when its event arrived much earlier.
 function dependent(next){
   if(next.media)return shows.some(e=>e.picture)
   if(!next.doc)return false
   if([...shaping.keys()].some(r=>r.doc===next.doc))return true
   const prior=shows.filter(e=>e.doc===next.doc)
   if(!prior.length)return false
   if(!next.batch.length||next.batch[0][0]==='code')return true
   const delta=changes(next.batch,next.frame?.blocks)
   if(delta.some(d=>!d.oldNo||!d.newNo||d.oldNo!==d.newNo))return true
   return prior.some(e=>e.create||e.edit.some(d=>!d.oldNo||!d.newNo||d.oldNo!==d.newNo||
      delta.some(n=>n.oldNo===d.newNo)))
 }
 function canFeed(){
   return !incoming&&!deferred&&queue.length&&!dependent(queue[0])&&
     (shows.length<3||(shows.length<8&&(head(shows[0])?.y??0)>=slots*.62))
 }
 function admit(){
   if(!canFeed())return
   const packet=queue.shift(),e=prepare(packet)
   e.doc=packet.doc;e.age=0;e.clock=0;e.script=null
   e.changed=!!(e.edit.length||e.create)
   if(e.changed)e.target=[.49,.405,.525,.445][cadence++%4]
   if(!shows.length)choose(e.id)
   if(e.create){
     for(const d of e.edit){
       d.r.s=d.after;d.r.letters=graphemes(d.after);e.scan.push(d.r)
     }
     e.edit=[]
   }
   for(const r of e.insert||[]){
     const at=stack.findIndex(x=>x.group===e.id&&x.kind==='code'&&x.n>=r.n&&!e.edit.some(d=>d.r===x&&d.after===null))
     const i=at<0?stack.findLastIndex(x=>x.group===e.id)+1:at
     r.h=0;stack.splice(i,0,r)
   }
   for(const r of e.rows)sizeRow(r)
   for(const d of e.edit){
     if(e.matched)reshape(d.r,Math.max(d.r.h,span(d)))
     else d.r.h=span(d)
   }
   focusExcerpt(e)
   for(const r of e.rows)r.pending=true
   distance=0;speed=0;incoming=e;dirty=true
   if(!e.rows.length)dock()
 }
 function dock(){
   const e=incoming
   deferred+=Math.max(0,sum(e.rows)-distance)
   for(const r of e.rows){
     if(r.letters){ink(r,r.s);delete r.letters}
     stack.push(r)
   }
   incoming=null;distance=speed=0;dirty=true
   trim()
   if(e.edit.length||e.scan.length||e.picture){
     shows.push(e)
   }else{
     for(const r of e.rows)r.pending=false
     if(!shows.length)landed=e.rows.at(-1)
     if(!shows.length){choose(e.id);breath=queue.length?60:160}
   }
 }
 function start(e){
   choose(e.id)
   for(const r of e.rows)r.pending=false
   const backlog=queue.length+shows.length+(incoming?1:0)
   e.script=scriptFor(e,backlog>5?.65:backlog>2?.83:1)
   for(const [i,a] of e.script.entries()){
     // The red removal and green rewrite of the same row share a single lock.
     a.linger=e.changed&&a.mode!=='write'&&e.script[i+1]?.r!==a.r?(backlog>4?80:145):0
   }
   e.clock=0;dirty=true
   if(!e.script.length)finish(e)
 }
 function finish(e){
   for(const d of e.edit){
     const r=d.r
     r.s=d.after??''
     if(d.newNo){r.n=d.newNo;updateNumber(r)}
     ink(r,r.s)
     r.removing=d.after===null
     reshape(r,r.removing?0:breaks(r.s).length)
   }
   for(const r of e.rows)if(r.rebase){r.n=r.rebase;updateNumber(r);delete r.rebase}
   shows.shift();breath=(queue.length||incoming||shows.length)?85:220
   if(!shows.length&&stack.length)choose(stack.at(-1).group)
   dirty=true
 }
 function head(e){
   if(e.script)return e.script[0]?.r
   return e.picture||e.edit[0]?.r||(e.create?e.scan[0]:e.scan.find(r=>r.y+r.h>0))
 }
 const waitingForView=r=>r&&r.y>Math.max(0,slots-r.h)+.001&&deferred>0
 // Waiting a little for real following content moves the subject into the middle.
 // Deadlines guarantee a short, isolated patch still plays without any new signal.
 function performNext(dt){
   breath=Math.max(0,breath-dt)
   const e=shows[0]
   if(!e||breath>0)return
   if(!e.script){
     if(e.edit.some(d=>shaping.has(d.r)))return
     e.age+=dt
     const r=head(e)
     if(e.changed&&waitingForView(r))return
     if(e.changed&&r){
       const low=(r.y+r.h*.5)/slots>e.target
       const moving=(incoming||deferred||canFeed())&&runway()>.005
       const delay=low?(moving?1550:shows.length>1?180:620):170
       if(e.age<delay)return
     }else if(e.age<60)return
     start(e);return
   }
   const a=e.script[0]
   if(e.changed&&waitingForView(a.r))return
   if(a.mode==='photo'&&!a.r.ready&&a.waited<1200){a.waited+=dt;return}
   e.playing=a.r
   e.clock+=dt
   if(e.clock>=a.ms+a.linger){
     settleUnit(a);e.script.shift();e.clock=0
     if(e.script[0]?.r!==a.r)e.playing=null
     dirty=true
     if(!e.script.length)finish(e)
   }else perform(a,Math.min(1,e.clock/a.ms))
 }
 // Look ahead only as far as the oldest unpaid cue allows. A queued row can
 // move but cannot be carried out of the aperture before its turn.
 const editMargin=r=>Math.min(slots*tapePrefs.editMarginFraction,Math.max(0,slots-r.h))
 function runway(){
   let allowed=Infinity
   for(const e of shows){
     const r=head(e)
     if(!r)continue
     const guard=e.picture ? .6 : e.changed ? editMargin(r) : .35
     allowed=Math.min(allowed,Math.max(0,r.y-guard))
     if(deferred)break
   }
   return Math.max(0,slots-distance-sum(stack))+allowed
 }
 function safeVelocity(){
   const e=shows[0]
   if(!e?.changed||!e.script?.length)return Infinity
   const r=e.script[0].r
   if(waitingForView(r))return Infinity
   let ms=-e.clock
   for(const a of e.script){
     if(a.r!==r)break
     ms+=a.ms+a.linger
   }
   // Remaining travel in rows divided by the unperformed duration on this
   // particular line. The displacement clamp below is still authoritative.
   const floor=editMargin(r)
   const room=Math.max(0,slots-distance-sum(stack))+Math.max(0,r.y-floor)
   return room*1000/Math.max(110,ms+90)
 }
 function transport(dt,limit){
   if(!incoming&&!deferred)return
   const remaining=deferred||Math.max(0,goal()-distance)
   const left=Math.min(remaining,runway())
   const gap=slots-Math.min(sum(stack),slots)
   const contact=!deferred&&gap>distance&&goal()>gap
   const acting=shows[0]?.script?.[0]
   const cruise=reduce.matches?tapePrefs.reducedRowsPerSec:gap>distance?tapePrefs.entryRowsPerSec:acting?
     (acting.mode==='photo'?tapePrefs.photoRowsPerSec:acting.mode==='read'?tapePrefs.scanRowsPerSec:tapePrefs.editRowsPerSec):
     tapePrefs.cruiseRowsPerSec+Math.min(tapePrefs.maxBonusRowsPerSec,queue.length*tapePrefs.bonusPerGroup)
   const accel=reduce.matches?tapePrefs.reducedAcceleration:tapePrefs.acceleration
   const target=Math.min(cruise,safeVelocity(),Math.sqrt(2*accel*left),
     contact?Math.sqrt(tapePrefs.contactRowsPerSec**2+2*accel*(gap-distance)):Infinity)
   speed+=clamp(target-speed,-accel*dt*.001,accel*dt*.001)
   const move=Math.max(0,Math.min(left,limit,speed*dt*.001))
   if(deferred){
     if(move){deferred=Math.max(0,deferred-move);dirty=true}
     if(deferred<.00001){deferred=0;speed=0;dirty=true}
     return
   }
   if(move){distance+=move;dirty=true}
   if(remaining-move<.00001)dock()
 }
 function tick(t){
   frame=0
   if(!slots||document.hidden)return
   const dt=last?clamp(t-last,0,tapePrefs.frameStepMs):0
   last=t
   admit()
   const cap=reduce.matches?tapePrefs.reducedStepRows:tapePrefs.maxStepRows
   const used=resizeRows(dt,cap)
   if(dirty)placeTape()
   transport(dt,cap-used)
   if(dirty)placeTape()
   performNext(dt)
   if(dirty)placeTape()
   // Publish the just-painted sample, after all transport and glyph writes.
   main.toggleAttribute('data-writing',!!incoming?.changed||shows.some(e=>e.changed))
   publishPlayback()
   landed=null
   if(busy())schedule()
   else last=0
 }
 function schedule(){
   if(slots&&!frame&&!document.hidden&&busy())frame=requestAnimationFrame(tick)
 }
 function resize(){
   const priorGoal=incoming?goal():0
   if(!geometry())return
   const portion=priorGoal?distance/priorGoal:0
   shaping.clear()
   stack=stack.filter(r=>{if(!r.removing)return true;detach(r);return false})
   for(const r of stack)sizeRow(r)
   if(incoming)for(const r of incoming.rows)sizeRow(r)
   for(const e of [...shows,incoming])if(e)for(const d of e.edit)d.r.h=Math.max(d.r.h,span(d))
   if(incoming)distance=portion*goal()
   placeTape();publishPlayback();schedule()
 }
 function overlap(lines){
   const keys=lines.slice(0,150).map(e=>JSON.stringify(e))
   outer:for(let n=Math.min(keys.length,recent.length);n>0;n--){
     for(let i=0;i<n;i++)if(keys[i]!==recent[recent.length-n+i])continue outer
     return n
   }
   return 0
 }
 // Pick by priority, then replay in arrival order. Prioritized errors reserve
 // at least one place even when the whole budget is assigned to recent groups.
 const queueTail=atMost('queueTail',tapePrefs.queueTail,tapePrefs.queueLimit)
 const queueHighlights=atMost('queueHighlights',tapePrefs.queueHighlights,tapePrefs.queueLimit-queueTail)
 function compactQueue(){
   const keep=new Set(),budget=queueHighlights+queueTail
   const end=queue.length-queueTail
   if(tapePrefs.prioritizeErrors){
     const quota=Math.max(1,queueHighlights)
     for(let i=queue.length-1;i>=0&&keep.size<quota;i--){
       if(queue[i].batch.some(v=>v[0]==='err'))keep.add(queue[i])
     }
   }
   for(let i=queue.length-1;i>=end&&keep.size<budget;i--)keep.add(queue[i])
   for(let i=end-1;i>=0&&keep.size<budget;i--){
     const e=queue[i]
     if(e.media||e.doc&&e.batch.some(v=>v[0]==='del'||v[0]==='add'))keep.add(e)
   }
   queue=queue.filter(e=>keep.has(e))
 }
 function push(lines,full=false,previews=null){
   if(!Array.isArray(lines)||!lines.length)return
   resize()
   if(full&&recent.length)lines=lines.slice(overlap(lines))
   if(!lines.length)return
   const fresh=!recent.length
   recent=recent.concat(lines.slice(-150).map(e=>JSON.stringify(e))).slice(-150)
   const packets=groups(lines,previews)
   // An opening snapshot can contain an entire day. Enter on the latest relevant work.
   if(fresh&&full&&packets.length>1){
     const newest=packets.at(-1)
     const prior=packets.slice(0,-1).findLast(e=>e.doc&&e.doc===newest.doc&&e.batch[0]?.[0]==='code')
     packets.splice(0,packets.length-1,...(prior?[prior]:[]))
   }
   queue.push(...packets)
   // Bound lag under parallel bursts, never interrupt the item currently on stage.
   if(queue.length>tapePrefs.queueLimit)compactQueue()
   schedule()
 }
 function message(s,clear=false){
   notice.textContent=s||''
   if(!clear)return
   if(frame)cancelAnimationFrame(frame)
   frame=distance=last=speed=focus=previous=breath=cadence=deferred=0
   incoming=null;recent=[];queue=[];stack=[];shows=[];shaping.clear();dirty=false
   roll.replaceChildren();main.removeAttribute('data-occupied');main.removeAttribute('data-writing')
   landed=null;publishPlayback()
 }
 for(const k of ['wheel','touchmove','dragstart','selectstart','contextmenu'])
   window.addEventListener(k,e=>{if(!e.target.closest?.('#settings'))e.preventDefault()},{passive:false})
 window.addEventListener('keydown',e=>{
   if(e.target.closest?.('#settings'))return
   if(['PageUp','PageDown','Home','End',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault()
 })
 document.addEventListener('visibilitychange',()=>{last=0;schedule()})
 if(parent===window)display.bind('demo')
 resize();new ResizeObserver(resize).observe(root);window.addEventListener('resize',resize)
 return {push,message,capture,onPlayback,bindDisplay:display.bind,get busy(){return busy()}}
})()
