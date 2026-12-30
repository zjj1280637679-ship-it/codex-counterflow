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
function mountButterfly(){
  const sprite=document.createElement('canvas')
  sprite.className='hz-butterfly'
  const paint=makeMorpho(sprite),traveller=ctx.traveller(sprite,{space:'screen',opacity:0})
  function resize(){sprite.style.width=sprite.style.height=span+'px'}
  function dispose(){traveller.remove();sprite.width=sprite.height=0}
  resize()
  function render(t){
    const [,u,v,z,heading,pitch,bank]=sample(t),a=t*tau
    const near=1-ramp(.57,1.83,z)
    // A slow, extended upstroke at the camera. Integer harmonics keep the seam closed.
    const stroke=reduced?-.21:tau*B.pulseCount*t+6.9*Math.sin(a-.31)+.84*Math.sin(5*a)+.19*Math.sin(13*a)
    const drift=reduced?0:1
    const scale=mix(1,B.farScale,ramp(3.05,8.25,z))
    const factor=scale*2/z
    const x=u+.007*Math.sin(8*a)*drift
    const y=v+drift*(.006*Math.sin(11*a)+.0028*Math.cos(stroke-.8))
    const pixels=span*factor
    paint({heading:heading+.067*Math.sin(9*a),pitch:pitch-.071*Math.cos(stroke),bank,stroke,near,light,pixels})
    traveller.set({x,y,z,scale,opacity:1,fog:mix(.28,.04,ramp(3,6,z)),
      gravityRadius:features.repel===false?0:span*B.radius,polarity:'repel',mass:B.force,reach:B.reach})
  }
  return {resize,dispose,render}
}
function renderPass(){
  if(!ready||!w||!h||signal.aborted)return
  const t=reduced?B.quietPhase:time/periodMs
  parallax(t)
  if(features.butterfly===false){actor?.dispose();actor=null}
  else (actor??=mountButterfly()).render(t)
}
function queue(){
  if(!raf&&ready&&!reduced&&!signal.aborted&&!document.hidden&&(actor||features.breeze!==false))raf=requestAnimationFrame(flyPass)
}
function flyPass(now){
  raf=0
  if(document.hidden||signal.aborted||reduced)return
  if(prev!==null)time=(time+clamp(now-prev,0,72))%periodMs
  prev=now
  renderPass();queue()
}
function pause(){cancelAnimationFrame(raf);prev=null;raf=0}
signal.addEventListener('abort',pause,{once:true})
document.addEventListener('visibilitychange',()=>{pause();queue()},{signal})
return {
  draw(view){
    ;({w,h,light,reduced}=view)
    if(!ready||!w||!h)return
    if(reduced)pause()
    place();renderPass();queue()
  },
  camera(x,y,k){dx=x;dy=y;zoom=k;if(ready)parallax(reduced?B.quietPhase:time/periodMs)},
  parts(next){features=next;pause();renderPass();queue()},
  dispose(){pause();actor?.dispose();actor=null}
}
