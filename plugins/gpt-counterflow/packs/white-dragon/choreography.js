const {mix,clamp,smooth,ramp}=ctx.paint
const {layout:L,travel:M,rhythm:R,star:S,palette,direction,tracks}=ctx.config
// Motion plans are in body heights. A target can redirect the star immediately,
// but cannot restart or fast-forward a flight, a charge or an ongoing cast.
for(const section of [L,M,R,S])for(const [key,value] of Object.entries(section)){
  if(!Array.isArray(value)&&(!Number.isFinite(value)||value<0))throw Error('actor setting '+key)
}
if(!L.workHeight||!L.workWidth||!L.idleHeight||!L.idleWidth||M.warpFade>0.5)throw Error('actor proportions')
for(const [key,ms] of Object.entries({...R,...M}))if(key.endsWith('Ms')&&!ms)throw Error('duration '+key)
if(!(M.anticipate>0&&M.anticipate<M.landing&&M.landing<1&&M.wingLag<1&&R.throwPart>0))throw Error('flight timing')
function pose(track,fraction){
  const keys=tracks[track]
  return (keys.findLast(k=>fraction>=k[0])||keys[0])[1]
}
function describe(sample){return direction[sample.mode]||direction.work}
// The star owns the current sample. The actor remembers a gesture, not a row.
let phrase='idle',began=performance.now(),castAt=null,readAt=null,lastSeen=0,hand=0,recovering=false
function interpret(q,now){
  if(!q.filled){
    if(phrase!=='idle'){phrase='idle';began=now}
    castAt=readAt=null
    return
  }
  if(q.phase==='rest')return
  const [task]=describe(q)
  lastSeen=now
  if(task!==phrase||recovering){
    recovering=false
    phrase=task;began=now;castAt=readAt=null;hand=0
  }
  if(q.phase==='active'){
    if(task==='spell'&&castAt===null)castAt=now
    if(task==='guide'&&readAt===null)readAt=now
  }
}
function poseAt(q,now,still,body){
  const dt=now-began,quiet=q.phase==='rest'
  const stay=phrase==='smile'?R.responseMs:phrase==='alert'?R.alertMs:R.holdMs
  const tail=now-lastSeen-stay
  if(quiet&&still)return ['idle',pose(tracks.still?'still':'blink',0)]
  // Let the actual wing stroke finish. The star can already mark incoming text.
  if(body.stroke!=null&&!still&&(phrase==='idle'||phrase==='guide'&&body.canFlap)){
    if(readAt!==null)readAt=Math.max(readAt,now-R.takeUpMs*body.stroke)
    return ['flight',pose('flight',body.stroke)]
  }
  if(quiet&&tail>=0&&phrase!=='idle'){
    recovering=true
    if(tail<R.retireMs&&phrase!=='smile'&&phrase!=='alert'){
      const track=ctx.config.returnTracks?.[phrase]||'release'
      const r=smooth(tail/R.retireMs)
      // Interrupted partial gestures lower from the current hand position.
      if(phrase==='guide'&&hand<R.tailLead)return ['release',pose('guide',hand*(1-r))]
      if(phrase==='spell'&&castAt===null)return ['release',pose('charge',hand*(1-r))]
      if(phrase==='wait')return ['release',pose(track,hand*(1-r))]
      return ['release',pose(track,r)]
    }
    phrase='idle';began=now;castAt=readAt=null
  }
  if(phrase==='idle')return ['idle',pose('blink',(now-began)%R.blinkMs/R.blinkSpanMs)]
  if(phrase==='spell'){
    if(castAt===null){
      hand=still?1:smooth(dt/R.chargeMs)
      return ['charge',pose('charge',hand)]
    }
    // A cue can arrive without an aim sample. Complete the wind-up while the
    // autonomous star works. Never hold the actual contact waiting for a pose.
    const elapsed=now-castAt,left=Math.max(0,R.chargeMs-(castAt-began))
    if(!still&&elapsed<left)return ['charge',pose('charge',smooth(dt/R.chargeMs))]
    const hold=elapsed-left-R.castMs
    if(!still&&hold>0)return ['cast',pose('sustain',Math.sin(Math.PI*hold/(2*R.sustainMs))**2)]
    return ['cast',pose('cast',still?1:smooth((elapsed-left)/R.castMs))]
  }
  if(phrase==='guide'){
    const early=R.peekPart*smooth(((readAt??now)-began)/R.peekMs)
    const travelTime=readAt===null?0:now-readAt
    // Keep reading after the first line. Do not replay a pointing entrance for every word.
    const follow=travelTime>R.pointMs?Math.sin(Math.PI*(travelTime-R.pointMs)/R.listenMs)**2:0
    hand=still?1:mix(early,1,smooth(travelTime/R.pointMs))-R.listenDepth*follow
    return ['guide',pose('guide',hand)]
  }
  const period=phrase==='smile'?R.responseMs:phrase==='alert'?R.alertMs:R.pointMs
  hand=still?(phrase==='smile'?.55:1):smooth(dt/period)
  return [phrase,pose(phrase,hand)]
}


