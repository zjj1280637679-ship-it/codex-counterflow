// The harbour and the birds inhabit separate planes. Navigation lights follow the ship transform.
function glint(g,x,y,r,c,alpha=1){
  if(r<.09||alpha<=0)return
  g.globalAlpha=clamp(alpha)
  g.fillStyle=c
  g.beginPath();g.arc(x,y,r,0,tau);g.fill()
}
function halo(g,x,y,r,c,opacity){
  if(r<=0||opacity<=0)return
  const grad=g.createRadialGradient(x,y,.2,x,y,r)
  grad.addColorStop(0,c);grad.addColorStop(1,'transparent')
  g.globalAlpha=clamp(opacity);g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)
}
function pathAt(curve,u,out=[]){
  const [,x,y,cx,cy,tx,ty]=curve,q=1-u
  out[0]=x*q*q+2*cx*q*u+tx*u*u
  out[1]=y*q*q+2*cy*q*u+ty*u*u
  return out
}
const harbour=weather.port
const portholes=[]
for(const [x,y,cx,cy,tx,ty,n] of config.lamps.ship){
  for(let i=0,bulbs=particleCount('lamps.ship.count',n);i<bulbs;i++){
    if(noise(i+n*.47)<.32)continue
    portholes.push([...pathAt([0,x,y,cx,cy,tx,ty],i/n),noise(i+n)])
  }
}
effect('navigation','port',(g,t)=>{
  anchorArt(g,'ship')
  const rush=fract(t/harbour.pulse),flash=120+rush*1210
  // Light travels from the horizon to the bow in staggered sections.
  for(const [x,y,r] of portholes){
    const distance=Math.abs(x-flash)
    if(distance>=150)continue
    const pass=1-distance/150
    const intensity=pass*pass*(.44+.56*r)*ramp(170,520,x)
    if(intensity>.018)glint(g,x,y,.85+1.35*intensity,r<.4?'#ffdfa3':'#e2ffff',intensity)
  }
  for(const [i,[x,y]] of harbour.masts.entries()){
    const value=.15+.85*Math.pow(.5+.5*Math.cos((t*.52-i*.098)*tau),12)
    halo(g,x,y,15,'#ffd297',value*.58)
    glint(g,x,y,2.2,'#fff4c3',value)
  }
  for(const [i,curve] of harbour.craft.entries()){
    const u=fract(t/harbour.seconds+curve[0])
    if(u>.85)continue
    const f=u/.85,progress=1-Math.pow(1-f,1.55)
    const point=pathAt(curve,progress),[x,y]=point,[xx,yy]=pathAt(curve,progress-.01,point)
    const a=Math.atan2(y-yy,x-xx)
    const opacity=ramp(0,.15,f)*ramp(1,.89,f)
    const size=mix(1.14,.19,progress)*(i===1?1:.81)
    // The exhaust dissipates on its flight path. Faster craft leave a longer trail.
    let lastX=x,lastY=y
    for(let n=1;n<=24;n++){
      pathAt(curve,progress-n*.009,point)
      g.beginPath();g.moveTo(lastX,lastY);g.lineTo(point[0],point[1])
      lastX=point[0];lastY=point[1]
      g.globalAlpha=opacity*(1-n/25)**2*.68
      g.strokeStyle=light?'#fff5d7':'#98dbff';g.lineWidth=(1+n*.08)*size;g.stroke()
    }
    g.save()
    g.translate(x,y);g.rotate(a);g.scale(size,size);g.globalAlpha=opacity
    g.fillStyle=light?'#5d7796':'#a9cbfa'
    g.beginPath();g.moveTo(10,0);g.lineTo(-8,-3.6);g.lineTo(-4,.3);g.lineTo(-8,3.6);g.closePath();g.fill()
    g.fillStyle='#fff4d9';g.beginPath();g.moveTo(11,0);g.lineTo(-7,-.7);g.lineTo(-2,1.8);g.fill()
    halo(g,-6,0,11,light?'#fff4d9':'#88eaff',opacity*.85)
    glint(g,-6,0,2.4,'#fff9e7',opacity)
    g.restore()
    const arrival=opacity*ramp(.7,.92,f)
    if(arrival>.01)halo(g,curve[5],curve[6],24,'#ffe9b7',arrival)
  }
})
// Profiles made from a hinged shoulder and slower primary feathers, with bank on the turn.
function swallow(g,x,y,span,a,phase,bank,alpha,soaring){
  const wing=mix(Math.sin(phase),.17,soaring),tip=mix(Math.sin(phase-.68),-.14,soaring)
  g.save();g.translate(x,y);g.rotate(a);g.scale(span/24,span/24)
  g.globalAlpha=alpha;g.fillStyle=light?'#343f56':'#101831'
  g.beginPath();g.moveTo(-6,0);g.bezierCurveTo(-2,-2,2,-1.45,5,0)
  g.quadraticCurveTo(4,1.8,-2,1.5);g.lineTo(-6,3);g.lineTo(-3,.7);g.fill()
  for(const s of [-1,1]){
    const y1=s*(4+bank*2)+wing*4,y2=s*(8+bank*3)+tip*6
    g.fillStyle=light?(s<0?'#465573':'#283953'):(s<0?'#263350':'#101427')
    g.beginPath();g.moveTo(3,0);g.quadraticCurveTo(3,y1,-.4,y1)
    g.quadraticCurveTo(-3,y2,-10,y2*1.08)
    g.quadraticCurveTo(-5,y1*.81,-2,0);g.fill()
  }
  g.strokeStyle=light?'#fff3ce':'#96bbd8';g.lineWidth=.72
  g.beginPath();g.moveTo(-2,1);g.quadraticCurveTo(2,2,4,.3);g.stroke()
  g.restore()
}
// Use the same motion terms for flight and for the conservative vertical envelope.
// The authored band is retained when the full route fits, including its wing tips.
const flock=weather.flock
const flockWave=setting('weather.flock.wave',flock.wave,.061,unsigned)
const rowSpacing=setting('weather.flock.rowSpacing',flock.rowSpacing,.013,unsigned)
const leadRow=setting('weather.flock.leadRow',flock.leadRow,3,Number.isFinite)
const flockDrift=setting('weather.flock.drift',flock.drift,.014,unsigned)
const flockLift=setting('weather.flock.lift',flock.lift,.008,unsigned)
const beatLift=setting('weather.flock.beatLift',flock.beatLift,.0012,unsigned)
const flockScale={base:.32,curve:.63,variation:.15}
const expanded=[0,1]
function routeBand(band){
  if(flock.followRoute===false||!pair(flock.from)||!pair(flock.to))return band
  const count=particleCount('weather.flock.count',flock.count)
  if(!count||!positive(flock.span))return band
  const s=Math.min(w,h)/h
  const wing=flock.span*(flockScale.base+flockScale.curve+flockScale.variation)
  const amplitude=flockWave+flockDrift+beatLift+wing
  const low=Math.min(flock.from[1],flock.to[1])-s*(amplitude+leadRow*rowSpacing)
  const high=Math.max(flock.from[1],flock.to[1])+s*(amplitude+flockLift+(count-1-leadRow)*rowSpacing)
  expanded[0]=Math.max(0,Math.min(band[0],low))
  expanded[1]=Math.min(1,Math.max(band[1],high))
  return expanded
}
effect('flight','flock',(g,t,pass)=>{
  const data=weather.flock,count=particleCount('weather.flock.count',data.count)
  if(!pair(data.from)||!pair(data.to)||!unsigned(data.span)||!positive(data.seconds)){
    report('weather.flock','Invalid route, flight pass skipped')
    return
  }
  const u=fract(t/data.seconds+.18)
  if(u>.92)return
  const s=Math.min(w,h),path=u/.92
  for(let i=0;i<count;i++){
    const r=noise(23+i),r2=noise(i+100)
    const a=path*tau+(.18*r-.09)
    const lead=Math.abs(i-(data.count-1)*.42)
    const phase=t*(4+r2*.8)*tau+25*r
    const soaring=ramp(.24,.74,Math.cos(t*1.47+r*2.1))
    const beat=mix(Math.sin(phase),.17,soaring)
    const scale=flockScale.base+flockScale.curve*(.5-.5*Math.cos(a))+flockScale.variation*r2
    const x=w*mix(data.from[0],data.to[0],path)+s*((lead-1.65)*.052+.043*r+.033*Math.sin(a*2+r*5))
    const y=h*mix(data.from[1],data.to[1],path)+s*(-flockWave*Math.sin(1.4*a)+(i-leadRow)*rowSpacing+flockDrift*Math.sin(4*a+8*r)+flockLift*r2+beatLift*beat)
    const bank=.32*Math.cos(a*3+2*r)
    const alpha=(light?.84:.9)*ramp(0,.13,path)*ramp(1,.85,path)
    const span=s*data.span*scale
    if(alpha>0&&visibleSprite(pass,x,y,span))swallow(g,x,y,span,Math.PI+bank,phase,bank,alpha,soaring)
  }
},true,routeBand)
