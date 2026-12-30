// Cast shadows and a reflected band of light travel across the land behind the paper.
// Gradients live in local coordinates. Each fill still uses the current transform.
const patches=new Map(),petalShades=[]
function patchOfLight(g,x,y,rx,ry,angle,color,opacity){
  if(opacity<=0)return
  g.save();g.translate(x,y);g.rotate(angle);g.scale(rx,ry)
  let grad=patches.get(color)
  if(!grad){
    grad=g.createRadialGradient(0,0,.06,0,0,1)
    grad.addColorStop(0,color);grad.addColorStop(.53,color+'91');grad.addColorStop(1,color+'00')
    patches.set(color,grad)
  }
  g.globalAlpha=opacity;g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
}
effect('shadow','clouds',(g,t)=>{
  const cloud=weather.shadow
  anchorArt(g,'land')
  // Two broad banks with smaller trailing lobes. Only the land receives a shadow.
  g.beginPath();g.rect(0,657,1254,597);g.clip()
  for(let i=0;i<2;i++){
    const a=fract(t/cloud.seconds+.07+i*.48)
    const x=mix(1860,-670,a),y=764+(.5+.5*Math.cos(a*tau))*172+58*i
    const opacity=cloud.opacity*ramp(0,.12,a)*ramp(1,.84,a)
    const col=light?'#262c51':'#070e2c'
    patchOfLight(g,x,y,513,119,-.17,col,opacity)
    patchOfLight(g,x+375,y-86,280,70,-.13,col,opacity*.67)
    patchOfLight(g,x+71,y-114,350,73,-.04,col,opacity*.61)
  }
})
effect('ripple','breeze',(g,t)=>{
  anchorArt(g,'land')
  const wind=weather.wind
  for(let i=0;i<6;i++){
    const next=fract(t/wind.seconds+i*.167)
    const x=mix(1610,-394,next),y=850+i*66-.205*(x-510)+Math.cos(next*tau)*26
    const a=ramp(0,.17,next)*ramp(1,.79,next)*wind.ripple
    patchOfLight(g,x,y,315,47,-.23,light?'#fff9be':'#93bfff',a)
    patchOfLight(g,x-57,y+54,274,38,-.23,light?'#754323':'#111434',a*.68)
  }
})
// Curved folded silhouettes with a sunlit lip. Perspective varies independently of spin.
function floret(g,x,y,size,angle,roll,alpha,r){
  const face=Math.cos(roll)
  g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size*(.1+.9*Math.abs(face)))
  const id=light?(face>0?0:1):2
  let shade=petalShades[id]
  if(!shade){
    shade=petalShades[id]=g.createLinearGradient(-.5,.38,.29,-.38)
    const hues=light?(face>0?['#7f1126','#eb3523','#ff9452']:['#9a1b26','#dc332d','#ffb97f']):
      ['#451639','#b02850','#ffaf92']
    shade.addColorStop(0,hues[0]);shade.addColorStop(.6,hues[1]);shade.addColorStop(1,hues[2])
  }
  g.fillStyle=shade;g.globalAlpha=alpha
  g.beginPath();g.moveTo(-.52,.01);g.bezierCurveTo(-.28,-.43,.16,-.26,.37,-.4)
  g.quadraticCurveTo(.58,-.3,.37,.22);g.quadraticCurveTo(.02,.58,-.52,.01);g.fill()
  g.fillStyle=face>0?'#fcc587':'#ff6d43';g.globalAlpha=alpha*(.43+.33*r)
  g.beginPath();g.moveTo(-.47,0);g.bezierCurveTo(-.18,.07,.09,-.19,.38,-.36)
  g.quadraticCurveTo(.07,.06,-.47,0);g.fill();g.restore()
}
for(const near of [false,true])effect(near?'petals-front':'petals-back','petals',(g,t,pass)=>{
  const v=weather.petals,s=Math.min(w,h)
  const count=particleCount('weather.petals.count',v.count)
  for(let i=0;i<count;i++){
    if((i%3===0)!==near)continue
    const r=noise(i+42),seed=noise(57+i),u=fract(t/(v.seconds*(.84+.35*r))+i*.618034+.32)
    const a=u*tau,curve=a*(1.42+seed)+i*8
    const x=w*(1.14-1.32*u)+s*(.063*Math.sin(curve)+.019*Math.sin(a*5+i))
    const y=h*(.63+.18*seed+.071*u)+s*((near?.14:.069)*Math.cos(a+i)-.071*Math.sin(curve)+.019*Math.sin(a*4))
    const depth=(near?1.14:.59)*(.69+.48*r)*(.81-.34*Math.cos(a))
    const opacity=(near?.91:.78)*ramp(0,.15,u)*ramp(1,.79,u)
    const size=s*v.size*depth
    if(opacity>0&&visibleSprite(pass,x,y,size))floret(g,x,y,size,curve+.6*Math.cos(a*4),a*(4+3*seed)+i,opacity,r)
  }
},true)
// Use the same projected forewing control points as the butterfly, then release the grains.
const trail=[]
const wake=weather.wake
const wakeScalePx=setting('weather.wake.scalePx',wake.scalePx,300)
const wakeMinScale=setting('weather.wake.minScale',wake.minScale,.48,unsigned)
const wakeMaxScale=setting('weather.wake.maxScale',wake.maxScale,Math.max(wakeMinScale,1.55),x=>unsigned(x)&&x>=wakeMinScale)
// Decide emission exactly once, then let existing grains expire independently.
function wakeStrength(z){
  const end=setting('weather.wake.endZ',wake.endZ,2.46,unsigned)
  const full=setting('weather.wake.fullZ',wake.fullZ,1.3,unsigned)
  if(z>=end)return 0
  return full>=end?1:ramp(end,full,z)
}
effect('pollen-drift','wake',(g,t,pass)=>{
  const v=weather.wake,age=setting('weather.wake.seconds',v.seconds,1.1)
  const count=particleCount('weather.wake.count',v.count)
  while(trail.length&&t-trail[0].t>age)trail.shift()
  if(count&&pose.wakeAlpha&&(!trail.length||t-trail.at(-1).t>=age/(count*.5))){
    const seed=Math.floor(90*t)
    const pts=pose.tips.map(([x,y])=>[pose.x+pose.pixels*x/wingSpace,pose.y+pose.pixels*y/wingSpace])
    trail.push({t,pts,scale:pose.pixels,seed,alpha:pose.wakeAlpha})
  }
  for(const p of trail){
    const u=(t-p.t)/age
    for(const [i,[xx,yy]] of p.pts.entries()){
      const seed=noise(p.seed+i*9),turn=seed*tau+u*3
      const x=xx+p.scale*u*v.span*(Math.cos(turn)*.44-.46)
      const y=yy+p.scale*u*v.span*(.12+u*.46-.44*Math.sin(turn))
      const radius=(.56+1.89*seed)*clamp(p.scale/wakeScalePx,wakeMinScale,wakeMaxScale)*(1-u*.6)
      const opacity=p.alpha*(1-u)**1.4
      if(opacity<=0||!visibleSprite(pass,x,y,radius*3.4))continue
      const c=seed>.45?'#ffdb80':'#a0edff'
      halo(g,x,y,radius*3.4,c,opacity*.62)
      glint(g,x,y,radius,light?'#fff7c6':'#e1faff',opacity)
    }
  }
},true)
