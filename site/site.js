'use strict'
const $ = s=>document.querySelector(s)
const repo='https://github.com/zjj1280637679-ship-it/codex-counterflow'
const tag='v0.12.0-preview.3'
const editions=['Tape','Zephyr','Levity']
const key=()=>editions[index].toLowerCase()
const params=new URLSearchParams(location.search)
let language=params.get('lang')||navigator.language.slice(0,2)
if(!Object.hasOwn(copyBook,language))language='en'
let index=editions.findIndex(v=>v.toLowerCase()===params.get('edition'))
if(index<0)index=2
let sizes={}, stage=null
const movie=$('#movie'), duet=$('#duet')
const alphabet=()=>copyBook[language]
// Only request the visible orientation, and keep the still if playback is unavailable.
const ambient=$('#ambient'), motion=$('#motion'), splash=$('#top')
const narrow=matchMedia('(max-width:700px)'), reduced=matchMedia('(prefers-reduced-motion:reduce)')
let visible=false, animate=!reduced.matches && !navigator.connection?.saveData
function motionLabel(){
  const t=alphabet()
  motion.title=animate?t.pauseScene:t.playScene
  motion.setAttribute('aria-label',motion.title)
}
function syncScene(){
  const file='media/'+(narrow.matches?'portrait':'cover')+'.mp4'
  if(ambient.getAttribute('src')!==file)ambient.classList.remove('ready')
  const play=visible && animate && !document.hidden && movie.paused && duet.paused
  splash.classList.toggle('moving',play)
  motionLabel()
  if(!play){ambient.pause();return}
  if(ambient.getAttribute('src')!==file)ambient.src=file
  ambient.muted=true
  ambient.play().catch(e=>{
    if(e.name!=='AbortError'){animate=false;syncScene()}
  })
}
ambient.onplaying=()=>ambient.classList.add('ready')
ambient.onerror=()=>{ambient.classList.remove('ready');motion.hidden=true;animate=false;syncScene()}
motion.onclick=()=>{animate=!animate;syncScene()}
motion.hidden=false
reduced.onchange=()=>{animate=!reduced.matches && !navigator.connection?.saveData;syncScene()}
narrow.onchange=syncScene
document.addEventListener('visibilitychange',syncScene)
movie.addEventListener('play',syncScene)
movie.addEventListener('pause',syncScene)
new IntersectionObserver(([entry])=>{
  visible=entry.intersectionRatio>.05
  syncScene()
},{threshold:.05}).observe(splash)
function remember(){
  const query=new URLSearchParams({lang:language,edition:key()})
  history.replaceState(null,'','?'+query+location.hash)
}
function describe(){
  const t=alphabet()
  $('.profiles').querySelectorAll('button').forEach((item,i)=>{
    item.setAttribute('aria-pressed',String(index===i))
    item.querySelector('i').textContent=index===i?'✦':'○'
  })
  $('#version').textContent=editions[index]
  $('#status').textContent=stage?t.live:t.wait
  $('#dot').classList.toggle('live',!!stage)
  $('#poster').src='media/'+key()+'.jpg'
  $('#expand').href='play/'+key()+'.html'+(index===1?'?light=1':'')
  $('#download').href=repo+'/releases/download/'+tag+'/counterflow-'+key()+'.zip'
  $('#download span').textContent=t.download+' '+editions[index]
  $('#download small').textContent=sizes[key()]?'· '+(sizes[key()].bytes/1048576).toFixed(2)+' MiB':''
}
function stop(){
  if(stage)stage.remove()
  stage=null
  $('#boot').hidden=false
  describe()
}
function run(){
  movie.pause()
  duet.pause()
  stop()
  const view=document.createElement('iframe')
  view.title='Counterflow / '+editions[index]
  view.src=$('#expand').href
  $('#boot').hidden=true
  $('#screen').append(view)
  stage=view
  describe()
}
function localize(){
  motionLabel()
  const t=alphabet()
  document.documentElement.lang=language==='zh'?'zh-CN':language
  document.title=t.name+' · '+(language==='en'?'Codex Canvas':'Counterflow')
  $('#language').value=language
  for(const el of document.querySelectorAll('[data-t]'))el.textContent=t[el.dataset.t]
  $('.profiles').replaceChildren(...editions.map((name,i)=>{
    const btn=document.createElement('button')
    btn.innerHTML='<small>0'+(i+1)+'</small><div><strong>'+name+'</strong><b></b></div><i aria-hidden="true"></i><p></p>'
    btn.querySelector('b').textContent=t.editions[i][0]
    btn.querySelector('p').textContent=t.editions[i][1]
    btn.addEventListener('click',()=>{
      index=i; remember();run()
      if(matchMedia('(max-width:760px)').matches) $('.cabinet').scrollIntoView({block:'start'})
    })
    return btn
  }))
  $('#readme').href=repo+'/blob/main/'+({zh:'README.md',en:'README.en.md',ja:'README.ja.md'})[language]
  for(const track of movie.textTracks)track.mode=track.language===language?'showing':'disabled'
  describe()
}
for(const [x,y,size,delay] of [[51,16,12,1],[82,23,14,0],[44,74,9,2],[92,63,16,3],[9,24,9,2],[56,62,8,3],[62,33,10,1],[88,74,9,2]]){
  const item=document.createElement('span')
  item.textContent='✧';item.className='glint'
  item.style.cssText='left:'+x+'%;top:'+y+'%;font-size:'+size+'px;animation-delay:-'+delay+'s'
  $('.starlight').append(item)
}
$('#language').onchange=e=>{language=e.target.value;localize();remember()}
$('#boot').onclick=run
$('#start').onclick=event=>{
  run()
  if(matchMedia('(max-width:760px)').matches){
    event.preventDefault()
    $('.cabinet').scrollIntoView({block:'start'})
  }
}
$('#watch').onclick=()=>movie.play().catch(()=>{})
movie.addEventListener('play',()=>{duet.pause();stop()})
duet.addEventListener('play',()=>{movie.pause();stop();syncScene()})
duet.addEventListener('pause',syncScene)
// Store only the latest pending seek for each film. No video loads on page entry.
const targets=new Map()
const fetching=new Set()
function applySeek(video){
  if(!targets.has(video)||video.readyState<1||fetching.has(video))return
  // Basic static servers can report a zero-length seekable range. Make a local
  // copy only when the viewer explicitly seeks on such a server.
  if(/^https?:/.test(video.currentSrc)&&video.seekable.length&&video.seekable.end(0)===0){
    fetching.add(video)
    fetch(video.currentSrc).then(response=>{
      if(!response.ok)throw Error('Film unavailable')
      return response.blob()
    }).then(blob=>{
      const resume=!video.paused
      fetching.delete(video)
      video.src=URL.createObjectURL(blob)
      video.load()
      if(resume)video.play().catch(()=>{})
    }).catch(()=>{fetching.delete(video);targets.delete(video)})
    return
  }
  video.currentTime=Math.min(targets.get(video),video.duration)
  targets.delete(video)
}
for(const video of [movie,duet])video.addEventListener('loadedmetadata',()=>applySeek(video))
function seek(video,seconds,play){
  if(!play)video.pause()
  targets.set(video,Math.max(0,seconds))
  if(video.readyState>=1)applySeek(video)
  else if(video.preload==='none'){
    video.preload='auto'
    video.load()
  }
  if(play)video.play().catch(()=>{})
}
// Seek to the middle of each exported frame so rounding never picks its neighbour.
const fps=60
for(const c of document.querySelectorAll('[data-frame]'))c.onclick=()=>{
  seek(duet,(Number(c.dataset.frame)+.5)/fps,true)
  if(matchMedia('(max-width:760px)').matches)duet.scrollIntoView({block:'center'})
}
function step(direction){
  const current=targets.get(duet)??duet.currentTime
  const last=Number.isFinite(duet.duration)?Math.round(duet.duration*fps)-1:Infinity
  const frame=Math.max(0,Math.min(last,Math.floor(current*fps))+direction)
  seek(duet,(Math.min(last,frame)+.5)/fps,false)
}
$('#prevFrame').onclick=()=>step(-1)
$('#nextFrame').onclick=()=>step(1)
$('#rate').onchange=()=>{
  duet.defaultPlaybackRate=duet.playbackRate=Number($('#rate').value)
}
for(const c of document.querySelectorAll('[data-seek]'))c.onclick=()=>{
  seek(movie,Number(c.dataset.seek),true)
}
$('#copy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText($('#cmd').textContent)
    $('#copy').textContent=alphabet().copied
  }catch{
    const r=document.createRange();r.selectNodeContents($('#cmd'))
    getSelection().removeAllRanges();getSelection().addRange(r)
    $('#copy').textContent=alphabet().manual
  }
  setTimeout(()=>$('#copy').textContent=alphabet().copy,2600)
}
localize()
fetch('editions.json').then(r=>r.json()).then(data=>{sizes=data;describe()}).catch(()=>{})
if(location.hash==='#stage')run()
