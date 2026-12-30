// One frame clock for all motion. Art and flight have independent coordinate systems.
const {signal,config}=ctx
const {tau,clamp,ramp,mix}=ctx.paint
const {side,margin,layers,lamps,periodMs,butterfly:B,atlas,weather}=config
// The JSON profile is authoritative. These profiles are for older local config files
// and individual unreadable fields only. They do not bound valid overrides.
const legacyPasses={
  navigation:[6.83,0,.49,1.45],flight:[3.69,.12,.66,1.6],shadow:[2.76,.44,1,.72],
  ripple:[2.105,.56,1,.9],'petals-back':[2.08,.24,1,1.3],'petals-front':[.86,.24,1,1.3],
  'pollen-drift':[1.045,0,1,1.4]
}
const warned=new Set()
function report(path,why){
  if(warned.has(path))return
  warned.add(path)
  if(typeof ctx.warn==='function')ctx.warn(path,why)
  else console.warn('[zephyr]',path,why)
}
const positive=x=>Number.isFinite(x)&&x>0
const unsigned=x=>Number.isFinite(x)&&x>=0
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)
const increasing=v=>pair(v)&&v[0]<v[1]
function setting(path,value,fallback,check=positive){
  if(check(value))return value
  if(value!==undefined)report(path,'Invalid value, using the legacy setting for this field')
  return fallback
}
// Native canvas protection applies independently of creative sampling settings.
// One full RGBA surface must fit within 64 MiB before compositor overhead.
const safety={maxPixels:64*1024*1024/4,maxDimension:16384,maxParticles:16384}
function particleCount(key,value){
  if(!Number.isSafeInteger(value)||value<0||value>safety.maxParticles){
    report(key,'Invalid or excessive count, pass skipped')
    return 0
  }
  return value
}
const render=config.render||{},camera=config.camera||{}
const maxStepMs=setting('render.maxStepMs',render.maxStepMs,72)
const maxEdgePx=setting('render.maxEdgePx',render.maxEdgePx,1500)
const deviceScale=setting('render.deviceScale',render.deviceScale,1)
const wingResolution=setting('render.wingResolution',render.wingResolution,[[0,144],[48,336],[148,672]],
  rows=>Array.isArray(rows)&&rows.length>0&&rows.every((row,i)=>pair(row)&&
    (i?row[0]>rows[i-1][0]:row[0]===0)&&Number.isSafeInteger(row[1])&&row[1]>0&&row[1]**2<=safety.maxPixels))
const panX=setting('camera.panX',camera.panX,.018,unsigned)
const panY=setting('camera.panY',camera.panY,.015,unsigned)
const zoomGain=setting('camera.zoomGain',camera.zoomGain,.48,Number.isFinite)
const farZoom=setting('camera.farZoom',camera.farZoom,.1,Number.isFinite)
const landZoom=setting('camera.landZoom',camera.landZoom,.52,Number.isFinite)
let w=0,h=0,span=0,ready=false,light=true,reduced=false,time=0,prev=null,raf=0,dx=0,dy=0,zoom=0
let features=ctx.parts||{},actor=null,pose=null,base,far
const nodes={},decode=[],motion={},effects=[],planes=Object.entries(layers)
const fract=x=>x-Math.floor(x)
const noise=x=>fract(43758.5453*Math.sin(x*98.121+1.17))
function attach(node,key,z,fog=0){
  node.className='zp-plate zp-'+key
  nodes[key]=ctx.add(node,z,{fog,blurFloorDevicePx:config.blurFloorDevicePx})
  return node
}
for(const [key,entry] of planes){
  motion[key]={}
  const {texture,z,sway,glide,fade}=entry
  const img=attach(new Image(),key,z,entry.fog??(z>3?.035:z>2?.016:0))
  if(sway)img.classList.add('zp-plant')
  if(glide&&key!=='ship'&&key!=='range')img.classList.add('zp-cloud')
  if(fade)img.classList.add('zp-bank')
  img.alt='';img.decoding='async'
  img.src='data:image/webp;base64,'+textures[texture]
  const {w:iw,h:ih}=atlas[texture]
  decode.push(img.decode().then(()=>{
    if(img.naturalWidth!==iw||img.naturalHeight!==ih)throw Error('atlas mismatch '+key)
  }))
}
const star=attach(document.createElement('canvas'),'stars',9.46)
const city=attach(document.createElement('canvas'),'windows',3.099)
const cabin=attach(document.createElement('canvas'),'lights',7.409)
const shade=attach(document.createElement('div'),'wash',2.044)
const nightPairs=[[star,'sky'],[city,'land'],[cabin,'ship']]
// The three night maps use fixed atlas coordinates, independent of viewport and camera.
let nightReady=false
for(const [node,key] of nightPairs){
  motion[key].lights=node
  node.addEventListener('contextrestored',()=>lightMap(node,key),{signal})
}
Promise.all(decode).then(()=>{
  if(signal.aborted)return
  ready=true;ctx.flag('zephyr',true);ctx.redraw()
}).catch(()=>{if(!signal.aborted)ctx.fail()})

