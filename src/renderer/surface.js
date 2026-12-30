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
