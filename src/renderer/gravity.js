 // Signed circular fields project ink in CSS pixels. The tape owns geometry and time.
 // A circle needs neither a sprite nor knowledge of the work that is on stage.
 const field=(()=>{
   const rules=stagePolicy.field
   // A warning is keyed by policy once. Never log a source, a glyph or a frame.
   function positive(v,limit,key){
     const value=clamp(number(v,1),0,limit)
     if(v!==undefined&&v!==value)stagePolicyMeta.warn(key,'source-outside-range')
     return value
   }
   const start=rules.depthStart<rules.depthEnd?rules.depthStart:0
   if(start!==rules.depthStart)stagePolicyMeta.warn('field.depthStart','must precede depthEnd, using 0')
   const roll=byId('roll'),sources=new Set(),activeLines=new Map()
   const split=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null
   const cache=new WeakMap()
   let live=true,queued=false,gain=1,current=[],locks=[],pitch=0,viewKey=''
   // Geometry lives on a row. Text runs change by replacing children. Paint on
   // the text surface and overlays owned by this projector cannot change either.
   function affectsLayout(mutation){
     const {target,type,addedNodes,removedNodes}=mutation
     if(target===roll||target.classList?.contains('row'))return true
     if(type!=='childList'||!target.classList?.contains('txt'))return false
     return [...addedNodes,...removedNodes].some(n=>!n.classList?.contains('arc'))
   }
   const changes=new MutationObserver(list=>{if(list.some(affectsLayout))refresh()})
   const sorted=(a,b)=>a.x-b.x||a.y-b.y||a.r-b.r||a.reach-b.reach||a.a-b.a
   const signOf=v=>v==null||v==='attract'?1:v==='repel'?-1:clamp(number(v,0),-1,1)
   function build(p){
     if(!live||reduce.matches||!gain||!p)return null
     const {x,y,radius:r}=p,z=number(p.z,sheets.paper)
     if(![x,y,r].every(Number.isFinite)||r<=0||r<rules.minRadiusPx)return null
     const linked=typeof p.linkOpacity==='boolean'?p.linkOpacity:rules.linkOpacity
     const mass=positive(p.strength,rules.maxStrength,'field.maxStrength')
     const weight=linked?clamp(number(p.opacity,1))*mass:mass
     const depth=1-ramp(start,rules.depthEnd,Math.abs(z-sheets.paper))
     const strength=signOf(p.polarity)*gain*weight*depth
     if(Math.abs(strength)<=rules.minStrength)return null
     // Use the projected radius for both reach and force. No scan of sprite pixels.
     const reach=(r*rules.reachRadii+pitch*rules.reachRows)*positive(p.reach,rules.maxReach,'field.maxReach')
     if(!reach||!Number.isFinite(r+reach))return null
     return {x,y,r,reach,edge:r+reach,a:Math.min(rules.pullRadii*r,rules.pullRows*pitch)*strength}
   }
   function collect(){
     current=[]
     for(const read of sources){
       const b=build(read())
       if(b&&b.x+b.edge>=0&&b.x-b.edge<=w&&b.y+b.edge>=0&&b.y-b.edge<=h)current.push(b)
     }
     current.sort(sorted)
   }
   function displacement(x,y){
     let pull=0,slope=0
     for(const c of current){
       const dx=Math.abs(x-c.x)
       if(dx>=c.edge)continue
       const dy=c.y-y
       if(Math.abs(dy)>=c.edge)continue
       const d=Math.sqrt(dx*dx+dy*dy)
       if(d>=c.edge)continue
       // Only circles touching this point share its limit. A distant body
       // on the same column must never diminish the weight of a nearer one.
       const weight=c.a*smooth((c.edge-d)/c.reach)/Math.max(d,c.r)
       slope+=Math.abs(weight);pull+=weight*dy
     }
     if(slope>rules.maxSlope)pull*=rules.maxSlope/slope
     const limit=pitch*rules.maxShiftRows
     pull=clamp(pull,-limit,limit)
     for(const {top,bottom} of locks){
       if(y>=top&&y<=bottom)return 0
       if(y<top&&pull>0)pull=Math.min(pull,Math.max(0,(top-y-pitch*rules.lockMarginRows)*rules.lockApproach))
       if(y>bottom&&pull<0)pull=Math.max(pull,Math.min(0,(bottom-y+pitch*rules.lockMarginRows)*rules.lockApproach))
     }
     return pull
   }
   // Opposing fields can squeeze two adjacent baselines together at the
   // outer edge. Only sample the original grid, never the rendered positions.
   function offset(x,y){
     const d=displacement(x,y)
     if(!d)return 0
     const s=Math.sign(d),a=Math.abs(d),budget=rules.maxConvergenceRows*pitch
     const next=s*displacement(x,y+s*pitch)
     if(next<0)return d*Math.min(1,budget/(a-next))
     if(a<=budget)return d
     // The original one-neighbour estimate can supply at most half an
     // extra budget. Retain it where it spans the requested displacement.
     const limit=rules.maxShiftRows*pitch
     if(limit<=budget+budget/2){
       const guaranteed=next*budget/(limit*2)
       return s*Math.min(a,budget+guaranteed)
     }
     // A wide bend may span several rows. Each adjacent pair can converge
     // by one budget. Walk only as far as the requested displacement needs,
     // ending at either an opposing pair (split by weight) or an open gap.
     let bound=Math.min(a,budget+next),prior=next
     for(let n=1;n*budget<bound;n++){
       const after=s*displacement(x,y+s*pitch*(n+1))
       if(after<0){
         bound=Math.min(bound,n*budget+prior*Math.min(1,budget/(prior-after)))
         break
       }
       bound=Math.min(bound,(n+1)*budget+after)
       prior=after
     }
     return s*bound
   }
   function point(x,y){
     if(!Number.isFinite(x)||!Number.isFinite(y))return null
     const dy=offset(x,y)
     const angle=clamp(Math.atan((offset(x+2,y)-offset(x-2,y))/4),-rules.maxAngleRad,rules.maxAngleRad)
     return {x,y:y+dy,dy,angle}
   }
   // Keep the original run and its font metrics intact. Overlay only empty
   // aria-hidden paint nodes. Their pseudo-elements replicate whole graphemes.
   // Browser ranges preserve mixed CJK widths, token boundaries and indentation.
   function measureLine(part,box){
     const known=cache.get(part)
     if(known&&known.key===viewKey)return known
     const text=part.textContent
     if(!text.trim()||!split||text.length>1024)return null
     // Context-sensitive scripts must not be split into isolated glyphs.
     if(/[\u0590-\u0fff\u1780-\u17ff]/.test(text))return null
     const nodes=[],walker=document.createTreeWalker(part,NodeFilter.SHOW_TEXT)
     let index=0
     for(let n=walker.nextNode();n;n=walker.nextNode()){
       if(!n.length)continue
       nodes.push({n,start:index,end:index+n.length});index+=n.length
     }
     if(!nodes.length)return null
     const range=document.createRange(),glyphs=[]
     let start=0
     for(const {segment:g,index:i} of split.segment(text)){
       if(!g.trim())continue
       const end=i+g.length
       while(nodes[start].end<=i)start++
       let last=start
       while(nodes[last].end<end)last++
       const a=nodes[start],b=nodes[last]
       range.setStart(a.n,i-a.start);range.setEnd(b.n,end-b.start)
       const rect=range.getBoundingClientRect()
       if(!rect.width)continue
       glyphs.push({g,left:rect.left-box.left,width:rect.width,cls:a.n.parentNode===part?'':a.n.parentNode.className})
     }
     if(!glyphs.length)return null
     const rec={key:viewKey,glyphs}
     cache.set(part,rec);return rec
   }
   function create(part,rec){
     const wrap=document.createElement('span')
     wrap.className='arc';wrap.setAttribute('aria-hidden','true')
     for(const g of rec.glyphs){
       const i=document.createElement('i')
       i.className=g.cls;i.dataset.glyph=g.g
       i.style.left=g.left+'px';i.style.width=g.width+'px'
       wrap.append(i);g.node=i;g.last=''
     }
     part.classList.add('projected')
     part.parentNode.append(wrap)
     const entry={wrap,rec};activeLines.set(part,entry);return entry
   }
   function restore(part,item){
     part.classList.remove('projected');item.wrap.remove();activeLines.delete(part)
     for(const g of item.rec.glyphs)g.node=null
   }
   function reset(){
     for(const [part,item] of activeLines)restore(part,item)
     current=[];locks=[]
   }
   function draw(){
     if(!live||document.hidden||!sources.size||!w||!h||!gain||reduce.matches){reset();return}
     pitch=parseFloat(root.style.getPropertyValue('--pitch'))||32
     viewKey=[pitch,w,h,dpr,root.style.getPropertyValue('--font')].join('/')
     collect()
     if(!current.length){reset();return}
     const lines=new Map(),guarded=new Set()
     locks=[]
     for(const row of roll.querySelectorAll('.row[data-mark="add"],.row[data-mark="del"],.row.picture,.row.file,.row:has(.caret)')){
       locks.push(row.getBoundingClientRect());guarded.add(row)
     }
     // Finish reading the original layout before any paint changes.
     for(const txt of roll.querySelectorAll('.txt')){
       const row=txt.parentNode
       if(guarded.has(row))continue
       const slot=txt.getBoundingClientRect()
       if(slot.bottom<=0||slot.top>=h||!current.some(c=>slot.top<c.y+c.edge&&slot.bottom>c.y-c.edge))continue
       for(const part of txt.getElementsByClassName('part')){
         const b=part.getBoundingClientRect(),y=b.top+b.height*.5
         if(!b.height||b.bottom>slot.bottom+.65||y<-pitch||y>h+pitch)continue
         if(!current.some(c=>Math.abs(c.y-y)<c.edge))continue
         const rec=measureLine(part,b)
         if(!rec)continue
         const end=b.left+rec.glyphs.at(-1).left+rec.glyphs.at(-1).width
         if(!current.some(c=>c.x+c.edge>b.left&&c.x-c.edge<end&&Math.abs(c.y-y)<c.edge))continue
         const pos=[]
         let max=0
         for(const g of rec.glyphs){
           const p=point(b.left+g.left+g.width*.5,y)
           max=Math.max(max,Math.abs(p.dy));pos.push(p)
         }
         if(max>.04)lines.set(part,{rec,top:b.top-slot.top,pos})
       }
     }
     for(const [part,item] of activeLines)if(item.rec!==lines.get(part)?.rec)restore(part,item)
     for(const [part,{rec,top,pos}] of lines){
       const {wrap}=activeLines.get(part)||create(part,rec)
       const sy=Number(top.toFixed(2))+'px'
       if(wrap.style.top!==sy)wrap.style.top=sy
       for(let i=0;i<pos.length;i++){
         const g=rec.glyphs[i],p=pos[i]
         const tr=Math.abs(p.dy)<.02?'':'translateY('+p.dy.toFixed(2)+'px) rotate('+p.angle.toFixed(4)+'rad)'
         if(g.last!==tr){g.node.style.transform=tr;g.last=tr}
       }
     }
   }
   function refresh(){
     if(queued||!live||!sources.size)return
     queued=true
     queueMicrotask(()=>{
       queued=false
       try{draw()}catch{reset()}
       if(live&&!document.hidden&&!main.hasAttribute('data-occupied'))packBank.emit('idle-field')
     })
   }
   function add(read,signal){
     if(!live||signal?.aborted)return ()=>{}
     sources.add(read)
     if(sources.size===1)main.setAttribute('data-field','')
     if(sources.size===1)changes.observe(roll,{childList:true,subtree:true,attributes:true,attributeFilter:['style','data-mark']})
     const remove=()=>{
       if(!sources.delete(read))return
       signal?.removeEventListener('abort',remove)
       if(!sources.size){main.removeAttribute('data-field');changes.disconnect();reset()}
       else refresh()
     }
     signal?.addEventListener('abort',remove,{once:true})
     refresh()
     return remove
   }
   function circle(pose={},signal){
     let p={...pose}
     const read=()=>p,remove=add(read,signal)
     return Object.freeze({set(next){if(sources.has(read)){p={...p,...next};refresh()}},remove})
   }
   // A registered element can move under CSS transitions (for example, while
   // making room for a rewrite). Sample its current disc only while it is moving.
   function follow(node,z,signal,options={}){
     let request=0
     function tick(){
       request=0
       if(signal.aborted||!node.isConnected)return
       refresh()
       if(node.getAnimations().some(a=>a.playState==='running'))request=requestAnimationFrame(tick)
     }
     function watch(){if(!request)request=requestAnimationFrame(tick)}
     for(const t of ['transitionrun','transitionend','transitioncancel'])node.addEventListener(t,watch,{signal})
     const obs=new ResizeObserver(refresh);obs.observe(node)
     signal.addEventListener('abort',()=>{obs.disconnect();cancelAnimationFrame(request)},{once:true})
     add(()=>{
       if(!node.isConnected)return null
       const b=node.getBoundingClientRect()
       return {x:b.left+b.width/2,y:b.top+b.height/2,radius:Math.min(b.width,b.height)/2,z,
         strength:options.strength,opacity:+getComputedStyle(node).opacity,linkOpacity:options.linkOpacity,
         polarity:options.polarity,reach:options.reach}
     },signal)
   }
   function shutdown(){live=false;changes.disconnect();sources.clear();main.removeAttribute('data-field');reset()}
   document.addEventListener('visibilitychange',refresh)
   document.fonts?.addEventListener('loadingdone',refresh)
   const api=Object.freeze({circle,point,get count(){return sources.size},
     setGain(v){gain=positive(v,rules.maxGain,'field.maxGain');refresh()},get gain(){return gain}})
   api.setGain(Number(root.dataset.pull??100)/100)
   packBank.on('gain',e=>api.setGain(e.detail))
   return Object.freeze({api,refresh,follow,shutdown})
 })()
