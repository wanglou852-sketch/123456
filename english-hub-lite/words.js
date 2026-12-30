let quiz=[],answers=[]
const incorrect=()=>B.words.filter(x=>state.cards[x.w]?.wrong)
const dueWords=()=>B.words.filter(x=>isDue(state.cards[x.w]))
function offlineQueue(){return state.options.wordQueue||{}}
function scheduleLocal(card,ts,steps,passed,retry,full){
 const day=86400,prev=card.lastPass||0,last=card.lastRound||0
 const elapsed=last?Math.max(0,ts-last):0
 const recent=!!card.lastError&&ts-card.lastError<day*2
 const feedback=steps.filter(s=>s.feedback).at(-1)?.feedback||''
 const times=steps.filter(s=>s.training!=='intro').map(s=>s.ms||0)
 const ms=Math.floor(times.reduce((a,b)=>a+b,0)/Math.max(1,times.length))
 const speed=ms>0&&ms<=4000?1:ms>=10000?-1:0
 const before=card.strength||0,misses=card.misses,priorInterval=card.interval||0
 card.lastRound=ts
 if(!passed){
  Object.assign(card,{strength:Math.max(0,before-32-Math.min(15,Math.floor(elapsed/day))),days:0,contexts:[],
   streak:0,lastError:ts,wrong:true,misses:misses+1,interval:0,due:0,status:'待回炉'})
 }else if(full){
  const separate=!prev||ts-prev>=43200&&dateOf(ts)!==dateOf(prev)
  const days=(card.days||0)+Number(!card.days||separate)
  const contexts=[...new Set([...(card.contexts||[]),steps.at(-1).scene||'cloze'])]
  const streak=card.streak+1,vote=({known:1,unsure:-2,unknown:-3})[feedback]||0
  const gain=(separate||!before?23:2)+Math.min(4,streak)+speed*3+vote
  const penalty=Math.min(6,misses)+Number(recent)*4+Math.min(10,Math.max(0,Math.floor(elapsed/day)-Math.floor(priorInterval/day)))
  const strength=Math.min(days===1?45:100,Math.max(5,before+Math.max(1,gain-penalty)))
  const stable=days>=4&&contexts.length>=2&&strength>=78&&!recent&&speed>=0&&vote>=0
  const status=stable?'已掌握':days>=2&&strength>=42&&!retry?'较熟悉':'待复习'
  const pace=100+speed*16+vote*5-Math.min(20,misses*3)-Number(recent)*25+Math.min(10,streak*2)
  let hours=Math.max(6,Math.min(720,Math.floor([1,2,4,7,15,30][Math.min(5,days-1)]*24*pace/100)))
  if(days===1)hours=Math.min(hours,24)
  if(retry)hours=Math.min(hours,12)
  if(!separate&&!retry&&priorInterval)hours=Math.min(hours,Math.max(6,Math.floor(priorInterval/3600)))
  Object.assign(card,{strength,days,contexts,streak,lastPass:separate||retry?ts:prev,
   interval:hours*3600,due:ts+hours*3600,wrong:false,status})
 }else card.strength=card.learned?Math.min(100,before+1):before
 return {elapsed,priorInterval,ms,feedback,before,after:card.strength,status:card.status,
         days:card.days||0,nextInterval:card.interval||0,misses:card.misses}
}
function readingGroups(cards){
 const entries=Object.values(cards).filter(x=>x.credited&&!wordMap.get(x.w).phrase).sort((a,b)=>a.credited-b.credited||a.w.localeCompare(b.w))
 const groups=[]
 for(let i=0;i+100<=entries.length;i+=100){
  const words=new Set(entries.slice(i,i+100).map(x=>x.w))
  const scores=B.readings.map(([text],index)=>({index,n:new Set((text.toLowerCase().match(/[a-z]+(?:[-'][a-z]+)*/g)||[]).filter(w=>words.has(w))).size}))
  groups.push(scores.sort((a,b)=>b.n-a.n||a.index-b.index).slice(0,4))
 }
 return {groups,n:entries.length%100}
}
async function upgradeWords(){
 if(state.options.wordVersion===3)return
 const held=structuredClone(offlineQueue()),changes=[]
 for(const old of Object.values(state.cards)){
  const miss=old.steps?.find(s=>s.rating==='forget')
  if(miss)held[old.w]??={at:0,times:1,training:miss.training,selectedText:miss.selectedText}
  const card={...old,strength:old.learned&&!old.wrong?25:0,credited:old.learned,days:0,lastRound:old.seen,
   lastPass:old.learned,lastError:old.wrong?old.seen:0,status:held[old.w]?'待回炉':old.learned||old.wrong?'待复习':'学习中'}
  if(held[old.w])Object.assign(card,{wrong:true,streak:0,due:0})
  else if(!card.due&&(old.learned||old.wrong))card.due=now()
  if(old.steps)changes.push(event('背词',old.w,{training:'legacy',steps:old.steps,archived:true}))
  delete card.steps
  changes.push(['cards',old.w,card])
 }
 for(const slot of Object.values(held)){
  if(state.options.wordVersion!==2)slot.seen=[]
  slot.gap=retryGap
 }
 await commit([...changes,['options','wordQueue',held],['options','wordVersion',3]])
}
function wordChanges(w,answer,old={},queue=structuredClone(offlineQueue())){
 const {training,selectedText='',quick,letter='',cycle,ms=0,scene='',feedback='',options,confused}=answer
 const prior=queue[w],steps=old.steps||[],head=retryHead(queue),ts=now()
 const card={w,learned:0,due:0,streak:0,wrong:false,misses:0,strength:0,status:'未学习',...old,seen:ts}
 if(prior&&(!cycle||head!==w)||head&&head!==w&&(cycle||quick))throw Error('回炉顺序已变化，请刷新后继续')
 const path=trainingPath(card,prior)
 if(cycle&&training!==path[steps.length])throw Error('词卡进度已变化，请刷新后继续')
 const skipped=cycle&&feedback==='unknown'&&!letter
 const ok=!skipped&&(training==='intro'||(options?options[LETTERS.indexOf(letter)]===w:answer.rating==='know'))
 const step={training,rating:ok?'know':'forget',selectedText,letter,at:ts,ms,feedback,scene,confused,options}
 const kind=cycle?'背词':quick?'词本练习':'词量错词'
 const changes=[['cards',w,card],['options','wordQueue',queue]]
 const pathSteps=cycle?steps.concat(step):[step]
 if(cycle&&ok&&pathSteps.length<path.length){
  card.steps=pathSteps
  card.status=prior?'待回炉':'学习中'
  return changes
 }
 if(cycle||!ok)delete card.steps
 const first=!!cycle&&!card.credited
 if(first)card.credited=ts
 else if(cycle)card.lastReview=ts
 const memory=scheduleLocal(card,ts,pathSteps,ok,!!prior,cycle)
 const log={...step,ok,steps:pathSteps,due:card.due,memory,first,mode:cycle?'learn':quick?'quick':'review'}
 if(!ok){
  const at=Math.max(Date.now(),...Object.values(queue).map(t=>t.at+1))
  const slot=queue[w]={...step,gap:retryGap,seen:[],times:(prior?.times||0)+1,at,errorTime:ts}
  Object.assign(log,{retry:'waiting',attempt:slot.times,errorTime:ts})
  if(!cycle&&steps.length)log.interrupted=steps
 }else if(cycle){
  card.learned||=ts
  log.training='cycle'
  if(prior)Object.assign(log,{retry:'passed',attempt:prior.times,after:prior.seen})
  delete queue[w]
 }
 if(!ok||cycle||quick&&!steps.length){
  for(const [other,slot] of Object.entries(queue)){
   if(other===w)continue
   if(ok&&slot.seen.length<retryGap&&!slot.seen.includes(w))slot.seen.push(w)
   if(prior||ok)slot.interleave=!!prior
  }
 }
 return [...changes,event(kind,w,log)]
}
// Existing backups stored only the selected label. Do not guess between synonyms.
function localMix(){
 if(state.options.wordMix)return state.options.wordMix
 const mix={},labels=new Map()
 for(const x of B.words){
  const key=Number(x.phrase)+gloss(x)
  labels.set(key,labels.has(key)?null:x.w)
 }
 for(const {kind,name:w,body} of Object.values(state.records)){
  if(!['背词','错词复习'].includes(kind)||!wordMap.has(w))continue
  for(const step of Array.isArray(body.steps)?body.steps:[body]){
   const {training,selectedText:t,rating}=step
   if(!t||t==='不认识'||rating!=='forget')continue
   const other=training==='pick'?labels.get(Number(wordMap.get(w).phrase)+t):['gap','reverse'].includes(training)?t:null
   if(!wordMap.has(other)||w===other||wordMap.get(w).phrase!==wordMap.get(other).phrase)continue
   const pairs=mix[w]??={}
   pairs[other]=(pairs[other]||0)+1
  }
 }
 return state.options.wordMix=mix
}
function withConfusion(w,answer,old,queue,mix){
 const changes=wordChanges(w,answer,old,queue)
 const other=answer.confused
 if(answer.rating==='forget'&&other&&other!==w&&wordMap.has(other)){
  mix??=structuredClone(localMix())
  const pairs=mix[w]??={}
  pairs[other]=(pairs[other]||0)+1
  changes.push(['options','wordMix',mix])
 }
 return changes
}
// Re-read the current step inside the write transaction to protect against
// duplicate answers from another open copy of this page.
async function saveWord(w,answer){
 if(session)return commit(withConfusion(w,answer,state.cards[w]))
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['cards','records','options'],'readwrite')
  const held=tx.objectStore('options').get('wordQueue')
  const mix=tx.objectStore('options').get('wordMix')
  const read=tx.objectStore('cards').get(w)
  let changes,error
  read.onsuccess=()=>{
   try{
    changes=withConfusion(w,answer,read.result,held.result,mix.result)
    for(const [tab,key,value] of changes)tx.objectStore(tab).put(value,String(key))
   }catch(e){error=e;tx.abort()}
  }
  tx.oncomplete=()=>{for(const [tab,key,value] of changes)state[tab][key]=value;resolve()}
  tx.onabort=()=>reject(error||Error('无法保存本次进度，请检查磁盘空间'))
 })
}
const localKit=()=>state.options.wordKit||{}
async function customizeWords({op,daily,auto,exam,w,note,words}){
 const kit=structuredClone(localKit())
 if(op==='preferences')Object.assign(kit,{gap:5,auto,exam})
 if(op==='add')kit.star=[...new Set([...(kit.star||[]),...words])]
 if(op==='remove')kit.star=(kit.star||[]).filter(v=>!words.includes(v))
 if(op==='note'){
  kit.notes??={}
  if(note.trim())kit.notes[w]=note.trim().slice(0,500)
  else delete kit.notes[w]
 }
 return commit([['options','wordKit',kit],...(op==='preferences'?[['options','daily',daily]]:[])])
}
const trainer=makeTrainer({words:()=>B.words,cards:()=>state.cards,goal,offline:true,batch:()=>Object.values(state.cards).filter(c=>c.credited&&!wordMap.get(c.w).phrase).length%100,save:saveWord,
 held:offlineQueue,mix:localMix,kit:localKit,customize:customizeWords})
const words=trainer.words
function test(){
 page(heading('词汇量测试','从 4,000 个单词中分层抽样。')+'<div class="card study"><h2>你能认出多少个词？</h2><p>每 500 词抽 10 题，从四个释义里选一个。拿不准就选“不认识”，错选和跳过都会记入错词本。</p><p class="rule top bottom">每答错 3 题抵消 1 道正确题，跳过不扣分。校正后的正确题数乘以 50，估算的是本词库内可识别的词形数。</p>'+btn('开始 80 题测试 '+icon('arrow'),'startQuiz','primary')+'</div>')
}
function startQuiz(){
 quiz=[];answers=[]
 for(let i=0;i<8;i++){
  const band=vocab.slice(i*500,i*500+500).filter(x=>!offlineQueue()[x.w]&&!state.cards[x.w]?.steps)
  if(band.length<10)throw Error('请先完成待回炉词，再做词量测试')
  for(const x of sample(band,10)){
   const opts=new Set([x.zh])
   for(const d of shuffle(band)){
    if(d.zh.slice(0,3)!==x.zh.slice(0,3))opts.add(d.zh)
    if(opts.size===4)break
   }
   const choices=shuffle([...opts])
   quiz.push({w:x.w,opts:choices,ans:choices.indexOf(x.zh)})
  }
 }
 quiz=shuffle(quiz);drawQuiz()
}
function drawQuiz(){
 const i=answers.length,x=quiz[i]
 page('<div class="study card"><div class="spread bottom"><h2>释义辨认</h2><span>'+(i+1)+' / 80</span></div>'+bar(i/80*100)+'<div class="word"><h1>'+esc(x.w)+'</h1></div><div class="choices">'+x.opts.map((a,k)=>btn('<b>'+('ABCD'[k])+'</b> '+esc(a),'quizAnswer','opt',k)).join('')+'</div><div class="actions center top">'+(i?btn('返回上一题','prevQuiz'):'')+btn('不认识','quizAnswer','',-1)+'</div></div>')
}
async function quizAnswer(v){
 answers.push(+v)
 if(answers.length<80)return drawQuiz()
 let right=0,skip=0,changes=[]
 const queue=structuredClone(offlineQueue())
 quiz.forEach((q,i)=>{
  q.value=answers[i]
  if(q.value===q.ans)right++
  else {
   if(q.value===-1)skip++
   const miss=wordChanges(q.w,{training:'pick',rating:'forget',letter:'ABCD'[q.value]||'',
    selectedText:q.opts[q.value]||'不认识'},state.cards[q.w],queue)
   changes.push(...miss.filter(([tab])=>tab!=='options'))
  }
 })
 const n=Math.round(Math.max(0,right-(80-skip-right)/3)*50)
 const log=event('词量测试','约 '+n+' / 4,000 词形',{right,skip,quiz})
 await commit([...changes,['options','wordQueue',queue],log])
 page(heading('识词估算','本次答对 '+right+' 题，不认识 '+skip+' 题。')+'<div class="card"><div class="score">'+n+' / 4,000 词形</div><p class="bottom">结果已保存，适合定期对比。</p><div class="actions">'+go('练习错词','words/wrong','primary')+btn('本次详情','detail','',log[1])+'</div></div>')
}
const wordActions={...trainer.actions,startQuiz,prevQuiz:()=>{answers.pop();drawQuiz()},quizAnswer}
