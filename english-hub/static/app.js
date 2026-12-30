import {dailyStats} from './retry.js'
import {wordLogHtml,isDue} from './recall.js'
import {$,esc,icon,box,btn,go,tag,bar,heading,page,show,hide,stamp,dateKey,tabs,api,state as S,refresh,jump,line,toast,logline,queueLine} from './ui.js'
import {words,test,wordActions} from './study.js'
import {grammar,target,reading,exam,openPaper,leavePaper,review,paperActions} from './papers.js'
import {write,writingActions} from './writing.js'
const routes={home:'学习首页',words:'词汇训练',test:'词汇量测试',grammar:'语法小课',target:'题型专项',read:'百词阅读',write:'翻译与写作',exam:'模拟考场',history:'学习历史',plan:'Codex 复盘'}
$('nav').innerHTML=Object.entries(routes).map(([k,n])=>(k==='words'?'<h5>日常训练</h5>':k==='exam'?'<h5>考试与复盘</h5>':'')+'<a href="#'+k+'">'+icon(k)+n+'</a>').join('')
const today=()=>new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
$('#today').textContent=today()
const metric=(k,c,title,value,after)=>'<div class="stat">'+box(k,c)+'<div><small>'+title+'</small><strong>'+value+' <small>'+after+'</small></strong></div></div>'
function planCard(p){return '<div class="tagline bottom">'+tag(p.focus)+tag(p.method,'gray')+tag('每天 '+p.daily+' 词','gray')+'</div><p>'+esc(p.diagnosis)+'</p><div class="rule top bottom">'+esc(p.solution)+'</div><p class="desc">'+esc(p.reason)+'</p><small>更新于 '+stamp(p.updated)+'</small>'}
function focusRoute(f){
 let idx=S.info.lessons.findIndex(l=>l[0]===f)
 return idx>=0?'grammar/'+idx:({'阅读理解':'read','写作':'write','词汇':'words'}[f]||'target')
}
function home(){
 let s=S.s,p=s.plan,goal=s.wordKit?.daily??p.daily??30,ds=new Date();ds.setHours(0,0,0,0)
 const stats=dailyStats(S.cards,s.wordQueue,goal),reviewing=!!(stats.due||stats.pending)
 goal=stats.limit
 let words=s.cards.filter(x=>x.credited&&!x.w.includes(' ')),learned=stats.fresh,wrong=s.cards.filter(x=>x.wrong).length
 let score=s.scores[0]?.score,days=Array.from({length:7},(_,i)=>{let d=new Date(ds);d.setDate(d.getDate()+i-6);return {num:s.daily.find(x=>x.day===dateKey(d))?.n||0,day:'日一二三四五六'[d.getDay()]}})
 let max=Math.max(1,...days.map(x=>x.num)),f=p.focus||'主谓一致'
 let next=reviewing||learned<goal?'words':s.practice?'write':focusRoute(f)
 let done=+(!reviewing&&learned>=goal)+ +(s.practice>0)+ +(s.wrote>0)
 page('<div class="hero"><div class="caps">2027 河南专升本　 /　 公共英语</div><h1>'+(reviewing?'先复习 '+stats.due+' 个到期词，待回炉 '+stats.pending+' 个':learned<goal?'今天，先学 '+(goal-learned)+' 个单词':'今天的新词目标已完成')+'</h1><p>'+(reviewing?'先完成到期词和回炉词，再按剩余名额学习新词。':learned<goal?'完成一组新词，再用一道题检验记忆。':'继续练习 '+esc(f)+'，把学过的词用起来。')+'</p>'+go(reviewing||learned<goal?'开始背词 '+icon('arrow'):'继续学习 '+icon('arrow'),next,'primary')+'</div>'+
 '<div class="metrics">'+metric('book','','累计学词',words.length,'/ 4,000')+metric('history','blue','待复习',s.cards.filter(isDue).length,'词条')+metric('target','orange','错词本',wrong,'词条')+metric('flag','purple','最近模考',score??'—','/ 150')+'</div>'+
 '<div class="split"><div class="card"><div class="spread"><h2>今日任务</h2>'+tag('已完成 '+done+' / 3','gray')+'</div>'+
 line('核心词汇','新词 '+learned+' / '+goal+'　·　优先完成回炉',go(learned>=goal?'复习':'去背词','words',learned>=goal?'':'primary'),box('book'))+
 line(esc(f)+'训练','完成一组练习　·　已练 '+s.practice+' 组',go('去练习',focusRoute(f)),box('target','blue'))+
 line('逐句写作','先写 1–2 句　·　本机模型点评',go('去写作','write'),box('write','orange'))+'</div>'+
 '<div class="card"><div class="spread"><h2>近七天学习</h2><small>活跃 '+days.filter(x=>x.num).length+' 天</small></div><div class="week">'+days.map((x,i)=>'<div class="'+(i===6?'today':'')+'" title="'+x.num+' 条学习记录"><i><b style="height:'+x.num/max*100+'%"></b></i>'+(i===6?'今':x.day)+'</div>').join('')+'</div><hr><div class="spread bottom"><h3>百词阅读</h3><small>'+s.batch.length+' / 100 词</small></div>'+bar(s.batch.length)+'<p class="desc">再学 '+(100-s.batch.length)+' 个新词，生成 4 篇阅读。</p></div></div>'+
 '<div class="split top"><div class="card"><div class="spread"><h2>最近学习</h2>'+go('全部历史 '+icon('next'),'history','link')+'</div>'+(s.recent.length?s.recent.slice(0,4).map(logline).join(''):'<p class="desc top">还没有学习记录。完成第一次背词或练习后，记录会出现在这里。</p>')+'</div><div class="card"><div class="spread bottom"><h2>冲刺 130 分</h2>'+go('查看复盘','plan','link')+'</div>'+(p.focus?planCard(p):'<p>按最近模考结果调整练习。</p><p class="desc bottom">先做一套 120 分钟模拟卷，找出最值得优先补的题型。</p>'+go('进入模拟考场','exam'))+'</div></div>')
}
function plan(){
 let s=S.s,p=s.plan
 page(heading('Codex 复盘','目标 130 分 · 最近计划会影响每日词量、记忆提示与训练选题。',btn('刷新','reload')+(s.enabled?btn('立即复盘并出问卷','review','primary'):''))+
 '<div class="split"><div><div class="card"><h2>诊断与计划</h2>'+(p.focus?planCard(p)+'<div class="actions top">'+go('开始针对练习',focusRoute(p.focus),'primary')+'</div>':'<p class="desc">暂无分析。开启自动发送后，系统会在专项或交卷后提交学习摘要，也可立即复盘。</p>')+'</div><div class="card top"><h2>学习方法问卷</h2>'+(s.survey.length?s.survey.map((q,i)=>'<h3 class="top">'+(i+1)+'. '+esc(q.question)+'</h3>'+q.options.map((v,j)=>'<label class="row top"><input style="width:auto" type="radio" name="survey'+i+'" value="'+j+'">'+esc(v)+'</label>').join('')).join('')+btn('提交给 Codex 评估','survey','primary top'):'<p class="desc">两日复盘生成三道问题。提交后将根据回答调整下一轮学习方式。</p>')+'</div></div>'+
 '<div class="card"><h2>本机与同步</h2><div class="tagline bottom">'+tag(s.enabled?'自动分析已开启':'已暂停','gray')+tag(s.codex?'已找到 Codex CLI':'CLI 未就绪')+'</div><p>下次定期复盘　'+stamp(s.next)+'</p><p class="desc">专项、阅读、整篇作文和试卷批改后自动打包。每 48 小时再汇总一次。通过登录的 Codex 联网分析，会使用你的额度。</p><p class="desc">原卷、上传文件和写作原文留在本地。发送分项分数、错词、回炉环节统计、知识点、活动数量、问卷选择和上次计划。单次翻卡、答题耗时和逐句反馈合并到摘要。</p><div class="actions top">'+btn(s.enabled?'暂停自动发送':'开启自动发送','enabled')+'</div><hr><p class="desc">本地模型<br>'+esc(s.model.model)+'<br>'+esc(s.model.running?s.model.device:'按需启动，空闲时释放')+'</p></div></div>'+
 '<div class="card top"><h2>后台任务</h2>'+(s.jobs.length?s.jobs.map(queueLine).join(''):'<p class="desc">暂无待处理任务。</p>')+'</div>')
}
let filter='',pg=0
async function history(){
 const r=await api('log?kind='+encodeURIComponent(filter)+'&page='+pg)
 page(heading('学习历史','查看每次作答、解析、错词和计划变更。备份包含本机完整学习数据库。','<a href="/api/backup" download class="btn">'+icon('down')+' 下载备份</a>')+
 '<div class="card"><div class="spread bottom"><select id="filter"><option value="">全部记录</option>'+r.kinds.map(x=>'<option '+(filter===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><div class="actions">'+(pg?btn('上一页','page','',pg-1):'')+tag('第 '+(pg+1)+' 页','gray')+(r.items.length>30?btn('下一页','page','',pg+1):'')+'</div></div>'+(r.items.slice(0,30).map(logline).join('')||'<p>暂无记录</p>')+'</div>')
 $('#filter').onchange=e=>{filter=e.target.value;pg=0;history()}
}
async function detail(id){
 let r=await api('log/'+id),b=r.body,k=r.kind,html=''
 if(b.paper)html=review(b)
 else if(k==='学习计划')html=planCard(b.plan)+'<p><a class="btn" href="/api/export/'+b.export+'">下载本次学习摘要</a></p>'+b.survey.map(x=>'<p>'+esc(x.question)+'<br>'+esc(x.options.join(' / '))+'</p>').join('')
 else if(k==='百词阅读')html='<p>正文中目标词共出现 '+Object.values(b.coverage).reduce((a,b)=>a+b,0)+' 次</p><div class="tagline">'+Object.entries(b.coverage).map(([k,n])=>tag(k+' × '+n)).join('')+'</div>'
 else if(k==='逐句写作')html='<p class="en">'+esc(b.text)+'</p><p>'+esc(b.comment)+'</p><p class="rule">'+esc(b.revision)+'</p><p>'+esc(b.next)+'</p>'
 else if(k==='作文估分')html='<div class="score">'+b.score+' / 20 分</div><p class="en">'+esc(b.turns.map(t=>t.text).join(' '))+'</p><p>'+esc(b.comment)+'</p>'
 else if(k==='词量测试')html=b.items.map(x=>line(esc(x.w),esc(x.opts[x.ans]),tag(x.value===-1?'不认识':x.opts[x.value],x.value===x.ans?'':'warm'))).join('')
 else if(k==='方法问卷')html=b.map(x=>'<p>'+esc(x.question)+'</p><div class="rule">'+esc(x.response)+'</div>').join('')
 else html=wordLogHtml(b,b.zh)
 show('<h2>'+esc(r.title)+'</h2><p class="muted bottom">'+esc(k)+' · '+stamp(r.at)+'</p>'+html)
}
async function route(){
 hide();leavePaper();await refresh()
 let [k,v]=location.hash.slice(1).split('/');if(!(k in routes))k='home'
 document.querySelectorAll('nav a').forEach(el=>el.classList.toggle('active',el.hash==='#'+k))
 $('#crumb').textContent=routes[k];document.title=routes[k]+' · 逐分英语'
 await ({home,words,test,grammar,target,read:reading,write,exam:v?openPaper:exam,history,plan})[k](v);scrollTo(0,0)
}
const actions={...wordActions,...paperActions,...writingActions,reload:route,detail,
 enabled:async()=>{await api('enabled',{enabled:!S.s.enabled});await route()},
 survey:async()=>{let sels=[0,1,2].map(i=>$('input[name=survey'+i+']:checked')?.value);if(sels.includes(undefined))throw Error('还有题目没有选择');await api('survey',{choices:sels.map(Number)});await route()},
 review:async()=>{await api('review',{});await route();toast('已加入队列，请稍后刷新查看')},
 retry:async id=>{await api('retry',{id});await route()},page:v=>{pg=+v;return history()}}
$('#close').onclick=hide
document.addEventListener('click',async e=>{
 let el=e.target.closest('button');if(!el)return
 if(el.dataset.go){jump(el.dataset.go);return}
 let act=el.dataset.do;if(!act)return
 let old=el.innerHTML;el.disabled=true
 if(['sentence','finishEssay','submit','context','confirmPaper'].includes(act))el.innerText='处理中…'
 try{await actions[act](el.dataset.v)}catch(err){console.error(err);toast(err.message)}finally{el.disabled=false;if(el.isConnected&&el.innerHTML!==old)el.innerHTML=old}
})
window.addEventListener('hashchange',()=>route().catch(e=>toast(e.message)))
try{S.info=await api('info');await route()}catch(e){page('载入失败　'+esc(e.message));console.error(e)}

