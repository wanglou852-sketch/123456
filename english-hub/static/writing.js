import {$,esc,icon,btn,go,tag,bar,heading,page,show,hide,stamp,tabs,api,state as S,refresh,jump,line,toast} from './ui.js'
export function write(tab='coach'){
 let info=S.info,w=S.s.essay
 page(heading('翻译与写作','按句构思，写完一篇后再换题。'+(tab==='coach'?'本机模型的点评和评分供练习参考。':''))+tabs({coach:'逐句写作',translate:'翻译句型',model:'作文模板与范文'},tab,'writeTab')+'<div id="writing"></div>')
 if(tab!=='coach'){
 let pages=info.notes.replace(/<div[^>]*><\/div>/g,'').split(/^## 第 \d 页　/m).slice(1)
 const format=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/^### /gm,'').replace(/^\s*---\s*$/gm,'').replace(/<!--.*?-->/g,'')
 $('#writing').innerHTML='<div class="study">'+(tab==='translate'?pages.slice(0,2):pages.slice(2)).map(p=>{
 let [title,...lines]=p.split('\n')
 return '<div class="card bottom"><h2>'+esc(title)+'</h2>'+lines.join('\n').split(tab==='translate'?/(?=^\*\*\d\d　)/m:/(?=^### )/m).filter(s=>s.trim()).map(x=>{
 let [a,...b]=x.trim().split('\n')
 return '<details class="line"><summary>'+format(a)+'</summary><div class="answer top">'+format(b.join('\n').trim())+'</div></details>'
 }).join('')+'</div>'}).join('')+'</div>';return
 }
 if(w.idx===undefined||tab==='choose'){
 $('#writing').innerHTML='<div class="grid">'+info.topics.map(([topic,prompt],i)=>'<div class="card">'+tag('写作 '+String(i+1).padStart(2,'0'))+'<h2 class="top">'+esc(topic)+'</h2><p class="desc bottom">'+esc(prompt)+'</p>'+btn('开始写作 '+icon('arrow'),'startEssay','link',i)+'</div>').join('')+'</div>';return
 }
 const [title,prompt,start]=info.topics[w.idx],n=w.turns.length,full=w.turns.map(t=>t.text).join(' '),wc=(full.match(/[a-z]+(?:'[a-z]+)?/ig)||[]).length
 $('#writing').innerHTML='<div class="split"><div><div class="card"><div class="spread bottom">'+tag('第 '+(w.idx+1)+' 题')+btn('换个题目','changeEssay','link')+'</div><h2>'+esc(title)+'</h2><p>'+esc(prompt)+'</p><hr>'+
 (w.done?'<div class="score">'+w.score+' / 20 分</div><p>'+esc(w.comment)+'</p>'+btn('再写一篇','changeEssay','primary'):('<div class="rule"><b>第 '+(n+1)+' 步</b>　'+esc(info.guides[Math.min(5,n)])+'<br>'+esc(n?w.turns.at(-1).next:'开头提示　'+start)+'</div><textarea class="top" id="sentence" rows="5" placeholder="只写 1–2 句英文，先把意思说清楚。"></textarea><div class="spread top">'+btn('点评并继续 '+icon('arrow'),'sentence','primary')+(n?btn('完成并估分','finishEssay'):'')+'</div>'))+'</div>'+
 w.turns.slice().reverse().map((t,i)=>'<div class="card top">'+tag('第 '+(n-i)+' 步 · 本地点评')+'<p class="en">'+esc(t.text)+'</p><p>'+esc(t.comment)+'</p><div class="rule">参考改写　'+esc(t.revision)+'</div></div>').join('')+'</div>'+
 '<div><div class="card"><div class="spread bottom"><h2>我的原稿</h2><small>'+wc+' / 120 词</small></div>'+bar(wc/1.2)+'<p class="en top">'+(esc(full)||'你的句子会按顺序保存在这里。')+'</p></div><div class="card top"><h2>交卷前检查</h2><p class="desc">明确回应题目，给一个有动作和结果的例子，结尾回扣观点。检查主谓一致、时态、拼写和标点。</p>'+go('看看作文模板','write/model','link')+'</div></div></div>'
}
export const writingActions={writeTab:v=>jump('write/'+v),changeEssay:()=>{if(!S.s.essay.done&&S.s.essay.turns?.length&&!confirm('换题后将开始新稿，旧句子可在学习历史中查看。'))return;S.s.essay={};write()},
startEssay:async v=>{await api('essay',{idx:+v});await refresh();write()},
sentence:async()=>{let text=$('#sentence').value;S.s.essay=await api('sentence',{text});write()},
finishEssay:async()=>{if($('#sentence').value.trim()){toast('请先提交输入框里的句子');return}S.s.essay=await api('finishEssay',{});write()}}

