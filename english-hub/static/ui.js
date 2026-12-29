export const $=s=>document.querySelector(s)
export const esc=(s='')=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icons={
home:'M3 10L12 3l9 7v10H3ZM9 20v-7h6v7',
book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
test:'M5 4h14v17H5ZM9 2h6v4H9ZM8 13l3 3 5-6',
grammar:'M3 4h18v13H3zM7 9h10M7 13h5M12 17v4M8 21h8',
target:'M20 10a8.5 8.5 0 1 1-6-6M16 10a4.5 4.5 0 1 1-3-2M12 12l8-8M17 4v3h4',
read:'M5 3h14v18H5ZM9 8h6M9 12h6M9 16h3',
write:'M4 17L18 3l3 3L7 20l-4 1zM15 6l3 3M12 21h9',
exam:'M4 3h11l5 5v13H4zM15 3v6h5M8 12h8M8 16h6',
history:'M3 12a9 9 0 1 0 2-6L3 9m0-5v5h5M12 7v5l4 2',
plan:'M11 3q0 8 8 8-8 0-8 9 0-9-9-9 9 0 9-8ZM19 2v5M16.5 4.5h5M19 16v5M16.5 18.5h5',
arrow:'M4 12h16M14 6l6 6-6 6',flag:'M5 21V3q4-2 8 0t7 0v10q-3 2-7 0t-8 0',sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',check:'M4 13l5 5L20 6',down:'M12 3v13M7 11l5 5 5-5M4 16v5h16v-5',next:'M9 5l7 7-7 7'}
export const icon=n=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(icons[n]||icons.book)+'"/></svg>'
export const box=(n,color='')=>'<div class="iconbox '+color+'">'+icon(n)+'</div>'
export const btn=(label,action,cls='',v='')=>'<button class="'+cls+'" data-do="'+action+'" data-v="'+esc(v)+'">'+label+'</button>'
export const go=(label,path,cls='')=>'<button class="'+cls+'" data-go="'+path+'">'+label+'</button>'
export const tag=(s,c='')=>'<span class="tag '+c+'">'+esc(s)+'</span>'
export const bar=n=>'<div class="bar"><i style="width:'+Math.max(0,Math.min(100,n))+'%"></i></div>'
export const heading=(name,desc='',actions='')=>'<div class="spread lead"><div><h1>'+name+'</h1><p class="desc">'+desc+'</p></div><div class="actions">'+actions+'</div></div>'
export const page=html=>$('#page').innerHTML=html
export const show=html=>{$('#box').innerHTML=html;$('#modal').showModal();$('#modal').scrollTop=0}
export const hide=()=>$('#modal').close()
export const stamp=t=>new Date(t*1000).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
export const dateKey=d=>[d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('-')
let handle
export function toast(m){let el=$('#toast');($('#modal').open?$('#modal'):document.body).append(el);el.innerText=m;el.style.display='block';clearTimeout(handle);handle=setTimeout(()=>el.style.display='none',4300)}
export async function api(path,data){
 const form=data instanceof FormData
 let r=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'X-Study':'local',...(form?{}:{'Content-Type':'application/json'})},body:form?data:JSON.stringify(data)})
 let body=await r.json();if(!r.ok)throw Error(body.error||'请确认服务已启动');return body
}
export const tabs=(items,current,action)=>'<div class="tabs">'+Object.entries(items).map(([k,s])=>btn(s,action,current==k?'sel':'',k)).join('')+'</div>'
export const state={info:{},s:{},cards:{}}
export async function refresh(){let s=state.s=await api('state');state.cards=Object.fromEntries(s.cards.map(x=>[x.w,x]));$('#status').innerHTML='<i class="lamp"></i>'+(s.model.running?'本地模型运行中':s.model.installed?'本地模型就绪':'模型未安装');return s}
export const jump=path=>{if(location.hash==='#'+path)window.dispatchEvent(new Event('hashchange'));else location.hash=path}
export function line(title,sub,button,img=''){return '<div class="line spread"><div class="row">'+img+'<div><strong>'+title+'</strong><div class="muted">'+sub+'</div></div></div>'+button+'</div>'}
export const logline=x=>line(esc(x.title),esc(x.kind)+'　'+stamp(x.at),btn('查看 '+icon('next'),'detail','link',x.id))
export function queueLine(j){
 let ready=j.status==='done'
 return line(j.kind+'　'+tag(({queued:'等待中',running:'进行中',retry:'待重试',done:'已完成'})[j.status],j.status==='retry'?'warm':''),ready?stamp(j.at):esc(j.msg)+(j.status=='retry'?' · '+stamp(j.due)+' 重试':''),ready?btn('查看','detail','',j.msg):j.status==='retry'?btn('立即重试','retry','',j.id):'')
}


