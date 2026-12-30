 // Manual, finite demonstration. It never fabricates work, changes tape state or reads a prompt.
 const flight=[
   [0,.50,.19,4.55],[.12,.323,.32,4.09],[.237,.57,.472,3.38],
   [.34,.823,.575,2.77],[.46,.53,.599,2.16],[.5,.404,.562,2],
   [.57,.46,.455,1.32],[.65,.712,.42,.81],[.72,.77,.526,.76],
   [.78,.675,.655,1.24],[.836,.612,.751,2],[.915,.66,.844,2.82],[1,.66,.844,2.94]
 ]
 function track(t){
   t=clamp(t)
   let i=0
   while(i<flight.length-2&&t>flight[i+1][0])i++
   const a=flight[i-1]??flight[i],b=flight[i],c=flight[i+1],d=flight[i+2]??flight[i+1]
   const span=c[0]-b[0],v=(t-b[0])/span
   function at(k){
     const m=(c[k]-a[k])/(c[0]-a[0]),n=(d[k]-b[k])/(d[0]-b[0])
     return mix(b[k],c[k],smooth(v))+span*v*(1-v)*((1-v)*m-v*n)
   }
   return {x:at(1),y:at(2),z:at(3)}
 }
 function canvasActor(name,units,resolution){
   const el=document.createElement('canvas')
   el.className=name;el.width=el.height=resolution
   el.style.width=el.style.height=units+'px'
   const guest=attach(el,{space:'screen',opacity:0})
   return {guest,ctx:el.getContext('2d')}
 }
 const door=byId('rehearse'),duration=9300
 let show=null,request=0,last=null,elapsed=0,cx=0,cy=0,aimX=0,aimY=0
 function createShow(){
   const star=canvasActor('guide',144,448),dust=[]
   // Each mote keeps its own depth after emission. A trail may straddle several sheets.
   for(let i=0;i<23;i++){
     const el=document.createElement('i')
     el.className='trace';el.style.cssText='width:4px;height:4px;border-radius:50%;background:currentColor;box-shadow:0 0 6px currentColor'
     dust.push(attach(el,{space:'screen',opacity:0}))
   }
   const ripples=[
     [.50,.124,'code',1.996,.86],[.647,.16,'near',.94,.85],
     [.836,.104,'code',2.004,.91],[.903,.097,'environment',2.88,1.56]
   ].map(([start,life,layer,z,k])=>({...canvasActor('wave',200,460),start,life,layer,z,k,where:track(layer==='environment'?.927:start)}))
   return {star,dust,ripples}
 }
 function drawShow(t){
   const {star,dust,ripples}=show
   const a=ramp(0,.116,t)*(1-ramp(.87,1,t)),fade=ramp(.028,.127,t)*(1-ramp(.896,.961,t))
   const unit=clamp(Math.min(w/430,h/690),.52,1.37)
   const p=track(t)
   const ambient=enabled?(main.hasAttribute('data-occupied')?.29:.74):0
   main.style.setProperty('--exposure',String(mix(ambient,light?.78:.84,a)))
   if(!reduce.matches)camera(a*Math.sin(t*tau*1.2)*.047*w,a*Math.cos(t*tau)*.038*h,.112*a)
   const crystalSize=unit*(.37+.63*ramp(0,.234,t))*(1-.83*ramp(.89,.949,t))
   jewel(star.ctx,t)
   star.guest.set({...p,scale:crystalSize,opacity:fade,gravityRadius:23})
   for(let i=0;i<dust.length;i++){
     const k=(i+1)/dust.length,tail=track(t-k*.109),noise=(i%2?1:-1)*k*k
     const v=(1-k*.93)*fade
     dust[i].set({x:tail.x+.017*noise*Math.sin(39*t+i),y:tail.y+.012*noise*Math.cos(33*t+i),
       z:tail.z,opacity:v*.8,scale:(i%5?.63:1.12)*unit*v})
   }
   for(const wave of ripples){
     const u=(t-wave.start)/wave.life
     if(u<0||u>=1){wave.guest.set({opacity:0});continue}
     impact(wave.ctx,u,wave.layer)
     wave.guest.set({...wave.where,z:wave.z,scale:unit*wave.k,opacity:1})
   }
 }
 function requestFrame(){
   if(!request&&!document.hidden)request=requestAnimationFrame(advanceCamera)
 }
 function release(){
   if(!show)return
   if(request)cancelAnimationFrame(request)
   request=0;last=null
   for(const g of [show.star.guest,...show.dust,...show.ripples.map(x=>x.guest)])g.remove()
   show=null;main.removeAttribute('data-preview');main.style.removeProperty('--exposure')
   door.removeAttribute('data-playing');door.querySelector('span').textContent='穿梭预演'
   door.title='在当前画布预演一次跨层穿梭'
   cx=cy=aimX=aimY=0
   camera()
 }
 function rehearse(){
   if(show){release();return}
   if(!w||!h)return
   invoke('resume')
   show=createShow();main.setAttribute('data-preview','')
   door.setAttribute('data-playing','');door.querySelector('span').textContent='结束预演'
   door.title='结束预演并回到工作画布'
   last=null;elapsed=0
   drawShow(reduce.matches?.65:0);requestFrame()
 }
 function advanceCamera(now){
   request=0
   if(document.hidden)return
   const dt=last==null?0:clamp(now-last,0,spaceRules.cameraStepMs);last=now
   if(show){
     elapsed+=dt
     if(reduce.matches){
       if(elapsed>=3400)release()
       else requestFrame()
       return
     }
     if(elapsed>=duration){release();return}
     drawShow(elapsed/duration);requestFrame()
   }else if(enabled&&!reduce.matches){
     const f=1-Math.exp(-dt/spaceRules.cameraEaseMs)
     cx=mix(cx,aimX,f);cy=mix(cy,aimY,f)
     if(Math.abs(aimX-cx)+Math.abs(aimY-cy)<.06){cx=aimX;cy=aimY;last=null}
     else requestFrame()
     camera(cx,cy,0)
   }
 }
 function configure(){
   const width=root.clientWidth,height=root.clientHeight
   if(!width||!height)return
   const ratio=devicePixelRatio||1
   const density=Math.min(ratio,spaceRules.maxDpr,Math.sqrt(spaceRules.pixelBudget/(width*height)))
   const white=root.dataset.theme==='light'
   const firstLayout=!w||!h
   const resized=w!==width||h!==height||dpr!==density
   if(ended||!resized&&white===light&&ratio===pixelRatio)return
   pixelRatio=ratio
   w=width;h=height;dpr=density;light=white
   updateFog()
   field.refresh()
   if(active?.spec!==packBank.get(root.dataset.pack)||firstLayout&&packBank.get(root.dataset.actor))switchPack()
   else redraw()
 }
 function rest(){
   if(show||!enabled||reduce.matches)return
   aimX=aimY=0
   if(cx||cy)requestFrame()
 }
 window.addEventListener('pointermove',event=>{
   if(!enabled||show||reduce.matches||event.pointerType!=='mouse'||event.buttons||!w||!h)return
   if(event.target.closest?.('#settings'))return rest()
   aimX=(.5-event.clientX/w)*Math.min(spaceRules.pointerMaxX,w*spaceRules.pointerFractionX)
   aimY=(.5-event.clientY/h)*Math.min(spaceRules.pointerMaxY,h*spaceRules.pointerFractionY)
   requestFrame()
 },{passive:true})
 document.documentElement.addEventListener('pointerleave',rest)
 window.addEventListener('blur',rest)
 document.addEventListener('visibilitychange',()=>{
   last=null
   if(document.hidden){if(request)cancelAnimationFrame(request);request=0}
   else if(show||cx!==aimX||cy!==aimY)requestFrame()
 })
 motionQuery.addEventListener('change',e=>{
   reduce.matches=e.matches
   release();cx=cy=aimX=aimY=0;redraw();field.refresh()
 })
 document.addEventListener('keydown',e=>{
   if(!e.defaultPrevented&&e.key==='Escape'&&show&&byId('options').hidden){e.preventDefault();release()}
 })
 new MutationObserver(configure).observe(root,{attributes:true,attributeFilter:['data-theme']})
 new ResizeObserver(configure).observe(root)
 window.addEventListener('resize',configure)
 door.addEventListener('click',rehearse)
 configure()
 byId('spatial').hidden=false
})()
