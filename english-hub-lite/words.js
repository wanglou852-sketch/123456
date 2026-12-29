let quiz=[],answers=[]
const incorrect=()=>B.words.filter(x=>state.cards[x.w]?.wrong)
const dueWords=()=>B.words.filter(x=>isDue(state.cards[x.w]))
function updateCard(w,ok,spelling,fuzzy=false,old=state.cards[w]||{},cycle=false,wrongReview=false){
 const streak=ok?(old.streak||0)+1:0
 const first=ok&&!old.learned&&(cycle||wordMap.get(w).phrase&&!wrongReview)
 const learned=old.learned||(first?now():0)
 const delay=ok?[1,2,4,7,15,30][first?0:Math.min(5,streak-1)]*86400:fuzzy?1800:300
 const wrong=fuzzy?!!old.wrong:!ok||!!old.wrong&&(!(spelling||wrongReview)||streak<2)
 return ['cards',w,{...old,w,learned,misses:(old.misses||0)+Number(!ok&&!fuzzy&&!cycle),streak,
   due:ok&&!learned?0:now()+delay,seen:now(),wrong}]
}
// Old unfinished first-step skips become waiting cards without overwriting their answers.
function offlineQueue(){
 return state.options.wordQueue??Object.fromEntries(Object.values(state.cards)
  .filter(c=>c.steps?.[0]?.selectedText==='不认识').map(c=>[c.w,{gap:3,seen:[],times:1,at:0}]))
}
function wordChanges(w,answer,old={},queue=structuredClone(offlineQueue())){
 let {rating,training,typed,selectedText,wrongReview,quick}=answer
 const spell=training==='spell',cycle=!quick&&!spell&&!wrongReview&&!wordMap.get(w).phrase
 const held=queue[w],steps=held?[]:old.steps||[]
 if(quick){
  const ok=rating==='know'
  const card={w,learned:0,due:0,streak:0,wrong:false,misses:0,...old,seen:now()}
  if(!ok)Object.assign(card,{misses:card.misses+1,wrong:true,streak:0,due:now()+300})
  return [['cards',w,card],event('词本练习',w,{value:spell?typed:ok,ok,rating,training,selectedText,due:card.due})]
 }
 if(wrongReview&&!spell&&!old.wrong)throw Error('该词已移出错词本，请刷新')
 if(cycle){
  const defer=training==='defer'||(training==='pick'&&selectedText==='不认识')
  if(defer)training='pick'
  if(training!==wordFlow[steps.length])throw Error('词卡进度已变化，请刷新后继续')
  const updates=[]
  if(training==='pick'){
   for(const [other,slot] of Object.entries(queue)){
    if(other!==w&&slot.seen.length<slot.gap&&!slot.seen.includes(w))slot.seen.push(w)
   }
   updates.push(['options','wordQueue',queue])
   if(defer){
    queue[w]={gap:state.options.wordKit?.gap||3,seen:[],times:(held?.times||0)+1,at:Date.now()}
    return [...updates,['cards',w,{w,learned:0,...old,misses:(old.misses||0)+1,due:0,streak:0,wrong:true,seen:now()}]]
   }
   delete queue[w]
  }
  const missed=steps.some(s=>s.rating==='forget')
  if(rating==='forget'&&!missed)old={...old,misses:(old.misses||0)+1,wrong:true,streak:0}
  const step={training,rating,selectedText}
  if(held){step.skips=held.times;if(old.steps)step.prior=old.steps}
  const answers=steps.concat(step)
  if(answers.length<wordFlow.length){
   return [...updates,['cards',w,{w,learned:0,due:0,streak:0,wrong:false,misses:0,...old,seen:now(),steps:answers}]]
  }
  if(missed)rating='forget'
  training='cycle'
  const change=updateCard(w,rating==='know',false,rating==='fuzzy',old,true)
  delete change[2].steps
  return [change,event('背词',w,{value:rating==='know',ok:rating==='know',rating,training,steps:answers,due:change[2].due})]
 }
 const ok=rating==='know',value=spell?typed:ok
 const change=updateCard(w,ok,spell,rating==='fuzzy',old,false,wrongReview)
 return [change,event(spell?'拼写':wrongReview?'错词复习':'背词',w,{value,ok,rating,training,selectedText,due:change[2].due})]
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
 if(op==='preferences')Object.assign(kit,{gap,auto,exam})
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
  const band=vocab.slice(i*500,i*500+500)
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
 quiz.forEach((q,i)=>{
  q.value=answers[i]
  if(q.value===q.ans)right++
  else {if(q.value===-1)skip++;changes.push(updateCard(q.w,false,false))}
 })
 const n=Math.round(Math.max(0,right-(80-skip-right)/3)*50)
 const log=event('词量测试','约 '+n+' / 4,000 词形',{right,skip,quiz})
 await commit([...changes,log])
 page(heading('识词估算','本次答对 '+right+' 题，不认识 '+skip+' 题。')+'<div class="card"><div class="score">'+n+' / 4,000 词形</div><p class="bottom">结果已保存，适合定期对比。</p><div class="actions">'+go('练习错词','words/wrong','primary')+btn('本次详情','detail','',log[1])+'</div></div>')
}
const wordActions={...trainer.actions,startQuiz,prevQuiz:()=>{answers.pop();drawQuiz()},quizAnswer}
