// App-only transport. Only the permitted field IDs are sent to the local reader.
(()=>{
  let ready=false,stopped=false,reading=false,serial=0,ack=0,binding='',expected='',timer=0
  const calls=new Map()
  const source=tape.capture
  let probed=''
  const post=m=>parent.postMessage({jsonrpc:'2.0',...m},'*')
  function rpc(method,params){
    const id=++serial
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{calls.delete(id);reject(Error('timeout'))},4600)
      calls.set(id,m=>{
        clearTimeout(timeout)
        if(m.error||m.result?.isError)reject(Error('host'))
        else resolve(m.result)
      })
      post({method,params,id})
    })
  }
  packBank.connect(async id=>{
    if(stopped||!ready)throw Error('offline')
    const reply=await rpc('tools/call',{name:'counterflow_assets',arguments:{id}})
    const assets=reply?.structuredContent?.assets
    if(!assets)throw Error('unavailable')
    return assets
  })
  function close(){
    stopped=true
    packBank.close()
    clearTimeout(timer)
    for(const done of calls.values())done({error:true})
    calls.clear()
  }
  function mismatch(){
    close()
    tape.message('对话已切换，请在当前对话重新打开',true)
  }
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.data?.jsonrpc!=='2.0')return
    const m=event.data
    if(m.method==='ui/resource-teardown'){
      close()
      if(m.id!=null)post({id:m.id,result:{}})
    }
    if(stopped)return
    if(m.method==='ui/notifications/tool-result'){
      const open=m.params?.structuredContent
      if(open?.opened&&open.binding){
        if(binding&&open.binding!==binding)return mismatch()
        expected=open.binding
      }
      return
    }
    if(!m.method&&calls.has(m.id)){
      const done=calls.get(m.id);calls.delete(m.id);done(m)
    }
  })
  function schedule(delay){
    clearTimeout(timer)
    if(!stopped)timer=setTimeout(read,delay)
  }
  async function read(){
    if(stopped||reading)return
    reading=true
    let delay=document.hidden?2800:450
    try{
      if(parent===window){tape.message('请在对话右侧打开逆流画布');close();return}
      if(!ready){
        await rpc('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'counterflow_open',version:'0.12.0-preview.1'},appCapabilities:{}})
        if(stopped)return
        ready=true
        post({method:'ui/notifications/initialized',params:{}})
      }
      const version=source.revision,erase=source.erase
      const probing=source.supported&&!probed
      const args=probing?{probe:true}:source.supported?
        {binding:probed,after:ack,fields:source.ids()}:binding?{binding,after:ack}:{}
      const result=await rpc('tools/call',{name:'counterflow_read',arguments:args})
      if(stopped)return
      const data=result?.structuredContent??result?._meta?.counterflow
      if(!data)throw Error('empty')
      if(data.state==='mismatch')return mismatch()
      if(data.state==='unbound'){
        tape.message('等待当前对话',true);delay=1300
        source.status('等待当前对话')
        ack=0;binding='';expected='';probed=''
        return
      }
      if(data.state!=='ok'||!Array.isArray(data.lines)||!Number.isSafeInteger(data.after))throw Error('source')
      if(!/^[0-9a-f]{24}$/.test(data.binding)||(binding&&binding!==data.binding)||(probed&&probed!==data.binding)||(expected&&data.binding!==expected))return mismatch()
      if(probing){
        if(!data.probe||data.lines.length)throw Error('binding')
        tape.bindDisplay(data.binding,data)
        probed=data.binding;delay=0;return
      }
      if(source.supported&&!data.capture)throw Error('field protocol')
      // Do not enqueue an old response or advance past it after a selection change.
      if(version!==source.revision){delay=0;return}
      tape.bindDisplay(data.binding)
      source.report(data)
      if(!binding&&!data.lines.length&&!source.supported){
        // A pre-turn composer can have a provisional ID. Resolve again until work exists.
        tape.message('',true)
        expected='';delay=950
        return
      }
      tape.message('')
      if(erase===source.erase&&(data.full||data.lines.length))tape.push(data.lines,!!data.full,data.previews)
      binding=data.binding
      ack=data.after
      if(data.more)delay=0
    }catch(e){
      if(!stopped){
        source.status('连接重试中')
        tape.message(ready?'暂时读不到工作记录，正在重试':'等待原生画布连接')
        // Retry the same cursor. A transient read failure must not replay a whole screen.
        delay=1600
      }
    }finally{
      reading=false;schedule(delay)
    }
  }
  // Preference writes are user-triggered, local, and serialized separately from the tail.
  let saving=false,pending=null
  async function saveNext(){
    if(saving||!pending||stopped)return
    const {binding:room,fields,revision}=pending
    pending=null;saving=true
    try{
      if(room!==probed)throw Error('room')
      const reply=await rpc('tools/call',{name:'counterflow_save_fields',arguments:{binding:room,fields}})
      const data=reply?.structuredContent
      source.saved(revision,data?.saved===true&&data.binding===room)
    }catch{source.saved(revision,false)}
    finally{saving=false;saveNext()}
  }
  packBank.on('selection',e=>{pending=e.detail;saveNext();if(!reading)schedule(0)})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!reading)schedule(0)})
  read()
})()
