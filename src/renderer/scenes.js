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
