// Shared by the local server UI and the standalone file. Order survives JSON key sorting.
export const retryGap=5
export const retryOrder=q=>Object.keys(q).sort((a,b)=>q[a].at-q[b].at)
export function retryHead(q){
 const w=retryOrder(q)[0]
 return w&&q[w].seen.length>=retryGap&&!q[w].interleave?w:null
}
export function retryLabel(slot){
 const left=Math.max(0,retryGap-slot.seen.length)
 if(left)return '还差 '+left+' 个不同词条'
 return slot.interleave?'间隔 1 个普通词':'已满 5 个，按顺序回炉'
}
export const stages=['pick','reverse','gap']
export const trainingPath=(card,held)=>held?['reverse','pick','gap']:card?.learned?stages:['intro',...stages]
export const dueCard=(c,ts)=>!!c?.due&&!c.steps?.length&&c.status!=='待回炉'&&c.due<=ts
const daysAgo=(when,ts)=>Math.max(0,(ts-when)/86400)
export function reviewRisk(c,ts){
 const lag=daysAgo(c.due,ts)
 return lag*12+100-(c.strength||0)+Math.min(25,(c.misses||0)*4)+(c.wrong?24:0)
}
export function dailyStats(cards,queue,goal,ts=Math.floor(Date.now()/1000)){
 const values=Object.values(cards)
 const today=new Date(ts*1000);today.setHours(0,0,0,0)
 const start=+today/1000
 const reviews=values.filter(c=>c.lastReview>=start).length
 const fresh=values.filter(c=>c.credited>=start).length
 const due=values.filter(c=>dueCard(c,ts)).length
 const soon=values.filter(c=>c.due>ts&&c.due<=ts+86400&&!c.steps?.length).length
 const mastered=values.filter(c=>c.status==='已掌握').length
 const pending=Object.keys(queue).length
 // Keep today's quota reduced after clearing the backlog. One review counts once.
 const load=values.filter(c=>c.lastReview>=start||dueCard(c,ts)||queue[c.w]).length
 const limit=Math.max(0,goal-Math.ceil(Math.max(0,load-goal)/2))
 return {fresh,reviews,due,soon,mastered,pending,goal,limit,left:Math.max(0,limit-fresh)}
}
export function studyGroup(list,cards,held,left,ts=Math.floor(Date.now()/1000),limit=10){
 const pool=list.filter(x=>!held[x.w])
 const pending=pool.filter(x=>cards[x.w]?.steps?.length).sort((a,b)=>cards[b.w].seen-cards[a.w].seen)
 const due=pool.filter(x=>dueCard(cards[x.w],ts)).sort((a,b)=>reviewRisk(cards[b.w],ts)-reviewRisk(cards[a.w],ts))
 const fresh=pool.filter(x=>!cards[x.w]?.credited&&!cards[x.w]?.due&&!cards[x.w]?.steps?.length)
 const open=pending.filter(x=>!cards[x.w].credited).length
 return pending.concat(due,fresh.slice(0,Math.max(0,left-open))).slice(0,limit)
}
