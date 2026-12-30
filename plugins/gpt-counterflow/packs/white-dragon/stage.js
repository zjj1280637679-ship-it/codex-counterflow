if(typeof ctx.onPlayback!=='function')throw Error('needs playback API')
const live=()=>!ctx.signal.aborted
const make=(name,parent)=>{
  const el=document.createElement('div')
  el.className='wd-'+name
  if(parent)parent.append(el)
  else ctx.add(el,L.plane,{lit:false,fog:false})
  return el
}
// The beam is below the opaque body. A hit on the right of the face is
// served from the far side of the satellite orbit.
const ray=make('ray'),player=make('player'),core=make('core'),hit=make('hit')
const cradle=make('cradle',player)
make('halo',cradle);make('arc',cradle)
make('aura',core);make('orbit',core);make('gem',core)
player.style.setProperty('--breath',R.breathMs+'ms')
player.style.setProperty('--bob',R.breathHeight+'em')
player.style.setProperty('--lean',R.breathAngle+'deg')
core.style.setProperty('--pulse',S.pulseMs+'ms')
ray.style.height=S.linePx+'px'
const layers=[player,core,ray,hit]
for(const el of layers)el.hidden=true
const frames=new Map()
for(const key of new Set(Object.values(tracks).flatMap(seq=>seq.map(item=>item[1])))){
  if(!textures[key])throw Error('missing pose')
  const img=new Image()
  img.className='wd-pose';img.alt=''
  img.src='data:image/webp;base64,'+textures[key]
  frames.set(key,img)
}
let view,q,ready=false,poseId='',tone='',motion,request=0,wake=0,reset=true
const move=(el,x,y,s=1)=>{el.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+s+')'}
const tag=(el,k,v)=>{if(el.dataset[k]!==String(v))el.dataset[k]=v}
const size=(el,n)=>{const px=n+'px';if(el.style.fontSize!==px)el.style.fontSize=px}
function focusLight(body,now,stage){
  const active=q.phase==='active'&&q.point!=='row'&&q.row&&!view.reduced
  const beam=active&&S.modes.includes(q.mode)&&ctx.parts.ray
  const satellite=ctx.parts.satellite
  const color=describe(q)[1]
  const tint=palette[color][Number(view.light)]
  if(tint!==tone){
    tone=tint
    for(const el of layers)el.style.setProperty('--tone',tone)
  }
  hit.hidden=!satellite||!active
  core.hidden=!satellite
  ray.hidden=!satellite||!beam
  if(!satellite)return
  const {x,y,d}=body
  let ox=x-d*S.left,oy=y-d*S.up
  // Test the segment against a protective circle. Shift only the emitter.
  if(beam){
    const vx=q.x-ox,vy=q.y-oy
    const u=clamp(((x-ox)*vx+(y-oy)*vy)/(vx*vx+vy*vy||1))
    if(Math.hypot(ox+vx*u-x,oy+vy*u-y)<S.clearance*d){
      const theta=Math.atan2(q.y-y,q.x-x)
      ox=x+Math.cos(theta)*S.left*d;oy=y+Math.sin(theta)*S.left*d
    }
  }
  const angle=q.row?Math.atan2(q.y-oy,q.x-ox):0
  const expansion=stage==='charge'?ramp(0,R.chargeMs,now-began):stage==='cast'?1:0
  const swell=mix(S.idleScale,1,q.row?ramp(0,R.reactionMs,now-began):0)
  size(core,d*S.diameter)
  core.style.setProperty('--heading',angle+'rad')
  move(core,ox,oy,swell*(1+expansion*S.hitSize))
  if(active){
    tag(hit,'point',q.point)
    size(hit,body.d*S.hitSize)
    move(hit,q.x,q.y)
    if(beam){
      const length=Math.hypot(q.x-ox,q.y-oy)
      ray.style.transform='translate3d('+ox+'px,'+(oy-S.linePx/2)+'px,0) rotate('+angle+'rad) scaleX('+length/100+')'
    }
  }
}
function paint(){
  if(!ready||!view||!q||!live()||document.hidden)return
  const now=performance.now()
  const body=travel(q,view,now,reset)
  reset=false
  const [stage,key]=poseAt(q,now,view.reduced)
  if(key!==poseId){
    frames.get(poseId)?.remove()
    cradle.append(frames.get(key));poseId=key
    tag(player,'pose',key)
  }
  player.hidden=false
  size(player,body.d)
  player.style.opacity=String(body.opacity)
  move(player,body.x,body.y,body.scale)
  tag(player,'state',stage);tag(player,'cue',q.mode);tag(player,'phase',q.phase)
  tag(player,'row',q.row);tag(player,'travel',body.kind)
  focusLight(body,now,stage)
  // The tape drives all active work. Only movement tails, recovery and a brief
  // blink need a local JS frame. Breathing and idle glints stay on CSS clocks.
  if(view.reduced||request||wake)return
  if(q.phase!=='rest')return
  if(!trip&&stage==='idle'&&(now-began)%R.blinkMs>=R.blinkSpanMs){
    wake=setTimeout(()=>{wake=0;guardedPaint()},R.blinkMs-(now-began)%R.blinkMs)
  }else request=requestAnimationFrame(()=>{request=0;guardedPaint()})
}
function guardedPaint(){
  try{paint()}catch{ctx.fail()}
}
function stopClock(){
  if(request)cancelAnimationFrame(request)
  if(wake)clearTimeout(wake)
  request=wake=0
}
function observe(sample){
  if(!ready||!live())return
  stopClock();q=sample
  interpret(q,performance.now())
  paint()
}
Promise.all([...frames.values()].map(async img=>{
  await img.decode()
  if(img.naturalHeight<=L.sourcePaddingPx*2)throw Error('invalid padding')
  img.style.height=img.naturalHeight/(img.naturalHeight-L.sourcePaddingPx*2)+'em'
})).then(()=>{
  if(!live())return
  ready=true
  ctx.onPlayback(observe)
}).catch(()=>ctx.fail())
document.addEventListener('visibilitychange',()=>{
  stopClock()
  if(!document.hidden)guardedPaint()
},{signal:ctx.signal})
return {
  draw(next){
    reset=reset||!view||view.w!==next.w||view.h!==next.h||view.reduced!==next.reduced
    view=next;stopClock();paint()
  },
  parts(){reset=true;stopClock();paint()},
  dispose(){stopClock();frames.clear();ready=false;q=null}
}
