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
