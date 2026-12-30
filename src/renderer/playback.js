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
