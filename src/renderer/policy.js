// The packaged schema is trusted. The optional local file can only choose declared values.
// Expose numeric decisions, never the tape, local filenames or raw invalid input.
const stagePolicyMeta=(()=>{
 const rules=/* POLICY_SCHEMA */
 const patch=[/* LOCAL_PERFORMANCE */][0]
 const messages=new Map(),effective={},origin={}
 function warn(key,reason){
   if(!messages.has(key))messages.set(key,reason)
 }
 const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
 const supplied=record(patch)?patch:{}
 if(patch!==undefined&&!record(patch))warn('performance','invalid-json')
 for(const section of Object.keys(supplied))if(!Object.hasOwn(rules,section))warn('performance','unknown-section')
 for(const [section,fields] of Object.entries(rules)){
   const input=record(supplied[section])?supplied[section]:{}
   if(Object.hasOwn(supplied,section)&&input!==supplied[section])warn(section,'invalid-section')
   for(const name of Object.keys(input))if(!Object.hasOwn(fields,name))warn(section,'unknown-field')
   const group={}
   for(const [name,rule] of Object.entries(fields)){
     const key=section+'.'+name,value=input[name],provided=Object.hasOwn(input,name)
     const valid=typeof rule.default==='boolean'?typeof value==='boolean':
       Number.isFinite(value)&&value>=rule.min&&value<=rule.max&&(!rule.integer||Number.isSafeInteger(value))
     if(provided&&!valid)warn(key,'invalid-value')
     group[name]=provided&&valid?value:rule.default
     origin[key]=provided?(valid?'local':'fallback'):'default'
     Object.freeze(rule)
   }
   effective[section]=Object.freeze(group)
   Object.freeze(fields)
 }
 const values=Object.freeze(effective)
 return Object.freeze({values,warn,rules:Object.freeze(rules),origin:Object.freeze(origin),
   get warnings(){return Object.fromEntries(messages)}})
})()
const stagePolicy=stagePolicyMeta.values
Object.defineProperty(globalThis,'CounterflowPolicy',{value:stagePolicyMeta})
