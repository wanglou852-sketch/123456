import {$,esc,icon,btn,go,tag,bar,heading,page,show,hide,stamp,api,state as S,refresh,jump,line,toast,queueLine} from './ui.js'
let current,values={},saveTimer,clock,lesson=0
const alphabet='ABCDEFGHIJ'
export function grammar(idx=0){
 lesson=Number(idx)||0
 const ls=S.info.lessons
 page(heading('语法小课','先用一句规则判断，再做同一考点的完形、改错和翻译。',go('独立专项','target'))+
 '<div class="split" style="grid-template-columns:minmax(200px,1fr) minmax(0,2.3fr)"><div class="card narrow">'+ls.map(([n],i)=>btn(('<span>'+String(i+1).padStart(2,'0')+'　'+n+'</span><small>'+(S.s.drills[n]?.join('/')||'')+'</small>'),'lesson','menu '+(i===lesson?'selected':''),i)).join('')+'</div><div><div class="card">'+tag('第 '+(lesson+1)+' 课')+'<h1 class="top">'+ls[lesson][0]+'</h1><p class="rule top bottom big">'+esc(ls[lesson][1])+'</p><p class="desc bottom">改错题请写错误部分的字母和修改后的内容，例如 B going。</p>'+btn('开始 3 题即时练习 '+icon('arrow'),'practice','primary','lesson')+'</div><div class="card top"><h2>掌握情况</h2>'+ls.map(([n],i)=>S.s.drills[n]?line(n,'全对题数 / 作答数',tag(S.s.drills[n].join(' / '))):'').join('')+(!Object.keys(S.s.drills).length?'<p class="muted">答完第一组题后，这里会显示各考点的正确率。</p>':'')+'</div></div></div>')
}
export function target(){
 let a=[['完整完形','20 空 · 篇章语境'],['完形填空','5 题 · 词义与语法'],['改错','5 题 · 定位并修正'],['汉译英','5 题 · 本地模型评分'],['阅读理解','1 篇 · 5 题'],['阅读判断','1 篇 · 5 题'],['英译汉','5 题 · 译文辨析'],['选词填空','10 选 5 · 中英对照']]
 let f=S.s.plan.focus
 a.sort((x,y)=>(y[0]===f)-(x[0]===f))
 page(heading('题型专项','独立选题，提交后查看解析。5 题小组会优先抽取 Codex 建议的语法点。')+'<div class="grid">'+a.map(([k,d],i)=>'<div class="card">'+boxIcon(i)+'<h2 class="top">'+k+(k===f?'　'+tag('推荐'):'')+'</h2><p class="desc bottom">'+d+'</p>'+btn('开始练习 '+icon('arrow'),'practice','link',k)+'</div>').join('')+'</div>')
}
const boxIcon=i=>'<div class="iconbox '+['','blue','orange','purple'][i%4]+'">'+icon(['read','book','target','write'][i%4])+'</div>'
export function reading(){
 const s=S.s,n=s.batch.length
 page(heading('百词阅读','每学完 100 个不同单词的首次尝试，生成一组 4 篇、每篇 5 题的阅读。',btn('刷新进度','reload'))+
 '<div class="card"><div class="spread bottom"><span class="num">'+n+' <small>/ 100 词</small></span>'+go('继续背词','words','primary')+'</div>'+bar(n)+'<p class="desc top">即使答错进入回炉也计一次，词组与重复学习不另计。文章由本地模型生成，按正文词形核对覆盖，完成后可查看复现统计。</p><div class="tagline top">'+s.batch.map(w=>tag(w,'gray')).join('')+'</div>'+s.jobs.filter(j=>j.kind==='阅读'&&j.status!=='done').map(queueLine).join('')+'</div><div class="card top"><h2>阅读练习</h2>'+s.articles.map((r,i)=>line('第 '+(s.articles.length-i)+' 组 · '+stamp(r.at),btn('复现统计','detail','link',r.id),'<div class="actions">'+[0,1,2,3].map(j=>btn('第 '+(j+1)+' 篇','readTask','',r.id+'-'+j)).join('')+'</div>')).join('')+line('基础阅读','先练一篇原创阅读，熟悉考试题型',btn('开始练习','practice','','阅读理解'))+'</div>')
}
export function exam(){
 let s=S.s
 page(heading('模拟考场','依据近年结构预测，非 2027 官方试卷。',btn('生成新试卷 '+icon('arrow'),'newPaper','primary'))+
 '<div class="card"><div class="spread"><h2>公共英语 · 150 分</h2>'+tag('120 分钟')+'</div><p class="desc">阅读理解 40　完形 20　判断 10　英译汉 10　选词 15　汉译英 15　改错 20　写作 20</p><p class="desc">从原创题库抽取并重排，材料可能再次出现。可在线答题或下载 PDF，提交后在本机批改。</p>'+(s.articles.length?'<label><input style="width:auto" type="checkbox" id="extra"> 加入最近一组百词阅读中的一篇</label>':'')+'</div>'+
 '<div class="card top"><h2>我的试卷</h2>'+(!s.papers.length?'<p class="desc">还没有试卷，点击右上角开始组卷。</p>':'')+s.papers.map(r=>line(r.title,stamp(r.at),'<div class="actions">'+pdf(r.id)+go('打开试卷','exam/'+r.id,'primary')+'</div>')).join('')+'</div>'+jobPanel())
}
function jobPanel(){let a=S.s.jobs.filter(j=>j.kind==='批卷');return a.length?'<div class="card top"><div class="spread"><h2>批改进度</h2>'+btn('刷新','reload','link')+'</div>'+a.map(queueLine).join('')+'</div>':''}
const pdf=id=>'<a class="btn" href="/api/paper/'+id+'/pdf" download>'+icon('down')+' 试卷 PDF</a>'
function stem(x){let i=0;return esc(x.stem).replace(/\[([^\]]+)\]/g,(_,s)=>'<u>'+s+'</u><sup>'+alphabet[i++]+'</sup>')}
function question(x,review=false){
 let n=x.id,v=review?x.value:values[n],options=x.opts
 let result='<div class="q" id="q'+n+'"><div class="en">'+n+'. '+stem(x)+'</div>'
 if(options.length)result+='<div class="choices">'+options.map((o,i)=>'<button '+(review?'disabled':'')+' class="opt '+(review&&alphabet[i]===x.ans?'good':v===alphabet[i]?(review?'bad':'sel'):'')+'" data-do="choice" data-v="'+n+'-'+alphabet[i]+'"><b>'+alphabet[i]+'</b>'+esc(o)+'</button>').join('')+'</div>'
 else if(!review)result+='<textarea data-id="'+n+'" class="top" rows="'+(x.type==='essay'?10:2)+'" placeholder="'+({fix:'错误字母 + 正确形式，例如 A goes',translate:'写出英文译句',essay:'写下至少 120 个英文单词'})[x.type]+'">'+esc(v)+'</textarea>'
 if(review)result+='<div class="feedback '+(x.score===x.pts?'good':'bad')+'"><strong>'+x.score+' / '+x.pts+' 分　'+esc(x.tag)+'</strong><div class="answer">你的答案　'+esc(v||'未答')+'</div>'+(x.ans?'<div>参考答案　'+esc(x.ans)+'</div>':'')+'<div>'+esc(x.comment)+'</div></div>'
 return result+'</div>'
}
export function sections(p,review=false){
 return p.map(s=>'<div class="card top"><div class="spread bottom"><h2>'+esc(s.name)+' '+esc(s.subtitle)+'</h2>'+tag(s.items.length+' 题 × '+s.items[0].pts+' 分')+'</div>'+(s.text?'<div class="en">'+esc(s.text)+'</div>':'')+(s.targets?'<details class="top"><summary>本篇复习词</summary><div class="tagline top">'+s.targets.filter(w=>(s.text.toLowerCase().match(/[a-z'-]+/g)||[]).includes(w)).map(w=>tag(w)).join('')+'</div></details>':'')+s.items.map(x=>question(x,review)).join('')+'</div>').join('')
}
export function review(r){
 return '<div class="score">'+r.score+' / '+(r.total||150)+' 分</div><div class="tagline top">'+Object.entries(r.parts).map(([k,v])=>tag(k+' '+v.join('/'),v[0]===v[1]?'':'warm')).join('')+'</div><p class="desc">汉译英与作文使用本机模型估分。改错定位和改法各 1 分，其他合理译法或改法可自行复核。</p>'+sections(r.paper,true)
}
export async function openPaper(id){
 current=await api('paper/'+id);values=current.draft;renderTask()
}
function renderTask(){
 let full=current.id
 page('<div class="study">'+heading(full?current.title:'专项练习',full?'每次修改自动保存。已导入的答案可在交卷前修改。':'提交后显示答案与解析。',full?pdf(full)+btn('粘贴 / 文件导入','import'):go('换专项','target'))+
 '<div class="card sticky spread"><b id="counter"></b>'+(full?'<span id="clock">120:00</span>'+btn('开始计时','timer','link'):'')+btn(full?'交卷批改':'提交练习','submit','primary')+'</div>'+(full?'<details class="card top"><summary>答题卡 · 点击题号跳转</summary><div id="jumpbar" class="answer-grid top"></div></details>':'')+sections(current.paper)+'<div class="actions top center">'+btn(full?'交卷批改':'提交练习','submit','primary')+'</div></div>')
 $('#page').oninput=e=>{if(e.target.dataset.id){values[e.target.dataset.id]=e.target.value;changed()}}
 changed(false);scrollTo(0,0)
 if(full&&localStorage.getItem('timer'+full))startClock()
}
function save(){if(current?.id)return api('draft',{id:current.id,answers:values})}
function changed(autosave=true){
 let items=current.paper.flatMap(s=>s.items),n=items.filter(x=>values[x.id]?.trim()).length
 $('#counter').innerText='已答 '+n+' / '+items.length
 if($('#jumpbar'))$('#jumpbar').innerHTML=items.map(x=>btn(x.id,'jumpQ',values[x.id]?'filled':'',x.id)).join('')
 if(current.id&&autosave){clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(e=>toast(e.message)),200)}
}
window.addEventListener('pagehide',()=>{
 if(!current?.id||!$('#counter'))return
 clearTimeout(saveTimer)
 fetch('/api/draft',{method:'POST',keepalive:true,headers:{'X-Study':'local','Content-Type':'application/json'},body:JSON.stringify({id:current.id,answers:values})}).catch(()=>{})
})
export function leavePaper(){
 clearInterval(clock);clearTimeout(saveTimer)
 if(current?.id&&$('#counter'))save().catch(e=>toast(e.message))
 current=null;$('#page').oninput=null
}
function startClock(){
 let k='timer'+current.id,end=Number(localStorage.getItem(k))||Date.now()+7200000;localStorage.setItem(k,end)
 clearInterval(clock)
 function tick(){let s=Math.max(0,Math.ceil((end-Date.now())/1000));if(!$('#clock'))return
 $('#clock').innerText=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
 if(!s){clearInterval(clock);toast('时间到，请停止作答并交卷');localStorage.removeItem(k)}}
 tick();clock=setInterval(tick,1000)
}
async function task(a){current=await api('task',a);values={};renderTask()}
export const paperActions={
 lesson:v=>jump('grammar/'+v),practice:v=>task(v==='lesson'?{idx:lesson}:{kind:v}),readTask:v=>{let [reading,idx]=v.split('-').map(Number);return task({reading,idx})},
 newPaper:async()=>{let r=await api('new',{extra:!!$('#extra')?.checked});jump('exam/'+r.id)},
 choice:v=>{let [id,opt]=v.split('-');values[id]=opt;document.querySelectorAll('#q'+id+' .opt').forEach(b=>b.classList.toggle('sel',b.dataset.v===v));changed()},
 jumpQ:v=>{let el=$('#q'+v);window.scrollTo({top:el.getBoundingClientRect().top+scrollY-100})},timer:startClock,
 import:()=>show('<h2>导入作答</h2><p class="desc">支持 UTF-8 的 TXT、CSV、JSON，或 Word 普通段落。每行一题，选择题也可按顺序连续写字母。第 71 题之后的内容均作为作文。导入将更新对应题目。</p><input class="top bottom" id="file" type="file" accept=".txt,.csv,.json,.docx"><textarea id="paste" rows="8" placeholder="1 A&#10;2 B&#10;56 I read every morning.&#10;61 C has&#10;71 My first paragraph..."></textarea><div class="actions top">'+btn('识别并填入试卷','parse','primary')+'</div>'),
 parse:async()=>{let form=new FormData();if($('#file').files[0])form.append('file',$('#file').files[0]);form.append('text',$('#paste').value);let a=await api('import',form);Object.assign(values,a);await save();hide();renderTask();toast('已填入 '+Object.keys(a).length+' 题，请核对后交卷')},
 submit:async()=>{
 if(current.id){show('<h2>确认交卷</h2><p>'+$('#counter').innerText+'。空题按 0 分计。本机将逐题批改，成绩保存到学习历史。</p>'+btn('确认交卷','confirmPaper','primary'));return}
 let r=await api('practiceSubmit',{key:current.key,answers:values});let data=await api('log/'+r.id);page('<div class="study">'+heading('练习复盘','已存入学习历史。',go('继续练习','target')+go('回到语法课','grammar/'+lesson)) +review(data.body)+'</div>');scrollTo(0,0)
 },
 confirmPaper:async()=>{let r=await api('submit',{id:current.id,answers:values});localStorage.removeItem('timer'+current.id);hide();jump('exam');toast('批改任务 #'+r.id+' 已提交，完成后可查看成绩')}
}

