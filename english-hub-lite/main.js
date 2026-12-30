const routes={home:'学习首页',words:'词汇训练',test:'词汇量测试',grammar:'语法小课',target:'题型专项',read:'阅读题库',write:'翻译与写作',exam:'模拟考场',history:'学习历史',data:'数据与设置'}
$('nav').innerHTML=Object.entries(routes).map(([k,n])=>(k==='words'?'<h5>日常训练</h5>':k==='exam'?'<h5>考试与记录</h5>':'')+'<a href="#'+k+'">'+icon(k==='data'?'down':k)+n+'</a>').join('')
const metric=(k,c,title,value,after,path)=>'<a class="stat" href="#'+path+'">'+box(k,c)+'<div><small>'+title+'</small><strong>'+esc(value)+' <small>'+after+'</small></strong></div></a>'
const logLine=r=>line(esc(r.name)+'　'+badgeFor(r),esc(r.kind)+'　'+stamp(r.at),btn('查看 '+icon('next'),'detail','link',r.id))
function todayCount(){return Object.values(state.cards).filter(x=>x.credited&&dateOf(x.credited)===today()).length}
function home(){
 const h=logs(),daily=goal(),count=todayCount(),learned=vocab.filter(x=>state.cards[x.w]?.credited).length
 const rec=h.find(x=>x.kind==='模考'&&!totals(x.body).manual.length)
 const todayLogs=h.filter(x=>dateOf(x.at)===today())
 const prac=todayLogs.filter(x=>x.kind==='专项').length
 const writing=todayLogs.some(x=>x.kind==='写作')
 const stats=dailyStats(state.cards,offlineQueue(),daily)
 const done=Number(!stats.left&&!stats.due&&!stats.pending)+Number(prac>0)+Number(writing)
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i-6);return {n:h.filter(x=>dateOf(x.at)===dateKey(d)).length,day:'日一二三四五六'[d.getDay()]}})
 const peak=Math.max(1,...days.map(x=>x.n)),pending=h.filter(r=>r.body.sections&&totals(r.body).manual.length)
 const left=stats.left,reviewing=!!(stats.due||stats.pending)
 const hero=reviewing?'先复习 '+stats.due+' 个到期词，待回炉 '+stats.pending+' 个':learned===vocab.length?'4,000 个单词已全部学过':left?'今天，先学 '+left+' 个单词':'今日新词目标已完成'
 page('<div class="hero"><div class="caps">河南专升本　 /　 公共英语</div><h1>'+hero+'</h1><p>'+(reviewing?'先完成到期词和回炉词，再按剩余名额学习新词。':left?'完成一组新词，再用一道题检验记忆。':'选一组专项练习，核对答案和解析。')+'</p>'+go((left||reviewing?'开始背词 ':'练习专项 ')+icon('arrow'),left||reviewing?'words':'target','primary')+'</div>'+
 '<div class="metrics">'+metric('book','','累计学词',learned,'/ 4,000','words')+metric('history','blue','待复习',dueWords().length,'词条','words')+metric('target','orange','错词本',incorrect().length,'词条','words/wrong')+metric('flag','purple','最近模考',rec?totals(rec.body).score:'—','/ 150',rec?'result/'+rec.id:'exam')+'</div>'+
 '<div class="split"><div class="card"><div class="spread"><h2>今日任务</h2>'+tag('已完成 '+done+' / 3','gray')+'</div>'+
 line('核心词汇','新词 '+count+' / '+stats.limit+'　·　优先完成回炉',go(left?'去背词':'复习','words',left?'primary':''),box('book'))+
 line('题型专项','完成一组练习　·　已练 '+prac+' 组',go('去练习','target'),box('target','blue'))+
 line('作文练笔',writing?'今日已提交练笔':'选一个话题，写一篇 120 词短文',go('去写作','write'),box('write','orange'))+'</div>'+
 '<div class="card"><div class="spread"><h2>近七天学习</h2><small>活跃 '+days.filter(x=>x.n).length+' 天</small></div><div class="week">'+days.map((x,i)=>'<div class="'+(i===6?'today':'')+'" title="'+x.n+' 条记录"><i><b style="height:'+x.n/peak*100+'%"></b></i>'+(i===6?'今':x.day)+'</div>').join('')+'</div><hr><div class="spread bottom"><h3>今日新词</h3>'+go('调整目标','data','link')+'</div>'+bar(stats.limit?Math.min(100,count/stats.limit*100):0)+'<p class="desc">已完成 '+count+' 个，今日上限 '+stats.limit+' 个。</p></div></div>'+
 '<div class="split top"><div class="card"><div class="spread bottom"><h2>最近学习</h2>'+go('全部历史 '+icon('next'),'history','link')+'</div>'+(h.length?h.slice(0,4).map(logLine).join(''):'<p class="desc">完成第一次背词或练习后，这里会显示学习记录。</p>')+'</div><div class="card">'+
 (pending.length?'<h2>待自评 · '+pending.length+' 份</h2><p class="bottom">'+esc(pending[0].name)+'</p>'+go('继续自评','result/'+pending[0].id,'primary'):'<h2>120 分钟摸底</h2><p class="desc bottom">按近年卷型随机组卷，满分 150 分。交卷后核对译文，给作文分项打分。</p>'+go('进入模拟考场','exam'))+'</div></div>')
}
function grammar(id){
 const i=B.lessons[+id]?+id:0
 const h=logs().filter(x=>x.kind==='专项')
 const count=h.filter(x=>x.body.lesson===i).length
 page(heading('语法小课','先读规则，再用同一个考点练完形、改错和翻译。',go('独立专项','target'))+
 '<div class="split lesson"><div class="card narrow">'+B.lessons.map(([n],j)=>go(String(j+1).padStart(2,'0')+'　'+esc(n),'grammar/'+j,'menu '+(i===j?'selected':''))).join('')+
 '</div><div><div class="card">'+tag('第 '+(i+1)+' 课')+'　'+tag('已练 '+count+' 次','gray')+'<h1 class="top">'+esc(B.lessons[i][0])+'</h1><p class="rule top bottom big">'+esc(B.lessons[i][1])+'</p><p class="desc bottom">改错题请写出错误部分的字母和改法，例如 B going。</p>'+btn('开始 3 题即时练习 '+icon('arrow'),'lesson','primary',i)+'</div>'+
 '<div class="card top"><h2>本课记录</h2>'+(count?h.filter(x=>x.body.lesson===i).slice(0,3).map(logLine).join(''):'<p class="desc">提交后可以在这里查看解析和自评分数。</p>')+'</div></div></div>')
}
function target(){
 const choices=[['完整完形','20 空 · 篇章语境'],['完形填空','5 题 · 词义与语法'],['改错','5 题 · 定位并修正'],['汉译英','5 题 · 对照译文自评'],['阅读理解','1 篇 · 5 题'],['阅读判断','1 篇 · 5 题'],['英译汉','5 题 · 译文辨析'],['选词填空','10 选 5 · 中英对照']]
 page(heading('题型专项','每次从内置题库抽取一组，提交后查看参考答案和解析。')+'<div class="grid">'+choices.map(([k,d],i)=>'<div class="card">'+box(['read','book','target','write'][i%4],['','blue','orange','purple'][i%4])+'<h2 class="top">'+k+'</h2><p class="desc bottom">'+d+'</p>'+btn('开始练习 '+icon('arrow'),'practice','link',k)+'</div>').join('')+'</div>')
}
function reading(){
 const h=logs().filter(x=>x.kind==='专项')
 const {groups,n}=readingGroups(state.cards)
 const sets=groups.map((set,i)=>line('百词阅读 · 第 '+(i+1)+' 组','按本组词汇与文章的重合度选取','<div class="actions">'+set.map(({index},j)=>btn('第 '+(j+1)+' 篇','readTask','',index)).join('')+'</div>')).reverse().join('')
 page(heading('阅读题库','8 篇原创材料，每篇 5 道题。可自己选篇，也可随机练习。',btn('随机练一篇','practice','primary','阅读理解'))+'<div class="card bottom"><h2>百词阅读　'+n+' / 100</h2><p class="desc">每学满 100 个不同单词，从内置阅读中选出 4 篇。词组和重复学习不另计。</p>'+sets+'</div><div class="grid">'+titles.map((title,i)=>{
 const last=h.find(r=>r.body.sections[0].reading===i)
 return '<div class="card">'+tag('Passage '+(i+1),'gray')+'<h2 class="top">'+title+'</h2><p class="desc bottom">'+B.readings[i][0].split(/\s+/).length+' 词　·　'+(last?'最近 '+totals(last.body).score+' / 10 分':'未练习')+'</p>'+btn('开始阅读 '+icon('arrow'),'readTask','link',i)+'</div>'
 }).join('')+'</div>')
}
function exam(id){
 const t=state.papers[id]
 if(t&&!t.result){startTask(t);return}
 if(t?.result){renderResult(state.records[t.result]);return}
 page(heading('模拟考场','参照近年题型编写的练习卷，材料可能重复。',btn('生成新试卷 '+icon('arrow'),'newPaper','primary'))+
 '<div class="card"><div class="spread"><h2>公共英语 · 150 分</h2>'+tag('120 分钟')+'</div><p class="desc">阅读理解 40　完形 20　判断 10　英译汉 10　选词 15　汉译英 15　改错 20　写作 20</p><p class="desc">选择题与改错题按答案核分。汉译英和作文交卷后对照标准自评。打开试卷可打印空卷或另存为 PDF。</p></div>'+
 '<div class="card top"><h2>我的试卷</h2>'+(!allPapers().length?'<p class="desc">还没有试卷，点击右上角开始组卷。</p>':'')+allPapers().map(r=>line(esc(r.title)+'　'+(r.result?badgeFor(state.records[r.result]):tag('作答中','gray')),stamp(r.at),go(r.result?'查看结果':'继续作答','exam/'+r.id,r.result?'':'primary'))).join('')+'</div>')
}
function write(tab='topics',id){
 if(!['topics','translate','model'].includes(tab))tab='topics'
 page(heading('翻译与写作','先看句型和范文，再独立练笔。草稿按题目自动保存。')+tabs({topics:'作文练笔',translate:'翻译句型',model:'作文模板与范文'},tab,'writeTab')+'<div id="writing"></div>')
 if(tab!=='topics'){
 const pages=B.notes.replace(/<div[^>]*><\/div>/g,'').split(/^## 第 \d 页　/m).slice(1)
 const format=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/^### /gm,'').replace(/^\s*---\s*$/gm,'')
 $('#writing').innerHTML='<div class="study"><p class="desc bottom">以下为自编示范，年份和题号表示相似考法。2025、2026 年参考网络整理卷。</p>'+(tab==='translate'?pages.slice(0,2):pages.slice(2)).map(p=>{
 let [title,...lines]=p.split('\n')
 return '<div class="card bottom"><h2>'+esc(title)+'</h2>'+lines.join('\n').split(tab==='translate'?/(?=^\*\*\d\d　)/m:/(?=^### )/m).filter(s=>s.trim()).map(x=>{
 let [a,...b]=x.trim().split('\n')
 return '<details class="line"><summary>'+format(a)+'</summary><div class="answer top">'+format(b.join('\n').trim())+'</div></details>'
 }).join('')+'</div>'}).join('')+'</div>';return
 }
 if(!B.topics[+id]){
 $('#writing').innerHTML='<div class="grid">'+B.topics.map(([topic,prompt],i)=>'<div class="card">'+tag('写作 '+String(i+1).padStart(2,'0'))+'<h2 class="top">'+esc(topic)+'</h2><p class="desc bottom">'+esc(prompt)+'</p>'+go((state.drafts[i]?'继续写作':'开始写作')+icon('arrow'),'write/topics/'+i,'link')+'</div>').join('')+'</div>';return
 }
 const [title,prompt,start]=B.topics[+id],text=state.drafts[+id]||''
 $('#writing').innerHTML='<div class="split"><div class="card"><div class="spread bottom">'+tag('写作 '+(+id+1))+go('换题','write','link')+'</div><h2>'+esc(title)+'</h2><p>'+esc(prompt)+'</p><textarea id="essay" rows="12" maxlength="8000" class="top" placeholder="写下至少 120 个英文单词">'+esc(text)+'</textarea><div class="spread top"><small id="wc">'+wc(text)+' / 120 词</small>'+btn('提交并自评','finishEssay','primary',+id)+'</div></div>'+
 '<div><div class="card"><h2>开头提示</h2><p class="en">'+esc(start)+'</p></div><div class="card top"><h2>写完检查</h2><p>观点是否回应了题目？</p><p>例子是否写出了动作和结果？</p><p>主谓一致、时态和拼写是否正确？</p>'+go('查看范文','write/model','link')+'</div></div></div>'
 $('#essay').oninput=e=>{const text=e.target.value;$('#wc').textContent=wc(text)+' / 120 词';commit([['drafts',+id,text]]).catch(e=>toast(e.message))}
}
async function finishEssay(id){
 const text=$('#essay').value.trim()
 if(!wc(text))throw Error('请先写下英文正文')
 const rec=event('写作',B.topics[id][0],grade(numbered([make('写作',+id)]),{1:text}))
 await commit([rec,['drafts',id,undefined]])
 jump('result/'+rec[1])
}
let filter='',pg=0
function historyPage(){
 const all=logs(),kinds=[...new Set(all.map(x=>x.kind))]
 const h=filter?all.filter(x=>x.kind===filter):all
 page(heading('学习历史','查看作答、错词、解析和自评。',go('备份与恢复','data'))+
 '<div class="card"><div class="spread bottom"><select id="filter"><option value="">全部记录</option>'+kinds.map(x=>'<option '+(filter===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><div class="actions">'+(pg?btn('上一页','page','',pg-1):'')+tag('第 '+(pg+1)+' 页','gray')+(h.length>(pg+1)*30?btn('下一页','page','',pg+1):'')+'</div></div>'+(h.slice(pg*30,pg*30+30).map(logLine).join('')||'<p>暂无记录</p>')+'</div>')
 $('#filter').onchange=e=>{filter=e.target.value;pg=0;historyPage()}
}
function detail(id){
 const r=state.records[id];if(!r){jump('history');return}
 const b=r.body
 if(b.sections){jump('result/'+id);return}
 const html=r.kind==='词量测试'?b.quiz.map(x=>line(esc(x.w),esc(x.opts[x.ans]),tag(x.value===-1?'不认识':x.opts[x.value],x.value===x.ans?'':'warm'))).join(''):wordLogHtml(b,wordMap.get(r.name)?.zh)
 show('<h2>'+esc(r.name)+'</h2><p class="muted bottom">'+esc(r.kind)+' · '+stamp(r.at)+'</p>'+html)
}
function route(){
 hide();leaveTest()
 let [k,v,id]=location.hash.slice(1).split('/')
 if(!Object.hasOwn(routes,k)&&k!=='result')k='home'
 $('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
 document.querySelectorAll('nav a').forEach(el=>el.classList.toggle('active',el.hash==='#'+(k==='result'?'history':k)))
 $('#crumb').textContent=routes[k]||'练习复盘';document.title=$('#crumb').textContent+' · 逐分英语 0.5'
 if(k==='result'){
  const log=state.records[v]
  if(log?.body?.sections)renderResult(log);else jump('history')
 }else ({home,words,test,grammar,target,read:reading,write,exam,history:historyPage,data:dataPage})[k](v,id)
 scrollTo(0,0)
}
const actions={...wordActions,...examActions,detail,finishEssay,writeTab:v=>jump('write/'+v),
 backup:downloadBackup,restore,goal:async v=>{await commit([['options','daily',+v]]);dataPage();toast('每日目标已保存')},
 page:v=>{pg=+v;historyPage();scrollTo(0,0)},
 lesson:v=>startTask({title:B.lessons[v][0]+' · 随堂练习',lesson:+v,answers:{},sections:numbered(['完形填空','改错','汉译英'].map(k=>section(k,[practice(+v,k)])))}),
 practice:k=>startTask({title:k+' · 专项练习',answers:{},sections:numbered([make(k)])}),
 readTask:v=>startTask({title:'阅读理解 · 第 '+(+v+1)+' 篇',answers:{},sections:numbered([make('阅读理解',+v)])})
}
$('#close').onclick=hide
$('nav').addEventListener('click',e=>{
 const link=e.target.closest('a')
 if(link&&link.hash===location.hash){e.preventDefault();route()}
})
document.addEventListener('click',async e=>{
 const el=e.target.closest('button');if(!el||el.disabled)return
 if(el.dataset.go){jump(el.dataset.go);return}
 const key=el.dataset.do;if(!key)return
 el.disabled=true
 try{await actions[key](el.dataset.v)}catch(err){console.error(err);toast(err.message)}finally{el.disabled=false}
})
window.addEventListener('hashchange',route)
loadState().then(upgradeWords).then(route).catch(e=>{page('载入失败　'+esc(e.message));console.error(e)})

