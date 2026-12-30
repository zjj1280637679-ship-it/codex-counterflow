const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events')
const base=process.argv[2]||'http://127.0.0.1:8000/', media='dist/'
const keys=['tape','zephyr','levity']
function clock(){
 let now=1000,id=0
 const jobs=new Map()
 Object.defineProperty(performance,'now',{value:()=>now})
 window.requestAnimationFrame=f=>{jobs.set(++id,f);return id}
 window.cancelAnimationFrame=k=>jobs.delete(k)
 window.queueShot=i=>tape.push(score[i][0],false,score[i][2])
 window.frameAdvance=()=>{
   for(let iter=0;iter<2;iter++){
     now+=1000/60
     for(const [key,f] of [...jobs])if(jobs.delete(key))f(now)
   }
   for(const a of document.getAnimations()){
     if(!a._start){a._start=now;a.pause()}
     a.currentTime=now-a._start
   }
   return {busy:tape.busy,casting:document.querySelector('.wd-player')?.dataset.state==='cast' && document.querySelector('.wd-ray')?.hidden===false}
 }
}
async function film(){
 const b=await chromium.launch({channel:'chrome',headless:true})
 const p=await b.newPage({viewport:{width:1536,height:920},deviceScaleFactor:1})
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.addInitScript(clock)
 const markup='<!DOCTYPE html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;width:1536px;height:920px;background:radial-gradient(120% 96% at 60% 0%,#1d2e4c,#081220);color:#faf7ea}section{margin:0 40px;display:flex;gap:22px}article{width:470px}header{display:flex;align-items:center;margin:0 40px;height:69px;border-bottom:1px solid #b0cfee30}header strong{font:30px Georgia;letter-spacing:1px}b{color:#fbd388;margin-right:12px}small{font:13px Consolas;letter-spacing:2.8px;color:#bccde1;margin-left:auto}h2{font:25px Georgia;margin:16px 0}em,i{font:13px Consolas;letter-spacing:2px;font-style:normal}em{margin-right:12px;color:#edcb8d}i{float:right;color:#abc0d0;margin-top:8px}iframe{border:1px solid #a9c9f03d;border-radius:14px;width:470px;height:718px}footer{margin:22px 41px;display:flex;align-items:center;gap:18px;font:14px Consolas;letter-spacing:3px;color:#edcb8d}#track{position:relative;background:#354861;height:2px;flex:1}#fill{height:100%;background:#eac588;transform-origin:0 0}</style><header><strong><b>✦</b>Counterflow</strong><small>LIGHTHOUSE &nbsp; / &nbsp; SYNTHETIC REPLAY &nbsp; · &nbsp; 30 FPS</small></header><section>'+keys.map((key,i)=>'<article><h2><em>0'+(i+1)+'</em>'+['Tape','Zephyr','Levity'][i]+'<i>'+['TEXT + MEDIA','DAYLIGHT','NIGHTFALL'][i]+'</i></h2><iframe src="play/'+key+'.html?studio'+(i===1?'&light=1':'')+'"></iframe></article>').join('')+'</section><footer><span id="title">01 / ARRIVAL</span><div id="track"><div id="fill"></div></div><small>THREE EDITIONS &nbsp; / &nbsp; ONE TASK</small></footer>'
 await p.route(base+'compare',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:markup}))
 await p.goto(base+'compare')
 await p.waitForFunction(()=>document.querySelectorAll('iframe')[2].contentDocument.querySelector('.wd-pose')?.naturalWidth>0,null,{polling:50,timeout:10000})
 const cdp=await p.context().newCDPSession(p)
 const out=spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','image2pipe','-r','30','-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-g','60','-threads','4','-preset','veryfast','-movflags','+faststart',media+'counterflow.mp4'],{windowsHide:true,stdio:['pipe','inherit','inherit']})
 const done=once(out,'exit')
 let n=0, ranges=[],saved=false
 try{
  const shot=async (phase,progress,feed=-1)=>{
   const state=await p.evaluate(({phase,progress,feed})=>{
     const f=[...document.querySelectorAll('iframe')].map(x=>x.contentWindow)
     if(feed>=0)for(const w of f)w.queueShot(feed)
     document.getElementById('title').textContent=phase
     document.getElementById('fill').style.transform='scaleX('+progress+')'
     return f.map(w=>w.frameAdvance())
   },{phase,progress,feed})
   const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:94,optimizeForSpeed:true,captureBeyondViewport:true,clip:{x:0,y:0,width:1536,height:920,scale:1}})
   const bytes=Buffer.from(data,'base64')
   if(!out.stdin.write(bytes))await once(out.stdin,'drain')
   if(!saved&&state[2].casting&&phase==='06 / PATCH'&&progress>.56){fs.writeFileSync(media+'compare.jpg',bytes);saved=true}
   if(++n>1320)throw Error("too long")
   return state.some(r=>r.busy)
  }
  for(let i=0;i<48;i++)await shot('01 / ARRIVAL',i/48*0.08)
  const parts=[[0,'02 / READ',8],[1,'03 / REWRITE',18],[3,'04 / SEARCH',8],[4,'05 / INSPECT',6],[5,'06 / PATCH',22],[6,'07 / PREVIEW',24],[7,'08 / BEFORE + AFTER',36],[8,'09 / TEST',76]]
  for(const [idx,[feed,phase,hold]] of parts.entries()){
   const start=n
   const f=()=>0.08+(idx+Math.min(1,(n-start)/80))*0.92/parts.length
   let busy=await shot(phase,f(),feed)
   while(busy)busy=await shot(phase,f())
   for(let j=0;j<hold;j++)await shot(phase,f())
   console.log(phase,start,n)
   ranges.push({phase,start,end:n})
  }
  fs.writeFileSync(path.join(media,'cuts.json'),JSON.stringify(ranges))
  if(!saved)throw Error('No visible cast in the patch sequence')
  if(errors.length)throw Error(errors.join(','))
 }finally{out.stdin.end();await b.close();console.log('encoder',await done)}
}
film().catch(e=>{console.error(e);process.exit(1)})
