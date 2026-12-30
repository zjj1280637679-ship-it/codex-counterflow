// Run against a local build. Only the synthetic stage is opened.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const origin=process.argv[2] || 'http://127.0.0.1:8000/'
const profiles=JSON.parse(fs.readFileSync('editions.json','utf8'))
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  const results={}
  try {
    for(const [key,spec] of Object.entries(profiles)){
      const page=await browser.newPage({viewport:{width:450,height:760}})
      const errors=[], assets=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('requestfailed',r=>errors.push(r.url()))
      page.on('request',r=>{
        if(!r.url().startsWith(origin)&&!r.url().startsWith('data:'))errors.push('external request')
        if(r.url().includes('/play/packs/'))assets.push(r.url().split('/').pop().split('.')[0])
      })
      page.setDefaultTimeout(6500)
      await page.goto(origin+'play/'+key+'.html?studio')
      if(spec.skin!=='none')await page.locator('.zp-butterfly').waitFor({state:'attached'})
      if(spec.packs.includes('white-dragon'))await page.waitForFunction(()=>document.querySelector('.wd-pose')?.naturalWidth)
      if(spec.packs.includes('white-dragon')){
        const actor=page.locator('.wd-player')
        const pose=await actor.getAttribute('data-pose')
        await page.waitForFunction(first=>document.querySelector('.wd-player')?.dataset.pose!==first,pose)
        // A still pose must be decoded too, even if it never appears on the moving track.
        await page.emulateMedia({reducedMotion:'reduce'})
        await page.reload()
        await page.waitForFunction(()=>document.querySelector('.wd-pose')?.naturalWidth)
        const still=await actor.getAttribute('data-pose')
        await page.waitForTimeout(400)
        assert.ok(still)
        assert.equal(await actor.getAttribute('data-pose'),still)
        assert.equal(await page.locator('.wd-ray:not([hidden])').count(),0)
        await page.emulateMedia({reducedMotion:'no-preference'})
        assets.length=0
        await page.reload()
        await page.waitForFunction(()=>document.querySelector('.wd-pose')?.naturalWidth&&document.querySelector('.zp-butterfly'))
      }
      const hot=await page.evaluate(()=>[...new Set([...document.querySelectorAll('[data-owner]')].map(e=>e.dataset.owner))])
      const expected=spec.packs.filter(k=>k===spec.skin||k==='white-dragon').sort()
      assert.deepEqual(hot.sort(),expected)
      assert.deepEqual(assets.slice().sort(),expected)
      assert.deepEqual(await page.evaluate(()=>packBank.list().map(x=>x.id)),spec.packs)
      // A real edit and a skin switch use the same DOM nodes.
      await page.evaluate(()=>tape.push(score[0][0],false,score[0][2]))
      await page.waitForFunction(()=>!tape.busy&&document.querySelector('#roll').textContent.includes('午后'))
      const initial=await page.evaluate(()=>document.querySelector('#roll').textContent)
      if(spec.packs.includes('horizon')){
        await page.evaluate(()=>{const sel=document.querySelector('#skin');sel.value='horizon';sel.dispatchEvent(new Event('change'))})
        await page.waitForFunction(()=>document.querySelector('main').dataset.module==='horizon')
        assert.equal(assets.at(-1),'horizon')
        await page.evaluate(()=>{
          for(const key of ['skin','actor']){
            const el=document.getElementById(key)
            if(el){el.value='none';el.dispatchEvent(new Event('change'))}
          }
        })
        await page.waitForFunction(()=>!document.querySelector('[data-owner]'))
      }
      assert.equal(await page.evaluate(()=>document.querySelector('#roll').textContent),initial)
      await page.evaluate(()=>tape.push(score[1][0],false,score[1][2]))
      await page.waitForFunction(()=>!tape.busy&&document.querySelector('#roll').textContent.includes('晚霞'))
      results[key]={registered:spec.packs,active:hot,textureRequests:assets,afterUnload:await page.locator('[data-owner]').count()}
      assert.deepEqual(errors,[])
      await page.close()
    }
    console.log(JSON.stringify(results,null,2))
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
