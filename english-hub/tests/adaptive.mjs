// Test the actual packaged file, including the effect of inlining the JS modules.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

const hub=new URL('../',import.meta.url)
const html=readFileSync(new URL('../english-hub-lite/dist/逐分英语 0.5 轻量版.html',hub),'utf8').replaceAll('\r\n','\n')
function extract(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a)
 assert.ok(a>=0&&b>a,start)
 return html.slice(a,b)
}
const B=JSON.parse(extract('const B=',';\n').slice(8))
const shared=extract('const practiceLines =','let db,session=')
const local=extract('function scheduleLocal','async function upgradeWords')
const dateKey=d=>d.toDateString()
const {lexicon,prep,optionsFor,buildExampleIndex,dailyStats,studyGroup,scheduleLocal,readingGroups}=
 new Function('B','dateKey',shared+'\n'+local+'\nreturn {lexicon,prep,optionsFor,buildExampleIndex,dailyStats,studyGroup,scheduleLocal,readingGroups}')(B,dateKey)
const all=B.words.map(prep),index=buildExampleIndex(all)
assert.equal(all.length,4386)
assert.equal(Object.keys(lexicon).length,all.length)
const words=all.filter(x=>!x.phrase),phrases=all.filter(x=>x.phrase)
for(const x of all){
 const [ipa,...sentences]=lexicon[x.w]
 const match=new RegExp('\\b'+x.w+'\\b','gi')
 assert.ok(ipa.trim()&&x.brief.trim(),x.w)
 const examples=index.has(x.w)?[index.get(x.w).en,...sentences]:sentences
 const contexts=new Set(examples.map(en=>en.toLowerCase().replace(/[^a-z]/g,'')))
 assert.ok(contexts.size>=2,x.w+' needs two different contexts')
 for(const en of examples)assert.equal(en.match(match)?.length,1,x.w+' / '+en)
 const opts=optionsFor(x,x.phrase?phrases:words)
 assert.ok(opts.includes(x))
 for(const key of ['w','brief'])assert.equal(new Set(opts.map(y=>y[key])).size,4,x.w)
}
const ts=1700000000,day=86400
const cards=Object.fromEntries(words.slice(0,99).map(({w},i)=>[w,{w,credited:ts-i*day,due:ts-i*day,strength:10}]))
const phrase=phrases[0].w
cards[phrase]={w:phrase,credited:ts,due:ts+100,status:'已掌握'}
assert.equal(readingGroups(cards).groups.length,0)
const last=words[99].w
cards[last]={w:last,credited:ts,status:'待回炉'}
const held={[last]:{seen:[],at:ts}}
const reading=readingGroups(cards)
assert.equal(reading.groups.length,1)
assert.equal(new Set(reading.groups[0].map(x=>x.index)).size,4)
assert.equal(reading.n,0)
const d=dailyStats(cards,held,30,ts)
assert.equal(d.due,99)
assert.equal(d.limit,0)
assert.equal(d.soon,1)
assert.equal(d.mastered,1)
assert.equal(d.pending,1)
assert.equal(studyGroup(all,cards,held,d.left,ts)[0].w,words[98].w)
const two=[words[0],words[99],words[100]]
assert.deepEqual(studyGroup(two,cards,held,1,ts),[words[0],words[100]])
assert.deepEqual(studyGroup(two,cards,held,0,ts),[words[0]])
const vectors=[],expected=[]
for(const feedback of ['known','unsure','unknown','']){
 for(const ms of [1800,4000,4001,9999,10000,35000]){
  const c={misses:0,streak:0,strength:0,status:'未学习',learned:0}
  let t=ts
  for(let j=0;j<12;j++){
   const ok=j!==6,retry=j===7,full=j!==10
   t+=[0,60,day,2*day,4*day,7*day,17*day,900,day/2,day,90,2*day][j]
   const steps=[{training:'pick',ms,feedback},{training:'reverse',ms},{training:'gap',ms,scene:j%2?'sense':'cloze'}]
   vectors.push([structuredClone(c),t,steps,ok,retry,full])
   expected.push(scheduleLocal(c,t,steps,ok,retry,full))
   if(ok&&full)c.learned||=t
  }
 }
}
const result=spawnSync('python',['-X','utf8','-c',
 'from memory_rules import schedule\nimport sys,json\nprint(json.dumps([schedule(*v) for v in json.load(sys.stdin)]))'],
 {cwd:fileURLToPath(hub),encoding:'utf8',input:JSON.stringify(vectors)})
assert.equal(result.status,0,result.stderr)
assert.deepEqual(JSON.parse(result.stdout),expected)
console.log('OK',all.length,'entries, IPA, 2+ contexts, choices, workload, 100-word reading and',vectors.length,'matching scheduler traces')
