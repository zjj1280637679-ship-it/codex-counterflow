// In-process, trusted modules only. This registry has no message or file input.
const packBank=(()=>{
 const items=new Map(),events=new EventTarget(),pending=new Map()
 const enabledParts=new Map()
 let provider,closed=false
 const fire=(name,detail)=>events.dispatchEvent(new CustomEvent(name,{detail}))
 function register(spec,create){
   if(closed||!spec||!(/^[a-z][a-z0-9-]{0,35}$/).test(spec.id)||spec.id==='none'||items.has(spec.id)||
     !['skin','tool','actor'].includes(spec.kind)||!spec.title||typeof create!=='function')return false
   // API 1 servers know the tool envelope. Resolve the independent actor slot here.
   const kind=spec.kind==='tool'&&spec.config?.role==='actor'?'actor':spec.kind
   const pack=Object.freeze({...spec,kind,create})
   items.set(spec.id,pack);fire('catalog');return true
 }
 function unregister(id){
   if(!items.delete(id))return false
   enabledParts.delete(id)
   pending.delete(id);fire('catalog');return true
 }
 // Only previously declared parts may be dependencies. Unknown or circular declarations
 // cannot create recursive toggles. Preferences and effective availability stay separate.
 function declarations(id){
   const raw=items.get(id)?.config?.parts,seen=new Set()
   const allowed=(Array.isArray(raw)?raw:[]).filter(p=>{
     if(typeof p?.id!=='string'||!/^[a-z][a-z0-9-]{0,30}$/.test(p.id)||seen.has(p.id)||
        typeof p.title!=='string'||!p.title||p.requires&&!seen.has(p.requires))return false
     seen.add(p.id);return true
   })
   const budget=stagePolicy.mount.partLimit
   if(!budget||allowed.length<=budget)return allowed
   stagePolicyMeta.warn(id+'.parts','part-budget')
   return allowed.slice(0,budget)
 }
 function configure(id,preferences){
   const result=Object.create(null)
   for(const p of declarations(id)){
     const value=preferences?.[p.id]
     result[p.id]=(!p.requires||result[p.requires])&&(typeof value==='boolean'?value:p.default!==false)
   }
   enabledParts.set(id,Object.freeze(result));fire('parts',id)
 }
 function load(spec){
   if(spec.data||!spec.assets)return spec.data||{}
   if(!provider||closed)throw Error('unavailable')
   if(!pending.has(spec.id)){
     const job=Promise.resolve(provider(spec.id)).finally(()=>{
       if(pending.get(spec.id)===job)pending.delete(spec.id)
     })
     pending.set(spec.id,job)
   }
   return pending.get(spec.id)
 }
 return Object.freeze({register,unregister,load,connect(fn){provider=fn},get:id=>items.get(id),
   declarations,configure,parts:id=>enabledParts.get(id)||Object.freeze({}),
   list:()=>[...items.values()].map(({id,title,kind})=>({id,title,kind})),
   on:(name,fn)=>events.addEventListener(name,fn),emit:fire,
   close(){closed=true;provider=null;pending.clear();fire('shutdown')}
 })
})()
