// The hosted sample only requests locally hosted textures for mounted packs.
packBank.connect(async id=>{
  if(!/^[a-z][a-z0-9-]{0,35}$/.test(id))throw Error('pack')
  const response=await fetch('./packs/'+id+'.json',{credentials:'omit'})
  if(!response.ok)throw Error('texture')
  return response.json()
})
