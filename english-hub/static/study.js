import {$,esc,icon,btn,go,bar,heading,page,api,state as S,refresh} from './ui.js'
import {makeTrainer} from './recall.js'

const trainer=makeTrainer({
 words:()=>S.info.words,cards:()=>S.cards,goal:()=>S.s.plan.daily||30,
 method:()=>S.s.plan.method||'间隔复习',batch:()=>S.s.batch.length,
 context:w=>api('context',{w}),
 audio:w=>new Audio('/api/pronounce?w='+encodeURIComponent(w)),
 held:()=>S.s.wordQueue||{},mix:()=>S.s.wordMix||{},kit:()=>S.s.wordKit||{},
 async customize(data){S.s.wordKit=await api('wordKit',data)},
 async save(w,{rating,training,typed,selectedText,wrongReview,quick,confused,letter,cycle}){
  if(S.s.wordVersion!==2)throw Error('背词服务已更新，请重启逐分英语并刷新页面')
  const spelling=training==='spell'
  const card=await api('word',{w,mode:cycle?'learn':quick?'quick':spelling?'spell':wrongReview?'wrong':'learn',value:spelling?typed:rating==='know',rating,training,selectedText,confused,letter})
  if(card.confused)(S.s.wordMix??={})[w]=card.confused
  // Update the visible counters from the committed response without another HTTP round trip.
  if(card.current){S.cards[w]=card.current;S.s.batch=card.batch;S.s.wordQueue=card.wordQueue||{}}
  else await refresh()
 }
})
export const words=trainer.words
let quiz=[],answers=[],qi=0
export function test(){
 page(heading('词汇量测试','按词库顺序分成 8 档，每档随机抽 10 个词形。')+'<div class="card study"><h2>你能认出多少个词？</h2><p>从 4 个释义中选一个，拿不准就选“不认识”。错选和跳过都会进入错词本。</p><p class="rule top bottom">估算范围仅限本库 4,000 个词形。每答错 3 题抵消 1 道正确题，跳过不扣分，结果乘以 50。抽样和近义选项会造成波动，适合定期对比。</p>'+btn('开始 80 题测试 '+icon('arrow'),'startQuiz','primary')+'</div>')
}
function question(){
 let x=quiz[qi]
 page('<div class="study card"><div class="spread bottom"><h2>释义辨认</h2><span>'+(qi+1)+' / 80</span></div>'+bar(qi/80*100)+'<div class="word"><h1>'+esc(x.w)+'</h1></div><div class="choices">'+x.opts.map((a,k)=>btn('<b>'+('ABCD'[k])+'</b> '+esc(a),'quizAnswer','opt',k)).join('')+'</div><div class="actions center top">'+(qi?btn('返回上一题','prevQuiz'):'')+btn('不认识','quizAnswer','',-1)+'</div></div>')
}
export const wordActions={...trainer.actions,
 startQuiz:async()=>{quiz=await api('quiz',{});qi=0;answers=[];question()},
 prevQuiz:()=>{answers.pop();qi--;question()},
 quizAnswer:async v=>{answers.push(+v);qi++;if(qi<80){question();return}
 let r=await api('estimate',{answers});page(heading('识词估算','本次答对 '+r.correct+' 题，不认识 '+r.skips+' 题。')+'<div class="card"><div class="score">'+r.estimate+' / 4,000 词形</div><p class="bottom">已保存到学习历史。结果不代表全部英语词汇量。</p>'+go('练习错词','words/wrong','primary')+' '+go('查看历史','history')+'</div>')}
}

