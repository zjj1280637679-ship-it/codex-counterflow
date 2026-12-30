// No transport, real session, workspace or background model.
tape.bindDisplay('demo')
if (new URLSearchParams(location.search).get('light')==='1') {
  document.querySelector('[data-mode="light"]').click()
}
if(!new URLSearchParams(location.search).has('studio')){
  const wait=ms=>new Promise(done=>setTimeout(done,ms))
  ;(async()=>{
    for(;;){
      await wait(2150)
      for(const [rows,gap,pictures] of score){
        while(document.hidden) await wait(400)
        tape.push(rows,false,pictures)
        while(tape.busy) await wait(40)
        await wait(gap)
      }
      tape.message('',true)
    }
  })()
}
