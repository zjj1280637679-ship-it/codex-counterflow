// The layout is expressed in the coordinate system of one painting.
// Cropped textures keep their original centres. The butterfly uses its own depth.
const {signal,config}=ctx
const {tau,clamp,ramp,mix}=ctx.paint
const {side,margin,layers,lamps,periodMs,butterfly:B}=config
let w=0,h=0,span=0,ready=false,light=true,reduced=false,time=0,prev=null,raf=0,dx=0,dy=0,zoom=0
const nodes={},decode=[]
function attach(element,name,z,fog){
  element.className='hz-plate hz-'+name
  nodes[name]=ctx.add(element,z,{fog})
  return element
}
for(const [key,entry] of Object.entries(layers)){
  const img=attach(new Image(),key,entry.z,entry.fog)
  img.alt='';img.decoding='async'
  img.src='data:image/webp;base64,'+textures[key]
  decode.push(img.decode().then(()=>{
    if(img.naturalWidth!==entry.width||img.naturalHeight!==entry.height)throw Error('registration mismatch')
  }))
}
const star=attach(document.createElement('canvas'),'stars',9.46,0)
const city=attach(document.createElement('canvas'),'windows',3.099,.01)
const cabin=attach(document.createElement('canvas'),'lights',7.409,.006)
const shade=attach(document.createElement('div'),'wash',2.044,0)
let features=ctx.parts||{},actor=null
Promise.all(decode).then(()=>{
  if(signal.aborted)return
  ready=true;ctx.flag('horizon',true);ctx.redraw()
}).catch(()=>ctx.fail())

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
    for(const [x,y,m,n,u,v,count] of lamps.ship)for(let i=0;i<count;i++){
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
let base,far
function locate(node,key){
  const spec=layers[key]
  const {x,y,k}=(key==='ship'||key==='veil')?far:base
  const X=x+spec.left*k,Y=y+spec.top*k
  // Scale the flowers with their stems. Only the local wind rotation uses a calyx pivot.
  const ox=w/2-X,oy=h*config.horizon-Y
  Object.assign(node.style,{left:X+'px',top:Y+'px',width:spec.width*k+'px',height:spec.height*k+'px',
    transformOrigin:ox+'px '+oy+'px'})
}
function place(){
  const sw=Math.min(w,h)
  const size=Math.max(w,h),d=size*(1+margin)
  base={x:(w-size)*config.focus-(d-size)*.5,y:(h-d)*config.horizon,k:d/side}
  // The cloud-free band between the hull and the mountains gives room to reframe.
  // Only change the ship group in a narrow or wide aperture. Never stretch its axes.
  const f=Math.min(w*1.006,h*1.05)
  const aim=config.shipY+.071*ramp(.82,.35,w/h)-.036*ramp(1.3,2.5,w/h)
  far={x:(w-f)*.5,y:h*aim-f*config.shipY,k:f/side}
  for(const key of Object.keys(layers))locate(nodes[key],key)
  for(const [item,key] of [[star,'sky'],[city,'land'],[cabin,'ship']]){
    item.hidden=light
    if(!light){locate(item,key);lightMap(item,key)}
  }
  span=B.span*sw
  actor?.resize()
}
function parallax(t){
  const windOn=features.breeze!==false&&!reduced
  const beat=tau*t,drift=windOn?Math.sin(beat):0,s=Math.min(w,h)
  const hx=clamp(dx,-s*.018,s*.018),hy=clamp(dy,-s*.015,s*.015)
  const q=.48*zoom
  for(const [key,layer] of Object.entries(layers)){
    const farPlane=key==='ship'||key==='veil'
    const wind=layer.wind,anchor=layers[layer.anchor]||layer
    const pan=anchor.pan
    const x=hx*pan+(anchor.drift||0)*s*drift
    const y=hy*pan
    const turn=wind&&windOn?wind[0]*Math.sin(beat*3+wind[1])+wind[2]*Math.sin(beat*7+wind[1]):0
    // All adjoining plates zoom together so the shared contour cannot split.
    let move='translate3d('+x.toFixed(3)+'px,'+y.toFixed(3)+'px,0) scale('+(1+q*(farPlane?.1:.52)).toFixed(5)+')'
    if(turn){
      const [u,v]=layer.pivot||[layer.left+layer.width*.5,layer.top+layer.height*.94]
      const px=base.x+u*base.k-w/2
      const py=base.y+v*base.k-h*config.horizon
      move+=' translate('+px+'px,'+py+'px) rotate('+turn.toFixed(3)+'deg) translate('+(-px)+'px,'+(-py)+'px)'
    }
    nodes[key].style.transform=move
    if(!light){
      if(key==='ship')cabin.style.transform=move
      if(key==='land')city.style.transform=move
      if(key==='sky')star.style.transform=move
    }
  }
}
