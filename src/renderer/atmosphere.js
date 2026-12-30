// Shared, data-only camera curve. Preserve independent user choices on a bad scalar.
const atmosphere=(()=>{
 const initial=/* DEFAULT_ATMOSPHERE */
 const local=[/* LOCAL_ATMOSPHERE */][0]
 const rules=stagePolicy.space
 const warn=(key,reason)=>stagePolicyMeta.warn('atmosphere.'+key,reason)
 const paper=initial.stops[0].z
 function scalar(path,v,backup,lo,hi){
   if(!Number.isFinite(v)){
     warn(path,'invalid number, using '+backup)
     return backup
   }
   const applied=Math.max(lo,Math.min(hi,v))
   if(applied!==v)warn(path,'outside ['+lo+', '+hi+'], using '+applied)
   return applied
 }
 function read(d){
   if(d===undefined)return initial
   if(d?.schema!==initial.schema||!Array.isArray(d.stops)||d.stops.length<2){
     warn('schema','expected a camera curve with at least two stops, using built-in curve')
     return initial
   }
   const spec={...initial,hazeTone:{...initial.hazeTone},stops:[initial.stops[0]]}
   if(Number.isInteger(d.defaultPercent))spec.defaultPercent=scalar('defaultPercent',d.defaultPercent,initial.defaultPercent,0,100)
   else warn('defaultPercent','expected integer, using built-in preference')
   for(const k of ['scenery','traveller','day','night'])
     spec[k]=scalar(k,d[k],initial[k],0,rules.maxFogGain)
   for(const k of ['day','night'])
     spec.hazeTone[k]=scalar('hazeTone.'+k,d.hazeTone?.[k],initial.hazeTone[k],0,1)
   // The paper must stay clear. A bad knot should not reset the rest of the curve.
   const caps={blurPx:rules.maxBlurPx,veil:rules.maxVeil,desaturate:1}
   if(d.stops[0]?.z!==paper||Object.keys(caps).some(k=>d.stops[0]?.[k]!==0))
     warn('stops[0]','using the clear paper stop')
   const n=Math.min(d.stops.length,rules.maxFogStops)
   if(n<d.stops.length)warn('stops','sampled '+n+' stops including the endpoints')
   for(let j=1;j<n;j++){
     const i=Math.round(j*(d.stops.length-1)/(n-1)),v=d.stops[i],prev=spec.stops.at(-1)
     const path='stops['+i+']'
     if(!Number.isFinite(v?.z)||v.z<=prev.z||v.z>rules.farZ){
       warn(path+'.z','expected increasing depth within space.farZ, skipping this stop')
       continue
     }
     const point={z:v.z}
     for(const k in caps)point[k]=scalar(path+'.'+k,v[k],prev[k],prev[k],caps[k])
     spec.stops.push(point)
   }
   if(spec.stops.length<2){
     warn('stops','no valid distant stops, using built-in stops only')
     spec.stops=initial.stops
   }
   return spec
 }
 const spec=read(local)
 const clear=Object.freeze({blurPx:0,veil:0,desaturate:0})
 function at(z,gain,day,kind){
   if(z<=paper||!gain)return clear
   const s=spec.stops
   let i=1
   while(i<s.length-1&&z>s[i].z)i++
   const a=s[i-1],b=s[i]
   const f=Math.min(1,(z-a.z)/(b.z-a.z))
   const power=gain*(day?spec.day:spec.night)*(kind==='scenery'?spec.scenery:spec.traveller)
   const sample=k=>(a[k]+(b[k]-a[k])*f)*power
   return {blurPx:Math.min(rules.maxBlurPx,sample('blurPx')),veil:Math.min(rules.maxVeil,sample('veil')),desaturate:Math.min(1,sample('desaturate'))}
 }
 return Object.freeze({at,defaultPercent:spec.defaultPercent,tone:day=>day?spec.hazeTone.day:spec.hazeTone.night})
})()
