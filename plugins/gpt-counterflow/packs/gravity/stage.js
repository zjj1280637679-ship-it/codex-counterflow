// All poses use the shared camera. The travelling node owns a single circular field.
let w,h,reduced,light,clock=0,previous=null,request=0,tx=.52,ty=.48,x=.52,y=.48
let transition=1,travelMs=0,blendMs=motion.pathBlendMs
const emblem=document.createElement('canvas')
emblem.className='gravity-guide'
ctx.add(emblem,'paper',{side:'back'})
const list=sizes.map((spec,i)=>{
  const id=spec.id
  const node=document.createElement('div')
  node.className='gravity-disc gravity-material';node.dataset.orb=id
  node.append(document.createElement('i'))
  const actor=ctx.traveller(node,{space:'screen',opacity:0})
  return {node,id,i,spec,actor}
})
// While the centre is still behind the paper the leading spherical cap
// already covers some of the ink. One visual mask, never a second field.
function slice(a,cx,cy,z,scale){
  const dz=z-2,depth=a.spec.radius*(flight?.depthPerRadius??0)
  if(a.node.hidden||dz<=0||dz>=depth){
    if(a.face&&!a.face.hidden)a.face.hidden=true
    return
  }
  if(!a.face){
    const face=document.createElement('div')
    face.className='gravity-material gravity-face'
    face.append(document.createElement('i'))
    face.style.cssText=a.node.style.cssText
    a.face=ctx.add(face,'paper')
  }
  const face=a.face
  if(face.hidden)face.hidden=false
  const cut=Math.sqrt(1-(dz/depth)**2)
  face.style.transform='translate3d('+cx+'px,'+cy+'px,0) scale('+scale+') translate(-50%,-50%)'
  face.style.clipPath='circle('+(a.r*cut).toFixed(3)+'px at 50% 50%)'
}
// A few dotted rules in a genuinely empty aperture. No simulated work or fake rows.
function ruler(){
  if(ctx.signal.aborted||!w||!h)return
  const c=emblem.getContext('2d')
  const px=emblem.width/w
  c.setTransform(px,0,0,emblem.height/h,0,0);c.clearRect(0,0,w,h)
  c.fillStyle=light?'#34526b':'#9ac2e5'
  const gap=Math.max(11,Math.min(w,h)/32)
  for(let v=h/2-Math.floor(.47*h/gap)*gap;v<h*.97;v+=gap){
    for(let u=w*.05;u<w*.96;u+=6.25){
      const pt=ctx.fieldPoint(u,v)
      c.fillRect(u,pt.y,2,.86)
    }
  }
}
const signal=ctx.signal
signal.addEventListener('abort',()=>cancelAnimationFrame(request),{once:true})
function move(){
  const all=opts.size==='all',path=reduced?'still':opts.path
  const s=Math.min(w,h),t=tau*clock/motion.periodMs
  for(const a of list){
    const {node,id,spec}=a
    shade(a)
    const visible=all||opts.size===id
    if(node.hidden===visible){
      node.hidden=!visible
      if(!visible)a.actor.set({opacity:0,gravityRadius:0})
    }
    const r=a.r
    const [baseX,baseY]=all?spec.origin:motion.singleCentre
    let u=baseX,v=baseY,scale=1
    if(path==='glide'){
      const f=t+(all?spec.phase:0),[x0,rx,ry,phase]=all?motion.groupOrbit:motion.singleOrbit
      u=x0+rx*Math.sin(f);v=baseY+ry*Math.sin(f*2+phase)
    }else if(path==='flight'){
      ;[u,v,scale]=pathPoint(travelMs/flight.periodMs+spec.phase/tau)
    }else if(path==='cursor'){
      u=x+(all?(baseX-.5)*motion.followSpread[0]:0);v=y+(all?(baseY-.5)*motion.followSpread[1]:0)
    }
    if(transition<1&&a.from){
      const f=smooth(transition)
      u=mix(a.from[0],u,f);v=mix(a.from[1],v,f);scale=mix(a.from[2],scale,f)
    }
    // Use the same projection as the visible body, including any camera safety limits.
    const projection=ctx.project(u,v,2/scale,'screen')
    scale=projection.scale
    const guard=Math.min(s*.5,r*scale+motion.margin*s)
    const cx=keepInside?clamp(u*w,guard,w-guard):u*w
    const cy=keepInside?clamp(v*h,guard,h-guard):v*h
    a.at=[cx/w,cy/h,scale]
    slice(a,cx,cy,projection.z,scale)
    if(visible)a.actor.set({x:a.at[0],y:a.at[1],z:projection.z,opacity:1,gravityRadius:r,
      polarity:a.value,mass:spec.strength,reach:spec.reach})
  }
}
function running(){return transition<1||blend<1||frames.length>1||opts.path==='glide'||opts.path==='flight'}
function schedule(){
  if(!request&&!signal.aborted&&!document.hidden&&!reduced&&(opts.path==='cursor'||running()))request=requestAnimationFrame(advance)
}
function advance(now){
  request=0
  if(reduced||signal.aborted||document.hidden)return
  const dt=previous===null?0:clamp(now-previous,0,maxStepMs)
  previous=now
  transition=Math.min(1,transition+dt/blendMs)
  blend=Math.min(1,blend+dt/motion.forceBlendMs)
  if(blend===1&&frames.length>1)age+=dt
  if(opts.path==='glide')clock+=dt
  if(opts.path==='flight')travelMs=(travelMs+dt)%flight.periodMs
  const ease=1-Math.exp(-dt/motion.followMs)
  x=mix(x,tx,ease);y=mix(y,ty,ease)
  const done=Math.abs(x-tx)*w+Math.abs(y-ty)*h<.08
  if(done){x=tx;y=ty}
  move()
  if(running()||(!done&&opts.path==='cursor'))schedule()
  else previous=null
}
function choose(){
  for(const button of picks)button.setAttribute('aria-pressed',String(button.dataset.size===opts.size))
  for(const button of effects)button.setAttribute('aria-pressed',String(button.dataset.force===opts.force))
  for(const button of modes){
    button.setAttribute('aria-pressed',String(button.dataset.path===(reduced?'still':opts.path)))
    button.disabled=reduced&&button.dataset.path!=='still'
  }
  cancelAnimationFrame(request);request=0;previous=null
  move();schedule()
}
for(const b of picks)b.addEventListener('click',()=>{if(opts.path!=='flight')transition=1;opts.size=b.dataset.size;choose()})
for(const b of effects)b.addEventListener('click',()=>{
  if(opts.force===b.dataset.force)return
  for(const a of list)a.start=a.value
  opts.force=b.dataset.force;age=0;blend=reduced?1:0
  frames=forces.find(f=>f.id===opts.force).frames
  choose()
})
for(const b of modes)b.addEventListener('click',()=>{
  if(opts.path===b.dataset.path)return
  for(const a of list)a.from=a.at
  blendMs=opts.path==='flight'||b.dataset.path==='flight'?flight.blendMs:motion.pathBlendMs
  transition=reduced?1:0;opts.path=b.dataset.path;choose()
})
window.addEventListener('pointermove',e=>{
  if(reduced||opts.path!=='cursor'||e.target.closest?.('#settings'))return
  tx=clamp(e.clientX/w);ty=clamp(e.clientY/h);schedule()
},{signal,passive:true})
document.addEventListener('visibilitychange',()=>{previous=null;schedule()},{signal})
return {idleField:ruler,draw(view){
  ;({w,h,light,reduced}=view)
  if(reduced)transition=blend=1
  emblem.width=Math.ceil(w*view.dpr);emblem.height=Math.ceil(h*view.dpr)
  for(const a of list){
    a.r=Math.min(w,h)*a.spec.radius
    for(const el of a.face?[a.node,a.face]:[a.node])
      el.style.width=el.style.height=el.style.fontSize=a.r*2+'px'
  }
  choose()
}}
