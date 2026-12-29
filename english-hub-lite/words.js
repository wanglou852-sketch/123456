let quiz=[],answers=[]
const incorrect=()=>B.words.filter(x=>state.cards[x.w]?.wrong)
const dueWords=()=>B.words.filter(x=>isDue(state.cards[x.w]))
function offlineQueue(){return state.options.wordQueue||{}}
async function upgradeWords(){
 if(state.options.wordVersion===2)return
 const held=structuredClone(offlineQueue()),changes=[]
 for(const old of Object.values(state.cards)){
  const miss=old.steps?.find(s=>s.rating==='forget'||s.selectedText==='不认识')
  if(miss){
   const slot=held[old.w]??={at:0,times:1}
   Object.assign(slot,{training:miss.training,selectedText:miss.selectedText})
  }
  if(!held[old.w])continue
  const card={...old,wrong:true,streak:0,due:0}
  if(old.steps)held[old.w].prior=old.steps
  delete card.steps
  changes.push(['cards',old.w,card])
 }
 for(const slot of Object.values(held))Object.assign(slot,{seen:[],gap:retryGap})
 await commit([...changes,['options','wordQueue',held],['options','wordVersion',2]])
}
function wordChanges(w,answer,old={},queue=structuredClone(offlineQueue())){
 let {rating,training,typed,selectedText='',wrongReview,quick,letter='',cycle}=answer
 const spell=training==='spell',prior=queue[w],steps=old.steps||[],head=retryHead(queue)
 const card={w,learned:0,due:0,streak:0,wrong:false,misses:0,...old,seen:now()}
 if(prior&&(!cycle||head!==w)||head&&head!==w&&(cycle||quick||wrongReview||spell))throw Error('回炉顺序已变化，请刷新后继续')
 if(wrongReview&&!spell&&!old.wrong)throw Error('该词已移出错词本，请刷新')
 if(cycle&&wordFlow[steps.length]!== (training==='gap'?'reverse':training))throw Error('词卡进度已变化，请刷新后继续')
 if(spell){
  selectedText=String(typed||'').slice(0,250)
  rating=selectedText.trim().toLowerCase().replace(/\s+/g,' ')===w?'know':'forget'
 }
 const step={training,rating,selectedText,letter}
 const kind=cycle?'背词':quick?'词本练习':spell?'拼写':wrongReview?'错词复习':'词量错词'
 const changes=[['cards',w,card],['options','wordQueue',queue]]
 function advance(passed){
  for(const [other,slot] of Object.entries(queue)){
   if(other===w)continue
   if(passed&&slot.seen.length<retryGap&&!slot.seen.includes(w))slot.seen.push(w)
   if(prior||passed)slot.interleave=!!prior
  }
 }
 if(rating!=='know'){
  advance(false)
  const at=Math.max(Date.now(),...Object.values(queue).map(t=>t.at+1))
  const slot=queue[w]={...step,gap:retryGap,seen:[],times:(prior?.times||0)+1,at,errorTime:now()}
  Object.assign(card,{misses:card.misses+1,due:0,wrong:true,streak:0})
  delete card.steps
  changes.push(event(kind,w,{...step,ok:false,retry:'waiting',attempt:slot.times,errorTime:slot.errorTime,
   steps:[...(cycle?steps:[]),step],due:0}))
  return changes
 }
 const log={...step,ok:true}
 if(cycle){
  card.steps=steps.concat(step)
  if(card.steps.length<wordFlow.length)return changes
  Object.assign(log,{training:'cycle',steps:card.steps})
  if(prior)Object.assign(log,{retry:'passed',attempt:prior.times,after:prior.seen})
  delete card.steps
  delete queue[w]
  advance(true)
 }
 const first=cycle&&!card.learned
 if(first)card.learned=now()
 if(!quick&&!card.steps){
  card.streak=first||prior?1:card.streak+1
  card.due=card.learned?now()+[1,2,4,7,15,30][Math.min(5,card.streak-1)]*86400:0
 }
 if(cycle||!quick&&card.streak>=2)card.wrong=false
 return [...changes,event(kind,w,{...log,due:card.due})]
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
async function customizeWords({op,gap,auto,exam,w,note,words}){
 const kit=structuredClone(localKit())
 if(op==='preferences')Object.assign(kit,{gap:5,auto,exam})
 if(op==='add')kit.star=[...new Set([...(kit.star||[]),...words])]
 if(op==='remove')kit.star=(kit.star||[]).filter(v=>!words.includes(v))
 if(op==='note'){
  kit.notes??={}
  if(note.trim())kit.notes[w]=note.trim().slice(0,500)
  else delete kit.notes[w]
 }
 return commit([['options','wordKit',kit]])
}
const trainer=makeTrainer({words:()=>B.words,cards:()=>state.cards,goal,offline:true,save:saveWord,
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
