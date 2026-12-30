// A depth coordinate is a distance from the eye in units of half the focal distance.
// All travellers are siblings. Crossing a sheet changes paint order, never the DOM parent.
(()=>{
 const root=document.documentElement, main=document.querySelector('main')
 const byId=id=>document.getElementById(id)
 const spaceRules=stagePolicy.space
 // Read motion preference once, then use changes. Polling the listener's
 // .matches during an animation can consume a pending change in Chromium.
 const motionQuery=matchMedia('(prefers-reduced-motion: reduce)')
 const reduce={matches:motionQuery.matches}
 const levels=Object.freeze({near:1,code:2,environment:3,far:4})
 const sheets=Object.freeze({deep:4.8,orbit:3.42,terrace:3,dust:2.61,paper:2,glass:1})
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
 const mix=(a,b,t)=>a+(b-a)*t
 const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
 const ramp=(a,b,t)=>smooth((t-a)/(b-a))
 const tau=Math.PI*2
 // Preserve the original stack for existing content. The tail shares only
 // the remaining positive CSS slots on a log scale, independent of projection.
 const sheetSlot=z=>100000-Math.round(z*10000)
 const joinZ=spaceRules.linearOrderZ
 const tailSlots=sheetSlot(joinZ)-3
 const logSpan=Math.log(spaceRules.farZ/joinZ)
 const stackIndex=z=>z<=joinZ?sheetSlot(z):
   3+Math.round(tailSlots*(1-Math.log(z/joinZ)/logSpan))
 const number=(v,d)=>Number.isFinite(v)?v:d
 function resolve(z){
   const value=typeof z==='string'?number(levels[z],number(sheets[z],sheets.paper)):number(z,sheets.paper)
   const applied=clamp(value,spaceRules.nearZ,spaceRules.farZ)
   if(value!==applied)stagePolicyMeta.warn(value<applied?'space.nearZ':'space.farZ','depth-outside-range')
   return applied
 }
 const plane=z=>z<1.5?'near':z<2.5?'code':z<3.5?'environment':'far'
 for(const [id,d] of Object.entries(sheets))byId(id).style.zIndex=stackIndex(d)
 const guests=new Set()
 let w=0,h=0,dpr=0,pixelRatio=1,light=false,enabled=false
 let density=clamp(Number(root.dataset.fog??atmosphere.defaultPercent)/100)
 function fogAt(z,kind='traveller'){
   return atmosphere.at(resolve(z),density,light,kind)
 }
 function localScale(value=1){
   const applied=clamp(number(value,1),0,spaceRules.maxScale)
   if(value!==applied)stagePolicyMeta.warn('space.maxScale','local-scale-outside-range')
   return applied
 }
 function fogWeight(value=1){
   if(value===false)return 0
   const weight=clamp(number(value,1))
   if(value!==weight&&value!==true)stagePolicyMeta.warn('space.fogWeight','expected-unit-weight')
   return weight
 }
 // CSS filters are applied in local space, before projection. Compensate for
 // the scale so that a distant, shrinking traveller still blurs by screen pixels.
 // Opt-in for scenic plates only. A tolerance is in physical screen pixels,
 // independent of the resolution cap on drawing buffers. Never quantize actors.
 function applyFog(node,z,scale=1,kind='traveller',factor=1,blurFloor=0){
   const f=fogAt(z,kind)
   let rule=''
   if(scale>.0001&&factor>0&&(f.blurPx||f.veil||f.desaturate)){
     const v=f.veil*factor
     const radius=Math.min(spaceRules.maxLocalBlurPx,f.blurPx*factor/scale)
     // Mix RGB toward the air colour without punching holes in opaque surfaces.
     const b=1-v+2*v*atmosphere.tone(light)
     rule='saturate('+(1-f.desaturate*factor).toFixed(4)+') contrast('+((1-v)/b).toFixed(4)+') '+
       'brightness('+b.toFixed(4)+')'
     if(!blurFloor||radius*pixelRatio>blurFloor)rule+=' blur('+radius.toFixed(4)+'px)'
   }
   if(node.style.getPropertyValue('--depth-fog')!==rule)node.style.setProperty('--depth-fog',rule)
 }
 function project(x=.5,y=.5,depth=2,space='world'){
   const z=resolve(depth),scale=2/z
   const f=space==='screen'?1:scale
   return {x:w*(.5+(x-.5)*f),y:h*(.5+(y-.5)*f),scale,z,layer:plane(z)}
 }
 function attach(element,initial={}){
   if(!(element instanceof Element)||element.isConnected||element.contains(main))
     throw new TypeError('A new, detached visual element is required')
   const wrap=document.createElement('div')
   wrap.className='traveller';wrap.setAttribute('aria-hidden','true');wrap.inert=true
   wrap.append(element);main.append(wrap)
   let pose={x:.5,y:.5,z:2,opacity:1,scale:1,space:'world',side:'front'},point,disposed=false,body=null
   function set(next={}){
     if(disposed)return
     const z=resolve(next.z??next.layer??pose.z)
     pose={...pose,...next,z}
     point=project(number(pose.x,.5),number(pose.y,.5),z,pose.space)
     const s=point.scale*localScale(pose.scale)
     const order=stackIndex(z)+(pose.side==='back'?-1:1)
     if(wrap.dataset.layer!==point.layer)wrap.dataset.layer=point.layer
     if(wrap.style.zIndex!==String(order))wrap.style.zIndex=String(order)
     wrap.style.opacity=clamp(number(pose.opacity,1))
     wrap.style.transform='translate3d('+point.x+'px,'+point.y+'px,0) scale('+s+') translate(-50%,-50%)'
     applyFog(wrap,z,s,'traveller',fogWeight(pose.fog))
     const radius=number(pose.gravityRadius,0)*s
     if(radius>0){
       const circle={x:point.x,y:point.y,z,radius,polarity:pose.polarity,reach:pose.reach,
         strength:pose.mass,opacity:pose.opacity,linkOpacity:pose.linkOpacity}
       if(body)body.set(circle)
       else body=field.api.circle(circle)
     }else if(body){body.remove();body=null}
     return {...point}
   }
   function remove(){
     if(disposed)return
     disposed=true;guests.delete(set);body?.remove();body=null;element.remove();wrap.remove()
   }
   guests.add(set);set(initial)
   return Object.freeze({set,remove,get point(){return {...point}}})
 }
 // A code anchor is a read-only snapshot in screen coordinates, never a reference to a row.
 function anchor(seq){
   const search=Number.isSafeInteger(seq)?'.row[data-seq="'+seq+'"]':'.row[data-mark]'
   const el=byId('roll').querySelector(search)
   if(!el||!w||!h)return null
   const r=(el.querySelector('.caret,.negative,.txt')||el).getBoundingClientRect()
   if(r.bottom<=0||r.top>=h)return null
   return Object.freeze({x:(r.left+r.right)/(2*w),y:(r.top+r.bottom)/(2*h),
     width:r.width/w,height:r.height/h,seq:+el.dataset.seq,z:2,space:'screen'})
 }
 const stageApi=Object.freeze({levels,sheets,project,attach,anchor,fogAt,localScale,
   get field(){return field.api},
   get gravity(){return field.api},
   get plates(){return active?.instance?.plates??emptyPlates},
   plateAnchor(id){return active?.instance?.plateAnchor?.(id)??null},
   horizon(x){return active?.instance?.horizon?.(x)??null},
   get light(){return Number(root.style.getPropertyValue('--stage-light')||1)}})
 Object.defineProperty(globalThis,'CounterflowStage',{value:stageApi,configurable:false})