let position,trip,focus,mark,nextFlight=0
function destination(q,view,still){
  const {w,h}=view
  if(!q.filled)return {x:w*L.idleX,y:h*L.idleY,d:Math.min(h*L.idleHeight,w*L.idleWidth)}
  const d=Math.min(h*L.workHeight,w*L.workWidth)
  const x=w-L.sideInset*d
  const clearance=L.resultModes.includes(q.mode)?L.resultLift:L.avoidRows
  const home={x,y:h*L.homeY,d}
  if(still||!ctx.parts.flight||!q.row)return home
  // Retain the side of the line while the same paragraph crosses the centre.
  const side=mark?.group===q.group&&Math.abs(q.y/h-L.flipY)<M.sideBand?mark.side:q.y<h*L.flipY?1:-1
  const y=clamp(q.y+side*d*clearance,d*L.edgeInset,h-d*L.edgeInset)
  return {x,y,d,side,group:q.group}
}
function settledAim(q,now,d){
  if(!q.row){focus=null;return false}
  if(!focus||q.group!==focus.group||Math.abs(q.y-focus.y)>M.focusBand*d){
    focus={group:q.group,y:q.y,at:now}
  }
  // Never chase a header, an entering document or a sweeping image row by row.
  if(q.phase==='observe'||q.phase==='settle')return false
  if(q.phase==='aim'&&describe(q)[0]==='guide')return false
  if((q.mode==='photo'||q.mode==='compare')&&mark?.group===q.group&&mark.picture)return false
  return q.phase==='active'||now-focus.at>=M.confirmMs
}
const ease=t=>{t=clamp(t);return t*t*t*(t*(t*6-15)+10)}
function pathAt(plan,t){
  const {from,to,kind}=plan
  const a=M.anticipate,b=M.landing,span=b-a
  const take=smooth(t/a),drive=smooth((t-a)/span),park=ease((t-b)/(1-b))
  const spring=take-drive,brake=drive-park
  const bow=4*drive*(1-drive)
  const {dx,dy,distance}=plan
  const small=Math.min(from.d,to.d)
  const strength=kind==='drift'?Math.min(1,distance/M.near):1
  // Meter the recoil in body heights, independently of the distance travelled.
  const offset=small*strength*(M.passBy*brake-M.load*spring)
  const norm=Math.hypot(dx,dy)||1
  let x=from.x+dx*drive+dx/norm*offset
  let y=from.y+dy*drive+dy/norm*offset
  const d=mix(from.d,to.d,ease((t-a)/span))
  if(kind==='shrink'){
    const pathSign=Math.sign(dx)||1
    y+=Math.min(from.d,to.d)*M.jumpLift*spring-M.entryArc*Math.max(from.d,to.d)*bow*pathSign
  }else{
    const depth=kind==='drift'?M.glideBow:M.jumpIn
    x-=small*strength*depth*bow
    y-=small*strength*M.jumpLift*bow*Math.abs(dx/norm)
  }
  const tDepth=kind==='warp'?ramp(0,M.warpFade,drive)*ramp(0,M.warpFade,1-drive):0
  // The warp moves continuously through depth. Only the star stays at full size.
  const scale=mix(1,M.warpScale,tDepth)
  const direction=(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy))||1
  const turn=drive-ease((t-a-M.wingLag)/span)
  const roll=direction*strength*(M.bankDeg*(bow+turn)-M.brakeDeg*(spring+brake))
  const beat=t<a?'gather':t<b?'flight':'settle'
  const stroke=kind==='drift'?null:clamp((t-M.wingLag)/(1-M.wingLag))
  return {x,y,d,scale,opacity:1-tDepth,roll,beat,stroke,kind,canFlap:plan.canFlap,energy:strength*(bow-spring-brake)}
}
function travel(q,view,now,reset){
  const dest=destination(q,view,view.reduced)
  if(reset||!position||view.reduced||!ctx.parts.flight){
    trip=mark=focus=null;position=dest;nextFlight=0
  }
  const stable=settledAim(q,now,dest.d)
  const resized=(trip?.to||position).d!==dest.d
  const relocate=stable&&!trip&&now>=nextFlight
  if(resized||relocate){
    const to=resized?destination(q,view,true):dest
    const dx=to.x-position.x,dy=to.y-position.y
    const distance=Math.hypot(dx,dy)/to.d
    const groupRead=phrase==='guide'&&q.group===mark?.group
    const minimum=groupRead?Math.max(M.still,M.readStep):M.still
    const kind=resized?'shrink':distance<minimum?'hold':distance<=M.near?'drift':distance<=M.middle?'jump':'warp'
    if(!resized)mark={group:q.group,side:dest.side,picture:q.mode==='photo'||q.mode==='compare'}
    else mark=null
    if(kind!=='hold'){
      trip={kind,from:position,to,dx,dy,distance,start:now,canFlap:resized||hand<=R.peekPart||readAt===now,duration:M[kind+'Ms']}
      nextFlight=now+trip.duration+M.followMs
    }
  }
  if(!trip)return {...position,scale:1,opacity:1,kind:'hold',beat:'poise',roll:0,energy:0}
  const t=clamp((now-trip.start)/trip.duration)
  const p=pathAt(trip,t)
  position={x:p.x,y:p.y,d:p.d}
  if(t===1){position=trip.to;trip=null}
  return p
}
function accent(body,now,stage){
  const duration=stage==='charge'?R.chargeMs:R.recoilMs
  const at=stage==='cast'?castAt:began
  const t=clamp((now-at)/duration)
  // A small opposing movement at the shoulder. Never distort the face or use the
  // hand as a substitute for the tracked emitter.
  const wind=stage==='charge'?smooth(t):stage==='cast'?1-smooth(t/R.throwPart):0
  const recoil=stage==='cast'?Math.sin(Math.PI*t)**2:0
  const pressure=-R.windup*wind+R.recoil*recoil
  body.x+=pressure*body.d
  body.y+=R.windup*body.d*(wind-recoil)
  body.roll+=R.handBankDeg*(recoil-wind)
  body.energy+=recoil-wind
}


