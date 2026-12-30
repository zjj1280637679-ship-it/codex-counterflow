 // Preferences are per conversation. Diagnostic tools are temporary and never saved.
 const display=(()=>{
   const ui=document.getElementById('settings'),gear=document.getElementById('gear')
   const options=document.getElementById('options'),range=document.getElementById('rows')
   const modes=ui.querySelectorAll('[data-mode]'),auto=document.getElementById('auto')
   const count=document.getElementById('count')
   const environment=document.getElementById('environment'),selector=document.getElementById('skin')
   const master=document.getElementById('brightness'),normal=document.getElementById('normal')
   const tools=document.getElementById('toolbuttons'),note=document.getElementById('pack-note')
   const early=new Set()
   const fog=document.getElementById('fog'),resetFog=document.getElementById('fog-reset')
   let fogPreference=null
   resetFog.title='还原为 '+atmosphere.defaultPercent+'%'
   function haze(value){
     fogPreference=Number.isFinite(value)?value:null
     fog.value=fogPreference??atmosphere.defaultPercent
     const n=fog.valueAsNumber
     fog.style.setProperty('--fraction',n/100)
     fog.setAttribute('aria-valuetext',n+'%')
     resetFog.textContent=n+'%'
     root.dataset.fog=n
     packBank.emit('fog',n/100)
   }
   const pull=document.getElementById('pull'),restorePull=document.getElementById('pull-reset')
   pull.max=String(Math.round(stagePolicy.field.maxGain*100))
   function attraction(value){
     pull.value=Number.isFinite(value)?value:100
     const n=pull.valueAsNumber
     pull.style.setProperty('--fraction',n/Number(pull.max))
     pull.setAttribute('aria-valuetext',n+'%')
     restorePull.textContent=n+'%'
     root.dataset.pull=n
     packBank.emit('gain',n/100)
   }
   let rows=null,scope='',selected='none',space=true,tool='',actor=null
   const casting=document.createElement('div'),cast=document.createElement('select')
   const label=document.createElement('label')
   casting.className='pick-skin';cast.id=label.htmlFor='actor';label.textContent='画布角色'
   casting.append(label,cast)
   cast.add(new Option('无角色','none'))
   cast.addEventListener('change',()=>{inform();actor=cast.value;apply();save('actor')})
   const overlayTool=stagePolicy.mount.overlayTool
   let components={},partId=''
   const configured=new Set()
   const partBox=document.getElementById('part-list')
   const actorBox=document.createElement('div')
   actorBox.id='actor-parts'
   actorBox.setAttribute('role','group');actorBox.setAttribute('aria-label','角色动作')
   function componentsFor(...ids){
     const next=ids.join('/')
     if(next===partId)return
     partId=next
     partBox.replaceChildren();actorBox.replaceChildren()
     for(const id of ids)componentChoices(id)
     partBox.hidden=!partBox.childElementCount
     actorBox.hidden=!actorBox.childElementCount
   }
   function componentChoices(id){
     const specs=packBank.declarations(id)
     if(!specs.length)return
     const preferences=components[id]&&typeof components[id]==='object'?{...components[id]}:{}
     const buttons=new Map()
     function update(initial=false){
       if(!initial||!configured.has(id)||!Object.keys(packBank.parts(id)).length){
         configured.add(id);packBank.configure(id,preferences)
       }
       const current=packBank.parts(id)
       for(const spec of specs){
         const b=buttons.get(spec.id)
         b.disabled=!!spec.requires&&!current[spec.requires]
         b.setAttribute('aria-checked',String(current[spec.id]))
         b.title=b.disabled?'需先开启'+specs.find(p=>p.id===spec.requires).title:spec.hint||spec.title
       }
     }
     for(const spec of specs){
       const b=choiceButton(id===root.dataset.actor?actorBox:partBox,spec.title,()=>{
         preferences[spec.id]=!packBank.parts(id)[spec.id]
         components={...components,[id]:preferences}
         update();save('components')
       })
       b.dataset.part=spec.id;b.dataset.componentOwner=id
       b.setAttribute('role','switch');buttons.set(spec.id,b)
     }
     update(true)
   }
   function exposure(value){
     master.value=Number.isFinite(value)?value:100
     const n=master.valueAsNumber
     master.style.setProperty('--fraction',(n-25)/125)
     master.setAttribute('aria-valuetext',n+'%')
     normal.textContent=n+'%'
     root.style.setProperty('--stage-light',n/100)
   }
   function theme(name){
     root.dataset.theme=name
     for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===name))
   }
   function apply(){
     if(packBank.get(selected)?.kind!=='skin')selected='none'
     if(packBank.get(tool)?.kind!=='tool')tool=''
     selector.value=selected
     environment.disabled=selected==='none'||!!tool&&!overlayTool
     environment.setAttribute('aria-checked',String(selected!=='none'&&space))
     root.dataset.space=space?'on':'off'
     root.dataset.skin=selected
     root.dataset.tool=tool
     const guest=actor??cast.options[1]?.value
     cast.value=packBank.get(guest)?.kind==='actor'?guest:'none'
     root.dataset.actor=scope?cast.value:'none'
     const skin=space?selected:'none'
     const overlay=overlayTool&&skin!=='none'?tool:''
     const active=overlay?skin:tool||skin
     componentsFor(...[active,overlay,root.dataset.actor].filter((id,i)=>!i||id&&id!=='none'))
     for(const b of tools.children)b.setAttribute('aria-checked',String(b.dataset.pack===tool))
     if(root.dataset.pack!==active)root.dataset.pack=active
     packBank.emit('switch')
   }
   function inform(text=''){
     note.hidden=!text;note.textContent=text
   }
   function catalog(){
     selector.length=1;cast.length=1;tools.replaceChildren()
     for(const spec of packBank.list()){
       if(spec.kind==='skin')selector.add(new Option(spec.title,spec.id))
       else if(spec.kind==='actor')cast.add(new Option(spec.title,spec.id))
       else{
         const b=document.createElement('button')
         b.type='button';b.dataset.pack=spec.id;b.className='tool-switch'
         b.setAttribute('role','switch')
         b.title=overlayTool?'在当前皮肤上叠加临时校准':'临时校准，关闭后恢复原画布'
         const knob=document.createElement('span');knob.setAttribute('aria-hidden','true')
         b.append(spec.title,knob)
         b.addEventListener('click',()=>{inform();tool=tool===spec.id?'':spec.id;apply()})
         tools.append(b)
       }
     }
     if(cast.length>1)selector.parentElement.before(casting,actorBox)
     else {casting.remove();actorBox.remove()}
     tools.hidden=!tools.childElementCount
     selector.disabled=selector.length<2
     apply()
   }
   function save(key){
     if(!scope){if(key)early.add(key);return}
     try{localStorage.setItem(scope,JSON.stringify({theme:root.dataset.theme,rows,space,
       skin:selected,actor,brightness:master.valueAsNumber,pull:pull.valueAsNumber,fog:fogPreference,components}))}catch{}
   }
   function bind(key,probe){
     if(key!=='demo'&&!/^[a-f0-9]{24}$/.test(key))return
     const next='gpt-counterflow.display.v1.'+(root.dataset.example?root.dataset.example+'.':'')+key
     if(next===scope)return
     if(scope){tool='';packBank.emit('rebind');message('',true)}
     scope=next
     capture.bind(key,probe)
     let saved
     try{saved=JSON.parse(localStorage.getItem(scope))}catch{}
     if(!early.has('theme'))theme(saved?.theme==='light'?'light':'dark')
     if(!early.has('rows'))rows=Number.isSafeInteger(saved?.rows)&&saved.rows>0?saved.rows:null
     if(!early.has('space'))space=saved?.space!==false
     if(!early.has('skin'))selected=saved?.skin??root.dataset.default??'none'
     if(!early.has('actor'))actor=typeof saved?.actor==='string'?saved.actor:null
     if(!early.has('components'))components=saved?.components&&typeof saved.components==='object'?saved.components:{}
     partId='';configured.clear()
     if(!early.has('brightness'))exposure(saved?.brightness)
     if(!early.has('pull'))attraction(saved?.pull)
     if(!early.has('fog'))haze(saved?.fog)
     apply()
     if(early.size)save()
     early.clear();resize()
   }
   function sync(min,max,n){
     range.min=min;range.max=max;range.value=n
     range.style.setProperty('--fraction',String((n-min)/Math.max(1,max-min)))
     range.setAttribute('aria-valuetext',n+' 行')
     count.textContent=n+' 行'
     auto.setAttribute('aria-pressed',String(rows===null))
   }
   function toggle(open,focusGear=false){
     options.hidden=!open
     gear.setAttribute('aria-expanded',String(open))
     if(focusGear)gear.focus({preventScroll:true})
   }
   gear.addEventListener('click',()=>toggle(options.hidden))
   environment.addEventListener('click',()=>{inform();space=!space;apply();save('space')})
   selector.addEventListener('change',()=>{
     inform();selected=selector.value;if(!overlayTool)tool=''
     space=true;apply();save('skin');save('space')
   })
   packBank.on('catalog',catalog)
   packBank.on('note',e=>inform(e.detail))
   packBank.on('dismiss',()=>toggle(false,true))
   packBank.on('failed',e=>{
     if(e.detail!==root.dataset.pack&&e.detail!==tool&&e.detail!==root.dataset.actor)return
     const name=packBank.get(e.detail)?.title||'模块'
     if(e.detail===root.dataset.actor)actor='none'
     else if(e.detail===tool)tool=''
     else selected='none'
     apply()
     inform(name+' 暂不可用，已恢复工作画布')
   })
   selected=root.dataset.default||'none';tool=root.dataset.diagnostic||''
   exposure(100);attraction(100);haze();catalog()
   fog.addEventListener('input',()=>{haze(fog.valueAsNumber);if(!scope)early.add('fog')})
   fog.addEventListener('change',()=>save('fog'))
   resetFog.addEventListener('click',()=>{haze();save('fog')})
   pull.addEventListener('input',()=>{attraction(pull.valueAsNumber);if(!scope)early.add('pull')})
   pull.addEventListener('change',()=>save('pull'))
   restorePull.addEventListener('click',()=>{attraction(100);save('pull')})
   master.addEventListener('input',()=>{exposure(master.valueAsNumber);if(!scope)early.add('brightness')})
   master.addEventListener('change',()=>save('brightness'))
   normal.addEventListener('click',()=>{exposure(100);save('brightness')})
   document.getElementById('rehearse').addEventListener('click',e=>toggle(false,e.isTrusted&&e.detail===0))
   document.addEventListener('pointerdown',e=>{
     if(!options.hidden&&!ui.contains(e.target))toggle(false)
   })
   document.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&!options.hidden){
       e.preventDefault();e.stopPropagation();toggle(false,true)
     }
   })
   ui.addEventListener('focusout',e=>{
     if(e.relatedTarget&&!ui.contains(e.relatedTarget))toggle(false)
   })
   for(const button of modes)button.addEventListener('click',()=>{
     theme(button.dataset.mode);save('theme')
   })
   range.addEventListener('input',()=>{
     rows=range.valueAsNumber;if(!scope)early.add('rows');resize()
   })
   range.addEventListener('change',()=>save('rows'))
   auto.addEventListener('click',()=>{rows=null;resize();save('rows')})
   return {bind,sync,get rows(){return rows}}
 })()
