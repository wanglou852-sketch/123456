import {$,esc,btn,icon,line,dateKey,show,hide,toast} from './ui.js'

// Align insertions and omissions so a single missing letter doesn't paint the whole word red.
export function spellingDiff(value,word){
 const a=(value||'').trim().toLowerCase().replace(/\s+/g,' ').slice(0,100),b=word
 const d=Array.from({length:a.length+1},(_,i)=>[i])
 for(let j=1;j<=b.length;j++)d[0][j]=j
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]))
 }
 let i=a.length,j=b.length,top='',bottom=''
 const paint=(x,bad)=>bad?'<mark>'+esc(x||'·')+'</mark>':esc(x)
 while(i||j){
  const n=d[i][j]
  let x='',y=''
  if(i&&j&&n===d[i-1][j-1]+Number(a[i-1]!==b[j-1])){x=a[--i];y=b[--j]}
  else if(i&&n===d[i-1][j]+1)x=a[--i]
  else y=b[--j]
  top=paint(x,x!==y)+top
  bottom=paint(y,x!==y)+bottom
 }
 return `<div class="v-diff"><small>你的拼写</small><code>${top}</code><small>正确拼写</small><code>${bottom}</code></div>`
}

// Share the same controls and filtered drills across SQLite and the offline browser.
export function makeWordKit(env,ui){
 const {kit,customize,mix}=env
 const confusing=w=>Object.entries(mix()[w]||{}).sort((a,b)=>b[1]-a[1])
 let index
 let filter='star',matches=[],pageIndex=0
 const title={star:'收藏',mix:'易混词',held:'待重问',wrong:'错词',today:'今日新学',due:'到期',notes:'笔记',core:'真题必背',phrase:'词组'}
 const isStar=w=>kit().star?.includes(w)
 const star=w=>btn(isStar(w)?'★ 已收藏':'☆ 收藏','wordStar','link v-star'+(isStar(w)?' active':''),w)
 function wordPrefs(){
  const {gap=3,auto,exam}=kit()
  show(`<div class="v-config"><h2>背词设置</h2><p class="desc">第一步选“不认识”立即换词。间隔只计算不同的单词。</p>
   <label>新跳过的词隔多久重问<select id="v-interval">${[2,3,5].map(n=>'<option '+(n===gap?'selected':'')+' value="'+n+'">隔 '+n+' 个词</option>').join('')}</select></label>
   <label>看到英文时自动发音<input type="checkbox" id="v-auto" ${auto?'checked':''}></label>
   <label>英文使用试卷字体 Times New Roman<input type="checkbox" id="v-exam" ${exam?'checked':''}></label>
   <p class="muted">A–D 或 1–4 选答案，0 不认识，P 发音，空格显示释义，1–3 自评，Enter 继续。</p>
   <div class="actions top">${btn('保存设置','saveWordPrefs','primary')}</div></div>`)
 }
 async function saveWordPrefs(){
  await customize({op:'preferences',gap:+$('#v-interval').value,auto:$('#v-auto').checked,exam:$('#v-exam').checked})
  hide();ui.redraw();toast('设置已保存。已跳过的词沿用原有间隔。')
 }
 function wordNote(w){
  show(`<h2>我的笔记</h2><p class="desc">随这张词卡保存，核对答案时显示。</p>
   <textarea maxlength="500" rows="5" id="v-note" class="top bottom" placeholder="写下易混词、搭配或自己的例句">${esc(kit().notes?.[w])}</textarea>
   <div class="actions">${btn('保存笔记','saveWordNote','primary',w)}${btn('取消','closeWordNote')}</div>`)
 }
 function closeWordNote(){
  if($('#v-source'))return
  if($('#v-note')?.dataset.back)myBook(filter)
  else hide()
 }
 async function saveWordNote(w){
  await customize({op:'note',w,note:$('#v-note').value})
  closeWordNote();ui.redraw()
 }
 async function wordStar(w){
  await customize({op:isStar(w)?'remove':'add',words:[w]})
  for(const node of document.querySelectorAll('[data-do=wordStar]')){
   if(node.dataset.v===w)node.outerHTML=star(w)
  }
  if($('#modal').open&&$('#v-source'))renderBook(pageIndex)
 }
 function myBook(tab){
  index??=new Map(ui.list().map(x=>[x.w,x]))
  if(Object.hasOwn(title,tab))filter=tab
  show(`<div class="v-library"><div class="spread"><h2>我的词本</h2><div class="actions">${btn('批量收藏','importStars','link')}${btn(icon('down')+' 导出 CSV','exportWords','link')}</div></div>
   <p class="desc">每组随机练最多 10 词。加练保留原背诵进度，答错加入错词本。</p>
   <div class="v-filters"><select id="v-source" aria-label="选择词单">${Object.entries(title).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select>
    <input id="v-find" placeholder="搜索英文、中文或笔记" aria-label="词本搜索"></div>
   <div id="v-booklist"></div></div>`)
  $('#v-source').onchange=e=>{filter=e.target.value;$('#v-find').value='';renderBook(0)}
  $('#v-find').oninput=()=>renderBook(0)
  renderBook(0)
 }
 function renderBook(n){
  const cards=env.cards(),queue=env.held(),notes=kit().notes||{},set=new Set(kit().star)
  const today=dateKey(new Date()),term=$('#v-find').value.trim().toLowerCase()
  const accept={
   star:x=>set.has(x.w),mix:x=>mix()[x.w],held:x=>queue[x.w],wrong:x=>cards[x.w]?.wrong,
   today:x=>cards[x.w]?.learned&&dateKey(new Date(cards[x.w].learned*1000))===today,
   due:x=>cards[x.w]?.due&&!cards[x.w].steps?.length&&cards[x.w].due<=Date.now()/1000,
   notes:x=>notes[x.w],core:x=>!x.phrase&&x.freq&&x.level==='必背',phrase:x=>x.phrase
  }[filter]
  matches=ui.list().filter(x=>accept(x)&&(!term||[x.w,x.zh,notes[x.w]||'',...Object.keys(mix()[x.w]||{})].some(v=>v.toLowerCase().includes(term))))
  if(filter==='wrong')matches.sort((a,b)=>cards[b.w].misses-cards[a.w].misses)
  if(filter==='mix')matches.sort((a,b)=>confusing(b.w)[0][1]-confusing(a.w)[0][1])
  const size=12,count=matches.length,gaps=matches.filter(x=>ui.examples().has(x.w)).length
  n=pageIndex=Math.max(0,Math.min(n,Math.ceil(count/size)-1))
  const tools=Object.entries(ui.drills).filter(([k])=>(k!=='gap'||gaps)&&(k!=='mix'||filter==='mix')).map(([k,v])=>
   btn(v+(k==='gap'?' · '+gaps:''),'wordDrill',k===(filter==='mix'?'mix':'pick')?'primary':'',k)).join('')
  const pager=`<div class="spread top"><small>共 ${count} 个词条</small><div class="actions">${n?btn('上一页','bookPage','link',n-1):''}${(n+1)*size<count?btn('下一页','bookPage','link',n+1):''}</div></div>`
  const empty=filter==='star'&&!term?'在词卡上点「☆ 收藏」，或点右上角「批量收藏」添加词条。':'暂无符合条件的词条。'
  $('#v-booklist').innerHTML=count?'<div class="actions top">'+tools+'</div>'+pager+matches.slice(n*size,(n+1)*size).map(x=>{
   const slot=queue[x.w],status=slot?' · '+(slot.gap>slot.seen.length?'再隔 '+(slot.gap-slot.seen.length)+' 词':'可重问'):''
   const comparison=filter==='mix'?confusing(x.w).map(([other,n])=>`<div class="v-pair">误选 ${n} 次　<b>${esc(ui.display(other))}</b>　${esc(index.get(other).brief)}</div>`).join(''):''
   return line(esc(ui.display(x.w))+' <small>'+esc(x.pos)+status+'</small>',esc(x.zh)+comparison+(notes[x.w]?'<div class="v-note">'+esc(notes[x.w])+'</div>':''),
    '<div class="actions">'+btn('笔记','bookNote','link',x.w)+star(x.w)+'</div>')
  }).join(''):'<p class="rule top">'+empty+'</p>'
 }
 function wordDrill(type){
  if(!Object.hasOwn(ui.drills,type))return
  if(type==='audio'&&!env.audio&&!window.speechSynthesis?.getVoices().some(v=>v.localService&&/^en[-_]/i.test(v.lang))){
   return toast('本机没有可用的英语语音。安装系统英语语音后可听音辨义。')
  }
  const list=matches.filter(x=>type!=='gap'||ui.examples().has(x.w))
  if(!list.length)return toast('当前筛选没有可练习的词')
  for(let i=0;i<Math.min(10,list.length);i++){
   const j=i+Math.floor(Math.random()*(list.length-i));[list[i],list[j]]=[list[j],list[i]]
  }
  let items=list.slice(0,10)
  if(type==='mix'){
   // Vary which member is tested, and never show the same pair twice in a set.
   const used=new Set()
   items=[]
   for(const x of list){
    const pair=confusing(x.w).map(([w])=>index.get(w)).find(y=>!used.has(y.w))
    if(!pair||used.has(x.w))continue
    used.add(pair.w);used.add(x.w)
    items.push(Math.random()<.5?{...x,mate:pair}:{...pair,mate:x})
    if(items.length===10)break
   }
  }
  hide();ui.practice(items,type)
 }
 function importStars(){
  show(`<h2>批量收藏</h2><p class="desc">每行一个单词或词组，也可以用逗号分隔。只收藏本地词库已有的词条。</p>
   <textarea rows="6" id="v-paste" class="top bottom" placeholder="people&#10;according to"></textarea>
   <div class="actions">${btn('加入收藏','addStars','primary')}${btn('返回我的词本','myBook','','star')}</div><div id="v-missing"></div>`)
 }
 async function addStars(){
  const items=[...new Set($('#v-paste').value.toLowerCase().split(/[\r\n,，;；]+/).map(w=>w.trim().replace(/\s+/g,' ')).filter(Boolean))]
  if(!items.length)return toast('请先输入单词或词组')
  const valid=new Set(ui.list().map(x=>x.w))
  const words=items.filter(w=>valid.has(w)&&!isStar(w)),missing=items.filter(w=>!valid.has(w))
  if(words.length)await customize({op:'add',words})
  ui.redraw()
  const summary='新增 '+words.length+' 个，已收藏 '+(items.length-words.length-missing.length)+' 个'
  if(!missing.length){myBook('star');toast(summary);return}
  $('#v-paste').value=missing.join('\n')
  $('#v-missing').textContent=summary+'。上框剩余 '+missing.length+' 个未匹配的词条。'
 }
 function exportWords(){
  if(!matches.length)return toast('当前词单为空')
  const rows=[['英文','词性','释义','真题频次','累计失误','常混词及次数','笔记'],...matches.map(x=>[x.w,x.pos,x.zh,x.freq,env.cards()[x.w]?.misses||0,confusing(x.w).map(([o,n])=>o+' × '+n).join('；'),kit().notes?.[x.w]||''])]
  const field=v=>'"'+String(v??'').replace(/^\s*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(field).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download='逐分英语-'+title[filter]+'-'+dateKey(new Date())+'.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 return {star,actions:{myBook,wordPrefs,saveWordPrefs,wordStar,wordNote,saveWordNote,closeWordNote,wordDrill,importStars,addStars,exportWords,
  bookNote:w=>{wordNote(w);$('#v-note').dataset.back='1'},bookPage:n=>{renderBook(+n);$('#modal').scrollTop=0}}}
}
