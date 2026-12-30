// One IndexedDB per local browser profile. Session-only mode is visibly marked.
const now=()=>Math.floor(Date.now()/1000)
const today=()=>dateKey(new Date())
const dateOf=t=>dateKey(new Date(t*1000))
const sample=(a,n)=>shuffle(a).slice(0,n)
function shuffle(a){
 const copy=a.slice()
 for(let i=copy.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}
 return copy
}
const wordMap=new Map(B.words.map(x=>[x.w,x]))
const vocab=B.words.filter(x=>!x.phrase)
const schema='zhufen-english-offline-v0.5'
let db,session=false
const state={cards:{},records:{},papers:{},drafts:{},options:{daily:30}}
const collections=Object.keys(state)
const logs=()=>Object.values(state.records).sort((a,b)=>b.id-a.id)
const nextId=()=>Date.now()*1000+Math.floor(Math.random()*1000)
const allPapers=()=>Object.values(state.papers).sort((a,b)=>b.id-a.id)
const goal=()=>Number(state.options.daily??30)
function event(kind,name,body){
 const id=nextId()
 return ['records',id,{id,kind,name,at:now(),body}]
}
async function loadState(){
 try{
  db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open(schema,1)
   req.onupgradeneeded=()=>collections.forEach(k=>req.result.createObjectStore(k))
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
  })
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(collections,'readonly')
   for(const name of collections){
    const c=tx.objectStore(name).openCursor()
    c.onsuccess=()=>{let row=c.result;if(row){state[name][row.key]=row.value;row.continue()}}
   }
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
  })
 }catch(err){session=true;console.warn(err)}
 $('#status').innerHTML='<i class="lamp"></i>'+(session?'临时模式 · 请备份':'离线版 · 数据备份')
 if(session){$('.sidefoot').innerHTML='临时模式 · 请手动备份';$('#page').before(Object.assign(document.createElement('div'),{className:'feedback bad',textContent:'浏览器禁止本地存储。本次进度只保留到关闭页面，请在离开前导出备份。'}))}
}
function commit(changes,replace=false){
 if(replace)for(const k of collections)state[k]={}
 for(const [tab,id,value] of changes){
  if(value===undefined)delete state[tab][id]
  else state[tab][id]=value
 }
 if(session)return Promise.resolve()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(replace?collections:[...new Set(changes.map(x=>x[0]))],'readwrite')
  tx.oncomplete=resolve
  tx.onabort=()=>reject(Error('本地写入失败，请导出备份并检查可用空间'))
  if(replace)for(const name of collections)tx.objectStore(name).clear()
  for(const [tab,id,value] of changes){
   const table=tx.objectStore(tab)
   if(value===undefined)table.delete(String(id));else table.put(value,String(id))
  }
 })
}
function downloadBackup(){
 const a=document.createElement('a')
 const url=URL.createObjectURL(new Blob([JSON.stringify({schema,date:today(),state})],{type:'application/json'}))
 a.href=url;a.download='逐分英语0.5-学习备份-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function checkBackup(raw){
 const problem=()=>{throw Error('此文件不是有效的逐分英语 0.5 备份')}
 const input=JSON.parse(raw,(k,v)=>{if(['__proto__','constructor','prototype'].includes(k))problem();return v})
 if(input?.schema!==schema)problem()
 const s=input.state,changes=[]
 for(const tab of collections){
  if(!s?.[tab]||typeof s[tab]!=='object'||Array.isArray(s[tab]))problem()
  for(const [k,x] of Object.entries(s[tab])){
   if(tab==='options'){
    const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
    if(k==='daily'){if(!Number.isInteger(x)||x<0||x>200)problem()}
    else if(k==='wordVersion'){if(![2,3].includes(x))problem()}
    else if(k==='wordQueue'){
     if(!object(x))problem()
     for(const [w,t] of Object.entries(x)){
      if(!wordMap.has(w)||![2,3,5].includes(t.gap)||!Number.isSafeInteger(t.times)||t.times<1||
         !Number.isFinite(t.at)||!Array.isArray(t.seen)||t.seen.length>t.gap||new Set(t.seen).size!==t.seen.length||
         t.seen.some(v=>v===w||!wordMap.has(v))||t.interleave!==undefined&&typeof t.interleave!=='boolean')problem()
     }
    }else if(k==='wordMix'){
     if(!object(x))problem()
     for(const [w,pairs] of Object.entries(x)){
      if(!wordMap.has(w)||!object(pairs)||!Object.keys(pairs).length||
        Object.entries(pairs).some(([o,n])=>!wordMap.has(o)||o===w||wordMap.get(o).phrase!==wordMap.get(w).phrase||!Number.isSafeInteger(n)||n<1))problem()
     }
    }else if(k==='wordKit'){
     if(!object(x)||![2,3,5,undefined].includes(x.gap)||[x.auto,x.exam].some(v=>v!==undefined&&typeof v!=='boolean')||
        !Array.isArray(x.star??[])||(x.star??[]).some(w=>!wordMap.has(w))||!object(x.notes??{})||
        Object.entries(x.notes??{}).some(([w,n])=>!wordMap.has(w)||typeof n!=='string'||n.length>500))problem()
    }else problem()
   }
   if(tab==='cards'&&(!wordMap.has(k)||x.w!==k||![x.due,x.learned,x.misses,x.streak].every(Number.isFinite)))problem()
   if(tab==='cards'&&x.steps!==undefined){
    const path=s.options.wordVersion===3?trainingPath(x,s.options.wordQueue?.[k]):null
    if(!Array.isArray(x.steps)||x.steps.length>(path?path.length-1:3)||
       x.steps.some((st,i)=>(path?st.training!==path[i]:!['pick','reverse','gap','recall'].includes(st.training))||
       !['know','forget'].includes(st.rating)||typeof st.selectedText!=='string'))problem()
   }
   if(tab==='drafts'&&(String(+k)!==k||!B.topics[+k]||typeof x!=='string'))problem()
   if(tab==='papers'||tab==='records'){
    if(!Number.isSafeInteger(x.id)||String(x.id)!==k||!Number.isFinite(x.at))problem()
    if(tab==='records'&&(!x.body||typeof x.name!=='string'||typeof x.kind!=='string'))problem()
    const parts=tab==='papers'?x.sections:x.body.sections
    if(tab==='papers'&&(!parts||!x.answers||typeof x.answers!=='object'||Object.values(x.answers).some(v=>typeof v!=='string')))problem()
    if(tab==='papers'&&x.result&&!s.records[x.result]?.body?.sections)problem()
    if(tab==='records'&&['模考','专项','写作'].includes(x.kind)&&!parts)problem()
    if(tab==='records'&&x.kind==='词量测试'&&(!Array.isArray(x.body.quiz)||x.body.quiz.some(q=>!Array.isArray(q.opts))))problem()
    if(parts!==undefined){
     if(!Array.isArray(parts)||!parts.length)problem()
     for(const sec of parts){
      if(typeof sec.text!=='string'||typeof sec.name!=='string'||!Array.isArray(sec.items)||!sec.items.length||Object.hasOwn(Object.prototype,sec.name))problem()
      for(const q of sec.items){
       if(!Number.isInteger(q.id)||q.id<1||q.id>71||![1,2,3,20].includes(q.pts)||!Array.isArray(q.opts)||typeof q.stem!=='string'||typeof q.ans!=='string')problem()
       if(!['pick','fix','essay','translate'].includes(q.type))problem()
       if(tab==='records'&&(typeof q.value!=='string'||(q.score===null?!['essay','translate'].includes(q.type):!Number.isInteger(q.score)||q.score<0||q.score>q.pts)))problem()
       if(q.breakdown&&(!['essay','translate'].includes(q.type)||!Array.isArray(q.breakdown)))problem()
      }
     }
    }
   }
   changes.push([tab,k,x])
  }
 }
 if(s.options.daily===undefined)problem()
 return changes
}
async function restore(){
 const f=$('#backupFile').files[0]
 if(!f)throw Error('请先选择 JSON 备份文件')
 if(f.size>100*1024*1024)throw Error('文件过大，请确认是本软件的备份')
 let changes
 try{changes=checkBackup(await f.text())}catch{throw Error('无法识别备份，请选择 0.5 版导出的 JSON 文件')}
 if(!confirm('导入后将替换当前浏览器中 0.5 版的进度。确认已备份当前记录并继续？'))return
 await commit(changes,true)
 await upgradeWords()
 jump('home');toast('学习进度已恢复')
}
function dataPage(){
 page(heading('数据与设置','逐分英语 0.5 轻量版　·　河南专升本公共英语')+
 '<div class="split"><div><div class="card"><h2>学习备份</h2><p class="desc">进度保存在当前浏览器。换电脑、移动文件或清理浏览器数据前，请先下载备份。直接分享原始 HTML 不会带上你的记录。</p>'+
 '<div class="rule top bottom">'+Object.keys(state.cards).length+' 条词卡　·　'+Object.keys(state.records).length+' 条记录　·　'+allPapers().length+' 套试卷</div>'+btn(icon('down')+' 下载 JSON 备份','backup','primary')+
 '<hr><h3>从备份恢复</h3><p class="desc bottom">只导入自己保存的 0.5 版备份。确认后会替换当前进度。</p><input id="backupFile" type="file" accept=".json">'+btn('导入备份','restore','top')+'</div></div>'+
 '<div><div class="card"><h2>每天计划背几个新词？</h2><div class="actions">'+[10,20,30,40,50].map(n=>btn(n+' 词','goal',n===goal()?'sel':'',n)).join('')+'</div><p class="desc top">优先复习和回炉。可在背词设置中输入 0 到 200 的新词上限。</p></div>'+
 '<div class="card top"><h2>关于轻量版</h2><p class="desc">打开网页即可离线练习。题目来自内置原创题库，模拟卷参照近年卷型。同一材料可能重复。</p><p class="desc">单词和词组参考历年真题统计，拓展词及部分音标取自 ECDICT（MIT）。考频按原始词形统计。</p></div></div></div>')
}

