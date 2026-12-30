// A lake in ink. Far ridges are close together. Each nearer bank expands
// around a common vanishing point, with an independent parallax factor.
const {gradient,clamp,mix,random,glow,circle,stroke}=ctx.paint
const planes=[['deep',.075],['orbit',.18],['terrace',.39],['dust',.63],['glass',1]]
const panes=planes.map(([id,k])=>{
  const node=document.createElement('canvas')
  node.className='wash';ctx.add(node,id)
  return {node,k}
})
let w,h,dpr,light,ux,uy,s
function point(c,x,y){c.lineTo(x*w,y*h)}
function tint(c,y1,y2,...colors){
  return gradient(c.createLinearGradient(0,y1*h,0,y2*h),colors.map((v,i)=>[i/(colors.length-1),v]))
}
function field(c){
  const rng=random(319)
  c.fillStyle=tint(c,-.1,.67,...(light?['#c4d0cf','#e9e6d5','#fae9cb','#a4bfb6']:['#071625','#1f4251','#c69773','#527f83']))
  c.fillRect(-.1*w,-.1*h,1.2*w,1.2*h)
  glow(c,ux,uy-.23*h,.42*s,light?'#fff4ce':'#ffc394',.58)
  for(let i=0;i<620;i++){
    const y=rng()*.52*h
    c.fillStyle=light?'#fffff318':'#9dc9cd0d'
    c.fillRect(rng()*w,y,s*(.013+.13*rng()**3),rng()+.12)
  }
  const ink=light?'#536568':'#061928'
  for(const [x,y,r] of [[.72,.258,1],[.761,.245,.71],[.793,.261,.57],[.81,.277,.46]]){
    c.save();c.translate(x*w,y*h);c.rotate((rng()-.51)*.5);c.scale(.017*s*r,.017*s*r)
    c.fillStyle=ink;c.beginPath();c.moveTo(-1,-.48);c.quadraticCurveTo(-.47,-.52,0,-.08)
    c.quadraticCurveTo(.51,-.53,1,-.32);c.quadraticCurveTo(.39,-.32,-.04,.16)
    c.quadraticCurveTo(-.45,-.35,-1,-.48);c.fill();c.restore()
  }
}
function tree(c,x,y,size,tone,rng){
  c.save();c.translate(x,y);c.scale(size,size)
  c.fillStyle=tone;c.beginPath();c.moveTo(0,-1)
  for(let j=1;j<9;j++){
    const t=j/9
    c.lineTo(t*(.09+.13*rng()),t-.98)
    c.lineTo(t*.045,t-1)
  }
  c.lineTo(.025,0);c.lineTo(-.022,0)
  for(let j=8;j>0;j--){
    const t=j/9
    c.lineTo(-t*(.10+.136*rng()),t-.97)
    c.lineTo(-t*.04,t-1.06)
  }
  c.fill();c.restore()
}
function bank(c,points,amplitude,tone,fog,seed,growth=0,waterline=.617){
  const rng=random(seed)
  let edge=points
  for(let i=0;i<7;i++){
    const next=[edge[0]]
    for(let j=1;j<edge.length;j++){
      const [x,y]=edge[j-1],[x2,y2]=edge[j]
      next.push([(x+x2)*.5,(y+y2)*.5+(rng()-.5)*amplitude],edge[j])
    }
    edge=next;amplitude*=.635
  }
  const top=Math.min(...edge.map(([x,y])=>y))
  c.save()
  c.beginPath();c.rect(-w*.1,-h*.1,1.2*w,h*(waterline+.1));c.clip()
  c.beginPath()
  for(const [x,y] of edge)point(c,x,y)
  point(c,1.1,.8);point(c,-.1,.8);c.closePath()
  c.fillStyle=tint(c,top,.648,tone,tone+'ed',fog);c.fill()
  if(growth)for(let j=0;j<edge.length;j+=3){
    const [x,y]=edge[j]
    if(y<.592&&x>=-.08&&x<=1.08){
      c.globalAlpha=clamp((waterline-y)*6,.18,1)
      tree(c,x*w,y*h+.8,(.1+.9*rng()**3)*s*growth,tone,rng)
    }
  }
  c.globalAlpha=1
  c.clip()
  for(let j=0;j<350;j++){
    const [x,y]=edge[Math.floor(rng()*edge.length)]
    c.beginPath();point(c,x,y)
    point(c,x-.018-rng()*.03,y+.016+rng()*.32)
    stroke(c,j%3?tone+'27':fog+'22',rng()*4+.1)
  }
  c.restore()
}
function water(c){
  const y=.617,rng=random(194)
  c.fillStyle=tint(c,y,1.1,...(light?['#c1d2c7','#e2e4d6','#adc6c2']:['#507a7c','#163943','#061924']))
  c.fillRect(-w*.1,h*y,w*1.2,h*.51)
  const gold=light?'#fffcec':'#ffd29d'
  for(let i=0;i<950;i++){
    const room=1/(1+24*rng()**2),py=h*(y+.51*room),x=(rng()*1.2-.1)*w
    const width=w*(.003+.13*room)*rng()
    c.fillStyle=(Math.abs(x-ux)<w*(.13+.07*room)?gold:light?'#518687':'#7cb3b4')+(i%6?'1a':'36')
    c.fillRect(x,py,width,.15+room*rng()*1.35)
  }
}
function vessel(c){
  // The lamp reflection, sail and hull share their projection at all aspect ratios.
  c.save();c.translate(.705*w,.723*h)
  const unit=.00166*s
  c.scale(unit,unit)
  const ink=light?'#365257':'#081a23'
  c.fillStyle=ink;c.beginPath();c.moveTo(-39,-8);c.quadraticCurveTo(-13,0,35,-6)
  c.lineTo(29,-1);c.quadraticCurveTo(3,1,-26,0);c.closePath();c.fill()
  c.beginPath();c.moveTo(5,-4);c.lineTo(5,-62);stroke(c,ink,1.25)
  c.fillStyle=light?'#af6747':'#eab87b'
  c.beginPath();c.moveTo(3,-59);c.lineTo(3,-12);c.lineTo(-23,-13);c.quadraticCurveTo(-13,-43,3,-59);c.fill()
  c.beginPath();c.moveTo(8,-43);c.lineTo(23,-12);c.lineTo(8,-11);c.fill()
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(-19+i*5,-18-i*9);c.lineTo(3,-17-i*9);stroke(c,ink+'a8',.95)
  }
  glow(c,-21,-8,14,'#ffb743',.87);circle(c,-21,-8,1.8,'#fffad5')
  const rng=random(818)
  for(let j=1;j<=32;j++){
    const k=j/32
    c.fillStyle=j%4===0?'#ffde91a4':ink+'83'
    c.fillRect(-23+rng()*j*.7+(j%4?0:-12),j*1.37,(1-k)*(j%4?42:12)*rng(),.82)
  }
  c.restore()
}
function draw(view){
  ;({w,h,dpr,light}=view);ux=w*.705;uy=h*.617;s=Math.min(w,h)
  const haze=light?'#e7e6d5':'#82938b'
  const colors=light?['#95acaa','#709592','#436f70','#274c51']:['#5a7178','#295363','#113642','#061c28']
  const paint=[
    c=>{field(c);bank(c,[[-.12,.51],[.13,.34],[.19,.38],[.39,.315],[.53,.438],[.66,.4],[.794,.493],[1.15,.27]],.081,colors[0],haze,762)},
    c=>{
      bank(c,[[-.13,.48],[.13,.5],[.38,.416],[.56,.43],[.69,.513],[.88,.38],[1.12,.31]],.068,colors[1],haze,312,.016)
      bank(c,[[-.15,.18],[.07,.27],[.24,.405],[.34,.47],[.52,.52],[.63,.58],[.74,.66],[1.15,.65]],.107,colors[2],haze,46,.031)
      water(c)
    },
    c=>{
      bank(c,[[-.15,.76],[.53,.705],[.68,.57],[.824,.51],[.964,.34],[1.12,.28]],.052,colors[2],colors[1],214,.049,.632)
      bank(c,[[-.12,.32],[.11,.47],[.225,.51],[.426,.604],[.55,.696],[1.15,.82]],.048,colors[3],colors[2],311,.058,.66)
    },
    c=>vessel(c),
    c=>{
      const rng=random(712)
      for(const side of [1,-1]){
        for(let j=0;j<146;j++){
          const u=rng()**1.67*.36
          const y=h*(1.026+.35*u+.022*(side<0)+.067*rng())
          tree(c,(side<0?1-u:u)*w,y,(.04+.24*rng()**4)*(1-1.9*u)*s,light?'#193f43':'#04131c',rng)
        }
      }
    }
  ]
  panes.forEach(({node},i)=>{
    node.width=Math.ceil(w*1.18*dpr);node.height=Math.ceil(h*1.18*dpr)
    const c=node.getContext('2d')
    c.scale(node.width/(w*1.18),node.height/(h*1.18));c.translate(.09*w,.09*h)
    paint[i](c)
  })
}
function camera(x,y,zoom){
  for(const {node,k} of panes)node.style.transform='translate3d('+x*k+'px,'+y*k+'px,0) scale('+(1+k*zoom)+')'
}
return {draw,camera}