// Target changes move the star independently. At rest it recovers a beat
// after the body. Only the beam end is locked to the current cursor sample.
let aiming,previousAt,deflection=0
function emitter(body,now,beam){
  const {x,y,d}=body
  const dt=previousAt==null?0:Math.max(0,now-previousAt)
  previousAt=now
  const ahead=trip?pathAt(trip,clamp((now+M.leadMs-trip.start)/trip.duration)):body
  const canAim=q.row&&q.phase!=='observe'&&q.phase!=='rest'
  const look=canAim?Math.tanh((q.y-y)/d):0
  const dx=clamp((ahead.x-x)/d,-M.jumpIn,S.glance)
  const dy=clamp((ahead.y-y)/d,-M.jumpIn,M.jumpIn)
  const goal={dx,dy:dy+S.glance*look,expansion:q.row?1:0}
  if(!aiming||view.reduced||!ctx.parts.flight)aiming={...goal}
  const k=1-Math.exp(-dt/S.springMs)
  aiming.dx=mix(aiming.dx,goal.dx,k)
  aiming.dy=mix(aiming.dy,goal.dy,k)
  aiming.expansion=mix(aiming.expansion,goal.expansion,1-Math.exp(-dt/S.glanceMs))
  // Minimum deflection of the emitter onto a tangent to the protected circle.
  // Project only while necessary, then let the star drift back instead of snapping.
  const rx=aiming.dx-S.left,ry=aiming.dy-S.up
  const azimuth=Math.atan2(ry,rx)
  const radius=Math.max(S.clearance,Math.hypot(rx,ry))
  deflection*=1-k
  if(beam){
    const vx=(q.x-x)/d,vy=(q.y-y)/d
    const delta=Math.atan2(rx*vy-ry*vx,rx*vx+ry*vy)
    const spread=Math.acos(clamp(S.clearance/radius))+Math.acos(clamp(S.clearance/(Math.hypot(vx,vy)||S.clearance)))
    deflection=clamp(deflection,delta-spread,delta+spread)
  }
  const angle=azimuth+deflection
  return {ox:x+d*radius*Math.cos(angle),oy:y+d*radius*Math.sin(angle)}
}
