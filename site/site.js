'use strict'
const $ = s=>document.querySelector(s)
const repo='https://github.com/zjj1280637679-ship-it/codex-counterflow'
const tag='v0.12.0-preview.1'
const editions=['Tape','Zephyr','Levity']
const key=()=>editions[index].toLowerCase()
const params=new URLSearchParams(location.search)
let language=params.get('lang')||navigator.language.slice(0,2)
if(!Object.hasOwn(copyBook,language))language='en'
let index=editions.findIndex(v=>v.toLowerCase()===params.get('edition'))
if(index<0)index=2
let sizes={}, stage=null
const movie=$('#movie')
const alphabet=()=>copyBook[language]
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
movie.addEventListener('play',stop)
for(const c of document.querySelectorAll('[data-seek]'))c.onclick=()=>{
  const jump=()=>{movie.currentTime=Number(c.dataset.seek)}
  if(movie.readyState)jump();else movie.addEventListener('loadedmetadata',jump,{once:true})
  movie.play().catch(()=>{})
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
