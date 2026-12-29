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
export function studyGroup(list,cards,held,isDue,limit=10){
 const ordinary=list.filter(x=>!held[x.w])
 const pending=ordinary.filter(x=>cards[x.w]?.steps?.length).sort((a,b)=>cards[b.w].seen-cards[a.w].seen)
 const due=ordinary.filter(x=>isDue(cards[x.w])).sort((a,b)=>cards[a.w].due-cards[b.w].due)
 const fresh=ordinary.filter(x=>!cards[x.w]?.learned&&!cards[x.w]?.due&&!cards[x.w]?.steps?.length)
 // Reserve 3, 5 or 7 of ten places for reviews as the backlog grows.
 const reviews=due.length>=20?7:due.length>=10?5:3
 const group=pending.slice(0,limit)
 let i=0,j=0
 for(let k=0;group.length<limit&&(i<due.length||j<fresh.length);k++){
  const review=Math.ceil((k+1)*reviews/10)>Math.ceil(k*reviews/10)
  group.push(i<due.length&&(review||j===fresh.length)?due[i++]:fresh[j++])
 }
 return group
}
