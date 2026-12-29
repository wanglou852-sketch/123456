const letters='ABCDEFGHIJ'
const titles=['跑团里的最后一人','图书馆里的借物服务','一张更好用的地图','网购退货的成本','校园自行车','公园里的植物标牌','市场的日租摊位','车站的声音']
const parts=['阅读理解','完整完形','阅读判断','英译汉','选词填空','汉译英','改错','写作']
const rules={translate:[['语义完整',1],['句型和时态正确',1],['用词拼写准确',1]],essay:[['内容切题，有具体事例',8],['结构清晰，衔接顺畅',4],['语言准确，句型恰当',6],['拼写与标点',2]]}
const section=(name,items,text='',subtitle='')=>({name,items,text,subtitle})
const item=(stem,opts,ans,why,pts=2,type='pick',tag='')=>({stem,opts,ans,why,pts,type,tag})
function choice(stem,opts,key,why,pts=2,tag=''){
 const correct=opts[letters.indexOf(key)],shuffled=shuffle(opts)
 return item(stem,shuffled,letters[shuffled.indexOf(correct)],why,pts,'pick',tag)
}
const practice=(i,k)=>{
 const [name,rule,stem,opts,key,why,s,a,v,zh,en]=B.lessons[i]
 if(k==='改错')return item(s,[],a+' '+v,rule,2,'fix',name)
 if(k==='汉译英')return item(zh,[],en,rule,3,'translate',name)
 return choice(stem,opts.split('|'),key,why,1,name)
}
function make(k,index,full=false){
 const v=Math.floor(Math.random()*2)
 const material=s=>full?s:s.replace(/\((\d+)\) ____/g,(_,n)=>'('+ (+n-(k==='完整完形'?20:50))+') ____')
 if(k==='阅读理解'){
  let i=index??Math.floor(Math.random()*B.readings.length)
  const [text,qs]=B.readings[i]
  return {...section(k,qs.map(q=>choice(...q)),text),reading:i}
 }
 if(k==='完整完形')return section('完形填空',B.cl[v].map(([o,key,w])=>choice('选出最恰当的一项',o.split('|'),key,w,1)),material(B.cloze[v]))
 if(k==='阅读判断')return section(k,B.judge[v].map(([s,key,w])=>item(s,['True','False'],key,w)),B.tf[v])
 if(k==='英译汉')return section(k,sample(B.zh,5).map(q=>choice(...q)),'选择最恰当的中文译文。')
 if(k==='选词填空'){
  const bank=shuffle(B.bank[v])
  return section(k,B.gb[v].map(([_,word,why])=>item('每个词限用一次',bank,letters[bank.indexOf(word)],why,3)),B.source[v]+'\n\n'+material(B.gap[v]))
 }
 if(k==='写作'){
  const [title,prompt]=B.topics[index??Math.floor(Math.random()*B.topics.length)]
  return section(k,[item(title+'\n'+prompt,[],'','内容 8 分，结构 4 分，语言 6 分，书写 2 分。',20,'essay')],'Write a composition of at least 120 words on the following topic.')
 }
 const pool=B.lessons.map((_,i)=>practice(i,k))
 if(k==='改错')pool.push(...B.errors.map(([s,key,fix,why])=>item(s,[],key+' '+fix,why,2,'fix')))
 if(k==='汉译英')pool.push(...B.cn.map(([s,ans,why])=>item(s,[],ans,why,3,'translate')))
 return section(k,sample(pool,full&&k==='改错'?10:5),k==='改错'?'写出错误位置的字母和正确形式，例如 B going。':k==='汉译英'?'将下列句子译成英文。':'')
}
function numbered(a){
 let n=0
 for(const s of a)for(const x of s.items)x.id=++n
 return a
}
const questions=sections=>sections.flatMap(s=>s.items)
function assemble(){
 const readings=sample(B.readings.map((_,i)=>i),4).map((k,i)=>({...make('阅读理解',k),subtitle:'Passage '+(i+1)}))
 return numbered([...readings,...parts.slice(1).map(k=>make(k,null,true))])
}
function mark(x,value){
 const v=String(value||'').trim()
 if(!v)return 0
 if(x.type==='pick')return v.toUpperCase()===x.ans?x.pts:0
 if(x.type==='fix'){
  if(v[0].toUpperCase()!==x.ans[0])return 0
  const correct=x.ans.slice(2).toLowerCase(),accepted=correct.split(' 或 ')
  if(accepted.includes('which'))accepted.push('删除','删去','省略','delete','/')
  const fix=v.slice(1).replace(/^[\s.、:：,，→\-]+/,'').replace(/\.$/,'').trim().toLowerCase()
  return 1+Number(accepted.includes(fix)||fix===correct)
 }
 return null
}
function grade(sections,answers){
 const copy=structuredClone(sections)
 for(const x of questions(copy)){
  x.value=answers[x.id]||''
  x.score=mark(x,x.value)
 }
 return {sections:copy}
}
function totals(body){
 const tally={},manual=[]
 let score=0,total=0,judged=0
 for(const s of body.sections){
  const t=tally[s.name]??=[0,0,0]
  for(const x of s.items){
   total+=x.pts;t[1]+=x.pts
   if(x.score===null){manual.push(x);t[2]+=x.pts}
   else{score+=x.score;judged+=x.pts;t[0]+=x.score}
  }
 }
 return {score,total,judged,tally,manual}
}
function badgeFor(log){
 if(!log.body.sections)return ''
 const t=totals(log.body)
 return t.manual.length?tag('待自评','warm'):tag(t.score+' / '+t.total+' 分')
}
const stem=x=>{let i=0;return esc(x.stem).replace(/\[([^\]]+)\]/g,(_,s)=>'<u>'+s+'</u><sup>'+letters[i++]+'</sup>')}
const wc=s=>(s.match(/[a-zA-Z]+(?:[-’'][a-zA-Z]+)*/g)||[]).length
function questionHtml(x,answers){
 const review=!answers,n=x.id,v=review?x.value:answers[n]||''
 let html='<div class="q" id="'+(review?'r':'q')+n+'"><div class="en">'+n+'. '+stem(x)+'</div>'
 if(x.opts.length){
  html+='<div class="choices">'+x.opts.map((o,i)=>'<button '+(review?'disabled':'data-do="choice" data-v="'+n+'-'+letters[i]+'"')+' class="opt '+(review&&letters[i]===x.ans?'good':v===letters[i]?(review?'bad':'sel'):'')+'"><b>'+letters[i]+'</b>'+esc(o)+'</button>').join('')+'</div>'
 }else if(!review){
  const essay=x.type==='essay'
  html+='<textarea class="top" maxlength="8000" rows="'+(essay?10:2)+'" data-id="'+n+'" placeholder="'+(essay?'至少写 120 个英文单词':x.type==='fix'?'错误位置的字母 + 正确形式，例如 C has':'写出英文译句')+'">'+esc(v)+'</textarea>'+(essay?'<small id="wc">'+wc(v)+' / 120 词</small>':'')
 }
 if(review){
  html+='<div class="feedback '+(x.score===null?'rule':x.score===x.pts?'good':'bad')+'"><b>'+(x.score===null?'待自评':esc(x.score)+' / '+x.pts+' 分')+'　'+esc(x.tag)+'</b><div class="answer">你的作答　'+esc(v||'未答')+'</div>'+(x.ans?'<div>参考答案　'+esc(x.ans)+'</div>':'')+'<div>'+esc(x.why)+'</div>'+(x.breakdown?'<small>'+rules[x.type].map(([k],j)=>k+' '+Number(x.breakdown[j])).join(' · ')+'</small>':'')+'</div>'
 }
 return html+'</div>'
}
function sectionHtml(s,answers){
 return '<section class="card top"><div class="spread bottom"><h2>'+esc(s.name)+'　'+esc(s.subtitle)+'</h2>'+tag(s.items.length+' 题 × '+s.items[0].pts+' 分')+'</div><div class="en">'+esc(s.text)+'</div>'+s.items.map(x=>questionHtml(x,answers)).join('')+'</section>'
}
function selfPanel(id,items){
 return '<section class="card top"><h2>对照参考答案自评</h2><p class="desc">译法可以不同。按每个得分点选分，保存后才会计入总分。可从学习历史继续。</p>'+
 items.map(x=>'<div class="line"><b>'+x.id+'. '+esc(x.stem)+'</b><div class="en top">'+esc(x.value)+'</div>'+(x.type==='essay'?'<p>正文 '+wc(x.value)+' 词 · 要求至少 120 词</p>':'<div class="rule top">参考译文　'+esc(x.ans)+'<br>'+esc(x.why)+'</div>')+
  rules[x.type].map(([title,max],i)=>'<label class="spread top"><span>'+title+'</span><select aria-label="第'+x.id+'题 '+title+'" id="point'+x.id+'-'+i+'"><option value="">选分</option>'+Array.from({length:max+1},(_,k)=>'<option value="'+k+'">'+k+' / '+max+'</option>').join('')+'</select></label>').join('')+'</div>').join('')+btn('保存自评并合计','selfScore','primary top',id)+'</section>'
}
function resultHtml(log){
 const body=log.body,{score,total,judged,tally,manual}=totals(body)
 return '<div class="score">'+(manual.length?(judged?'已核分　'+score+' / '+judged+' 分':'待自评 · 共 '+total+' 分'):'合计　'+score+' / '+total+' 分')+'</div>'+
 '<div class="tagline top">'+Object.entries(tally).map(([k,[a,b,p]])=>tag(k+' '+(p?'待自评':a+'/'+b),a===b?'':'warm')).join('')+'</div><p class="desc">'+(manual.length?'尚有 '+(total-judged)+' 分待自评。':'')+'空题按 0 分计。改错按定位和改法各 1 分，合理的其他改法请自行复核。</p>'+
 (manual.length?selfPanel(log.id,manual):'')+body.sections.map(s=>sectionHtml(s,null)).join('')
}
async function selfScore(id){
 const log=structuredClone(state.records[id])
 for(const x of totals(log.body).manual){
  x.breakdown=rules[x.type].map(([label,max],j)=>{
   const select=$('#point'+x.id+'-'+j)
   if(!select.value||+select.value>max){select.focus();throw Error('请给“'+label+'”选分')}
   return +select.value
  })
  x.score=x.breakdown.reduce((a,b)=>a+b,0)
 }
 await commit([['records',log.id,log]])
 renderResult(log)
}
function renderResult(log){
 page('<div class="study">'+heading(esc(log.name),stamp(log.at),go('学习历史','history')+go('继续练习',log.kind==='模考'?'exam':log.kind==='写作'?'write':'target','primary'))+resultHtml(log)+'</div>')
 scrollTo(0,0)
}
let current=null,clock=null
function leaveTest(){clearInterval(clock);current=null;$('#page').oninput=null;$('#printout').innerHTML=''}
function saveAnswer(){
 if(!current?.full)return
 commit([['papers',current.id,current]]).catch(e=>toast(e.message))
}
function changed(){
 let a=current.answers,qs=questions(current.sections)
 $('#counter').textContent='已答 '+qs.filter(x=>a[x.id]?.trim()).length+' / '+qs.length
 if($('#jumpbar'))$('#jumpbar').innerHTML=qs.map(x=>btn(x.id,'jumpQ',a[x.id]?.trim()?'filled':'',x.id)).join('')
}
function timer(){
 if(!current.end){current.end=Date.now()+7200000;saveAnswer()}
 clearInterval(clock)
 const tick=()=>{
  let seconds=Math.max(0,Math.ceil((current.end-Date.now())/1000))
  $('#clock').innerText=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  if(seconds===0){clearInterval(clock);toast('时间到，请停止作答并交卷')}
 }
 clock=setInterval(tick,1000);tick()
}
function startTask(t){
 clearInterval(clock)
 current=t
 const full=t.full
 page('<div class="study">'+heading(esc(t.title),full?'作答自动保存在本机。可选择打印窗口中的“另存为 PDF”。':'交卷后显示解析。汉译英按参考译文自评。',full?btn('打印空卷 / PDF','print')+btn('导入答案','import'):go('换专项','target'))+
 '<div class="card sticky spread"><b id="counter"></b>'+(full?'<span id="clock">120:00</span>'+btn('开始计时','timer','link'):'')+btn(full?'交卷':'提交练习','submit','primary')+'</div>'+(full?'<details class="card top"><summary>答题卡 · 点击题号跳转</summary><div id="jumpbar" class="answer-grid top"></div></details>':'')+
 t.sections.map(s=>sectionHtml(s,t.answers)).join('')+'<div class="actions top center">'+btn(full?'交卷':'提交练习','submit','primary')+'</div></div>')
 $('#page').oninput=e=>{const n=e.target.dataset.id;if(n){t.answers[n]=e.target.value;if($('#wc')&&n==='71')$('#wc').textContent=wc(e.target.value)+' / 120 词';changed();saveAnswer()}}
 changed();scrollTo(0,0)
 if(full){printPrep(t);if(t.end)timer()}
}
async function submitTest(){
 const t=current
 if(t.full&&!confirm($('#counter').textContent+'。空题计 0 分。确认交卷？'))return
 const data=grade(t.sections,t.answers)
 if(t.full)data.paper=t.id
 if(Number.isInteger(t.lesson))data.lesson=t.lesson
 const log=event(t.full?'模考':'专项',t.title,data)
 const changes=[log]
 if(t.full)changes.push(['papers',t.id,{...t,result:log[1]}])
 await commit(changes)
 leaveTest()
 jump('result/'+log[1])
}
function printPrep(t){
 const out=$('#printout')
 out.innerHTML=t.sections.map((s,k)=>{
 const title=k?'':'<h1>河南专升本公共英语模拟试卷</h1><p>'+esc(t.title)+'　　考试时间 120 分钟　　满分 150 分　　姓名 __________</p>'
 const text=s.name==='完形填空'?s.text.replace(/\n\n/g,'\n'):s.text
 const bank=s.name==='选词填空'
 return '<article class="'+(s.name==='汉译英'?'join':'')+'">'+title+'<h2>'+esc(s.name)+' '+esc(s.subtitle)+'　　'+s.items.length+' × '+s.items[0].pts+' 分</h2><div class="pass">'+esc(text)+'</div>'+
 (bank?'<div class="wordbank">'+s.items[0].opts.map((o,i)=>'<span>'+letters[i]+'. '+esc(o)+'</span>').join('')+'</div><p>51. ____　52. ____　53. ____　54. ____　55. ____</p>':
 s.items.map(x=>{
 const cl=s.name==='完形填空'
 return '<div class="item '+(cl?'cloze':'')+'"><b>'+x.id+'. </b>'+(cl?'':stem(x))+
 (x.opts.length?'<div class="options '+(cl?'four':s.name==='英译汉'||Math.max(...x.opts.map(z=>z.length))>52?'single':'')+'">'+x.opts.map((o,i)=>'<span>'+letters[i]+'. '+esc(o)+'</span>').join('')+'</div>':'<div class="blank"></div>'.repeat(x.type==='essay'?20:x.type==='translate'?2:1))+'</div>'
 }).join(''))+'</article>'
 }).join('')
}
function parseAnswers(text){
 const result={};let idx=1,writing=false
 for(let row of text.trim().split(/\r?\n/)){
  if(writing){result[71]+='\n'+row;continue}
  row=row.trim();if(!row)continue
  const match=row.match(/^(\d{1,2}|作文)[、.)）:：,\s]*(.*)$/)
  if(match){
   idx=match[1]==='作文'?71:Number(match[1]);row=match[2].trim()
   if(idx<1||idx>71)throw Error('题号应为 1 到 71')
   if(idx>=56){writing=idx===71;result[idx++]=row;continue}
  }
  for(const x of row.toUpperCase().replace(/[\s,，]/g,'')){
   if(idx>55||!(idx<=40?'ABCD':idx<=45?'AB':idx<=50?'ABCD':letters).includes(x))throw Error('请检查第 '+idx+' 题。带题号时，请每行只填一题。')
   result[idx++]=x
  }
 }
 if(!Object.keys(result).length)throw Error('没有识别到答案')
 return result
}
const examActions={
 selfScore,timer,submit:submitTest,
 newPaper:async()=>{
  const t={id:nextId(),full:true,title:'模拟卷 '+String(allPapers().length+1).padStart(2,'0'),at:now(),sections:assemble(),answers:{}}
  await commit([['papers',t.id,t]]);jump('exam/'+t.id)
 },
 choice:v=>{const [n,letter]=v.split('-');current.answers[n]=letter
 document.querySelectorAll('#q'+n+' .opt').forEach(b=>b.classList.toggle('sel',b.dataset.v===v));changed();saveAnswer()},
 jumpQ:n=>{const el=$('#q'+n);window.scrollTo({top:el.getBoundingClientRect().top+scrollY-100})},
 print:()=>window.print(),
 import:()=>show('<h2>导入答案</h2><p>可粘贴文本或上传 UTF-8 的 TXT、CSV 文件。选择题可连续填写字母，带题号时请一行一题。作文写在最后。</p><input type="file" class="top bottom" id="answerFile" accept=".txt,.csv"><textarea id="paste" rows="7" placeholder="1 A&#10;2 C&#10;56 I read every day.&#10;61 B goes&#10;71 My first paragraph..."></textarea>'+btn('填入试卷','parse','primary top')),
 parse:async()=>{const f=$('#answerFile').files[0],v=parseAnswers(f?await f.text():$('#paste').value);Object.assign(current.answers,v);saveAnswer();hide();startTask(current);toast('已填入 '+Object.keys(v).length+' 题，请核对后交卷')}
}