function lightMap(node,key){
  const box=layers[key]
  node.width=box.width;node.height=box.height
  const g=node.getContext('2d')
  let seed=7627
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  g.translate(-box.left,-box.top)
  if(key==='sky'){
    for(let i=0;i<385;i++){
      const x=random()*side,y=random()*side*.41
      const size=.35+random()**6*1.26
      g.globalAlpha=(.23+.75*random())*(1-ramp(.215,.387,y/side))
      g.fillStyle=i%6?'#e6f2ff':'#ffe3ab'
      g.beginPath();g.arc(x,y,size,0,tau);g.fill()
      if(size>1.35){g.fillRect(x-.42,y-3.6,.84,7.2);g.fillRect(x-3,y-.42,6,.84)}
    }
  }else if(key==='land'){
    for(const [x,y] of lamps.land){
      const grad=g.createRadialGradient(x,y,.5,x,y,7)
      grad.addColorStop(0,'#fffadc');grad.addColorStop(.24,'#ffb446d1')
      grad.addColorStop(.51,'#ff9c2b44');grad.addColorStop(1,'#fb9c1a00')
      g.fillStyle=grad;g.fillRect(x-7,y-7,14,14)
    }
  }else{
    for(const [x,y,m,n,u,v,count] of lamps.ship)for(let i=0,nLights=particleCount('lamps.ship.count',count);i<nLights;i++){
      const t=i/count,s=1-t
      if(random()<.36)continue
      const xx=x*s*s+2*m*s*t+u*t*t,yy=y*s*s+2*n*s*t+v*t*t
      g.globalAlpha=(.4+.6*random())*ramp(190,782,xx)
      g.fillStyle=random()<.6?'#c4faff':'#ffdba6'
      g.fillRect(xx,yy,1.1+random()*.9,1.2)
    }
    g.globalAlpha=1;g.globalCompositeOperation='destination-in'
    g.drawImage(nodes.ship,box.left,box.top)
  }
}
function locate(node,key){
  const l=layers[key],{x,y,k}=l.far?far:base
  const X=x+l.left*k,Y=y+l.top*k
  Object.assign(node.style,{left:X+'px',top:Y+'px',width:l.width*k+'px',height:l.height*k+'px',
    transformOrigin:(w*.5-X)+'px '+(h*config.horizon-Y)+'px'})
}
function place(){
  const sw=Math.min(w,h),size=Math.max(w,h),d=size*(1+margin)
  base={x:(w-size)*config.focus-(d-size)*.5,y:(h-d)*config.horizon,k:d/side}
  const f=Math.min(w*1.006,h*1.05)
  const aim=config.shipY+.071*ramp(.82,.35,w/h)-.036*ramp(1.3,2.5,w/h)
  far={x:(w-f)*.5,y:h*aim-f*config.shipY,k:f/side}
  for(const [key,l] of planes){
    locate(nodes[key],key)
    if(!l.sway)continue
    const m=motion[key],u=l.left+l.width*l.root
    const px=base.x+u*base.k-w/2,py=base.y+(l.top+l.height*.973)*base.k-h*config.horizon
    m.windX=u/side
    m.pivot=' translate('+px+'px,'+py+'px) rotate('
    m.back='deg) translate('+(-px)+'px,'+(-py)+'px)'+(l.flip?' scaleX(-1)':'')
    m.turn=null
  }
  for(const [item,key] of nightPairs){
    item.hidden=light
    if(!light){
      locate(item,key)
      if(!nightReady)lightMap(item,key)
      item.style.transform=nodes[key].style.transform
    }
  }
  if(!light)nightReady=true
  span=B.span*sw
  actor?.resize()
}
function windAt(t,x,delay){
  const a=tau*((t-delay)/weather.wind.seconds+.51*x)
  return -.26+.66*Math.sin(a)+.33*Math.sin(2*a+.91)+.15*Math.sin(4*a+.2)+
    .13*Math.sin(t*weather.wind.gusts*3.2+x*9-delay*2)
}
function parallax(t){
  if(!base)return
  const s=Math.min(w,h),hx=clamp(dx,-s*panX,s*panX),hy=clamp(dy,-s*panY,s*panY)
  for(const [key,l] of planes){
    let x=hx*l.pan,y=hy*l.pan
    const q=1+zoomGain*zoom*(l.far?farZoom:landZoom)
    if(l.glide&&features[key==='ship'?'port':'clouds']!==false&&!reduced){
      const [u,v,sec,shift]=l.glide,a=t*tau/sec+shift,k=(l.far?far:base).k
      x-=u*k*Math.sin(a);y+=v*k*Math.cos(2*a+.4)
    }
    const m=motion[key],moved=m.x!==x||m.y!==y||m.q!==q
    if(moved){
      m.x=x;m.y=y;m.q=q
      m.shift='translate3d('+x.toFixed(3)+'px,'+y.toFixed(3)+'px,0) scale('+q.toFixed(6)+')'
    }
    let move=m.shift
    if(l.sway){
      const turn=reduced||features.breeze===false?0:l.sway[0]*windAt(t,m.windX,l.sway[1])
      if(!moved&&m.turn===turn)continue
      m.turn=turn
      move+=m.pivot+turn.toFixed(3)+m.back
    }else if(!moved)continue
    nodes[key].style.transform=move
    if(!light&&m.lights)m.lights.style.transform=nodes[key].style.transform
  }
}
function anchorArt(g,key){
  const loc=layers[key].far?far:base,{x,y,q}=motion[key]
  g.translate(x+w*.5*(1-q)+q*loc.x,y+h*config.horizon*(1-q)+q*loc.y)
  g.scale(q*loc.k,q*loc.k)
}
// Each effect owns only its depth slice. Disabled passes release their buffers.
function effect(name,part,paint,partial=false,expand=null){
  const [depth,top,bottom,density]=legacyPasses[name],spec=render.passes?.[name]
  const path='render.passes.'+name
  const z=setting(path+'.z',spec?.z,depth)
  const band=setting(path+'.band',spec?.band,[top,bottom],v=>increasing(v)&&v[0]>=0&&v[1]<=1)
  const ratio=setting(path+'.ratio',spec?.ratio,density)
  const node=attach(document.createElement('canvas'),name,z)
  node.classList.add('zp-fx')
  node.hidden=true
  effects.push({node,band,ratio,part,paint,partial,expand,path})
}
// Sparse passes retain one bounding box in backing pixels. Include two extra pixels for AA.
function visibleSprite(p,x,y,r){
  const left=Math.max(0,Math.floor((x-r)*p.sx)-2),right=Math.min(p.ww,Math.ceil((x+r)*p.sx)+2)
  const top=Math.max(0,Math.floor((y-r)*p.sy+p.ty)-2),bottom=Math.min(p.hh,Math.ceil((y+r)*p.sy+p.ty)+2)
  if(left>=right||top>=bottom)return false
  p.left=Math.min(p.left,left);p.right=Math.max(p.right,right)
  p.top=Math.min(p.top,top);p.bottom=Math.max(p.bottom,bottom)
  return true
}
function paintEffects(t){
  for(const pass of effects){
    const {node,band,ratio,part,paint}=pass
    if(reduced||features[part]===false||(part==='wake'&&!pose)){
      if(!node.hidden){node.hidden=true;node.width=node.height=0}
      continue
    }
    const [y0,y1]=pass.expand?pass.expand(band):band
    const extent=h*(y1-y0),d=Math.min(ratio,(window.devicePixelRatio||1)*deviceScale,maxEdgePx/Math.max(w,extent))
    let ww=Math.ceil(w*d),hh=Math.ceil(extent*d)
    if(ww*hh>safety.maxPixels||Math.max(ww,hh)>safety.maxDimension){
      const safe=Math.min(safety.maxDimension/Math.max(w,extent),Math.sqrt(safety.maxPixels/(w*extent)))
      ww=Math.max(1,Math.floor(w*safe));hh=Math.max(1,Math.floor(extent*safe))
      report(pass.path,'Reduced resolution to the per-surface canvas memory budget')
    }
    if(node.hidden||node.width!==ww||node.height!==hh||pass.w!==w||pass.h!==h||pass.topEdge!==y0||pass.bottomEdge!==y1){
      node.hidden=false;node.width=ww;node.height=hh
      Object.assign(node.style,{left:'0',top:h*y0+'px',width:w+'px',height:extent+'px'})
      pass.w=w;pass.h=h;pass.topEdge=y0;pass.bottomEdge=y1;pass.bucket=-1
      pass.ww=ww;pass.hh=hh;pass.sx=ww/w;pass.sy=hh/extent;pass.ty=-h*y0*hh/extent
      pass.right=0
    }
    // Large, soft light patterns change slowly. The wings and paper stay on every frame.
    if(part==='breeze'||part==='clouds'){
      const bucket=Math.floor(t*weather.wind.lightHz+1e-6)
      if(bucket===pass.bucket&&pass.light===light)continue
      pass.bucket=bucket;pass.light=light
    }
    const g=pass.g??=node.getContext('2d')
    if(pass.partial){
      if(pass.right)g.clearRect(pass.left,pass.top,pass.right-pass.left,pass.bottom-pass.top)
      pass.left=ww;pass.top=hh;pass.right=pass.bottom=0
    }else g.clearRect(0,0,ww,hh)
    if(part==='wake'&&!pose.wakeAlpha&&!trail.length)continue
    g.save()
    g.setTransform(pass.sx,0,0,pass.sy,0,pass.ty)
    paint(g,t,pass)
    g.restore()
  }
}
