// Load a small declarative score. A bad pack is rejected at mount; the paper remains live.
const {tau,clamp,mix,smooth}=ctx.paint
const {sizes,forces,defaults,motion}=ctx.config
const positive=x=>Number.isFinite(x)&&x>0
const unsigned=x=>Number.isFinite(x)&&x>=0
const vector=(v,n,a=-Infinity,b=Infinity)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&x>=a&&x<=b)
function definitions(list){
  if(!Array.isArray(list)||!list.length)throw Error('Invalid field set')
  const ids=new Set(['all'])
  for(const it of list){
    if(typeof it?.id!=='string'||!/^[a-z][a-z0-9-]{0,23}$/.test(it.id)||ids.has(it.id)||
       typeof it.label!=='string'||!it.label.trim())throw Error('Invalid control')
    ids.add(it.id)
  }
}
// The host bounds serialized pack size. The score checks arithmetic, not artistic ranges.
definitions(sizes);definitions(forces)
if(ctx.config.schema!==1||!sizes.every(s=>positive(s.radius)&&vector(s.origin,2)&&
   Number.isFinite(s.phase)&&unsigned(s.strength)&&positive(s.reach)&&vector(s.cool,3,0,255)&&vector(s.warm,3,0,255)))
  throw Error('Invalid source profile')
for(const {frames} of forces){
  if(!Array.isArray(frames)||!frames.length||frames[0][0]!==0||
     !frames.every(([t,v],i)=>unsigned(t)&&(!i||t>frames[i-1][0])&&
        (vector(v,1,-1,1)||vector(v,sizes.length,-1,1))))throw Error('Invalid field timing')
  if(frames[0][1].join(',')!==frames.at(-1)[1].join(','))throw Error('Loop must close')
}
if(!positive(motion.periodMs)||!positive(motion.pathBlendMs)||
   !positive(motion.forceBlendMs)||!positive(motion.followMs)||!unsigned(motion.margin)||
   !vector(motion.followSpread,2)||!vector(motion.singleCentre,2)||
   ![motion.groupOrbit,motion.singleOrbit].every(o=>vector(o,4)))throw Error('Invalid motion')
const maxStepMs=positive(motion.maxStepMs)?motion.maxStepMs:50
const keepInside=motion.keepInside!==false
function invalidSetting(key){
  const path='motion.'+key
  if(typeof ctx.warn==='function')ctx.warn(path,'Invalid value, using the legacy setting')
  else console.warn('[gravity]',path,'Invalid value, using the legacy setting')
}
if(motion.maxStepMs!==undefined&&!positive(motion.maxStepMs))invalidSetting('maxStepMs')
if(motion.keepInside!==undefined&&typeof motion.keepInside!=='boolean')invalidSetting('keepInside')
const opts=ctx.prefs
const flight=motion.flight
if(flight&&(!positive(flight.periodMs)||!positive(flight.blendMs)||!unsigned(flight.depthPerRadius)||
   !Array.isArray(flight.points)||!flight.points.length||
   !flight.points.every(p=>vector(p,3)&&positive(p[2])&&positive(2/p[2]))))
  throw Error('Invalid depth path')
// Closed Hermite spline with a shared tangent on either side of every key.
// Interpolate inverse depth to make the projected radius continuous in velocity.
const route=flight?.points.map(([x,y,z])=>[x,y,2/z])
function pathPoint(progress){
  const n=route.length,t=((progress%1)+1)%1*n
  const k=Math.floor(t)%n,f=t-Math.floor(t)
  const a=route[(k+n-1)%n],b=route[k],c=route[(k+1)%n],d=route[(k+2)%n]
  const slope=(u,v)=>u*v<=0?0:2*u*v/(u+v)
  return b.map((v,i)=>{
    const left=slope(v-a[i],c[i]-v),right=slope(c[i]-v,d[i]-c[i])
    return mix(v,c[i],smooth(f))+f*(1-f)*((1-f)*left-f*right)
  })
}
for(const key of ['size','force','path'])opts[key]??=defaults[key]
if(!['still','glide','cursor',...(flight?['flight']:[])].includes(opts.path)||!forces.some(f=>f.id===opts.force)||
   !(opts.size==='all'||sizes.some(s=>s.id===opts.size)))throw Error('Missing initial field')
function buttons(key,list){
  const group=ctx.controls.querySelector('.grav-'+key)
  const columns=list.length>4?Math.ceil(list.length/2):list.length
  group.style.gridTemplateColumns='repeat('+columns+',minmax(0,1fr))'
  return list.map(({id,label})=>{
    const b=document.createElement('button')
    b.type='button';b.dataset[key]=id;b.textContent=label
    group.append(b);return b
  })
}
const picks=buttons('size',[...sizes,{id:'all',label:'同屏'}])
const effects=buttons('force',forces)
const pathGroup=ctx.controls.querySelector('.grav-path')
if(!flight)pathGroup.querySelector('[data-path=flight]').remove()
const modes=pathGroup.querySelectorAll('[data-path]')
pathGroup.style.gridTemplateColumns='repeat('+modes.length+',minmax(0,1fr))'
let frames=forces.find(f=>f.id===opts.force).frames,age=0,blend=1
function sample(i){
  const value=k=>frames[k][1][i]??frames[k][1][0]
  if(frames.length===1||reduced)return value(0)
  const t=age%frames.at(-1)[0]
  const k=frames.findIndex(f=>f[0]>t)
  return mix(value(k-1),value(k),smooth((t-frames[k-1][0])/(frames[k][0]-frames[k-1][0])))
}
function shade(a){
  const value=mix(a.start??0,sample(a.i),smooth(blend))
  if(a.value===value)return
  a.value=value
  const weight=(1-value)/2
  const hue=a.spec.cool.map((v,j)=>Math.round(mix(v,a.spec.warm[j],weight)))
  for(const material of a.face?[a.node,a.face]:[a.node]){
    material.style.setProperty('--hue',hue.join(' '))
    material.style.setProperty('--out',Math.max(0,-value).toFixed(4))
  }
  a.node.dataset.forceSign=value>0?'in':value<0?'out':'neutral'
}
