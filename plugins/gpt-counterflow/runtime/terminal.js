// Counterflow · Buoyant Tape. DOM nodes have stable identities across contact and edits.
const tape=(()=>{
 const root=document.documentElement, main=document.querySelector('main'), roll=document.querySelector('#roll')
 const notice=document.querySelector('#notice'), reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const measure=document.createElement('canvas').getContext('2d')
 const segmenter=globalThis.Intl?.Segmenter?new Intl.Segmenter('zh',{granularity:'grapheme'}):null
 // The host validates scalar types and safety bounds. A conflicting pair has
 // one effective value, reported once at startup rather than once per frame.
 const tapePrefs=stagePolicy.tape
 function atLeast(key,requested,floor){
   if(requested>=floor)return requested
   stagePolicyMeta.warn('tape.'+key,'小于下界，已采用 '+floor)
   return floor
 }
 function atMost(key,requested,budget){
   if(requested<=budget)return requested
   stagePolicyMeta.warn('tape.'+key,'超出可分配范围，已采用 '+budget)
   return budget
 }
 const maxPitch=atLeast('maxPitch',tapePrefs.maxPitch,tapePrefs.minPitch)
 const fontMax=atLeast('fontMax',tapePrefs.fontMax,tapePrefs.fontMin)
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
 const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
 const text=(s,budget=tapePrefs.sourceChars)=>cut(String(s??'').replace(/\t/g,'    ').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' '),budget)
 const node=(name,cl='',value='')=>{const el=document.createElement(name);if(cl)el.className=cl;if(value)el.textContent=value;return el}
 const graphemes=s=>segmenter?Array.from(segmenter.segment(s),a=>a.segment):[...s]
 const widths=new Map()
 let slots=0,pitch=0,breadth=0,box='',version=0,serial=0
 function geometry(){
   const w=root.clientWidth,h=root.clientHeight,k=[w,h,devicePixelRatio,display.rows].join('/')
   if(!w||!h||k===box)return false
   box=k
   const base=clamp(w*tapePrefs.fontWidthFraction,tapePrefs.fontMin,fontMax)
   const natural=Math.max(1,Math.round(h/(base*tapePrefs.autoLeading)))
   const min=Math.max(1,Math.ceil(h/maxPitch)),max=Math.max(min,Math.floor(h/tapePrefs.minPitch))
   slots=clamp(display.rows??natural,min,max)
   pitch=h/slots
   // Scale glyphs less sharply than the baseline grid. Auto keeps the original size.
   const font=base*Math.pow(natural/slots,slots>natural?tapePrefs.denseFontExponent:tapePrefs.looseFontExponent)
   const pad=clamp(w*.034,8,19),left=Math.max(clamp(w*.125,36,65),font*3.15+pad*.83)
   display.sync(min,max,slots)
   for(const [prop,val] of Object.entries({font,pad,left,pitch})) root.style.setProperty('--'+prop,val+'px')
   measure.font='450 '+font+'px '+getComputedStyle(document.body).fontFamily
   const edge=parseFloat(getComputedStyle(root).getPropertyValue('--edge'))
   measure.fontKerning='none';breadth=Math.max(12,w-left-edge-4)
   widths.clear();version++
   return true
 }
 function width(g){
   if(!widths.has(g)){
     if(widths.size>2500)widths.clear()
     widths.set(g,measure.measureText(g).width)
   }
   return widths.get(g)
 }
 // Reserve complete physical rows for wrapped source, while keeping its source number.
 function breaks(s){
   const end=[];let n=0,x=0
   if(measure.measureText(s).width<=breadth)return [s.length]
   for(const g of graphemes(s)){
     const w=width(g)
     if(x+w>breadth&&x>0){end.push(n);x=0}
     x+=w;n+=g.length
   }
   end.push(s.length);return end
 }
 const keywords=new Set('export import interface type package as from const var let function async await return class extends while def elif in is not and or new true false null False True None undefined yield break switch case continue default if else try catch except finally for throw this static public private self void struct fn use mut pub of implements readonly enum protected sync pass do with lambda match'.split(' '))
 const types=new Set('int str float double number boolean string any unknown never object bool list dict range set len Promise Array Map Set Date JSON Math Object String TypeError Error RegExp Set Buffer Record Required Partial Readonly'.split(' '))
 const lexer=/(?:\/\/.*|#[^\n]*|\/\*.*?\*\/)|"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|\x60(?:[^\x60\\]|\\.)*\x60?|0x[\da-fA-F]+|\d+(?:\.\d+)?|[a-zA-Z_$][\w$]*|[{}()\[\],.:;]|[=+\-*\/!?&|<>%~^]+/g
 function runs(s,r){
   if(r.md){
     const heading=s.match(/^(#{1,6}) /)
     if(heading)return [[0,heading[1].length,'doc-sigil'],[heading[1].length,s.length,'doc-head']]
     if(/^> /.test(s))return [[0,s.length,'doc-quote']]
     const mark=s.match(/^\s*[-*] \[[xX ]\]/)
     const tags=mark?[[0,mark[0].length,/[xX]/.test(mark[0])?'check':'com']]:[]
     for(const m of s.matchAll(/\x60[^\x60]+\x60|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]*\)/g)){
       if(!mark||m.index>=mark[0].length)tags.push([m.index,m.index+m[0].length,m[0][0]==='*'?'doc-head':m[0][0]==='['?'key':'str'])
     }
     return tags
   }
   if(!['code','cmd','js'].includes(r.kind)||r.md)return []
   const parts=[]
   for(const m of s.matchAll(lexer)){
     const token=m[0],i=m.index,j=i+token.length
     let t=''
     if(/^(?:#|\/[/*])/.test(token))t='com'
     else if(/^["'\x60]/.test(token))t=/^\s*:/.test(s.slice(j))?'key':'str'
     else if(/^\d/.test(token))t='num'
     else if(keywords.has(token))t='kw'
     else if(types.has(token)||/^[A-Z]\w+/.test(token))t='type'
     else if(/^[{}()[\],.:;]/.test(token))t='pun'
     else if(/^[=+\-*\/!?&|<>%~^]/.test(token))t='op'
     else if(s[j]==='(')t='fn'
     if(t)parts.push([i,j,t])
   }
   return parts
 }
 function ink(r,value,caret=false){
   if(!r.el||r.kind==='file'||r.kind==='picture')return
   if(value===r.painted&&caret===r.caret&&r.version===version)return
   r.painted=value;r.caret=caret;r.version=version
   const tokens=runs(value,r),fragment=document.createDocumentFragment()
   const ends=breaks(value)
   let from=0
   for(const to of ends){
     const line=node('span','part')
     let p=from
     for(const [a,b,cl] of tokens){
       if(b<=from||a>=to)continue
       if(a>p)line.append(value.slice(p,a))
       line.append(node('span',cl,value.slice(Math.max(from,a),Math.min(to,b))))
       p=Math.min(to,b)
     }
     if(p<to)line.append(value.slice(p,to))
     const at=caret===true?value.length:caret
     if(typeof at==='number'&&at>=from&&at<=to&&(at>from||!from)){
       const bar=node('i','caret')
       if(at===to)line.append(bar)
       else{
         let offset=at-from
         const walk=document.createTreeWalker(line,NodeFilter.SHOW_TEXT)
         for(let part=walk.nextNode();part;part=walk.nextNode()){
           if(offset<=part.length){part.splitText(offset).before(bar);break}
           offset-=part.length
         }
       }
     }
     fragment.append(line);from=to
   }
   r.body.replaceChildren(fragment)
 }
 function updateNumber(r){if(r.num)r.num.textContent=String(r.n??'')}
 function attach(r){
   if(!r.el){
     r.el=node('div','row '+r.kind)
     r.el.dataset.seq=r.uid;r.el.dataset.group=r.group
     if(r.kind==='file'){
       r.el.append(node('span','path',r.s))
       r.el.append(node('span','status',r.status||''))
     }else if(r.kind==='picture'){
       mountPicture(r)
     }else{
       if(r.md)r.el.classList.add('prose')
       if(r.evidence)r.el.dataset.source=r.evidence
       r.num=node('span','n');updateNumber(r)
       r.body=node('span','txt');r.el.append(r.num,r.body)
       ink(r,r.s)
     }
   }
   if(!r.el.isConnected){
     if(r.version!==version)ink(r,r.s,r.caret??false)
     roll.append(r.el)
   }
   return r.el
 }
 function detach(r){if(r.el){r.el.remove();r.el=r.body=r.num=null;r.painted=null}}
 function row(kind,s,n,group,attrs={}){
   return {uid:++serial,group,kind,s,n,h:1,...attrs}
 }
 function sizeRow(r){
   r.h=r.kind==='file'?1:r.kind==='picture'?photoHeight(r):breaks(r.s).length
   if(r.el?.isConnected)ink(r,r.s,r.caret??false)
 }
 function place(r,y,h=r.h){
   r.y=y
   if(y+h<-.001||y>slots+.001||h<=.001){if(r.el?.isConnected)r.el.remove();return}
   const el=attach(r)
   if(!!r.pending!==el.hasAttribute('data-pending'))el.toggleAttribute('data-pending',!!r.pending)
   const age=r.group===focus?0:r.group===previous?1:2
   if(r.age!==age){r.age=age;el.dataset.age=String(age)}
   const py=pitch*y,ph=pitch*h
   if(py!==r.top){el.style.transform='translate3d(0,'+py.toFixed(3)+'px,0)';r.top=py}
   if(ph!==r.px){el.style.height=ph.toFixed(3)+'px';r.px=ph}
 }
 function mark(r,mode){
   if(!r?.el||r.el.dataset.mark===mode)return
   if(mode)r.el.dataset.mark=mode
   else delete r.el.dataset.mark
   if(mode==='add'||mode==='del')r.el.dataset.diff=mode
   else if(mode==='read')delete r.el.dataset.diff
 }
 function cleanMark(r){
   if(!r?.el)return
   delete r.el.dataset.mark
   if(r.el.dataset.diff==='del')delete r.el.dataset.diff
 }

 // Shared UI helpers. All labels are text, no executable configuration.
 function choiceNode(parent,tag,cls='',label=''){
   const node=document.createElement(tag)
   if(cls)node.className=cls
   if(label)node.textContent=label
   parent.append(node)
   return node
 }
 function choiceButton(parent,label,fn,cls=''){
   const button=choiceNode(parent,'button',cls,label)
   button.type='button'
   button.addEventListener('click',fn)
   return button
 }
 const capture=(()=>{
   const get=id=>document.getElementById(id)
   const pane=get('source-card'),tabs=get('choice-tabs'),options=get('options')
   const book=captureBook?.schema===1?captureBook:null
   const sample=root.dataset.example==='fields'
   const groups=book?.groups||[],fields=groups.flatMap(g=>g.fields)
   const radios=new Map(),sections=[],everything=fields.map(f=>f.id)
   let key='',chosen=new Set(everything),revision=0,erase=0,source='',memo=''
   const select=which=>{
     pane.hidden=!which;get('appearance').hidden=which
     for(const [name,b] of radios)b.setAttribute('aria-pressed',String(which===name))
     options.scrollTop=0
   }
   // Standalone art samples have no source. Never suggest they are pulling live work.
   if(parent!==window){
     tabs.hidden=false
     for(const [which,name] of [[false,'画面'],[true,'取材']]){
       const b=choiceButton(tabs,name,()=>select(which))
       b.dataset.tab=which?'fields':'view';radios.set(which,b)
     }
     select(false)
   }
   if(!book){
     choiceNode(pane,'p','choice-tip','当前连接仍在使用旧版采集服务。重启 Codex 后可按字段取材。')
     return {supported:false,bind(){},report(){},status(){},revision:0,erase:0}
   }
   const headline=choiceNode(pane,'div','source-status')
   const scope=choiceNode(headline,'span','','正在连接')
   const count=choiceNode(headline,'b')
   const trace=choiceNode(pane,'div','source-trace','等待本对话的工作记录')
   const presets=choiceNode(pane,'div','source-presets')
   const listing=choiceNode(pane,'div','source-groups')
   const caption=choiceNode(pane,'div','choice-tip','只影响下一批取材，已接收的纸带会保留。')
   const storage=choiceNode(pane,'div','choice-tip')
   choiceNode(pane,'div','choice-tip','对话和思考正文不参与取材。敏感内容过滤始终开启。')
   const clear=choiceButton(pane,'清空当前纸带',()=>{
     erase++;message('',true);memo='已清空，等待新工作';trace.textContent=memo
   },'source-clear')
   clear.title='仅清空画布里的既有内容和排队项目，不删除对话和工作记录'
   const checked=f=>chosen.has(f.id)&&(!f.requires||chosen.has(f.requires))
   const ids=()=>fields.filter(checked).map(f=>f.id)
   const presetsById={brief:fields.filter(f=>f.brief).map(f=>f.id),all:everything,none:[]}
   for(const [id,label] of [['all','默认全部'],['brief','仅概况'],['none','全关']]){
     const b=choiceButton(presets,label,()=>{chosen=new Set(presetsById[id]);change()})
     b.dataset.preset=id
   }
   const present=g=>g.fields.filter(checked).length
   function sync(){
     const selected=ids()
     count.textContent=selected.length+' / '+fields.length
     count.title='有效字段数 / 可选字段数'
     for(const b of presets.children){
       const target=presetsById[b.dataset.preset]
       b.disabled=!key
       b.setAttribute('aria-pressed',String(selected.length===target.length&&target.every(k=>selected.includes(k))))
     }
     for(const {g,summary,toggle,buttons} of sections){
       const n=present(g)
       summary.textContent=n+' / '+g.fields.length
       toggle.disabled=!key
       toggle.setAttribute('aria-checked',n===0?'false':n===g.fields.length?'true':'mixed')
       toggle.title=(n?'关闭':'开启')+g.title+'的全部字段'
       for(const [f,b] of buttons){
         b.disabled=!key||!!f.requires&&!chosen.has(f.requires)
         b.setAttribute('aria-checked',String(checked(f)))
         b.title=b.disabled&&f.requires?'需先开启'+g.fields.find(item=>item.id===f.requires).name:f.name
       }
     }
   }
   function change(){
     revision++
     storage.textContent='正在保存本对话的选择…'
     sync()
     caption.textContent=ids().length?'下批按新选择取材，已接收的纸带会保留。':'已停止取材。重新开启后，只接收后续工作。'
     packBank.emit('selection',{binding:key,fields:[...chosen],revision})
   }
   for(const g of groups){
     const box=choiceNode(listing,'div','source-group')
     const head=choiceNode(box,'div','source-head')
     const open=choiceButton(head,g.title,()=>{
       const expand=body.hidden
       for(const item of sections){
         item.body.hidden=true;item.open.setAttribute('aria-expanded','false')
       }
       body.hidden=!expand;open.setAttribute('aria-expanded',String(expand))
     },'source-open')
     open.dataset.group=g.id
     open.setAttribute('aria-expanded','false')
     const summary=choiceNode(open,'span')
     const toggle=choiceButton(head,'',()=>{
       const enable=!present(g)
       for(const f of g.fields)enable?chosen.add(f.id):chosen.delete(f.id)
       change()
     },'source-toggle')
     toggle.dataset.all=g.id;toggle.setAttribute('role','checkbox')
     toggle.setAttribute('aria-label',g.title+'全部字段')
     const body=choiceNode(box,'div','source-body')
     body.hidden=true;body.id='source-'+g.id
     open.setAttribute('aria-controls',body.id)
     const buttons=new Map()
     for(const f of g.fields){
       const b=choiceButton(body,f.name,()=>{
         if(chosen.has(f.id))chosen.delete(f.id)
         else chosen.add(f.id)
         change()
       },'source-field')
       b.dataset.field=f.id;b.setAttribute('role','checkbox');buttons.set(f,b)
     }
     choiceNode(body,'p','choice-tip',g.hint)
     sections.push({g,summary,toggle,open,body,buttons})
   }
   function bind(room,probe={}){
     key=room
     chosen=new Set(Array.isArray(probe.selection)?everything.filter(id=>probe.selection.includes(id)):everything)
     revision++;memo='';source=''
     storage.textContent='';scope.textContent='本对话'
     trace.textContent='等待本对话的工作记录'
     if(probe.storageIssue)storage.textContent='上次保存的选项不可用，已暂停取材。请重新选择。'
     caption.textContent=ids().length?'只影响下一批取材，已接收的纸带会保留。':'已停止取材。重新开启后，只接收后续工作。'
     sync()
   }
   function report(data){
     const r=data.capture
     if(!r)return
     source=sample?'模拟工作':r.source==='journal'?'实时记录':'历史记录'
     const labels=k=>groups.filter(g=>r[k]?.[g.id]>0).map(g=>g.title+' ×'+r[k][g.id]).join('、')
     const sent=labels('sent'),skipped=labels('skipped')
     if(sent||skipped||r.filtered){
       const display=[]
       if(sent)display.push('接收 '+sent+'（'+data.lines.length+' 行）')
       if(skipped)display.push('未选中可用字段 '+skipped)
       if(r.partial)display.push('按字段精简 '+r.partial+' 项')
       if(r.filtered)display.push('过滤或无有效内容 '+r.filtered+' 项')
       memo='上批 · '+display.join('。')
     }
     const state=(sample?'试用':'本对话')+' · '+(ids().length?source:'已全关')
     if(scope.textContent!==state)scope.textContent=state
     if(memo&&trace.textContent!==memo)trace.textContent=memo
   }
   sync()
   return {supported:true,bind,ids,report,status(s){scope.textContent=s},
     saved(n,ok){
       if(n===revision)storage.textContent=ok?(sample?'试用选择仅在本页有效。':'字段选择已保存到本机，仅限本对话。'):'保存失败，当前选择仅在本页有效。'
     },
     get revision(){return revision},get erase(){return erase}}
 })()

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

 // Pictures occupy ordinary row slots. A frame is always local, re-encoded and bounded.
 const validKey=k=>typeof k==='string'&&/^[a-f0-9]{20}$/.test(k)
 const isDoc=name=>/\.(?:md|mdx|markdown|txt|rst|adoc|docx|pdf)$/i.test(name)
 function repoScene(e,id){
   const {docs,listing,diff,namesOnly}=e.scan
   const rows=[],scan=[]
   for(const file of docs.slice(0,tapePrefs.scanFiles)){
     const name=text(file.name),doc=validKey(file.doc)?file.doc:null
     if(!name)continue
     if(listing||namesOnly){
       const r=row('source',name,rows.length+1,id,{doc})
       rows.push(r);scan.push(r)
       continue
     }
     const tag=diff?'检查差异':'命中 '+file.lines.length
     rows.push(row('file',name,'',id,{status:tag,doc}))
     for(const [n,s,flag] of file.lines){
       const r=row('code',text(s),number(n),id,{doc,md:isDoc(name),evidence:flag,excerpt:true})
       rows.push(r);scan.push(r)
     }
   }
   if(listing||namesOnly)rows.unshift(row('file',namesOnly?e.action:'浏览文件','',id,{status:scan.length+' 个路径'}))
   return {id,rows,scan,edit:[]}
 }
 function asset(ref,table){
   if(!ref||!validKey(ref.key))return null
   const v=table?.[ref.key]
   if(!v||!(v.w>0&&v.h>0&&v.w*v.h<=32000000)||typeof v.data!=='string'||
       v.data.length>65536||!v.data.startsWith('/9j/')||!validKey(v.rev))return null
   return {name:text(ref.name),key:ref.key,w:v.w,h:v.h,data:v.data,rev:v.rev}
 }
 const info=p=>p.w+' × '+p.h
 function photoScene(e,id){
   const {result,original,kind}=e.media,after=asset(result,e.previews)
   const title=e.action
   if(!after)return {id,rows:[row('file',e.label||title,'',id,{status:e.label?title:''}),
       row('wait','未取得可用的图片预览','·',id)],scan:[],edit:[]}
   let before=asset(original,e.previews)
   // No temporal matching. Reuse a previous image only when its identity is known.
   const key=original?.key||after.key
   const prior=stack.findLast(r=>r.kind==='picture'&&r.after.key===key)
   if(!before&&prior&&kind==='edit'&&prior.after.rev!==after.rev)before=prior.after
   const reusable=prior&&before&&prior.after.rev===before.rev&&prior.y>=.96&&prior.y+prior.h<=slots+.01
   if(before?.rev===after.rev)before=null
   const status=(before?'前后对照':kind==='edit'?'编辑结果':kind==='create'?'生成':'查看')+'  '+info(after)
   if(reusable&&before){
     const heading=stack.find(r=>r.group===prior.group&&r.kind==='file')
     if(heading){
       heading.s=after.name;heading.status=status
       if(heading.el){
         heading.el.querySelector('.path').textContent=after.name
         heading.el.querySelector('.status').textContent=status
       }
       prior.before=before;prior.after=after;prior.s=after.name
       mountPicture(prior)
       return {id:prior.group,rows:[],edit:[],scan:[],picture:prior}
     }
   }
   const picture=row('picture',after.name,'',id,{before,after})
   const rows=[row('file',after.name||title,'',id,{status}),picture]
   return {id,rows,edit:[],scan:[],picture}
 }
 // These settings change layout only. Keep asset() pixel and byte checks
 // independent from room for a picture on the tape.
 const photoMaxRows=atLeast('photoMaxRows',tapePrefs.photoMaxRows,tapePrefs.photoMinRows)
 function photoHeight(r){
   const width=root.clientWidth-2*parseFloat(getComputedStyle(root).getPropertyValue('--pad'))
   const natural=Math.ceil(width*r.after.h/r.after.w/pitch+tapePrefs.photoPaddingRows)
   const available=Math.min(photoMaxRows,Math.floor(slots*tapePrefs.photoHeightFraction))
   return clamp(natural,Math.min(tapePrefs.photoMinRows,slots),available)
 }
 async function decodePicture(pic){
   const bytes=Uint8Array.from(atob(pic.data),c=>c.charCodeAt(0))
   const bmp=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
   const cv=node('canvas','photo')
   cv.width=bmp.width;cv.height=bmp.height
   cv.getContext('2d',{alpha:false}).drawImage(bmp,0,0)
   bmp.close()
   return cv
 }
 function mountPicture(r){
   const after=r.after,before=r.before
   const stage=node('div','negative')
   stage.style.setProperty('--media-ratio',String(after.w/after.h))
   const fallback=node('span','photo-note','显影中')
   if(!r.el)return
   r.el.setAttribute('aria-label',after.name+' '+info(after))
   // Keep the previous decoded canvas on screen until the next one is ready.
   const previous=r.el.querySelector('.photo:last-of-type')
   stage.append(previous||fallback)
   r.el.replaceChildren(stage)
   r.stage=stage;r.ready=false;r.percent=0
   Promise.all([before?decodePicture(before).catch(()=>null):null,decodePicture(after)]).then(([a,b])=>{
     if(r.stage!==stage)return
     const band=node('span','sweep')
     r.compare=!!a
     stage.className='negative '+(a?'wipe':'look')
     stage.replaceChildren(...(a?[a]:[]),b,band)
     r.ready=true
     paintPicture(r,r.percent)
   }).catch(()=>{
     if(r.stage!==stage)return
     stage.replaceChildren(node('span','photo-note','无法显示此预览'))
     r.ready=true;r.compare=false
   })
 }
 function paintPicture(r,t){
   r.percent=t
   const stage=r.stage
   if(!stage||!r.ready)return
   const p=clamp((t-.10)/.76,0,1)
   const pos=reduce.matches?(t>.42?1:0):p*p*(3-2*p)
   stage.style.setProperty('--cut',(100*pos).toFixed(3)+'%')
   stage.style.setProperty('--visibility',reduce.matches?'0':String(Math.min(1,8*p,8-8*p)))
   if(t>=1){
     if(r.compare)stage.querySelector('canvas')?.remove()
     stage.querySelector('.sweep')?.remove()
     stage.className='negative'
     r.before=null;r.compare=false
   }
 }

 // Consume already filtered four-column display rows. Optional field 5 carries the
 // workspace-local file identity on a divider, or the original line number on code.
 const symbols={cmd:'$',ok:'✓',run:'›',err:'×',wait:'·',ui:'◎',src:'·',find:'⌕',work:'·',out:'',js:''}
 function groups(lines,previews){
   const result=[]
   let i=0
   while(i<lines.length){
     const [kind,title,s,detail,doc,frame]=lines[i++]
     const batch=[]
     if(kind==='media'&&doc){
       result.push({media:doc,action:text(title),label:text(s),previews,batch})
       continue
     }
     if(kind==='scan'&&Array.isArray(doc?.docs)&&doc.docs.length){
       result.push({scan:doc,action:text(title),batch})
       continue
     }
     if(kind==='file'){
       while(i<lines.length&&['add','del','code'].includes(lines[i][0]))batch.push(lines[i++])
       result.push({file:text(s||title),doc:typeof doc==='string'&&/^[0-9a-f]{20}$/.test(doc)?doc:null,action:title,batch,frame})
       continue
     }
     batch.push(lines[i-1])
     if(['cmd','ui','js','out','wait','add','del','code'].includes(kind)){
       const set=['add','del','code'].includes(kind)?['add','del','code']:['cmd','js','out','wait','ok','run','err']
       while(i<lines.length&&set.includes(lines[i][0])){
         const e=lines[i++];batch.push(e)
         if(['ok','run','err'].includes(e[0]))break
       }
     }else if(kind==='find')while(i<lines.length&&lines[i][0]==='src')batch.push(lines[i++])
     result.push({batch})
   }
   return result
 }
 const sum=rows=>rows.reduce((s,r)=>s+r.h,0)
 const number=x=>Number.isSafeInteger(x)&&x>0?x:null
 // In an excerpt reserve one line for the omission marker. The two ends
 // must never overlap, even if the configured batch threshold is reduced.
 const batchEdgeRows=atMost('batchEdgeRows',tapePrefs.batchEdgeRows,Math.floor((tapePrefs.batchRows-1)/2))
 function ordinary(batch,id){
   if(batch.length>tapePrefs.batchRows)batch=[...batch.slice(0,batchEdgeRows),['wait','','共 '+batch.length+' 行 · 选段',''],...batch.slice(-batchEdgeRows)]
   let index=0
   return batch.map(([tone,a,b,d,n])=>{
     const src=['add','del','code'].includes(tone)
     const kind=src?'code':Object.hasOwn(symbols,tone)?tone:'work'
     const prefix=src?(tone==='add'?'+':tone==='del'?'−':null):symbols[kind]
     // Ordinary rows have their own budget. Do not silently cut each field
     // at the independent source-code limit before applying that budget.
     const budget=batch.length>tapePrefs.denseAfter?tapePrefs.denseChars:
       kind==='cmd'||kind==='js'?tapePrefs.commandChars:tapePrefs.outputChars
     const value=[a,b,d].filter(Boolean).map(v=>text(v,budget)).join('  ')
     return row(kind,cut(value,budget),prefix||number(n)||++index,id)
   })
 }
 function changes(batch,blocks){
   const result=[];let minus=[],plus=[]
   const flush=()=>{
     for(let j=0;j<Math.max(minus.length,plus.length);j++){
       const a=minus[j],b=plus[j]
       result.push({before:a?text(a[2]):null,after:b?text(b[2]):null,
                    oldNo:number(a?.[4]),newNo:number(b?.[4])})
     }
     minus=[];plus=[]
   }
   for(const [i,e] of batch.entries()){
     if(i&&blocks?.[i]!==blocks?.[i-1])flush()
     if(e[0]==='del'&&plus.length)flush()
     if(e[0]==='del')minus.push(e)
     else plus.push(e)
   }
   flush();return result
 }
 // Match only an exact visible source range of the same document, never a basename.
 function matchFile(doc,delta){
   if(!doc)return
   const last=stack.findLast(r=>r.doc===doc&&r.kind==='code'&&!r.excerpt&&r.y+r.h>0)
   if(!last)return
   const lines=stack.filter(r=>r.group===last.group&&r.kind==='code'&&r.y+r.h>0&&!r.excerpt&&!r.removing)
   const used=new Set(),hit=[]
   for(const d of delta){
     if(d.before===null){
       if(!d.newNo||!lines.length||d.newNo<lines[0].n||d.newNo>lines.at(-1).n+delta.length)return
       hit.push(null);continue
     }
     const list=lines.filter(r=>r.s===d.before&&!used.has(r)&&(!d.oldNo||d.oldNo===r.n))
     if(list.length!==1||d.before.includes('••••'))return
     used.add(list[0]);hit.push(list[0])
   }
   return {id:last.group,hit,lines}
 }
 // Budget by wrapped height. Keep more lines after a change so the eye
 // can rest on it above the incoming edge, even if the stream falls silent.
 function surround(event,edit,group,opts,extend){
   const candidates=event.frame?.around
   if(!Array.isArray(candidates)||!edit.length)return []
   const n=edit.length
   const positions=candidates.slice(0,24).flatMap(item=>{
     if(!Array.isArray(item)||!number(item[0])||!number(item[1])||typeof item[2]!=='string')return []
     const [old,after,value]=item
     const k=edit.findIndex(d=>d.oldNo?old<d.oldNo:after<d.newNo)
     const r=row('code',text(value),extend?after:old,group,{...opts,rebase:after,evidence:'context',
       excerpt:value.startsWith('…')||value.endsWith('…')})
     r.h=breaks(r.s).length
     return [{r,index:k<0?n:k}]
   })
   const changed=edit.reduce((v,d)=>v+Math.max(breaks(d.before??'').length,breaks(d.after??'').length),0)
   let spare=Math.max(0,slots-changed-2)
   const kept=[]
   const take=(list,limit)=>{
     for(const v of list){
       if(v.r.h>Math.min(limit,spare))break
       kept.push(v);limit-=v.r.h;spare-=v.r.h
     }
   }
   if(!extend)take(positions.filter(v=>v.index>0&&v.index<n),Math.round(spare*.42))
   const tail=positions.filter(v=>v.index===n)
   if(extend){
     if(stack.at(-1)?.group!==group)return []
     const edge=stack.at(-1).n
     const extra=tail.filter(v=>v.r.n>edge)
     if(extra[0]?.r.n!==edge+1)return []
     const anchor=edit.find(d=>d.before!==null)?.r
     const room=anchor?Math.max(0,slots-sum(stack))+Math.max(0,anchor.y-slots*.23):slots
     take(extra,Math.min(room,Math.max(0,Math.round(slots*.46)-(edge-(edit.at(-1).newNo??edge)))))
   }else{
     take(tail,Math.round(slots*(queue.length ? .34 : .49)))
     take(positions.filter(v=>!v.index).reverse(),Math.round(slots*.32))
   }
   return kept.sort((a,b)=>a.r.n-b.r.n)
 }
 function prepare(event){
   const {file,action,doc,batch}=event
   const id=++serial
   if(event.media)return photoScene(event,id)
   if(event.scan)return repoScene(event,id)
   if(!file){
     const rows=ordinary(batch,id)
     return {id,rows,scan:[],edit:[]}
   }
   const opts={doc,md:isDoc(file)}
   const title=row('file',file,'',id,{doc,status:batch.length&&action==='阅读'?(opts.md?'阅读文档':''):text(action)})
   if(!batch.length||batch[0][0]==='code'){
     const rows=batch.map((e,i)=>row('code',text(e[2]),number(e[4])||i+1,id,opts))
     const visible=doc&&stack.findLast(r=>r.doc===doc&&r.kind==='code'&&!r.excerpt&&r.y+r.h>0)
     if(visible&&rows.length){
       const seen=stack.filter(r=>r.group===visible.group&&r.kind==='code'&&r.y+r.h>0)
       if(rows.length===seen.length&&rows.every((r,i)=>r.s===seen[i].s&&r.n===seen[i].n))
         return {id:visible.group,rows:[],scan:seen,edit:[]}
     }
     return {id,rows:[title,...rows],scan:rows,edit:[]}
   }
   const diff=changes(batch,event.frame?.blocks),matched=matchFile(doc,diff)
   const target=matched?.id??id, rows=matched?[]:[title], edit=[]
   const insert=[]
   for(const [i,d] of diff.entries()){
     const found=matched?.hit[i]
     const r=found||row('code',d.before??'',d.oldNo??d.newNo??i+1,target,opts)
     if(matched&&!found)insert.push(r)
     edit.push({...d,r})
   }
   if(matched){
     const header=stack.find(r=>r.group===target&&r.kind==='file')
     if(header){
       header.status=text(action)
       if(header.el)header.el.querySelector('.status').textContent=header.status
     }
     // Rebase other source line numbers across structural edits. All old numbers
     // refer to the same snapshot. All insert positions use the new coordinates.
     const added=insert.map(r=>r.n).sort((a,b)=>a-b)
     const removed=edit.filter(d=>d.after===null).map(d=>d.r.n)
     for(const r of stack){
       if(r.group!==target||r.kind!=='code')continue
       let n=r.n-removed.filter(i=>i<r.n).length
       for(const i of added)if(n>=i)n++
       r.n=edit.find(d=>d.r===r)?.newNo??n;updateNumber(r)
     }
   }
   const neighbors=surround(event,edit,target,opts,!!matched)
   for(let i=0;i<=edit.length;i++){
     for(const v of neighbors)if(v.index===i)rows.push(v.r)
     if(!matched&&edit[i])rows.push(edit[i].r)
   }
   return {id:target,rows,edit,scan:[],insert,matched:!!matched,
     create:!matched&&edit.length>0&&edit.every(d=>d.before===null)&&(action==='新建'||edit.length>3)}
 }
 function common(a,b){
   let i=0
   while(i<a.length&&i<b.length&&a[i]===b[i])i++
   return i
 }
 // A local edit consumes a small budget. The camera never follows the typing cursor.
 function scriptFor(e,pace){
   if(e.picture)return [{r:e.picture,mode:'photo',ms:(e.picture.before?2160:1450)*Math.max(.68,pace),waited:0}]
   const units=[]
   const visible=r=>r.y+r.h>.05&&r.y<slots
   const multiple=e.edit.length>2
   for(const {r,before,after} of e.edit){
     const from=graphemes(before??''),to=graphemes(after??''),p=common(from,to)
     const time=n=>(multiple?.13:.235)+Math.min(n,56)*(multiple?.006:.012)
     let k=0
     while(from.length-k>p&&to.length-k>p&&from.at(-k-1)===to.at(-k-1))k++
     const tail=k?from.slice(-k).join(''):''
     const removed=from.length-k-p,added=to.length-k-p
     if(removed){
       // Apply the floor after backlog pacing. Keep the same unit clock for
       // rendering, remaining travel and playback. Zero restores the old beat.
       const brief=!reduce.matches&&added>0&&Math.max(removed,added)<=tapePrefs.shortEditMaxGraphemes
       const ms=Math.max(time(removed)*1000*pace,brief?tapePrefs.shortDeleteMinMs:0)
       units.push({r,mode:'del',letters:from,tail,from:from.length-k,to:p,ms})
     }
     if(added)units.push({r,mode:'add',letters:to,tail,from:p,to:to.length-k,ms:time(added)*1000*pace})
   }
   const scan=e.create?e.scan:e.scan.filter(visible)
   const ms=clamp(1650/Math.max(1,scan.length),106,325)*pace
   for(const r of scan)units.push({r,mode:e.create?'write':'read',ms})
   return units
 }
 function perform(unit,t){
   const {r,mode}=unit
   if(mode==='photo'){paintPicture(r,t);return}
   mark(r,mode==='write'?'add':mode)
   // The scan only changes paint on the text surface. The row owns geometry.
   if(mode==='read'&&!reduce.matches)r.body?.style.setProperty('--travel',((t*1.64-.34)*100).toFixed(2)+'%')
   if(mode==='read'||mode==='write')return
   const j=Math.round(unit.from+(unit.to-unit.from)*clamp((t-.12)/.8,0,1))
   const prefix=unit.letters.slice(0,j).join('')
   const s=prefix+unit.tail
   if(s!==r.s||r.caret!==prefix.length){
     r.s=s;ink(r,s,prefix.length)
   }
 }
 function settleUnit(unit){
   if(!unit)return
   if(unit.mode==='photo'){paintPicture(unit.r,1);return}
   perform(unit,1);cleanMark(unit.r);ink(unit.r,unit.r.s)
 }

 // A read-only observation of the final painted row. No queue, text, DOM handle,
 // file identity or input time escapes. With no subscribers no layout is read.
 const observers=new Set()
 let landed=null
 const visibleRow=r=>r?.el?.isConnected&&r.h>0&&r.y+r.h>0&&r.y<slots
 function samplePlayback(){
   const filled=main.hasAttribute('data-occupied')
   const rest=()=>Object.freeze({filled,phase:'rest',mode:'idle',row:0,group:0})
   const scene=shows[0]||incoming
   const a=scene?.script?.[0]
   const forming=scene?.create&&!a&&scene.rows.findLast(r=>r.letters&&r.caret===true&&visibleRow(r))
   let r=forming||scene&&head(scene)
   let mode,phase='aim',t=0
   if(visibleRow(r)){
     const change=scene.edit.find(d=>d.r===r)
     mode=a?.mode||(scene.picture?'photo':scene.create?'write':change?(change.before?'del':'add'):'read')
     if(a&&scene.playing===r&&scene.clock>0){
       t=clamp(scene.clock/a.ms,0,1)
       phase=t<1?'active':'settle'
     }else if(forming)phase='active'
   }else{
     // Ordinary terminal and search rows have no editing script. Follow the
     // newest row actually in the aperture. Never aim at another queued scene.
     r=visibleRow(landed)?landed:scene?.rows.findLast(visibleRow)
     if(!r)return rest()
     mode=r.kind;phase='observe'
   }
   const bounds=r.el.getBoundingClientRect()
   const bottom=Math.min(slots*pitch,bounds.bottom),top=Math.max(0,bounds.top)
   if(bottom<=top)return rest()
   let x=0,y=(top+bottom)/2,point='row'
   const field=r.body?.getBoundingClientRect()
   if(field)x=field.left
   if(mode==='photo'){
     const sweep=r.stage?.querySelector('.sweep')
     if(r.compare||!r.ready&&r.before)mode='compare'
     if(!sweep||!r.ready){phase='observe';mode='picture'}
     else if(phase==='active'&&!reduce.matches){
       const b=sweep.getBoundingClientRect()
       x=b.left+b.width/2;y=b.top+b.height/2
       if(Number(r.stage.style.getPropertyValue('--visibility'))>0)point='sweep'
     }
   }else if(phase==='active'&&field){
     const cursor=r.body.querySelector('.caret')
     if(cursor){
       const b=cursor.getBoundingClientRect()
       x=b.left;y=b.top+b.height/2;point='caret'
     }else if(mode==='read'&&!reduce.matches){
       const stripe=getComputedStyle(r.body,'::after')
       const fraction=parseFloat(r.body.style.getPropertyValue('--travel'))/100+
         Number(stripe.getPropertyValue('--stripe'))*parseFloat(stripe.getPropertyValue('--peak'))/100
       x=field.left+clamp(fraction,0,1)*field.width
       if(fraction>=0&&fraction<=1)point='scan'
     }else if(mode==='write'){
       const part=r.body.lastElementChild
       if(part?.textContent){
         const run=document.createRange()
         run.selectNodeContents(part)
         const b=run.getBoundingClientRect()
         x=b.right;y=b.top+b.height/2;point='ink'
       }
     }
   }
   if(!Number.isFinite(x+y)||x<0||x>bounds.right||y<top||y>bottom)return rest()
   return Object.freeze({filled,phase,mode,t,point,x,y,row:r.uid,group:r.group})
 }
 function publishPlayback(){
   if(!observers.size)return
   const cue=samplePlayback()
   for(const listen of observers)listen(cue)
 }
 function onPlayback(listen,signal){
   if(signal.aborted)return
   const off=()=>{observers.delete(listen);signal.removeEventListener('abort',off)}
   observers.add(listen);signal.addEventListener('abort',off,{once:true})
   listen(samplePlayback())
   return off
 }

 // Two clocks share stable row objects. Transport owns y and height. The
 // performance queue owns glyphs, scan highlights and picture transitions.
 let stack=[],queue=[],recent=[],incoming=null,shows=[],focus=0,previous=0
 let last=0,frame=0,speed=0,distance=0,breath=0,cadence=0,dirty=false
 // Extra rows below the viewport belong to the same tape. They never
 // replace an unfinished line, including on a mid-edit viewport resize.
 let deferred=0
 const shaping=new Map()
 const span=d=>Math.max(breaks(d.before??'').length,breaks(d.after??'').length)
 const busy=()=>!!(queue.length||incoming||shows.length||shaping.size||breath>0||deferred)
 function trim(){
   let total=sum(stack)
   while(stack.length>1&&total-stack[0].h>slots+deferred+180){
     const r=stack.shift();total-=r.h;shaping.delete(r);detach(r)
   }
 }
 function choose(id){
   if(focus!==id){previous=focus;focus=id;dirty=true}
   main.setAttribute('data-occupied','')
 }
 // Select by laid-out height as well as line count. One minified line can take
 // up the entire viewport on a narrow pane. Always keep the result of a command.
 const excerptMaxRows=atLeast('excerptMaxRows',tapePrefs.excerptMaxRows,tapePrefs.excerptMinRows)
 const excerptTailRows=atMost('excerptTailRows',tapePrefs.excerptTailRows,tapePrefs.excerptMinRows-2)
 const excerptLeadRows=atMost('excerptLeadRows',tapePrefs.excerptLeadRows,tapePrefs.excerptMinRows-excerptTailRows-1)
 function focusExcerpt(e){
   if(e.edit.length||e.create||e.picture||!tapePrefs.excerptByHeight)return
   const budget=clamp(slots+tapePrefs.excerptExtraRows,tapePrefs.excerptMinRows,excerptMaxRows)
   if(sum(e.rows)<=budget)return
   const heading=e.rows[0]?.kind==='file',tail=heading?[]:e.rows.slice(-excerptTailRows)
   const kept=[]
   let remaining=Math.max(excerptLeadRows,budget-sum(tail)-(heading?0:1))
   for(const r of e.rows.slice(0,e.rows.length-tail.length)){
     if(r.h>remaining){
       if(remaining>=2){
         r.s=r.s.slice(0,Math.max(0,breaks(r.s)[remaining-1]-2))+'…'
         sizeRow(r);kept.push(r)
       }
       break
     }
     kept.push(r);remaining-=r.h
   }
   if(heading)kept[0].status='选段'
   else kept.push(row('wait','输出选段','·',e.id))
   e.scan=e.scan.filter(r=>kept.includes(r))
   e.rows=[...kept,...tail]
 }
 // Dock very tall edits in two steps. The remaining rows wait just below
 // the aperture and enter in order as their predecessors finish.
 const goal=()=>Math.max(0,slots-sum(stack),incoming?
   Math.min(sum(incoming.rows),incoming.changed?Math.max(1,slots-1):Infinity):0)
 function startY(){
   const overflow=Math.max(0,sum(stack)+distance-slots)
   deferred=Math.min(deferred,overflow)
   const e=shows[0],r=e?.changed&&head(e)
   if(r){
     let prefix=0
     for(const row of stack){if(row===r)break;prefix+=row.h}
     const bottom=Math.max(0,slots-r.h)
     const rail=clamp(Math.min(r.y??0,slots*.11,2,bottom),0,prefix)
     // Project the whole strip into a legal interval. Never pin a single
     // DOM node on top of neighbouring lines.
     deferred=Math.max(deferred,overflow-prefix+rail)
     if(e.playing===r)deferred=Math.min(deferred,Math.max(0,overflow-prefix+bottom))
   }
   if(deferred<.00001)deferred=0
   return deferred-overflow
 }
 // The contact equation is continuous even as an insertion opens or a deletion closes.
 function placeTape(){
   let y=startY()
   for(const r of stack){place(r,y);y+=r.h}
   if(incoming){
     let z=slots-distance+deferred
     for(const r of incoming.rows){
       place(r,z);z+=r.h
       if(r.letters&&r.el?.isConnected){
         const n=clamp((slots-r.y)/Math.max(.7,r.h*.85),0,1)
         ink(r,r.letters.slice(0,Math.ceil(n*r.letters.length)).join(''),n<.997)
       }
     }
   }
   dirty=false
 }
 function reshape(r,h){
   if(Math.abs(r.h-h)<.00001){r.h=h;shaping.delete(r)}
   else shaping.set(r,h)
 }
 function resizeRows(dt,limit){
   if(!shaping.size)return 0
   let span=0
   for(const [r,to] of shaping)span+=Math.abs(to-r.h)
   const step=Math.min(span,limit,(reduce.matches?tapePrefs.reducedResizeRowsPerSec:tapePrefs.resizeRowsPerSec)*dt*.001)
   if(!step)return 0
   const done=span-step<.00001
   let remove=false
   for(const [r,to] of shaping){
     r.h=done?to:r.h+(to-r.h)*step/span
     if(done){
       shaping.delete(r)
       if(!to){remove=true;detach(r)}
     }
   }
   if(remove)stack=stack.filter(r=>r.h>0)
   dirty=true
   return step
 }
 // Only actual dependencies impose a barrier. A second edit of the same line
 // must see the completed first version, even when its event arrived much earlier.
 function dependent(next){
   if(next.media)return shows.some(e=>e.picture)
   if(!next.doc)return false
   if([...shaping.keys()].some(r=>r.doc===next.doc))return true
   const prior=shows.filter(e=>e.doc===next.doc)
   if(!prior.length)return false
   if(!next.batch.length||next.batch[0][0]==='code')return true
   const delta=changes(next.batch,next.frame?.blocks)
   if(delta.some(d=>!d.oldNo||!d.newNo||d.oldNo!==d.newNo))return true
   return prior.some(e=>e.create||e.edit.some(d=>!d.oldNo||!d.newNo||d.oldNo!==d.newNo||
      delta.some(n=>n.oldNo===d.newNo)))
 }
 function canFeed(){
   return !incoming&&!deferred&&queue.length&&!dependent(queue[0])&&
     (shows.length<3||(shows.length<8&&(head(shows[0])?.y??0)>=slots*.62))
 }
 function admit(){
   if(!canFeed())return
   const packet=queue.shift(),e=prepare(packet)
   e.doc=packet.doc;e.age=0;e.clock=0;e.script=null
   e.changed=!!(e.edit.length||e.create)
   if(e.changed)e.target=[.49,.405,.525,.445][cadence++%4]
   if(!shows.length)choose(e.id)
   if(e.create){
     for(const d of e.edit){
       d.r.s=d.after;d.r.letters=graphemes(d.after);e.scan.push(d.r)
     }
     e.edit=[]
   }
   for(const r of e.insert||[]){
     const at=stack.findIndex(x=>x.group===e.id&&x.kind==='code'&&x.n>=r.n&&!e.edit.some(d=>d.r===x&&d.after===null))
     const i=at<0?stack.findLastIndex(x=>x.group===e.id)+1:at
     r.h=0;stack.splice(i,0,r)
   }
   for(const r of e.rows)sizeRow(r)
   for(const d of e.edit){
     if(e.matched)reshape(d.r,Math.max(d.r.h,span(d)))
     else d.r.h=span(d)
   }
   focusExcerpt(e)
   for(const r of e.rows)r.pending=true
   distance=0;speed=0;incoming=e;dirty=true
   if(!e.rows.length)dock()
 }
 function dock(){
   const e=incoming
   deferred+=Math.max(0,sum(e.rows)-distance)
   for(const r of e.rows){
     if(r.letters){ink(r,r.s);delete r.letters}
     stack.push(r)
   }
   incoming=null;distance=speed=0;dirty=true
   trim()
   if(e.edit.length||e.scan.length||e.picture){
     shows.push(e)
   }else{
     for(const r of e.rows)r.pending=false
     if(!shows.length)landed=e.rows.at(-1)
     if(!shows.length){choose(e.id);breath=queue.length?60:160}
   }
 }
 function start(e){
   choose(e.id)
   for(const r of e.rows)r.pending=false
   const backlog=queue.length+shows.length+(incoming?1:0)
   e.script=scriptFor(e,backlog>5?.65:backlog>2?.83:1)
   for(const [i,a] of e.script.entries()){
     // The red removal and green rewrite of the same row share a single lock.
     a.linger=e.changed&&a.mode!=='write'&&e.script[i+1]?.r!==a.r?(backlog>4?80:145):0
   }
   e.clock=0;dirty=true
   if(!e.script.length)finish(e)
 }
 function finish(e){
   for(const d of e.edit){
     const r=d.r
     r.s=d.after??''
     if(d.newNo){r.n=d.newNo;updateNumber(r)}
     ink(r,r.s)
     r.removing=d.after===null
     reshape(r,r.removing?0:breaks(r.s).length)
   }
   for(const r of e.rows)if(r.rebase){r.n=r.rebase;updateNumber(r);delete r.rebase}
   shows.shift();breath=(queue.length||incoming||shows.length)?85:220
   if(!shows.length&&stack.length)choose(stack.at(-1).group)
   dirty=true
 }
 function head(e){
   if(e.script)return e.script[0]?.r
   return e.picture||e.edit[0]?.r||(e.create?e.scan[0]:e.scan.find(r=>r.y+r.h>0))
 }
 const waitingForView=r=>r&&r.y>Math.max(0,slots-r.h)+.001&&deferred>0
 // Waiting a little for real following content moves the subject into the middle.
 // Deadlines guarantee a short, isolated patch still plays without any new signal.
 function performNext(dt){
   breath=Math.max(0,breath-dt)
   const e=shows[0]
   if(!e||breath>0)return
   if(!e.script){
     if(e.edit.some(d=>shaping.has(d.r)))return
     e.age+=dt
     const r=head(e)
     if(e.changed&&waitingForView(r))return
     if(e.changed&&r){
       const low=(r.y+r.h*.5)/slots>e.target
       const moving=(incoming||deferred||canFeed())&&runway()>.005
       const delay=low?(moving?1550:shows.length>1?180:620):170
       if(e.age<delay)return
     }else if(e.age<60)return
     start(e);return
   }
   const a=e.script[0]
   if(e.changed&&waitingForView(a.r))return
   if(a.mode==='photo'&&!a.r.ready&&a.waited<1200){a.waited+=dt;return}
   e.playing=a.r
   e.clock+=dt
   if(e.clock>=a.ms+a.linger){
     settleUnit(a);e.script.shift();e.clock=0
     if(e.script[0]?.r!==a.r)e.playing=null
     dirty=true
     if(!e.script.length)finish(e)
   }else perform(a,Math.min(1,e.clock/a.ms))
 }
 // Look ahead only as far as the oldest unpaid cue allows. A queued row can
 // move but cannot be carried out of the aperture before its turn.
 const editMargin=r=>Math.min(slots*tapePrefs.editMarginFraction,Math.max(0,slots-r.h))
 function runway(){
   let allowed=Infinity
   for(const e of shows){
     const r=head(e)
     if(!r)continue
     const guard=e.picture ? .6 : e.changed ? editMargin(r) : .35
     allowed=Math.min(allowed,Math.max(0,r.y-guard))
     if(deferred)break
   }
   return Math.max(0,slots-distance-sum(stack))+allowed
 }
 function safeVelocity(){
   const e=shows[0]
   if(!e?.changed||!e.script?.length)return Infinity
   const r=e.script[0].r
   if(waitingForView(r))return Infinity
   let ms=-e.clock
   for(const a of e.script){
     if(a.r!==r)break
     ms+=a.ms+a.linger
   }
   // Remaining travel in rows divided by the unperformed duration on this
   // particular line. The displacement clamp below is still authoritative.
   const floor=editMargin(r)
   const room=Math.max(0,slots-distance-sum(stack))+Math.max(0,r.y-floor)
   return room*1000/Math.max(110,ms+90)
 }
 function transport(dt,limit){
   if(!incoming&&!deferred)return
   const remaining=deferred||Math.max(0,goal()-distance)
   const left=Math.min(remaining,runway())
   const gap=slots-Math.min(sum(stack),slots)
   const contact=!deferred&&gap>distance&&goal()>gap
   const acting=shows[0]?.script?.[0]
   const cruise=reduce.matches?tapePrefs.reducedRowsPerSec:gap>distance?tapePrefs.entryRowsPerSec:acting?
     (acting.mode==='photo'?tapePrefs.photoRowsPerSec:acting.mode==='read'?tapePrefs.scanRowsPerSec:tapePrefs.editRowsPerSec):
     tapePrefs.cruiseRowsPerSec+Math.min(tapePrefs.maxBonusRowsPerSec,queue.length*tapePrefs.bonusPerGroup)
   const accel=reduce.matches?tapePrefs.reducedAcceleration:tapePrefs.acceleration
   const target=Math.min(cruise,safeVelocity(),Math.sqrt(2*accel*left),
     contact?Math.sqrt(tapePrefs.contactRowsPerSec**2+2*accel*(gap-distance)):Infinity)
   speed+=clamp(target-speed,-accel*dt*.001,accel*dt*.001)
   const move=Math.max(0,Math.min(left,limit,speed*dt*.001))
   if(deferred){
     if(move){deferred=Math.max(0,deferred-move);dirty=true}
     if(deferred<.00001){deferred=0;speed=0;dirty=true}
     return
   }
   if(move){distance+=move;dirty=true}
   if(remaining-move<.00001)dock()
 }
 function tick(t){
   frame=0
   if(!slots||document.hidden)return
   const dt=last?clamp(t-last,0,tapePrefs.frameStepMs):0
   last=t
   admit()
   const cap=reduce.matches?tapePrefs.reducedStepRows:tapePrefs.maxStepRows
   const used=resizeRows(dt,cap)
   if(dirty)placeTape()
   transport(dt,cap-used)
   if(dirty)placeTape()
   performNext(dt)
   if(dirty)placeTape()
   // Publish the just-painted sample, after all transport and glyph writes.
   main.toggleAttribute('data-writing',!!incoming?.changed||shows.some(e=>e.changed))
   publishPlayback()
   landed=null
   if(busy())schedule()
   else last=0
 }
 function schedule(){
   if(slots&&!frame&&!document.hidden&&busy())frame=requestAnimationFrame(tick)
 }
 function resize(){
   const priorGoal=incoming?goal():0
   if(!geometry())return
   const portion=priorGoal?distance/priorGoal:0
   shaping.clear()
   stack=stack.filter(r=>{if(!r.removing)return true;detach(r);return false})
   for(const r of stack)sizeRow(r)
   if(incoming)for(const r of incoming.rows)sizeRow(r)
   for(const e of [...shows,incoming])if(e)for(const d of e.edit)d.r.h=Math.max(d.r.h,span(d))
   if(incoming)distance=portion*goal()
   placeTape();publishPlayback();schedule()
 }
 function overlap(lines){
   const keys=lines.slice(0,150).map(e=>JSON.stringify(e))
   outer:for(let n=Math.min(keys.length,recent.length);n>0;n--){
     for(let i=0;i<n;i++)if(keys[i]!==recent[recent.length-n+i])continue outer
     return n
   }
   return 0
 }
 // Pick by priority, then replay in arrival order. Prioritized errors reserve
 // at least one place even when the whole budget is assigned to recent groups.
 const queueTail=atMost('queueTail',tapePrefs.queueTail,tapePrefs.queueLimit)
 const queueHighlights=atMost('queueHighlights',tapePrefs.queueHighlights,tapePrefs.queueLimit-queueTail)
 function compactQueue(){
   const keep=new Set(),budget=queueHighlights+queueTail
   const end=queue.length-queueTail
   if(tapePrefs.prioritizeErrors){
     const quota=Math.max(1,queueHighlights)
     for(let i=queue.length-1;i>=0&&keep.size<quota;i--){
       if(queue[i].batch.some(v=>v[0]==='err'))keep.add(queue[i])
     }
   }
   for(let i=queue.length-1;i>=end&&keep.size<budget;i--)keep.add(queue[i])
   for(let i=end-1;i>=0&&keep.size<budget;i--){
     const e=queue[i]
     if(e.media||e.doc&&e.batch.some(v=>v[0]==='del'||v[0]==='add'))keep.add(e)
   }
   queue=queue.filter(e=>keep.has(e))
 }
 function push(lines,full=false,previews=null){
   if(!Array.isArray(lines)||!lines.length)return
   resize()
   if(full&&recent.length)lines=lines.slice(overlap(lines))
   if(!lines.length)return
   const fresh=!recent.length
   recent=recent.concat(lines.slice(-150).map(e=>JSON.stringify(e))).slice(-150)
   const packets=groups(lines,previews)
   // An opening snapshot can contain an entire day. Enter on the latest relevant work.
   if(fresh&&full&&packets.length>1){
     const newest=packets.at(-1)
     const prior=packets.slice(0,-1).findLast(e=>e.doc&&e.doc===newest.doc&&e.batch[0]?.[0]==='code')
     packets.splice(0,packets.length-1,...(prior?[prior]:[]))
   }
   queue.push(...packets)
   // Bound lag under parallel bursts, never interrupt the item currently on stage.
   if(queue.length>tapePrefs.queueLimit)compactQueue()
   schedule()
 }
 function message(s,clear=false){
   notice.textContent=s||''
   if(!clear)return
   if(frame)cancelAnimationFrame(frame)
   frame=distance=last=speed=focus=previous=breath=cadence=deferred=0
   incoming=null;recent=[];queue=[];stack=[];shows=[];shaping.clear();dirty=false
   roll.replaceChildren();main.removeAttribute('data-occupied');main.removeAttribute('data-writing')
   landed=null;publishPlayback()
 }
 for(const k of ['wheel','touchmove','dragstart','selectstart','contextmenu'])
   window.addEventListener(k,e=>{if(!e.target.closest?.('#settings'))e.preventDefault()},{passive:false})
 window.addEventListener('keydown',e=>{
   if(e.target.closest?.('#settings'))return
   if(['PageUp','PageDown','Home','End',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault()
 })
 document.addEventListener('visibilitychange',()=>{last=0;schedule()})
 if(parent===window)display.bind('demo')
 resize();new ResizeObserver(resize).observe(root);window.addEventListener('resize',resize)
 return {push,message,capture,onPlayback,bindDisplay:display.bind,get busy(){return busy()}}
})()
