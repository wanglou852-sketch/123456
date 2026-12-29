// Run through web.py vocab with a fresh SQLite DB and a private offline browser.
import {chromium} from '../../.work_vocab/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const html=pathToFileURL(resolve('../english-hub-lite/dist/逐分英语 0.5 轻量版.html')).href
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'})
const root='http://127.0.0.1:8792/'
const errors=[]
try{
for(const offline of [false,true]){
 const p=await browser.newPage({offline,viewport:{width:1366,height:768}})
 p.setDefaultTimeout(4500)
 p.on('pageerror',e=>{console.log(e);errors.push(e.message)})
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 const l=s=>p.locator(s).first(),text=s=>l(s).innerText()
 const act=(k,v)=>l('[data-do="'+k+'"]'+(v!=null?'[data-v="'+v+'"]':'')).click()
 const ready=async()=>l('[data-do=nextWord]').waitFor()
 const press=k=>p.keyboard.press(k)
 const shot=async id=>{if(!offline)await p.screenshot({path:'tests/vocab-'+id+'.png',fullPage:true})}
 const neutral=async(n=4)=>{
  await l('.v-option').waitFor()
  assert.equal(await p.locator('.v-option').count(),n)
  assert.equal(await p.locator('.v-option[aria-pressed=true],.v-option.chosen,.v-option:focus,.v-option.sel').count(),0)
  await l('.v-option').hover()
  await p.waitForTimeout(160)
  const styles=await p.locator('.v-option').evaluateAll(a=>a.map(el=>{
   const s=getComputedStyle(el)
   return s.backgroundColor+' '+s.borderColor+' '+s.color+' '+s.outlineStyle+' '+getComputedStyle(el.querySelector('kbd')).backgroundColor
  }))
  assert.equal(new Set(styles).size,1)
  assert.ok(styles[0].startsWith('rgb(255, 255, 255)'))
 }
 const single=async rating=>{
  await ready()
  assert.equal(await p.locator('.v-option[aria-pressed=true].chosen.'+rating).count(),1)
  assert.equal(await p.locator('.v-option.chosen').count(),1)
 }
 const widthOk=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 const hash=async k=>{await p.goto((offline?html:root)+'#'+k);await p.waitForSelector('#practice .v-card')}
 const exact=async value=>{
  const j=(await p.locator('.v-option span').allTextContents()).indexOf(value)
  assert.ok(j>=0,value+' missing')
  await press('abcd'[j]);await single('know')
 }
 const progress=async (step,n)=>{
  assert.equal(await p.locator('.v-flow .finished').count(),step)
  assert.equal(await text('.v-ring b'),String(n))
 }
 const go=async name=>{await l('nav a[href="#'+name+'"]').click();await l('nav a.active[href="#'+name+'"]').waitFor()}
 const bank=JSON.parse((await import('node:fs')).readFileSync('content/words.json','utf8'))
 const gloss=w=>bank.find(x=>x.w===w).zh.replace(/（[a-zA-Z -]+）/g,'').replace(/\b[a-z]+\.\s*/gi,'').replace(/\s*[,，]\s*/g,'；')
  .split('；').map(v=>v.trim()).filter(Boolean).slice(0,3).join('；')
 const word=async()=>(await text('.word h1')).toLowerCase()
 const readyWord=async()=>{await l('[data-do=pickWord]').waitFor();assert.deepEqual(await p.locator('.v-option kbd').allTextContents(),[...'ABCD']);return word()}
 const waitWord=async w=>p.waitForFunction(w=>document.querySelector('.word h1')?.textContent.toLowerCase()===w,w)
 async function answer(value,wrong=false){
  const opts=await p.locator('.v-option span').allTextContents()
  const i=opts.findIndex(o=>wrong?o.toLowerCase()!==value:o.toLowerCase()===value)
  assert.ok(i>=0,JSON.stringify({value,opts}))
  const before=await text('.v-flow .current')
  await act('pickWord',i)
  if(wrong){
   await p.waitForFunction(old=>document.querySelector('.v-reminder')&&
    (!document.querySelector('.v-flow .finished')||document.querySelector('.v-flow .current')?.textContent!==old),before)
   return
  }
  await ready()
  await act('nextWord')
 }
 async function pass(w){
  assert.equal(await readyWord(),w)
  await answer(gloss(w))
  await answer(w)
  await act('flip')
  await act('rateWord','know')
  await act('nextWord')
  await l('#spell').fill(w)
  await press('Enter')
  await ready()
  assert.match(await text('.v-response'),/四步完成/)
  await act('nextWord')
 }
 async function between(failed,n=5){
  const seen=new Set()
  for(let i=0;i<n;i++){
   const w=await readyWord()
   assert.ok(!failed.includes(w)&&!seen.has(w),w)
   seen.add(w)
   if(n===5)assert.match(await text('.v-countdown'),new RegExp('还差 '+(5-i)))
   await pass(w)
  }
 }
 await hash('words')
 await neutral();await shot('start');assert.equal(await word(),'people')
 await progress(0,0)
 await exact('人们；人民；民族');await progress(1,0)
 assert.match(await text('.session-card'),/今日新学/)
 await p.reload()
 await neutral();await progress(1,0)
 assert.ok(!(await text('.prompt-gap')).toLowerCase().includes('people'))
 await exact('people');await progress(2,0)
 await press('Enter');await l('[data-do=flip]').waitFor()
 await p.reload();await l('[data-do=flip]').waitFor();await progress(2,0)
 await press('Space');await neutral(3);await shot('self')
 await press('1');await single('know');await progress(3,0)
 await press('Enter');await l('#spell').waitFor()
 await p.reload();await l('#spell').fill('People');await press('Enter');await ready();await progress(4,1)
 await go('history');await act('detail')
 await l('#box .line').waitFor();assert.equal(await p.locator('#box .line').count(),4)
 assert.match(await text('#box'),/4 步背诵/)
 await l('#close').click();await go('words')
 await neutral();assert.equal(await word(),'because')
 // Miss in context, then miss the next first step. Neither counts.
 await answer(gloss('because'))
 await answer('because',true);await waitWord('time')
 await shot('defer')
 assert.match(await text('.v-reminder'),/because/)
 assert.equal(await p.locator('[data-do=nextWord]').count(),0)
 await answer(gloss('time'),true);await waitWord('chinese')
 await p.reload();await waitWord('chinese')
 await act('wordMode','wrong');await l('.v-countdown').waitFor()
 await act('wrongList');await l('#dictionary').waitFor()
 await act('oneWord','because');await l('.v-flow').waitFor()
 assert.notEqual(await readyWord(),'because')
 await shot('wrong')
 await between(['time','because'])
 await waitWord('because');assert.match(await text('.vocab-top'),/回炉重学/)
 // Fail the first retry. The next due word must wait for a normal completion.
 await act('skipWord');await p.waitForFunction(()=>document.querySelector('.v-reminder')?.innerText.includes('because'))
 await p.reload();await l('.v-countdown').waitFor()
 const middle=await readyWord()
 assert.ok(!['time','because'].includes(middle))
 await pass(middle)
 await waitWord('time')
 await pass('time')
 await between(['because'],3)
 await waitWord('because')
 await p.reload();await waitWord('because')
 await pass('because')
 assert.equal(await p.locator('.v-countdown').count(),0)
 if(!offline){
  const s=await (await p.request.get(root+'api/state')).json()
  assert.deepEqual(s.wordQueue,{})
  assert.equal(s.cards.find(x=>x.w==='because').misses,2)
  assert.equal(s.cards.find(x=>x.w==='because').wrong,0)
  assert.equal(s.batch.filter(x=>x==='because').length,1)
 }
 await act('wordMode','all');await l('#search').fill('because');await act('oneWord','because')
 await act('wordStar','because');await l('.v-star.active').waitFor()
 await act('wordNote');await l('#v-note').fill('因为 + 句子 <test>');await act('saveWordNote')
 await answer(gloss('because'));await answer('because');await act('flip')
 await l('.v-note').waitFor();assert.match(await text('.v-note'),/<test>/)
 await act('wordPrefs');assert.equal(await p.locator('#v-interval').count(),0);await l('#v-exam').check()
 await act('saveWordPrefs');await l('.v-exam').waitFor()
 await act('myBook');await l('#v-booklist .line').waitFor()
 assert.match(await text('#v-booklist'),/因为 \+ 句子 <test>/)
 await act('importStars');await l('#v-paste').fill('according to, people,notinbankzz');await act('addStars')
 await p.waitForFunction(()=>document.querySelector('#v-missing')?.innerText.includes('未匹配'))
 assert.equal(await l('#v-paste').inputValue(),'notinbankzz')
 await l('#box [data-do=myBook]').click();await shot('book')
 const download=p.waitForEvent('download')
 await act('exportWords');assert.ok((await download).suggestedFilename().endsWith('.csv'))
 await l('#v-find').fill('because')
 // Force Chromium's no-local-voice path. The server supplies a locally generated WAV.
 if(!offline){
  await p.evaluate(()=>{window.speechSynthesis.getVoices=()=>[];const Audio=window.Audio
   window.Audio=class extends Audio{constructor(src){super(src);this.muted=true;window.voiceProbe=this}}})
  await act('wordDrill','audio');await neutral()
  await p.waitForFunction(()=>window.voiceProbe?.duration>0)
  assert.equal(await p.locator('.v-card .word h1').count(),0)
  await exact('因为');await act('myBook')
 }else{
  await p.evaluate(()=>{window.speechSynthesis.getVoices=()=>[]})
  await act('wordDrill','audio')
  assert.match(await text('#toast'),/英语语音/)
 }
 await l('#v-find').fill('according to');await act('wordDrill','gap')
 await neutral();await exact('according to');await act('nextWord');await l('.score').waitFor()
 await act('myBook');await l('#v-source').selectOption('mix');await l('#v-booklist .v-pair').waitFor()
 await act('wordDrill','mix');await neutral(4);await shot('mix')
 await act('wordMode','phrase');await waitWord('according to');await neutral()
 await answer(gloss('according to'));await neutral();await shot('gap')
 assert.ok(!(await text('.prompt-gap')).includes('According to'))
 await p.setViewportSize({width:390,height:844});await widthOk();await shot('mobile')
 await answer('according to',true)
 await l('.v-mobile-progress .v-countdown').waitFor()
 assert.ok((await l('.v-mobile-progress').boundingBox()).y<(await l('.v-card').boundingBox()).y)
 await widthOk();await shot('mobile-wait')
 await p.setViewportSize({width:1366,height:768})
 await between(['according to']);await waitWord('according to')
 await pass('according to')
 await act('myBook');await l('#v-source').selectOption('star');await l('#v-find').fill('because');await act('wordDrill','spell')
 await l('#spell').fill('becuse');await press('Enter')
 await l('.v-diff').waitFor()
 assert.equal(await text('.v-diff code:last-child mark'),'a')
 assert.match(await text('.v-countdown'),/还差 5/)
 await p.reload();await l('.v-countdown').waitFor()
 assert.match(await text('.v-countdown'),/还差 5/)
 await p.close()
 console.log(offline?'standalone':'server','four stages, FIFO, repeat errors, refresh, tail fill, phrases, drills and mobile passed')
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
