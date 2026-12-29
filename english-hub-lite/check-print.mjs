import {chromium} from '../.work_vocab/node_modules/playwright/index.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'})
const url=pathToFileURL(resolve(process.argv[2]||'dist/逐分英语 0.5 轻量版.html')).href
const p=await b.newPage({offline:true})
p.setDefaultTimeout(4000)
const cloze=new Set(),read=new Set()
mkdirSync('test-output',{recursive:true})
try{
 for(let i=0;i<8;i++){
  await p.goto(url+'#exam')
  await p.waitForSelector('[data-do=newPaper]')
  // Control the first seven shuffle draws to put each passage first once.
  await p.evaluate(i=>{
   let j=-1 // nextId consumes one draw before the shuffle
   Math.random=()=>{j++;if(j<=7)return (8-j===i?0:0.9999);return i%2===0?.03:.97}
  },i)
  await p.locator('[data-do=newPaper]').click()
  await p.waitForSelector('#q71')
  const path='test-output/variant'+i+'.pdf'
  await p.pdf({path,preferCSSPageSize:true})
  const count=execFileSync('pdfinfo',[path]).toString().match(/Pages:\s+(\d+)/)[1]
  const text=await p.locator('#printout .pass').allTextContents()
  cloze.add(text[4]);read.add(text[0])
  console.log('first passage',text[0].slice(0,25),'cloze',text[4].slice(0,12),'pages',count)
  assert.equal(count,'10')
 }
 assert.equal(cloze.size,2);assert.equal(read.size,8)
}finally{await b.close()}
