 // An instance owns only the nodes it attaches, its controls, and its styles.
 // The log, its transport and independent guest handles outlive every switch.
 const emptyPlates=Object.freeze({})
 let preferences=new WeakMap()
 const paint=Object.freeze({mix,clamp,ramp,smooth,tau,random,gradient,circle,glow,stroke,flare})
 const controlHost=byId('tool-panel'),mounted=new Map()
 let active=null,ended=false
 const current=rec=>mounted.get(rec.spec)===rec
 function reflect(){
   const primary=active?.instance?active:null
   const extra=[...mounted.values()].find(rec=>rec!==primary&&rec.instance&&rec.spec.kind==='tool')
   const actor=[...mounted.values()].find(rec=>rec.instance&&rec.spec.kind==='actor')
   if(actor)main.dataset.actor=actor.spec.id
   else main.removeAttribute('data-actor')
   const visible=primary||extra
   if(visible)main.dataset.module=visible.spec.id
   else main.removeAttribute('data-module')
   if(primary&&extra)main.dataset.overlay=extra.spec.id
   else main.removeAttribute('data-overlay')
   main.toggleAttribute('data-set',!!visible)
   controlHost.hidden=!controlHost.childElementCount
 }
 function reflectFlag(attr){
   main.toggleAttribute(attr,[...mounted.values()].some(rec=>rec.flags.has(attr)))
 }
 function updateFog(){
   if(ended)return
   for(const update of guests)update()
   for(const rec of mounted.values())for(const [node,{z,factor,blurFloor}] of rec.fixed)applyFog(node,z,1,'scenery',factor,blurFloor)
 }
 packBank.on('fog',e=>{density=clamp(number(e.detail,1));updateFog()})
 function unmount(old){
   if(!current(old))return
   mounted.delete(old.spec)
   if(active===old)active=null
   old.stop.abort()
   try{old.instance?.dispose?.()}catch{}
   for(const node of old.nodes){
     node.remove()
     if(node instanceof HTMLCanvasElement)node.width=node.height=0
   }
   for(const key of old.flags)reflectFlag(key)
   old.controls.remove()
   reflect()
   packBank.emit('note','')
 }
 function fault(rec){
   // A late decoder or obsolete request must never remove the next pack.
   if(current(rec))packBank.emit('failed',rec.spec.id)
 }
 function notify(rec,name,args){
   if(rec?.instance&&current(rec))try{rec.instance[name]?.(...args)}catch{fault(rec)}
 }
 function invoke(name,...args){
   if(mounted.size===1&&active){notify(active,name,args);return}
   for(const rec of [...mounted.values()])notify(rec,name,args)
 }
 function camera(x=0,y=0,zoom=0){invoke('camera',x,y,zoom)}
 function redraw(){
   invoke('draw',Object.freeze({w,h,dpr,light,reduced:reduce.matches}))
   if(show)drawShow(reduce.matches?.65:elapsed/duration)
   else camera(cx,cy)
 }
 function mount(rec,textures){
   if(!current(rec))return
   const {nodes,flags,spec,stop,controls}=rec
   const live=()=>current(rec)&&!stop.signal.aborted
   function add(node,position,opts={}){
     if(!live()||!(node instanceof Element)||node.isConnected||node.contains(main))throw Error('invalid decoration')
     const z=resolve(position)
     const sheet=Object.keys(sheets).find(k=>sheets[k]===z)
     const target=sheet?byId(sheet):main
     node.style.zIndex=sheet?(opts.side==='back'?'-1':'2'):String(stackIndex(z))
     if(!sheet)node.style.position='absolute'
     node.dataset.owner=spec.id
     node.dataset.layer=plane(z);node.setAttribute('aria-hidden','true');node.inert=true
     if(opts.lit!==false)node.classList.add('stage-lit')
     const factor=fogWeight(opts.fog)
     const blurFloor=clamp(number(opts.blurFloorDevicePx,0),0,.125)
     rec.fixed.set(node,{z,factor,blurFloor});applyFog(node,z,1,'scenery',factor,blurFloor)
     nodes.add(node);target.append(node)
     return node
   }
   function traveller(node,pose={}){
     if(!live())throw Error('inactive module')
     const guest=attach(node,pose)
     node.dataset.owner=spec.id
     stop.signal.addEventListener('abort',guest.remove,{once:true})
     return Object.freeze({set:guest.set,get point(){return guest.point},remove(){
       stop.signal.removeEventListener('abort',guest.remove);guest.remove()
     }})
   }
   function flag(key,on=true){
     if(!live()||!/^[a-z-]+$/.test(key))return
     const attr='data-fx-'+key
     if(on)flags.add(attr)
     else flags.delete(attr)
     reflectFlag(attr)
   }
   if(spec.css){
     const style=document.createElement('style')
     style.dataset.owner=spec.id;style.textContent=spec.css
     document.head.append(style);nodes.add(style)
   }
   if(spec.controls){
     const template=document.createElement('template')
     template.innerHTML=spec.controls
     controls.append(template.content)
     controls.style.display='contents'
     controlHost.append(controls);controlHost.hidden=false
   }
   if(!preferences.has(spec))preferences.set(spec,Object.create(null))
   const ctx=Object.freeze({paint,add,flag,controls,signal:stop.signal,prefs:preferences.get(spec),config:spec.config,
     traveller,project,fogAt,localScale,get parts(){return packBank.parts(spec.id)},
     circle:pose=>field.api.circle(pose,stop.signal),
     followCircle:(node,z=2,options)=>field.follow(node,z,stop.signal,options),
     fieldPoint:field.api.point,
     onPlayback(fn){
       if(!live()||typeof fn!=='function')return
       return tape.onPlayback(cue=>{
         if(live())try{fn(cue)}catch{fault(rec)}
       },stop.signal)
     },
     warn(path,reason){if(live())stagePolicyMeta.warn(spec.id+'.'+path,reason)},
     redraw(){if(live()&&rec.instance)redraw()},
     dismiss(){if(live())packBank.emit('dismiss')},
     stopPreview(){if(live())release()},
     fail(){if(live())fault(rec)}
   })
   const instance=spec.create(ctx,textures)
   if(!live()){instance?.dispose?.();return}
   if(typeof instance?.draw!=='function')throw Error('module needs draw(view)')
   rec.instance=instance
   reflect()
   packBank.emit('note','')
   redraw()
 }
 function startPack(rec){
   const {spec}=rec
   try{
     const textures=packBank.load(spec)
     if(typeof textures.then==='function'){
       packBank.emit('note','正在载入'+spec.title+'…')
       textures.then(value=>mount(rec,value)).catch(()=>fault(rec))
     }else mount(rec,textures)
   }catch{fault(rec)}
 }
 function switchPack(){
   if(ended||!w||!h)return
   const primary=packBank.get(root.dataset.pack)
   const tool=stagePolicy.mount.overlayTool&&primary?.kind==='skin'?packBank.get(root.dataset.tool):null
   const wanted=tool?.kind==='tool'?[primary,tool]:primary?[primary]:[]
   const actor=packBank.get(root.dataset.actor)
   if(actor?.kind==='actor')wanted.push(actor)
   for(const rec of [...mounted.values()])if(!wanted.includes(rec.spec))unmount(rec)
   const pending=[]
   for(const spec of wanted)if(!mounted.has(spec)){
     const rec={spec,stop:new AbortController(),nodes:new Set(),fixed:new Map(),flags:new Set(),
       controls:document.createElement('div'),instance:null}
     mounted.set(spec,rec);pending.push(rec)
   }
   active=mounted.get(primary)||null
   enabled=!!active
   if(!enabled)aimX=aimY=cx=cy=0
   reflect()
   // A synchronous load failure can immediately re-enter this function.
   for(const rec of pending)if(current(rec))startPack(rec)
 }
 function clearPacks(){
   for(const rec of [...mounted.values()])unmount(rec)
   preferences=new WeakMap()
 }
 packBank.on('rebind',clearPacks)
 packBank.on('switch',switchPack)
 packBank.on('parts',e=>{
   notify(mounted.get(packBank.get(e.detail)),'parts',[packBank.parts(e.detail)])
 })
 packBank.on('idle-field',()=>invoke('idleField'))
 function shutdown(){
   ended=true;release();clearPacks();field.shutdown()
   if(request)cancelAnimationFrame(request)
   request=0;enabled=false
 }
 packBank.on('shutdown',shutdown)
 window.addEventListener('pagehide',e=>{if(!e.persisted)shutdown()})
