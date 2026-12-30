import {$,esc,icon,btn,go,tag,bar,heading,page,tabs,jump,line,stamp,dateKey,toast,show,hide} from './ui.js'
import {makeWordKit} from './wordkit.js'
import {retryGap,retryOrder,retryHead,retryLabel,studyGroup,trainingPath,dailyStats,dueCard} from './retry.js'
import {practiceLines} from './usage.js'
import {lexicon} from './lexicon.js'

const trainingTabs={learn:'单词背诵',phrase:'词组背诵',wrong:'错词本',all:'浏览词库'}
const prompts={intro:'新词学习',pick:'词义识别',reverse:'主动回忆',gap:'语境应用',audio:'听音辨义'}
const drills={mix:'易混对练',pick:'快速选义',reverse:'主动回忆',audio:'听音辨义',gap:'语境应用'}
const familiarity={known:'认识',unsure:'模糊',unknown:'不认识'}
export const isDue=c=>dueCard(c,Date.now()/1000)
export function wordLogHtml(b,zh){
 const mem=b.memory
 const title=b.archived?'旧版未完成记录':b.retry==='waiting'?'待回炉':b.retry==='passed'?'回炉通过':b.ok?'已通过':'未通过'
 const stats=mem?'<p class="rule">记忆强度 '+Number(mem.before)+' → '+Number(mem.after)+'　'+esc(mem.status)+'　累计失误 '+Number(mem.misses)+' 次</p>':''
 const rows=(b.steps||[b]).map(s=>line(esc(prompts[s.training]||'历史记录'),
   esc((s.letter?s.letter+' · ':'')+(s.selectedText||s.value||''))+(s.ms?'　'+(s.ms/1000).toFixed(1)+' 秒':'')+
   (s.feedback&&s.training!=='intro'&&s.selectedText!==familiarity[s.feedback]?'　'+esc(familiarity[s.feedback]):''),
   s.feedback==='unknown'&&s.rating==='forget'&&!s.letter?tag('已跳过','warm'):
   s.training==='intro'?tag('自评','gray'):s.rating==='forget'?tag('错误','warm'):tag('正确'))).join('')
 return tag(title,b.ok?'':'warm')+'<p>'+esc(zh)+'</p>'+stats+rows+(b.due?'<p>当次计划复习时间　'+stamp(b.due)+'</p>':'')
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
 if(x.w==='conduct')return '实施；进行；行为'
 if(x.w==='truck')return '卡车；货车'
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
const display=w=>w.replace(/\b(june|chinese|english|new york|united states|united nations|north america|white house|white olympics|winter olympics|olympic games|spring festival|netherlands|rem)\b/gi,s=>s==='rem'?'REM':s.replace(/\b\w/g,c=>c.toUpperCase()))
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
function optionsFor(x,pool,mate=null){
 const related=new Set(equivalent.filter(g=>g.includes(x.w)).flat())
 const part=speechPart(x), chosen=mate?[x,mate]:[x]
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
// Original exam practice patterns. Only phrases in the frequency table get an exam label.
const patterns={
 people:'people in the community',because:'because + 主语 + 谓语',time:'take time to do sth.',chinese:'Chinese culture',new:'learn a new skill',
 make:'make a difference',only:'not only … but also …',like:'would like to do sth.',life:'in daily life',good:'be good at doing sth.',
 children:'children under twelve',get:'get used to doing sth.',help:'help sb. do sth.',use:'make use of sth.',work:'work as a teacher',
 said:'It is said that …',water:'save water',world:'around the world',young:'the young and the old',way:'a way to solve the problem',
 different:'be different from',year:'once a year',after:'after doing sth.',old:'be old enough to do sth.',things:'things in common',
 years:'in recent years',him:'ask him to help',take:'take part in',now:'from now on',parents:'live with one’s parents',
 students:'a group of students',made:'be made of wood',too:'too … to do sth.',food:'healthy food',often:'How often …?',
 over:'all over the world',go:'go on doing sth.',used:'used to do sth.',countries:'developing countries',must:'must have done sth.',
 before:'before doing sth.',day:'every other day',women:'working women',having:'have → having',even:'even if + 从句',
 better:'had better do sth.',feel:'feel like doing sth.',know:'know how to do sth.',during:'during the summer holiday',live:'live on one’s own',
 need:'need to do sth.',want:'want sb. to do sth.',buy:'buy sth. for sb.',family:'family members',between:'between A and B',
 money:'spend money on sth.',still:'still have time to do sth.',give:'give up doing sth.',important:'It is important to do sth.',since:'since last year',
 become:'become interested in',found:'find → found → found',free:'be free to do sth.',while:'while + 主语 + be doing',however:'However, + 完整句',
 own:'on one’s own',come:'come up with a plan',long:'as long as + 从句',place:'take place',school:'on the way to school',
 got:'got up early',person:'in person',find:'find it difficult to do sth.',health:'be good for one’s health',never:'never give up',
 same:'the same as',think:'think about doing sth.',every:'every two weeks',great:'make great progress',house:'a house with a garden',
 today:'in today’s society',without:'without doing sth.',best:'try one’s best to do sth.',business:'on business',city:'in the city center',
 decision:'make a decision',conduct:'conduct a survey',truck:'drive a truck',variety:'a variety of + 复数名词',several:'several + 复数名词',
 'according to':'according to + 名词或代词','have to':'have to + 动词原形','there are':'there are + 复数名词',
 'the same':'the same … as …','one of':'one of + 复数名词','a lot':'learn a lot from sb.','there is':'there is + 单数或不可数名词',
 'want to':'want to + 动词原形','such as':'such as + 名词或动名词','as well':'肯定句末尾 + as well','used to':'used to + 动词原形',
 'a lot of':'a lot of + 复数或不可数名词','more than':'more than + 数量','out of':'run out of time','because of':'because of + 名词或动名词',
 'may be':'may be + 形容词','part of':'be part of a team','live in':'live in a city','the young':'the young + 复数谓语',
 'as well as':'A as well as B 作主语，谓语与 A 一致','how to':'how to + 动词原形','years ago':'two years ago（一般过去时）',
 'like to':'like to + 动词原形','interested in':'be interested in doing sth.','too much':'too much + 不可数名词',
 'able to':'be able to + 动词原形','at all':'not … at all','for example':'For example, + 完整句','in the world':'the + 最高级 + in the world'
}
const prep=x=>({...x,brief:gloss(x),hints:gloss(x).replace(/[……\s（）]/g,'').split('；').filter(Boolean)})
export function makeTrainer(env){
 let bank,byWord,pools,examples,mode,round,turn
 const {held,kit}=env
 const stats=()=>dailyStats(env.cards(),held(),env.goal())
 const toolbox=makeWordKit(env,{list:()=>bank,examples:()=>examples,drills,display,
  redraw:()=>{if(turn)draw()},replan:()=>words(mode),practice:(list,type)=>begin(list,type)})
 const wrong=()=>bank.filter(x=>env.cards()[x.w]?.wrong)
 function init(){
  if(bank)return
  bank=env.words().map(prep);byWord=new Map(bank.map(x=>[x.w,x]))
  pools=[bank.filter(x=>!x.phrase),bank.filter(x=>x.phrase)]
  examples=buildExampleIndex(bank)
  for(const x of bank){
   const [ipa,...more]=lexicon[x.w]
   x.ipa=ipa
   x.examples=examples.has(x.w)?[examples.get(x.w)]:[]
   for(const en of more){
    const start=en.toLowerCase().indexOf(x.w)
    const match=en.match(new RegExp('\\b'+x.w+'\\b','i'))
    if(start<0||!match)continue
    x.examples.push({en,zh:'',start:match.index,end:match.index+x.w.length})
   }
   examples.set(x.w,x.examples[0])
  }
  if(window.speechSynthesis)speechSynthesis.getVoices()
 }
 function dashboard(){
  const d=stats()
  const metrics=[['今日新学',d.fresh,' / '+d.limit],['今日复习',d.reviews,''],['待回炉',d.pending,''],['临期复习',d.soon,''],['已掌握',d.mastered,'']]
  const host=$('#v-dashboard')
  if(host)host.innerHTML='<div class="v-daily">'+metrics.map(([name,n,unit],i)=>
   '<button data-do="myBook" data-v="'+['today','reviewed','held','soon','mastered'][i]+'"><span>'+name+'</span><strong>'+n+'<small>'+unit+'</small></strong></button>').join('')+'</div>'
  const tab=$('[data-do=wordMode][data-v=wrong]')
  if(tab)tab.textContent='错词本 '+wrong().length
 }
 function words(m){
  init();silence();turn=null;round=null
  mode=Object.hasOwn(trainingTabs,m)?m:'learn'
  page(heading('词汇训练','河南专升本公共英语　·　4,000 个单词　·　386 个词组',btn(icon('book')+' 我的词本','myBook')+btn('背词设置','wordPrefs')+go('词汇量测试','test'))+
   '<div id="v-dashboard"></div>'+tabs(trainingTabs,mode,'wordMode')+'<div id="practice"></div>')
  dashboard()
  if(mode==='all'||mode==='wrong'){
   const bad=mode==='wrong'
   $('#practice').innerHTML='<div class="card"><div class="spread bottom"><h2>'+(bad?'错词本':'全部词条')+'</h2>'+
    (bad&&wrong().length?btn('按顺序练习','beginWrong','primary'):'')+'</div><input id="search" placeholder="输入英文或中文查找"><div id="dictionary" class="top"></div></div>'
   $('#search').oninput=()=>dictionary(0);dictionary(0);return
  }
  const pool=pools[Number(mode==='phrase')],cards=env.cards(),d=stats()
  // On the daily route include due phrases too. The phrase tab is a focused practice view.
  const scope=mode==='learn'?pool.concat(pools[1].filter(x=>isDue(cards[x.w])||cards[x.w]?.steps?.length)):pool
  begin(studyGroup(scope,cards,held(),d.left))
 }
 function dictionary(n){
  const t=$('#search').value.trim().toLowerCase()
  const rows=(mode==='wrong'?wrong():bank).filter(x=>x.w.includes(t)||x.zh.includes(t))
  $('#dictionary').innerHTML='<div class="spread bottom"><small>共 '+rows.length+' 条</small><div class="row">'+(n?btn('上一页','dict','',n-1):'')+(rows.length>(n+1)*40?btn('下一页','dict','',n+1):'')+'</div></div>'+
   rows.slice(n*40,n*40+40).map(x=>{
    const c=env.cards()[x.w],slot=held()[x.w]
    const info=slot?retryLabel(slot):c?.due?'下次 '+stamp(c.due):x.level
    return line(esc(display(x.w))+'　'+tag(c?.status||'未学习',slot?'warm':'gray'),esc(x.brief)+'<br><small>'+esc(info)+' · 强度 '+Number(c?.strength||0)+' · 错 '+(c?.misses||0)+' 次</small>',
     '<div class="actions">'+toolbox.star(x.w)+btn(slot?'继续回炉':'练习','oneWord','',x.w)+'</div>')
   }).join('')
 }
 function begin(list,quick='',manual=false){
  silence();turn=null
  round={items:list.slice(),queue:list.slice(),quick,manual,passed:new Set(),missed:new Set(),history:[]}
  next()
  scrollTo(0,0)
 }
 function take(){
  const waiting=held(),order=retryOrder(waiting),head=retryHead(waiting),cards=env.cards()
  const slot=waiting[order[0]],d=stats()
  let x=head?byWord.get(head):null
  let quick=head?'':round.quick
  if(!x){
   const allowed=y=>!waiting[y.w]&&!round.passed.has(y.w)&&(!slot||!slot.seen.includes(y.w)||slot.seen.length===retryGap)
   const budget=y=>round.manual||quick||d.left||cards[y.w]?.credited||cards[y.w]?.steps?.length
   x=round.queue.find(y=>allowed(y)&&budget(y))
   if(!x&&slot){
    const pool=pools[Number(byWord.get(order[0]).phrase)]
    const candidates=pool.filter(allowed)
    quick=''
    x=studyGroup(candidates,cards,waiting,d.left,Math.floor(Date.now()/1000),1)[0]||
      candidates.find(y=>cards[y.w]?.learned)||bank.find(y=>allowed(y)&&cards[y.w]?.learned)
    if(!x){
     x=candidates[0]||bank.find(allowed)||bank.find(y=>!waiting[y.w]&&!slot.seen.includes(y.w)&&y.w!==round.history.at(-1))
     if(!d.left&&!cards[x?.w]?.credited)quick='pick'
    }
   }
  }
  if(!x)return
  round.queue=round.queue.filter(y=>y.w!==x.w)
  if(!round.items.some(y=>y.w===x.w))round.items.push(x)
  return {x,quick,reasked:!!head}
 }
 function next(){
  if(turn&&(turn.busy||!turn.saved))return
  const carry=turn&&!turn.final
  const entry=carry?{x:turn.x,quick:turn.quick,reasked:turn.reasked}:take()
  silence()
  if(!entry){turn=null;finish();return}
  const {x,quick,reasked}=entry,c=env.cards()[x.w],paused=held()
  const steps=quick?[]:c?.steps||[],path=quick?[quick==='mix'?(Math.random()<.5?'pick':'reverse'):quick]:trainingPath(c,reasked)
  const method=path[steps.length]
  const pool=pools[Number(x.phrase)]
  const eligible=pool.filter(y=>!paused[y.w])
  const choices=method==='intro'?[]:optionsFor(x,eligible.length>30?eligible:pool,quick==='mix'?x.mate:null)
  const sceneIndex=(c?.days||0)+(c?.misses||0)
  const example=x.examples[(sceneIndex+Number(method==='gap'))%x.examples.length]
  const interpret=method==='gap'&&sceneIndex%2===1
  const kind=reasked?'回炉重学':quick?'单题加练':c?.credited?'复习':'新学'
  turn={...entry,steps,path,method,example,interpret,kind,choices,final:steps.length===path.length-1,
   started:performance.now(),pause:0,notice:round.notice,scene:method==='gap'?(interpret?'sense':'cloze')+'-'+x.examples.indexOf(example):''}
  round.notice=null
  draw()
  if(method==='audio'||kit().auto&&['intro','pick'].includes(method))say(x.w,env)
  if($('#practice').getBoundingClientRect().top<0)$('#practice').scrollIntoView({block:'start'})
 }
 function sampleText(e,gap=false){
  const {en,start,end}=e
  return esc(en.slice(0,start))+(gap?'<span class="gap-line">_____</span>':'<strong>'+esc(en.slice(start,end))+'</strong>')+esc(en.slice(end))
 }
 function soundRow(x){
  return '<div class="audio-line"><span>/'+esc(x.ipa)+'/</span>'+btn(icon('sound')+' 发音','sound','link')+'</div>'
 }
 function useCase(x,e){
  const exam=!x.phrase&&pools[1].find(p=>p.w.split(' ').includes(x.w))
  const pattern=Object.hasOwn(patterns,x.w)?patterns[x.w]:''
  const before=e.en.slice(0,e.start).split(/[,;:!?.]/).pop().trim().split(/\s+/).slice(-2)
  const after=e.en.slice(e.end).split(/[,;:!?.]/)[0].trim().split(/\s+/).slice(0,2)
  const chunk=[...before,e.en.slice(e.start,e.end),...after].filter(Boolean).join(' ')
  const word=pattern||exam?.w||chunk
  const kind=pattern?'常见用法':exam?'真题词组':x.phrase?'词组用法':'句中用法'
  return '<div class="v-usage"><small>'+kind+'</small><b>'+esc(word)+'</b>'+(!pattern&&exam?'　'+esc(exam.zh):'')+'</div>'
 }
 function detail(){
  const {x,example}=turn
  return '<div class="v-detail"><div class="v-definition"><b lang="en">'+esc(display(x.w))+'</b> '+esc(x.pos+' '+x.brief)+'</div>'+
   useCase(x,example)+'<div class="v-sample"><div lang="en">'+sampleText(example)+'</div><div class="muted">'+esc(example.zh)+'</div></div>'+
   (kit().notes?.[x.w]?'<div class="v-note">'+esc(kit().notes[x.w])+'</div>':'')+
   (env.context?'<div id="ctx">'+btn('更多例句与助记','context','link')+'</div>':'')+'</div>'
 }
 function cardBody(){
  const {x,method,example,path,steps,kind,interpret,choices,saved,final,quick,busy}=turn
  const header='<div class="spread vocab-top">'+tag(kind,turn.reasked?'warm':'')+
   '<div class="v-flow">'+path.map((m,i)=>'<span class="'+(i<steps.length||saved?'finished':i===steps.length?'current':'')+'"><i>'+
    (i<steps.length||saved?icon('check'):i+1)+'</i>'+prompts[m]+'</span>').join('')+'</div></div>'
  if(method==='intro'){
   return header+'<div class="word v-intro"><h1 lang="en">'+esc(display(x.w))+'</h1>'+soundRow(x)+'</div>'+
    '<div class="v-meaning">'+esc(x.pos+' '+x.brief)+'</div>'+useCase(x,example)+
    '<div class="v-sample v-intro-ex"><div lang="en">'+sampleText(example)+'</div><div class="muted">'+esc(example.zh)+'</div></div>'+
    '<div class="v-feedback"><b>你对这个词有多熟悉？</b><small>点「不认识」直接跳过，隔 5 个词再练</small></div>'+
    '<div class="v-votes">'+Object.entries(familiarity).map(([k,v])=>btn(v,'selfRate','',k)).join('')+'</div>'
  }
  const cn=method==='pick'||method==='audio'||interpret
  let question=''
  if(method==='pick')question='<div class="word"><h1 lang="en">'+esc(display(x.w))+'</h1>'+soundRow(x)+'</div>'
  if(method==='reverse')question='<div class="word prompt-cn"><h1>'+esc(x.brief)+'</h1><small>先在脑中回想，再选对应的英文</small></div>'
  if(method==='audio')question='<div class="word">'+btn(icon('sound')+' 重新播放','sound')+'<small>听发音，选释义</small></div>'
  if(method==='gap')question='<div class="word prompt-gap"><div lang="en">'+sampleText(example,!interpret)+'</div><p class="muted">'+esc(interpret?'选择标出词条的核心释义':example.zh||'结合句意选词 · '+x.brief)+'</p></div>'
  const tests='<div class="v-options '+(cn?'':'opt-en')+'" role="group" aria-label="'+prompts[method]+'">'+choices.map((o,i)=>
   '<button type="button" class="v-option '+(saved&&o===x?'chosen know':'')+'" data-do="pickWord" data-v="'+i+'" '+(saved||busy?'disabled':'')+
   ' aria-pressed="'+(saved&&o===x)+'">'+hotkey(LETTERS[i])+'<span>'+esc(cn?o.brief:display(o.w))+'</span>'+(saved&&o===x?icon('check'):'')+'</button>').join('')+'</div>'
  if(saved){
   const c=env.cards()[x.w]
   const status=final?(quick?'单题加练完成':c.status+' · 下次 '+stamp(c.due)):'答对了'
   const label=final?(round.queue.length||Object.keys(held()).length?'下一词':'本组小结'):'继续'+prompts[path[steps.length+1]]
   return header+question+tests+'<div class="v-response"><div class="spread"><b class="rate-know">'+esc(status)+'</b>'+btn(label+' '+hotkey('Enter'),'nextWord','primary')+'</div></div>'+(final?detail():'')
  }
  const vote=!quick&&!steps.length?'<div class="v-adjust">熟悉度（选填）'+Object.entries(familiarity).map(([k,v])=>btn(v,'adjust',turn.feedback===k?'sel':'',k)).join('')+'</div>':''
  return header+question+tests+'<div class="v-bottom"><span>'+hotkey('A')+' – '+hotkey('D')+' 选择答案</span>'+vote+'</div>'
 }
 function side(){
  const {x,notice}=turn,card=env.cards()[x.w]||{},queue=held(),order=retryOrder(queue),d=stats()
  const status=card.status||'未学习',strength=card.strength||0
  const info=x.freq?'真题词频 '+x.freq+' 次 · '+yearsLabel(x.years):'拓展词 · 高考 / 四级'
  const wait=order.map(w=>'<div class="v-countdown"><b>'+esc(w===x.w?'本词':display(w))+'</b><span>'+(w===x.w?'回炉中':retryLabel(queue[w]))+'</span></div>').join('')
  const last=notice?'<div class="v-reminder" role="status"><small>'+(notice.skipped?'已跳过 · 待回炉':prompts[notice.method]+' · 正确答案 '+notice.letter)+'</small><div><b>'+esc(display(notice.x.w))+'</b> '+esc(notice.x.brief)+'</div></div>':''
  const batch=env.batch()
  return '<aside class="study-side"><div class="card session-card"><div class="spread"><h2>本组进度</h2><b>'+round.passed.size+' / '+round.items.length+'</b></div>'+
   bar(round.passed.size/Math.max(1,round.items.length)*100)+
   '<div class="spread v-routine"><span>到期复习 '+d.due+'</span>'+btn('待回炉 '+d.pending,'myBook','link','held')+'</div>'+
   (wait?'<div class="v-wait">'+wait+'</div>':'')+last+
   '<div class="v-guide">'+(d.limit<d.goal?'复习积压，今日新词上限由 '+d.goal+' 调为 '+d.limit+'。':'临期复习指未来 24 小时内到期的词。')+'</div>'+
   '<div class="spread v-reading"><small>百词阅读　'+batch+' / 100</small>'+go('查看阅读','read','link')+'</div></div>'+
   '<div class="card card-info"><div class="spread"><h2>记忆强度</h2>'+tag(status,status==='待回炉'?'warm':'')+'</div>'+
   '<div class="v-strength"><b>'+strength+'</b> / 100</div>'+bar(strength)+
   '<div class="spread v-meta"><span>跨日通过 '+(card.days||0)+' 天</span><span>失误 '+(card.misses||0)+' 次</span></div>'+
   '<div class="muted">'+esc(info)+'</div><div class="actions">'+toolbox.star(x.w)+btn('笔记','wordNote','link',x.w)+btn('易混词','myBook','link','mix')+'</div></div></aside>'
 }
 function draw(){
  const root=$('#practice')
  if(!root||!turn)return
  dashboard()
  root.innerHTML='<div class="v-layout"><section class="card v-card '+(kit().exam?'v-exam':'')+'">'+cardBody()+'</section>'+side()+'</div>'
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
  dashboard()
  const d=stats(),done=round.passed.size
  const later=d.pending?'待回炉 '+d.pending+' 个，间隔不足时将自动补入其他词条。':d.left?'今日还可新学 '+d.left+' 个词条。':'今日新词配额已完成。'
  const title=done?'本组完成':d.pending?'可用的不同词条不足':'本次没有待练词条'
  $('#practice').innerHTML='<section class="study card"><h2>'+title+'</h2><p class="desc bottom">本组通过 '+done+' 个，失误 '+round.missed.size+' 个。'+later+'</p>'+
   '<div class="actions">'+(done?btn('下一组','wordMode','primary',mode==='phrase'?'phrase':'learn'):'')+btn('背词设置','wordPrefs')+go('百词阅读','read')+btn('查看错词','wordMode','','wrong')+'</div>'+
   round.items.map(x=>line(esc(display(x.w)),esc(x.brief),tag(env.cards()[x.w]?.status||'未学习'))).join('')+'</section>'
  scrollTo(0,0)
 }
 async function submit(pick,feedback=''){
  const t=turn,r=round,root=$('#practice')
  if(!t||!root||t.busy||t.saved)return
  const {x,method,choices,quick,interpret,scene}=t
  const intro=method==='intro',skipped=feedback==='unknown'
  if(intro?!familiarity[feedback]:!skipped&&!choices[pick])return
  const chosen=choices[pick],ok=!skipped&&(intro||chosen===x)
  const selectedText=intro||skipped?familiarity[feedback]:method==='pick'||method==='audio'||interpret?chosen.brief:chosen.w
  const ms=Math.max(1,Math.min(3600000,Math.round(performance.now()-t.started-t.pause)))
  const answer={training:method,rating:ok?'know':'forget',cycle:!quick,quick:!!quick,
   feedback:feedback||t.feedback||'',scene,ms,selectedText,letter:chosen?LETTERS[pick]:'',
   options:intro?undefined:choices.map(y=>y.w),confused:ok?undefined:chosen?.w}
  t.busy=true
  try{await env.save(x.w,answer)}catch(e){t.busy=false;throw e}
  if(t!==turn||!root.isConnected)return
  t.busy=false
  if(!ok){
   r.missed.add(x.w);r.passed.delete(x.w)
   r.history.push(x.w)
   r.notice={x,method,skipped,letter:LETTERS[choices.indexOf(x)]}
   turn=null
   next()
   return
  }
  t.saved=true
  if(intro)return next()
  if(t.final){r.passed.add(x.w);r.history.push(x.w)}
  draw()
 }
 const actions={...toolbox.actions,
  wordMode:v=>jump('words/'+v),context,dict:v=>{dictionary(+v);scrollTo(0,0)},
  beginWrong:()=>begin(wrong(),'',true),oneWord:v=>begin([byWord.get(v)],'',true),
  selfRate:v=>submit(null,v),adjust:v=>{
   if(v==='unknown')return submit(null,v)
   if(turn&&!turn.busy&&!turn.saved){turn.feedback=v;draw()}
  },
  pickWord:v=>submit(+v),nextWord:next,sound:()=>say(turn.x.w,env)}
 window.addEventListener('hashchange',silence)
 document.addEventListener('visibilitychange',()=>{
  if(!turn)return
  if(document.hidden)turn.hidden=performance.now()
  else if(turn.hidden){turn.pause+=performance.now()-turn.hidden;turn.hidden=0}
 })
 document.addEventListener('keydown',e=>{
  if(!turn||!$('.v-card')||turn.busy||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||$('#modal').open)return
  if(e.target.closest('input,textarea,select,[contenteditable=true]'))return
  const k=e.key.toUpperCase()
  let control
  if(k==='P')control=$('.v-card [data-do=sound]')
  if(turn.saved&&(k==='ENTER'||k===' '))control=$('[data-do=nextWord]')
  if(!turn.saved&&turn.method!=='intro'&&/^[A-D1-4]$/.test(k))
   control=$('[data-do=pickWord][data-v="'+(Number(k)?Number(k)-1:LETTERS.indexOf(k))+'"]')
  if(control){e.preventDefault();control.click()}
 })
 return {words,actions}
}
