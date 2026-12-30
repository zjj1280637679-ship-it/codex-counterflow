const {mix,clamp,smooth,ramp}=ctx.paint
const {layout:L,travel:M,rhythm:R,star:S,palette,direction,tracks}=ctx.config
// Motion plans are in body heights. A target can redirect the star immediately,
// but cannot restart or fast-forward a flight, a charge or an ongoing cast.
for(const section of [L,M,R,S])for(const [key,value] of Object.entries(section)){
  if(!Array.isArray(value)&&(!Number.isFinite(value)||value<0))throw Error('actor setting '+key)
}
if(!L.workHeight||!L.workWidth||!L.idleHeight||!L.idleWidth||M.warpFade>0.5)throw Error('actor proportions')
for(const [key,ms] of Object.entries({...R,...M}))if(key.endsWith('Ms')&&!ms)throw Error('duration '+key)
function pose(track,fraction){
  const keys=tracks[track]
  return (keys.findLast(k=>fraction>=k[0])||keys[0])[1]
}
function describe(sample){return direction[sample.mode]||direction.work}
let phrase='idle',began=0,castAt=null,lastSeen=0
function interpret(q,now){
  if(!q.filled){phrase='idle';castAt=null;began=now;return}
  if(q.phase==='rest')return
  const [task]=describe(q)
  lastSeen=now
  if(phrase!==task){
    phrase=task;began=now;castAt=null
  }
  if(task==='spell'&&castAt===null&&q.phase==='active')castAt=now
}
function poseAt(q,now,still){
  const dt=now-began
  const quiet=q.phase==='rest'
  const stay=phrase==='smile'?R.responseMs:phrase==='alert'?R.alertMs:R.holdMs
  const tail=now-lastSeen-stay
  if(quiet&&still)return ['idle',pose(tracks.still?'still':'blink',0)]
  if(quiet&&tail>=0&&phrase!=='idle'){
    if(tail<R.retireMs&&phrase!=='smile'&&phrase!=='alert'){
      const track=ctx.config.returnTracks?.[phrase]||'release'
      if(phrase==='wait'||phrase==='alert')return ['release',pose(track,Math.max(0,1-tail/R.retireMs))]
      return ['release',pose(track,tail/R.retireMs)]
    }
    phrase='idle';began=now;castAt=null
  }
  if(phrase==='idle')return ['idle',pose('blink',(now-began)%R.blinkMs/R.blinkSpanMs)]
  if(phrase==='spell'){
    if(castAt===null)return ['charge',pose('charge',still?1:dt/R.chargeMs)]
    return ['cast',pose('cast',still?1:(now-castAt)/R.castMs)]
  }
  const period=phrase==='smile'?R.responseMs:phrase==='alert'?R.alertMs:R.pointMs
  return [phrase,pose(phrase,still?(phrase==='smile'?.55:1):dt/period)]
}
let position,trip,nextFlight=0,previousGroup=0
function destination(q,view,still){
  const {w,h}=view
  if(!q.filled){
    return {x:w*L.idleX,y:h*L.idleY,d:Math.min(h*L.idleHeight,w*L.idleWidth)}
  }
  const d=Math.min(h*L.workHeight,w*L.workWidth)
  const x=w-L.sideInset*d
  const clearance=L.resultModes.includes(q.mode)?L.resultLift:L.avoidRows
  const y=still||!ctx.parts.flight||!q.row?h*L.homeY:q.y+(q.y<h*L.flipY?1:-1)*d*clearance
  return {x,y:clamp(y,d*L.edgeInset,h-d*L.edgeInset),d}
}
function travel(q,view,now,reset){
  const dest=destination(q,view,view.reduced)
  if(reset||!position||view.reduced||!ctx.parts.flight){
    trip=null;position=dest;previousGroup=0;nextFlight=0
  }
  const resized=trip?dest.d!==trip.to.d:dest.d!==position.d
  const relocate=q.row&&(previousGroup!==q.group||now>=nextFlight)
  if(resized||!trip&&relocate){
    const distance=Math.hypot(dest.x-position.x,dest.y-position.y)/dest.d
    const kind=resized?'shrink':distance<M.still?'hold':distance<=M.near?'drift':distance<=M.middle?'jump':'warp'
    if(kind!=='hold')trip={kind,from:position,to:dest,start:now,duration:M[kind+'Ms']}
    previousGroup=q.group
    nextFlight=now+M.followMs
  }
  if(!trip)return {...position,scale:1,opacity:1,kind:'hold'}
  const {from,to,kind,start,duration}=trip
  const t=clamp((now-start)/duration)
  const u=kind==='warp'?Number(t>=.5):smooth(t)
  const arc=Math.sin(t*Math.PI)
  const opacity=kind==='warp'?1-ramp(0,M.warpFade,t)+ramp(1-M.warpFade,1,t):1
  const scale=kind==='warp'?mix(M.warpScale,1,opacity):1
  position={x:mix(from.x,to.x,u),y:mix(from.y,to.y,u),d:mix(from.d,to.d,smooth(t))}
  if(kind==='jump'){
    position.x-=arc*to.d*M.jumpIn
    position.y+=to.d*M.jumpLift*(Math.sin(t*2*Math.PI)-arc)
    position.y=clamp(position.y,to.d*L.edgeInset,view.h-to.d*L.edgeInset)
  }
  if(t===1){trip=null;position=to}
  return {...position,scale,opacity,kind}
}
