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
 await hash('words')
 await neutral();await shot('start');assert.equal(await text('.word h1'),'people')
 await progress(0,0)
 assert.equal(await p.locator('[data-do=flip],[data-do=changeStudy]').count(),0)
 await press('Space');await progress(0,0)
 await exact('人们；人民；民族');await progress(1,0)
 assert.match(await text('.today-vocab'),/新学\s*0/)
 await p.reload()
 await neutral();await progress(1,0)
 assert.match(await text('.word h1'),/人民/)
 await exact('people');await progress(2,0)
 await press('Enter')
 await l('[data-do=flip]').waitFor();assert.equal(await text('.word h1'),'people')
 await p.reload();await l('[data-do=flip]').waitFor();await progress(2,0)
 await press('Space');await neutral(3);await shot('self')
 await press('1');await single('know');await progress(3,1)
 assert.match(await text('.today-vocab'),/新学\s*1/)
 await go('history');await act('detail')
 await l('#box .line').waitFor();assert.equal(await p.locator('#box .line').count(),3)
 assert.match(await text('#box'),/三步背诵 · 1 次/)
 await l('#close').click();await go('words')
 await neutral();assert.equal(await text('.word h1'),'because')
 const waitWord=async word=>p.waitForFunction(w=>document.querySelector('.word h1')?.textContent===w,word)
 await act('skipWord');await waitWord('time');await neutral();await progress(0,0)
 assert.match(await text('.v-reminder'),/because/)
 assert.equal(await p.locator('[data-do=nextWord]').count(),0)
 await shot('defer')
 await act('wordMode','wrong')
 await l('[data-do=changeStudy][data-v=spell]').waitFor()
 await neutral();assert.equal(await text('.word h1'),'because')
 assert.equal(await p.locator('#spell,[data-do=flip],.v-flow').count(),0)
 await shot('wrong')
 await act('changeStudy','spell');await l('#spell').waitFor()
 assert.equal(await p.locator('#spell:focus').count(),0)
 await act('changeStudy','pick');await neutral()
 await act('wrongList');await l('#dictionary').waitFor()
 await act('beginWrong','pick');await exact('因为')
 assert.match(await text('.today-vocab'),/新学\s*1/)
 await act('wordMode','learn');await l('.v-flow').waitFor()
 await waitWord('time');await neutral();await progress(0,0)
 await exact('时间；次数；时候');await press('Enter');await exact('time');await press('Enter')
 await act('flip');await press('2');await single('fuzzy')
 assert.match(await text('.v-response'),/待巩固/)
 await act('nextWord');await waitWord('Chinese')
 await press('0');await waitWord('new');await p.reload();await waitWord('new');await neutral()
 await press('0');await waitWord('because');await neutral();await progress(0,0)
 assert.match(await text('.vocab-top'),/再次选义/)
 await exact('因为');await act('nextWord');await exact('because');await act('nextWord')
 await act('flip');await act('rateWord','know');await single('know');await progress(3,1)
 assert.match(await text('.v-response'),/已记住/)
 assert.match(await text('.today-vocab'),/新学\s*2/)
 if(!offline){
  const s=await (await p.request.get(root+'api/state')).json()
  assert.equal(s.cards.length,5);assert.deepEqual(s.batch,['people','because'])
  const f=s.cards.find(x=>x.w==='time')
  assert.equal(f.misses,0);assert.equal(f.learned,0);assert.equal(f.wrong,0);assert.equal(f.due-f.seen,1800)
  assert.equal(s.cards.find(x=>x.w==='because').wrong,1)
  assert.equal(s.recent.filter(x=>x.kind==='背词').length,3)
  assert.deepEqual(s.wordQueue.chinese.seen,['new','because'])
 }
 await act('wordStar','because');await l('.v-star.active').waitFor()
 await act('wordNote');await l('#v-note').fill('因为 + 句子 <test>');await act('saveWordNote')
 await l('.v-note').waitFor();assert.match(await text('.v-note'),/<test>/)
 await act('wordPrefs');await l('#v-interval').selectOption('2');await l('#v-exam').check()
 await act('saveWordPrefs');await l('.v-exam').waitFor()
 await p.reload();await l('.v-exam').waitFor()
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
 await act('myBook');await l('#v-find').fill('because');await act('wordDrill','spell')
 await l('#spell').fill('becuse');await press('Enter');await ready()
 assert.equal(await text('.v-diff code:last-child mark'),'a')
 assert.match(await text('.today-vocab'),/新学\s*2/)
 await act('myBook');await l('#v-source').selectOption('held');await l('#v-find').fill('chinese')
 await act('wordDrill','pick');await neutral()
 await p.locator('.v-option').filter({hasNotText:'中国人'}).first().click();await ready()
 const mistaken=await text('.v-confuse b')
 assert.ok(mistaken)
 assert.match(await text('.v-response'),/独立加练/)
 if(!offline){
  const s=await (await p.request.get(root+'api/state')).json()
  assert.deepEqual(s.batch,['people','because']);assert.deepEqual(s.wordQueue.chinese.seen,['new','because'])
 }
 await p.reload();await l('.v-flow').waitFor();await act('myBook','mix')
 assert.equal(await text('#v-booklist .v-pair b'),mistaken)
 await act('wordDrill','mix');await neutral(2);await shot('mix')
 await press('A');await ready();await l('.v-detail .v-confuse,.v-detail .v-pair').waitFor()
 await act('wordMode','phrase');await waitWord('according to');await neutral()
 await l('.word h1').filter({hasText:'according to'}).waitFor()
 await act('changeStudy','gap');await neutral();await shot('gap')
 assert.ok(!(await text('.prompt-gap')).includes('According to'))
 await p.locator('.v-option').filter({hasText:'according to'}).click();await single('know');await shot('gap-answer')
 assert.equal(await text('.v-sample strong'),'According to')
 await press('Enter');await neutral();await press('0');await ready()
 assert.equal(await p.locator('.chosen').count(),0)
 await act('nextWord');await act('changeStudy','recall')
 await act('flip');await neutral(3);await act('rateWord','know');await single('know')
 for(let i=0;i<9;i++){
  await act('nextWord')
  if(await p.locator('.score').count())break
  await act('flip');await act('rateWord','know');await ready()
 }
 await l('.score').waitFor();assert.match(await text('.score'),/9 \/ 10/)
 await act('spellRound');await l('#spell').waitFor()
 assert.equal(await p.locator('#spell:focus').count(),0);await l('#spell').click()
 assert.equal(await p.locator('#spell:focus').count(),1)
 await l('#spell').fill('nope');await press('Enter');await ready();assert.match(await text('.feedback'),/错词本/)
 await act('nextWord');assert.equal(await p.locator('#spell:focus').count(),0)
 await act('wordMode','all');await l('#search').fill('children')
 await act('oneWord','children');await act('pickWord','0');await ready();await act('nextWord');await neutral()
 assert.ok(!(await text('.prompt-cn')).includes('child'))
 await p.setViewportSize({width:390,height:844});await widthOk()
 await act('wordMode','phrase');await act('changeStudy','gap');await widthOk();await shot('mobile')
 await p.reload();await neutral()
 // Complete an entire group by skipping repeatedly. There must be a summary and a way forward.
 await act('wordMode','learn');await l('.v-flow').waitFor()
 if(await p.locator('.v-flow .finished').count()){
  await act('pickWord','0');await ready();await act('nextWord')
  await act('flip');await act('rateWord','know');await ready();await act('nextWord')
 }
 const seen=new Map(),sequence=[]
 for(let n=0;n<21&&!await p.locator('.score').count();n++){
  const word=await text('.word h1')
  if(seen.has(word))assert.ok(new Set(sequence.slice(seen.get(word)+1)).size>=2)
  seen.set(word,n);sequence.push(word)
  await act('skipWord');await p.waitForFunction(w=>document.querySelector('.word h1')?.textContent!==w,word)
 }
 await l('.score').waitFor();assert.match(await text('.study'),/待重问/)
 await act('wordMode','learn');await l('.v-flow').waitFor()
 assert.notEqual(await text('.word h1'),sequence.at(-1))
 await p.close()
 console.log(offline?'standalone':'server','drills, choice reset, same-round review, summary, spelling, mobile passed')
}
assert.deepEqual(errors,[])
}finally{await browser.close()}

