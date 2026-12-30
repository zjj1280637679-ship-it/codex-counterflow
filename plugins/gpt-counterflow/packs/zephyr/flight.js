// Periodic Hermite interpolation with continuous incoming and outgoing tangents.
function sample(t){
  const path=B.path, n=path.length-1
  let i=0
  while(i<n-1&&t>path[i+1][0])i++
  const a=path[i-1]||path[n-1],b=path[i],c=path[i+1],d=path[i+2]||path[1]
  const spanT=c[0]-b[0],u=(t-b[0])/spanT
  return b.map((v,k)=>{
    const m=(c[k]-a[k])/(c[0]-a[0]+(i===0?1:0)),p=(d[k]-b[k])/(d[0]-b[0]+(i===n-1?1:0))
    return mix(v,c[k],u*u*(3-2*u))+spanT*u*(1-u)*(m*(1-u)-p*u)
  })
}
// Keep the arc in the low clouds as the square painting is cropped to the panel.
// The ridge and village block flight. Clouds may overlap either wing.
function cloudPass(v,z,pixels){
  const route=B.cloudPass
  if(!route||z<=route.startZ)return v
  const cloud=layers[route.guide],pivot=h*config.horizon
  const anchor=cloud.top+route.heightFraction*cloud.height-side*config.horizon
  const follow=ramp(route.startZ,layers.range.z,z)*ramp(layers.ship.z,cloud.z,z)
  const cloudDrift=motion[route.guide].y
  let y=v*h+(anchor*(base.k-h*(1+margin)/side)+cloudDrift)*follow
  const unit=Math.min(w,h),ease=unit*route.ease
  for(const {id,solidAt,release} of route.solids){
    const sheet=layers[id]
    if(z<=sheet.z-release)continue
    const offset=motion[id]
    const top=base.y+base.k*(sheet.top+solidAt*sheet.height)
    const limit=pivot+offset.y+(top-pivot)*offset.q-pixels/2-unit*route.clearance
    // Round the transition into the limit, then release gradually in front.
    const blend=ease>0?Math.max(0,1-Math.abs(y-limit)/ease):0
    const above=Math.min(y,limit)-ease*blend*blend*.25
    y=mix(y,above,ramp(sheet.z-release,sheet.z,z))
  }
  return y/h
}
const nearZ=setting('butterfly.nearZ',B.nearZ,[.57,1.83],increasing)
const shrinkZ=setting('butterfly.shrinkZ',B.shrinkZ,[3.05,8.25],increasing)
const fogZ=setting('butterfly.fogZ',B.fogZ,[3,6],increasing)
const fogGain=setting('butterfly.fogGain',B.fogGain,[.28,.04],v=>pair(v)&&v.every(unsigned))
function mountButterfly(){
  const sprite=document.createElement('canvas')
  sprite.className='zp-butterfly'
  const paint=makeMorpho(sprite),traveller=ctx.traveller(sprite,{space:'screen',opacity:0})
  function resize(){sprite.style.width=sprite.style.height=span+'px'}
  function dispose(){traveller.remove();sprite.width=sprite.height=0}
  resize()
  function render(t){
    const [,u,v,depth,heading,pitch,bank]=sample(t),a=t*tau
    const projection=ctx.project(u,v,depth,'screen'),z=projection.z
    const near=1-ramp(nearZ[0],nearZ[1],z)
    // A slow, extended upstroke at the camera. Integer harmonics keep the seam closed.
    const stroke=reduced?-.21:tau*B.pulseCount*t+6.9*Math.sin(a-.31)+.84*Math.sin(5*a)+.19*Math.sin(13*a)
    const drift=reduced?0:1
    const scale=mix(1,B.farScale,ramp(shrinkZ[0],shrinkZ[1],z))
    const factor=(ctx.localScale?.(scale)??scale)*projection.scale
    const x=u+.007*Math.sin(8*a)*drift
    const pixels=span*factor
    const y=cloudPass(v+drift*(.006*Math.sin(11*a)+.0028*Math.cos(stroke-.8)),z,pixels)
    pose={x:x*w,y:y*h,z,pixels,heading,stroke,wakeAlpha:wakeStrength(z)}
    pose.tips=paint({heading:heading+.067*Math.sin(9*a),pitch:pitch-.071*Math.cos(stroke),bank,stroke,near,light,pixels})
    traveller.set({x,y,z,scale,opacity:1,fog:mix(fogGain[0],fogGain[1],ramp(fogZ[0],fogZ[1],z)),
      gravityRadius:features.repel===false?0:span*B.radius,polarity:'repel',mass:B.force,reach:B.reach})
  }
  return {resize,dispose,render}
}
function renderPass(){
  if(!ready||!w||!h||signal.aborted)return
  const t=reduced?B.quietPhase:(time%periodMs)/periodMs
  parallax(time*.001)
  if(features.butterfly===false){actor?.dispose();actor=null;pose=null}
  else (actor??=mountButterfly()).render(t)
  if(reduced||!pose||features.wake===false)trail.length=0
  paintEffects(time*.001)
}
function queue(){
  if(!raf&&ready&&!reduced&&!signal.aborted&&!document.hidden&&
     (actor||effects.some(p=>p.part!=='wake'&&features[p.part]!==false)))raf=requestAnimationFrame(flyPass)
}
function flyPass(now){
  raf=0
  if(document.hidden||signal.aborted||reduced)return
  if(prev!==null)time+=clamp(now-prev,0,maxStepMs)
  prev=now
  renderPass();queue()
}
function pause(){cancelAnimationFrame(raf);prev=null;raf=0}
signal.addEventListener('abort',pause,{once:true})
document.addEventListener('visibilitychange',()=>{pause();queue()},{signal})
return {
  draw(view){
    if(w!==view.w||h!==view.h)trail.length=0
    ;({w,h,light,reduced}=view)
    if(!ready||!w||!h)return
    if(reduced)pause()
    place();renderPass();queue()
  },
  camera(x,y,k){dx=x;dy=y;zoom=k;if(ready&&(reduced||!raf)){parallax(time*.001);paintEffects(time*.001)}},
  parts(next){features=next;pause();renderPass();queue()},
  dispose(){pause();actor?.dispose();actor=null}
}
