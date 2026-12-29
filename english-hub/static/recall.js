import {$,esc,icon,btn,go,tag,bar,heading,page,tabs,jump,line,stamp,dateKey,toast,show,hide} from './ui.js'
import {makeWordKit,spellingDiff} from './wordkit.js'
import {practiceLines} from './usage.js'

const trainingTabs={learn:'单词背诵',phrase:'词组背诵',spell:'拼写自测',wrong:'错词复习',all:'浏览词库'}
const prompts={pick:'选释义',reverse:'选英文',gap:'例句填空',recall:'回忆自评'}
const drills={mix:'易混对练',pick:'快速选义',audio:'听音辨义',gap:'例句选词',spell:'默写'}
const ratings={know:'认识',fuzzy:'模糊',forget:'忘记'}
const wordFlow=['pick','reverse','recall']
export const isDue=c=>!!c?.due&&!c.steps?.length&&c.due<=Date.now()/1000
export function wordLogHtml(b,zh){
 const badge=tag(b.rating==='fuzzy'?'模糊':b.ok?'已答对':'未掌握',b.ok?'':'warm')
 const body=b.training==='cycle'&&Array.isArray(b.steps)?
  tag('三步背诵 · 1 次','gray')+(b.steps[0]?.skips?tag('此前暂跳 '+b.steps[0].skips+' 次','warm'):'')+b.steps.map((s,i)=>line((i+1)+'. '+esc(prompts[s.training]),esc(s.selectedText||''),tag(ratings[s.rating],s.rating==='know'?'':'warm'))).join(''):
  (b.training?tag(b.training==='spell'?'拼写自测':prompts[b.training]||drills[b.training]||'练习','gray'):'')+
  (b.selectedText?'<p>你的选择　'+esc(b.selectedText)+'</p>':'')+
  (typeof b.value==='string'?'<p>你的拼写　'+esc(b.value)+'</p>':'')
 return badge+body+'<p>'+esc(zh)+'</p><p>'+(b.due?'当次计划复习时间　'+stamp(b.due):'可在单词背诵完成三步新学。')+'</p>'
}
const LETTERS='ABCD'
function shuffled(items){
 const a=items.slice()
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
// Omit base forms (e.g. "children（child）") before the learner has answered.
function gloss(x){
 return x.zh.replace(/（[a-zA-Z -]+）/g,'').replace(/\b[a-z]+\.\s*/gi,'').replace(/\s*[,，]\s*/g,'；')
  .split('；').map(v=>v.trim()).filter(Boolean).slice(0,3).join('；')
}
function yearsLabel(v){
 const a=v.split('、').map(Number),spans=[]
 for(let i=0;i<a.length;){
  const start=i
  while(i+1<a.length&&a[i+1]===a[i]+1)i++
  spans.push(i===start?a[i]:a[start]+'–'+a[i])
  i++
 }
 return spans.join('、')
}
const speechPart=x=>(x.pos||x.zh.match(/^[a-z]+\./)?.[0]||'').split('/')[0].replace(/^v[ti]\./,'v.').replace(/^a\./,'adj.')
const display=w=>w.replace(/\b(chinese|english|new york|united states|united nations|north america|white house|white olympics|winter olympics|olympic games|spring festival|netherlands|rem)\b/gi,s=>s==='rem'?'REM':s.replace(/\b\w/g,c=>c.toUpperCase()))
function buildExampleIndex(words){
 const index=new Map(),items=new Set(words.map(x=>x.w))
 // Match whole tokens. Never expose a second occurrence of the target in a gap.
 for(const [en,zh] of practiceLines){
  const units=[...en.matchAll(/[a-z]+(?:[-'][a-z]+)*/gi)]
  for(let i=0;i<units.length;i++){
   for(let j=i;j<Math.min(i+6,units.length);j++){
    const start=units[i].index,end=units[j].index+units[j][0].length
    const w=en.slice(start,end).toLowerCase()
    if(index.has(w)||!items.has(w))continue
    if(new RegExp('\\b'+w+'\\b','i').test(en.slice(0,start)+' / '+en.slice(end)))continue
    index.set(w,{en,zh,start,end})
   }
  }
 }
 return index
}
// Keep choices in the same bank. Avoid inflections, synonyms and near-duplicate glosses.
const equivalent=[
 ['due to','because of','thanks to'],['for instance','for example','such as'],
 ['have to','had to','ought to','supposed to','need to','must have'],['able to','be able to','can'],
 ['a lot','a lot of','a number of','a great deal','much','many','so many','so much'],
 ['not until','until'],['get into','go to','come to','came to'],['as well','as well as','in addition','along with'],
 ['according to','based on'],['each other','one another'],['look after','take care','take care of'],
 ['a bit','a little','kind of','sort of'],['like to','would like','would like to','want to','desire to'],
 ['in order that','so that','in order to'],['the elderly','old man','old age'],['even if','even though'],
 ['as soon as','the moment'],['in front','in front of'],['at first','first time','for the first time'],
 ['work on','work in','work with'],['compared to','compared with'],['depend on','depends on'],
 ['a part of','part of','one of','one of the most'],['all day','all day long'],['united states','the united states'],
 ['no more','any more'],['look','see','watch'],['get','gain','obtain','receive'],['home','house','family'],
 ['way','method','approach','means'],['learn','study'],['like','love','prefer','enjoy']
]
function optionsFor(x,pool){
 const related=new Set(equivalent.filter(g=>g.includes(x.w)).flat())
 const part=speechPart(x), chosen=[x]
 const overlaps=(a,b)=>a.w.includes(b.w)||b.w.includes(a.w)||a.hints.some(m=>b.hints.some(n=>m.includes(n)||n.includes(m)))
 const source=shuffled(pool)
 for(const same of [true,false]){
  for(const y of source){
   if(same&&speechPart(y)!==part)continue
   if(related.has(y.w)||chosen.some(c=>overlaps(c,y)))continue
   chosen.push(y)
   if(chosen.length===4)return shuffled(chosen)
  }
 }
 throw Error('当前词条找不到合适的选项')
}
const hotkey=k=>`<kbd>${k}</kbd>`
let recording,voiceId=0
function silence(){
 voiceId++
 window.speechSynthesis?.cancel()
 if(recording){recording.pause();recording=null}
}
function say(w,env){
 silence()
 const current=voiceId
 function fallback(){
  if(current!==voiceId)return
  if(!env.audio)return toast('请检查浏览器和系统的本地英语语音')
  recording=env.audio(w)
  recording.play().catch(()=>{if(current===voiceId)toast('播放失败，请检查 Windows 英语语音或点击重新播放')})
 }
 const voices=window.speechSynthesis?.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang))||[]
 const voice=voices.find(v=>v.lang==='en-US')||voices[0]
 if(!voice)return fallback()
 const speech=new SpeechSynthesisUtterance(w)
 speech.voice=voice;speech.lang=voice.lang;speech.rate=.85
 speech.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))fallback()}
 speechSynthesis.speak(speech)
}
const prep=x=>({...x,brief:gloss(x),hints:gloss(x).replace(/[……\s（）]/g,'').split('；').filter(Boolean)})
export function makeTrainer(env){
 let bank,byWord,pools,examples,mode,round,turn
 const methods={phrase:'pick',wrong:'pick'}
 const isSpell=()=>round?.quick?round.quick==='spell':mode==='spell'||(mode==='wrong'&&methods.wrong==='spell')||!!round?.dictation
 const {held,kit}=env
 const toolbox=makeWordKit(env,{list:()=>bank,examples:()=>examples,drills,display,redraw:()=>{if(turn)draw()},
  practice:(list,type)=>begin(list,false,type)})
 const ready=slot=>slot.seen.length>=slot.gap
 const wrong=()=>bank.filter(x=>env.cards()[x.w]?.wrong)
 const due=x=>isDue(env.cards()[x.w])
 function init(){
  if(bank)return
  bank=env.words().map(prep);byWord=new Map(bank.map(x=>[x.w,x]))
  pools=[bank.filter(x=>!x.phrase),bank.filter(x=>x.phrase)]
  examples=buildExampleIndex(bank)
  if(window.speechSynthesis)speechSynthesis.getVoices()
 }
 function words(m,view){
  init();silence();turn=null;round=null
  mode=Object.hasOwn(trainingTabs,m)?m:'learn'
  const c=env.cards(),bad=wrong()
  page(heading('词汇训练','4,000 个单词 · 386 个词组　'+(env.method?.()||'间隔复习')+' · 每天 '+env.goal()+' 个新词',btn(icon('book')+' 我的词本','myBook')+btn('背词设置','wordPrefs')+go(icon('test')+' 词汇量测试','test'))+
    tabs({...trainingTabs,wrong:'错词复习 '+bad.length},mode,'wordMode')+'<div id="practice"></div>')
  if(mode==='wrong')methods.wrong='pick'
  if(mode==='all'||(mode==='wrong'&&view==='list'&&bad.length)){
   $('#practice').innerHTML='<div class="card"><div class="spread bottom"><h2>'+(mode==='wrong'?'错词本':'全部词条')+'</h2>'+(mode==='wrong'?'<div class="actions">'+btn('选释义','beginWrong','primary','pick')+btn('拼写','beginWrong','','spell')+'</div>':'')+'</div><input id="search" placeholder="输入英文或中文查找"><div id="dictionary" class="top"></div></div>'
   $('#search').oninput=()=>dictionary(0);dictionary(0);return
  }
  let list=pools[Number(mode==='phrase')]
  if(mode==='wrong')list=shuffled(bad)
  else if(mode==='spell'){
   const seen=bank.filter(x=>c[x.w]);list=shuffled(seen.length?seen:pools[0].slice(0,30))
  }else{
   const queue=held()
   const delayed=list.filter(x=>queue[x.w]).sort((a,b)=>Number(ready(queue[b.w]))-Number(ready(queue[a.w]))||queue[a.w].at-queue[b.w].at)
   const ordinary=list.filter(x=>!queue[x.w])
   const pending=ordinary.filter(x=>c[x.w]?.steps?.length).sort((a,b)=>c[b.w].seen-c[a.w].seen)
   const waiting=ordinary.filter(due).sort((a,b)=>c[a.w].due-c[b.w].due)
   const fresh=ordinary.filter(x=>!c[x.w]?.learned&&!c[x.w]?.due&&!c[x.w]?.steps?.length)
   // Leave enough room for intervening words even if every card in the last group was skipped.
   const reserve=delayed.reduce((n,x)=>Math.max(n,queue[x.w].gap-queue[x.w].seen.length),0)
   const normal=pending.concat(waiting,fresh)
   if(normal.length<reserve)normal.push(...shuffled(ordinary.filter(x=>c[x.w]?.learned&&!due(x)&&!c[x.w]?.steps?.length)).slice(0,reserve-normal.length))
   list=delayed.slice(0,Math.max(1,10-Math.max(reserve,pending.length))).concat(normal)
  }
  begin(list.slice(0,10))
 }
 function dictionary(n){
  const t=$('#search').value.trim().toLowerCase(),a=(mode==='wrong'?wrong():bank).filter(x=>x.w.includes(t)||x.zh.includes(t))
  $('#dictionary').innerHTML='<div class="spread bottom"><small>共 '+a.length+' 条</small><div class="row">'+(n?btn('上一页','dict','',n-1):'')+(a.length>(n+1)*40?btn('下一页','dict','',n+1):'')+'</div></div>'+
   a.slice(n*40,n*40+40).map(x=>line(esc(display(x.w))+'　'+tag(mode==='wrong'?'错 '+env.cards()[x.w].misses+' 次':x.level),esc(x.pos+' '+x.zh),'<div class="actions">'+toolbox.star(x.w)+btn('练习','oneWord','',x.w)+'</div>')).join('')
 }
 function begin(list,dictation=false,quick='',manual=false){
  silence();turn=null
  round={items:list,queue:list.map(x=>({x,manual})),history:[],dictation,quick,latest:new Map(),skipped:new Set()}
  next()
  scrollTo(0,0)
 }
 function take(){
  const q=round.queue
  if(isSpell()||round.quick||mode==='wrong'||mode==='phrase')return q.shift()
  const paused=held(),cards=env.cards()
  // Resume an unfinished word before considering a newly ready one.
  let i=q.findIndex(({x})=>!paused[x.w]&&cards[x.w]?.steps?.length)
  if(i<0)i=q.findIndex(({x,manual})=>paused[x.w]&&(manual||ready(paused[x.w])))
  if(i<0)i=q.findIndex(({x})=>!paused[x.w])
  if(i<0)return
  const [entry]=q.splice(i,1)
  entry.reasked=!!paused[entry.x.w]
  return entry
 }
 function next(){
  if(turn&&(turn.busy||!turn.rating))return
  // The next step stays on this word. Consume a queue entry only after its final rating.
  const continuing=turn?.cycle&&turn.step<wordFlow.length-1
  silence()
  const entry=continuing?{x:turn.x,retry:turn.retry,reasked:turn.reasked}:take()
  if(!entry){turn=null;finish();return}
  const {x}=entry,c=env.cards()[x.w],key=mode==='wrong'?'wrong':x.phrase?'phrase':'learn'
  const cycle=key==='learn'&&!isSpell()&&!round.quick,steps=cycle&&!held()[x.w]?(c?.steps||[]):[]
  const method=round.quick==='mix'?(Math.random()<.5?'pick':'reverse'):round.quick||(isSpell()?'spell':cycle?wordFlow[steps.length]:methods[key])
  turn={...entry,notice:round.notice,key,cycle,step:steps.length,steps,method,example:examples.get(x.w),
   kind:round.quick?'词本加练':entry.reasked?'再次选义':entry.retry?'本组回顾':mode==='wrong'?'错词复习':c?.learned||c?.wrong?'复习':'新学',choices:round.quick==='mix'?shuffled([x,x.mate]):optionsFor(x,pools[Number(x.phrase)])}
  draw()
  round.notice=null
  if(method==='audio'||(kit().auto&&['pick','recall'].includes(method)))say(x.w,env)
  if($('#practice').getBoundingClientRect().top<0)$('#practice').scrollIntoView({block:'start'})
 }
 function modeMenu(){
  const {method,x,rating,busy,cycle,step}=turn
  if(cycle){
   const done=step+Number(!!rating&&!busy)
   return '<div class="v-flow" aria-label="三步背诵">'+wordFlow.map((k,i)=>{
    const result=turn.steps[i]?.rating||(i===step?rating:null)
    const symbol=result==='know'?icon('check'):result==='fuzzy'?'≈':'×'
    return `<span class="${i<done?'finished '+result:i===step?'current':''}" ${i===step?'aria-current="step"':''}><i>${i<done?symbol:i+1}</i>${prompts[k]}</span>`
   }).join('')+'</div>'
  }
  if(round.quick)return tag(drills[round.quick],'gray')
  if(round.dictation||mode==='spell')return tag('拼写自测','gray')
  const items=mode==='wrong'?{pick:'选释义',spell:'拼写'}:prompts
  return '<div class="study-methods" aria-label="练习方式">'+Object.entries(items).filter(([k])=>k!=='gap'||x.phrase).map(([k,v])=>
   `<button data-do="changeStudy" data-v="${k}" aria-current="${method===k}" ${rating||busy?'disabled':''}>${v}</button>`).join('')+'</div>'
 }
 function header(){
  const {x,kind}=turn
  return `<div class="spread vocab-top"><div class="tagline">${tag(kind)}<small>${esc(x.level)}${x.freq?' · 真题 '+x.freq+' 次':''}</small></div>${modeMenu()}</div>`
 }
 function prompt(){
  const {method,x,example,rating}=turn
  if(method==='audio'&&!rating)return `<div class="word prompt-audio">${btn(icon('sound')+' 重新播放 '+hotkey('P'),'sound')}<p class="muted">听发音，选择对应的中文释义</p></div>`
  if(method==='gap'){
   const {en,start,end,zh}=example
   return `<div class="word prompt-gap"><div lang="en">${esc(en.slice(0,start))}<span class="gap-line">_____</span>${esc(en.slice(end))}</div><p class="muted">${esc(zh)}</p></div>`
  }
  if(method==='reverse'||(method==='spell'&&!rating)){
   return `<div class="word prompt-cn"><h1>${esc(x.brief)}</h1><div class="muted">${method==='spell'?'写出'+(x.phrase?'词组':'单词')+' · '+x.w.length+' 个字符':'选择对应的英文'+(x.phrase?'词组':'单词')}</div></div>`
  }
  return `<div class="word"><h1 lang="en">${esc(display(x.w))}</h1><div class="audio-line">${x.en?'<span>/'+esc(x.en.replaceAll('ә','ə'))+'/</span>':''}${btn(icon('sound')+' 发音','sound','link')}</div></div>`
 }
 function answerButton(action,value,letter,label){
  const {rating,picked,busy}=turn
  const selected=!!rating&&value===picked
  const cls=selected?'chosen '+rating:''
  return `<button type="button" class="v-option ${cls}" data-do="${action}" data-v="${value}" aria-pressed="${selected}" ${rating||busy?'disabled':''}>
   ${hotkey(letter)}<span>${esc(label)}</span>${selected?(rating==='know'?icon('check'):rating==='fuzzy'?'≈':'×'):''}</button>`
 }
 function choices(){
  const {method,choices,rating,flipped}=turn
  if(isSpell()){
   if(rating)return `<div class="feedback ${rating==='know'?'good':'bad'}">${rating==='know'?'拼写正确':'已加入错词本'+spellingDiff(turn.typed,turn.x.w)}</div>`
   return `<div class="spell-box"><input id="spell" aria-label="英文拼写" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="点击输入英文，按 Enter 核对"><div class="actions center">${btn('不记得','missSpell')+btn('核对拼写','spell','primary')}</div></div>`
  }
  if(flipped||method==='recall'){
   if(!flipped)return `<div class="reveal-box"><p class="muted">先在心里说出中文意思，再核对答案。</p>${btn('显示释义 '+hotkey('空格'),'flip','primary')}</div>`
   return details()+`<div class="rating-row" role="group" aria-label="刚才记得怎么样">${Object.entries(ratings).map(([k,v],i)=>answerButton('rateWord',k,i+1,v)).join('')}</div>`
  }
  const english=!['pick','audio'].includes(method)
  return `<div class="v-options ${english?'opt-en':''}" role="group" aria-label="${prompts[method]||drills[method]}">${choices.map((o,i)=>
   answerButton('pickWord',i,LETTERS[i],english?display(o.w):o.brief)).join('')}</div>`
 }
 function exampleHtml(){
  const {example,x}=turn
  if(example){
   const {en,zh,start,end}=example
   return `<div class="v-sample"><div lang="en">${esc(en.slice(0,start))}<strong>${esc(en.slice(start,end))}</strong>${esc(en.slice(end))}</div><div class="muted">${esc(zh)}</div></div>`
  }
  const related=pools[1].filter(p=>p.w.split(' ').includes(x.w)).slice(0,2)
  return related.map(p=>`<div class="v-sample">${esc(display(p.w))}　${esc(p.zh)}</div>`).join('')
 }
 function details(){
  const {x,method}=turn
  const other=turn.rating==='forget'&&turn.choices[turn.picked]
  const correction=other?'<div class="v-confuse">你选的是　<b>'+esc(display(other.w))+'</b>　'+esc(other.brief)+'</div>':round.quick==='mix'?'<div class="v-pair">另一个词　<b>'+esc(display(x.mate.w))+'</b>　'+esc(x.mate.brief)+'</div>':''
  const hidden=['reverse','gap'].includes(method)
  return `<div class="v-detail"><div class="v-definition">${hidden?'<b lang="en">'+esc(display(x.w))+'</b>'+btn(icon('sound')+' 发音','sound','link'):''}
   ${x.pos?'<small>'+esc(x.pos)+'</small> ':''}${esc(x.zh)}</div>${correction}${exampleHtml()}
   ${kit().notes?.[x.w]?'<div class="v-note">我的笔记　'+esc(kit().notes[x.w])+'</div>':''}
   ${env.context?'<div id="ctx">'+btn('更多例句与助记','context','link')+'</div>':''}</div>`
 }
 function feedback(){
  const {rating,flipped,picked,retryIn,busy,cycle,step,outcome}=turn
  if(!rating){
   if(flipped||isSpell()||turn.method==='recall')return ''
   const recall=cycle||mode==='wrong'||round.quick?'':btn('回忆后自评','flip','plain')
   return `<div class="v-bottom"><span>${hotkey('A')} – ${hotkey(LETTERS[turn.choices.length-1])} 选答案</span><div class="actions">${(turn.example&&turn.method==='pick'?btn(turn.hint?'收起提示':'例句提示','wordHint','link'):'')+recall+btn('不认识 '+hotkey('0'),'skipWord','plain')}</div></div>`
  }
  const c=env.cards()[turn.x.w],more=cycle&&step<wordFlow.length-1
  let wait=retryIn?'稍后回顾':c?.due?'下次复习 '+stamp(c.due):'本次为独立练习'
  if(round.quick)wait='独立加练 · 不计新学'
  else if(mode==='wrong'&&rating==='know')wait=c?.wrong?'再答对一次即可移出':'已移出错词本'
  if(more)wait='已完成 '+(step+1)+' / 3 步'
  if(busy)wait='正在保存…'
  let title=flipped?ratings[rating]:rating==='know'?'答对了':picked===-1?'不认识':'答错了'
  if(!flipped&&!isSpell())title+=' · 正确答案 '+LETTERS[turn.choices.indexOf(turn.x)]
  if(cycle&&!more&&!busy)title='三步完成 · '+(outcome==='know'?'已记住':'待巩固')
  const label=more?'继续'+prompts[wordFlow[step+1]]:round.queue.length?'下一张':'本组小结'
  const progress=busy?'':btn(label+' '+hotkey('Enter'),'nextWord','primary')
  return `<div class="v-response" role="status"><div class="spread"><div><b class="rate-${outcome||rating}">${title}</b> <small>${wait}</small></div>${progress}</div></div>`+(flipped?'':details())
 }
 function aside(){
  const {x}=turn,c=env.cards(),pool=pools[Number(x.phrase)],goal=env.goal()
  const known=pool.filter(y=>c[y.w]?.learned)
  const today=dateKey(new Date()),daily=known.filter(y=>dateKey(new Date(c[y.w].learned*1000))===today).length
  const n=round.items.length,done=round.latest.size,good=[...round.latest.values()].filter(z=>z==='know').length
  const batch=env.batch?.()
  const reading=batch!==undefined&&!x.phrase?`<div class="spread v-reading"><small>百词阅读　${batch} / 100</small>${go('查看阅读','read','link')}</div>`:''
  const source=x.freq?'出现年份　'+esc(yearsLabel(x.years)):'拓展词　ECDICT 高考 / 四级'
  const dueCount=pool.filter(due).length
  const queued=Object.keys(held()).length
  const note=round.quick?'<p class="v-guide">词本加练不计新学。答错的词会加入错词本。</p>':turn.cycle?`<p class="v-guide">两题选对并自评“认识”才算记住。第一步选“不认识”，隔 ${kit().gap||3} 个词再问。</p>`:
    mode==='wrong'?'<p class="v-guide">选释义或拼写均可复习。连续答对两次即可移出错词本。</p>':''
  const listButton=toolbox.star(x.w)
  const mixCount=Object.keys(env.mix()).length
  const mixLink=mixCount?btn('易混词 · '+mixCount,'myBook','link','mix'):''
  const tip=turn.notice
  const reminder=tip&&tip.w!==x.w?`<div class="v-reminder" role="status"><small>刚刚跳过 · 隔 ${held()[tip.w]?.gap||3} 词再问</small><div><b lang="en">${esc(display(tip.w))}</b> ${esc(tip.brief)}</div></div>`:''
  return `<aside class="study-side">
   <div class="card session-card"><div class="spread"><h2>本组进度</h2><small>${turn.cycle&&queued?'待重问 '+queued+' 词':round.queue.filter(t=>t.retry).length+' 张待回顾'}</small></div>
   <div class="v-track"><div class="v-ring ${done?'started':''}" style="--p:${done/n*100}%"><div><b>${done}</b> / ${n}</div></div>
   <div class="v-counts"><div><i></i>已记住 <b>${good}</b></div><div><i></i>待巩固 <b>${done-good}</b></div><div><i></i>未完成 <b>${n-done}</b></div></div></div>
   ${note}${reminder}<div class="spread shelf"><b>${x.phrase?'词组':'单词'}进度</b><small>${known.length.toLocaleString('en-US')} / ${pool.length.toLocaleString('en-US')}</small></div>
   ${bar(known.length/pool.length*100)}<div class="spread today-vocab"><small>今日新学　${daily}${x.phrase?'':' / '+goal}</small><small>到期　${dueCount}</small></div>${reading}</div>
   <div class="card card-info"><div class="spread"><h2>这张词卡</h2>${listButton}</div>
   <div class="spread v-meta"><span>累计失误　${c[x.w]?.misses||0} 次</span>${btn(kit().notes?.[x.w]?'查看笔记':'写笔记','wordNote','link',x.w)}</div><div class="actions">${mode==='wrong'?btn('查看错词本','wrongList','link'):''}${mixLink}</div><div class="muted">${source}</div>
   ${c[x.w]?.wrong?'<p class="muted">已在错词本 · 连续答对 '+Math.min(c[x.w].streak,2)+' 次</p>':''}</div>
  </aside>`
 }
 function draw(){
  const root=$('#practice')
  if(!root)return
  if(document.activeElement.matches('nav a')&&!document.activeElement.matches(':focus-visible'))document.activeElement.blur()
  const tab=$('[data-do=wordMode][data-v=wrong]')
  if(tab)tab.textContent='错词复习 '+wrong().length
  if($('#spell')&&!turn.rating&&$('#spell').dataset.index===turn.x.w)turn.typed=$('#spell').value
  const hint=turn.hint?'<div class="v-hint" lang="en">'+esc(turn.example.en)+'</div>':''
  root.innerHTML=`<div class="v-layout"><section class="card v-card ${kit().exam?'v-exam':''}">${header()}${prompt()}${hint}${choices()}${feedback()}</section>${aside()}</div>`
  if($('#spell')){
   $('#spell').dataset.index=turn.x.w
   $('#spell').value=turn.typed||''
   $('#spell').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.repeat)$('[data-do=spell]').click()}
  }
  if($('#ctx')&&!turn.busy&&['语境记忆','词根词缀'].includes(env.method?.()))context().catch(e=>toast(e.message))
 }
 async function context(){
  const t=turn,el=$('#ctx')
  if(!el||!env.context)return
  el.innerHTML='<small>正在生成本机例句…</small>'
  try{
   const r=await (t.context??=env.context(t.x.w))
   const sample=esc(r.example)+'<br>'+esc(r.translation),hint=esc(r.hint)
   el.innerHTML='<div class="rule">'+(env.method?.()==='词根词缀'?hint+'<hr>'+sample:sample+'<hr>'+hint)+'<br><small>本地模型生成，请核对用法。</small></div>'
  }catch(e){
   t.context=null;el.innerHTML=btn('重试例句与助记','context','link');if(el.isConnected)throw e
  }
 }
 function finish(){
  const n=round.items.length
  if(!n){
   $('#practice').innerHTML='<div class="card center"><h2>'+(mode==='wrong'?'错词本是空的':'本次没有到期或未学的词条')+'</h2><p class="desc bottom">可以去词库选词，也可以用拼写巩固记忆。</p>'+go('浏览词库','words/all')+' '+go('拼写自测','words/spell','primary')+'</div>'
   return
  }
  const missed=trouble()
  const waiting=round.items.filter(x=>held()[x.w]&&round.skipped.has(x.w))
  const once=round.items.filter(x=>round.latest.has(x.w)&&!missed.includes(x)).length
  const again=round.history.length-round.latest.size
  const more=round.quick?btn('返回我的词本','myBook','primary'):btn('下一组 '+icon('arrow'),'wordMode','primary',mode==='all'?'learn':mode)
  $('#practice').innerHTML=`<section class="study card"><h2>${round.quick?'词本加练':'本组小结'}</h2><div class="score">首次答对 ${once} / ${n}</div>
   <p class="desc bottom">完成 ${round.latest.size} 词 · 本组回顾 ${again} 次。${waiting.length?'还有 '+waiting.length+' 词待重问，会在后续背诵中自动穿插。':'重复练习不增加新词数量。'}</p>
   <div class="actions bottom">${more}${missed.length?btn((waiting.length?'现在重问易错词':'再练易错词')+' · '+missed.length,'redoWords'):''}${!isSpell()?btn('本组默写','spellRound'):''}</div>
   ${round.items.map(x=>line(esc(display(x.w)),esc(x.zh),tag(waiting.includes(x)?'待重问':ratings[round.latest.get(x.w)]||'待练',!waiting.includes(x)&&round.latest.get(x.w)==='know'?'':'warm'))).join('')}</section>`
  scrollTo(0,0)
 }
 function trouble(){
  return round.items.filter(x=>round.skipped.has(x.w)||round.history.some(z=>x===z.x&&z.rating!=='know'))
 }
 async function skipWord(){
  const t=turn,r=round,host=$('#practice')
  if(!t||!host||t.rating||t.busy)return
  if(!t.cycle||t.step!==0)return markTurn('forget',-1)
  t.busy=true
  try{
   await env.save(t.x.w,{rating:'forget',training:'defer',selectedText:'不认识'})
  }catch(e){t.busy=false;throw e}
  if(t!==turn||!host.isConnected)return
  // One automatic retry per group. Repeated skips are kept for the next group.
  if(!t.reasked&&!r.skipped.has(t.x.w))r.queue.push({x:t.x,retry:true})
  r.skipped.add(t.x.w)
  r.notice=t.x
  turn=null
  next()
 }
 // A turn accepts exactly one response, even under key repeat or a slow local request.
 async function markTurn(rating,picked,typed){
  const t=turn,r=round,host=$('#practice')
  if(!t||!host||t.rating||t.busy)return
  const {x,choices}=t
  const training=t.flipped?'recall':t.method
  const selected=typeof picked==='number'&&picked>=0?choices[picked]:null
  const selectedText=selected?(['pick','audio'].includes(training)?selected.brief:selected.w):picked===-1?'不认识':''
  Object.assign(t,{rating,picked,typed,busy:true})
  draw()
  try{
   await env.save(x.w,{rating,training,typed,selectedText,confused:rating==='forget'?selected?.w:undefined,wrongReview:!r.quick&&mode==='wrong',quick:!!r.quick})
  }catch(e){
   t.rating=null;t.busy=false
   if(t===turn&&host.isConnected)draw()
   throw e
  }
  if(t!==turn||!host.isConnected)return
  t.busy=false
  if(t.cycle&&t.step<wordFlow.length-1){draw();return}
  const outcome=t.cycle&&t.steps.some(s=>s.rating==='forget')?'forget':rating
  t.outcome=outcome
  r.history.push({x,rating:outcome});r.latest.set(x.w,outcome)
  // Only one extra appearance for each item per round. A missed review stays due.
  if(!isSpell()&&!round.quick&&outcome!=='know'&&!t.retry&&r.queue.length){
   t.retryIn=Math.min(r.queue.length,outcome==='fuzzy'?5:2)
   r.queue.splice(t.retryIn,0,{x,retry:true})
  }
  draw()
 }
 function spelling(text){
  const same=text.trim().toLowerCase().replace(/\s+/g,' ')===turn.x.w
  return markTurn(same?'know':'forget',null,text)
 }
 function changeStudy(method){
  if(round.quick||turn.cycle||turn.rating||round.dictation||mode==='spell')return
  if(mode==='wrong'?!['pick','spell'].includes(method):!Object.hasOwn(prompts,method))return
  if(method==='gap'&&!turn.x.phrase)return
  methods[turn.key]=turn.method=method;turn.flipped=false;draw()
 }
 const flip=()=>{if(!round.quick&&!turn.rating&&(!turn.cycle||turn.method==='recall')&&mode!=='wrong'){turn.flipped=true;draw()}}
 const actions={
  ...toolbox.actions,
  wordHint:()=>{turn.hint=!turn.hint;draw()},
  wordMode:v=>jump('words/'+v),changeStudy,context,flip,
  wrongList:()=>words('wrong','list'),
  beginWrong:v=>{methods.wrong=v==='spell'?'spell':'pick';begin(shuffled(wrong()).slice(0,10))},
  dict:v=>{dictionary(+v);scrollTo(0,0)},oneWord:v=>begin([byWord.get(v)],false,'',true),
  pickWord:v=>markTurn(turn.choices[+v]===turn.x?'know':'forget',+v),
  skipWord,rateWord:v=>markTurn(v,v),
  nextWord:next,spell:()=>spelling($('#spell').value),missSpell:()=>spelling(''),
  spellRound:()=>begin(shuffled(round.items),true,round.quick?'spell':''),
  redoWords:()=>begin(trouble(),isSpell(),round.quick,true),
  sound:()=>say(turn.x.w,env)
 }
 window.addEventListener('hashchange',silence)
 document.addEventListener('keydown',e=>{
  if(!turn||!$('.v-card')||turn.busy||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||$('#modal').open)return
  if(e.target.closest('input,textarea,select,[contenteditable=true]'))return
  const k=e.key.toUpperCase()
  if(k==='P'&&!e.repeat){$('.v-card [data-do=sound]')?.click();return}
  if(k==='ENTER'||k===' '){
   if(e.target.closest('button,a,summary'))return
   const action=turn.rating?'nextWord':'flip'
   const control=$('.v-card [data-do='+action+']')
   if(control){e.preventDefault();if(!e.repeat)control.click()}
   return
  }
  if(turn.rating||isSpell()||e.repeat)return
  let selector
  if(turn.flipped&&/^[123]$/.test(k))selector='[data-do=rateWord][data-v="'+Object.keys(ratings)[+k-1]+'"]'
  else if(/^[A-D1-4]$/.test(k))selector='[data-do=pickWord][data-v="'+(Number(k)?Number(k)-1:LETTERS.indexOf(k))+'"]'
  else if(k==='0')selector='[data-do=skipWord]'
  if(selector){const b=$('.v-card '+selector);if(b){e.preventDefault();b.click()}}
 })
 return {words,actions}
}

