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
